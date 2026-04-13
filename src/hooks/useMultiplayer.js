/**
 * @module hooks/useMultiplayer
 * React hook that orchestrates Firebase multiplayer subscriptions and sync.
 */

import { useEffect, useRef, useCallback } from 'react';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { useSettingsStore } from '../store/settingsStore.js';
import { useGameStore, PHASES } from '../store/gameStore.js';
import {
    subscribeToPlayers, subscribeToGameState, subscribeToPrivateData,
    subscribeToActions, subscribeToMeta, sendAction as fbSendAction,
    updateRoomStatus, writeSettings, reconnectPresence,
} from '../firebase/roomManager.js';
import { syncToFirebase, mergeServerState, processAction, extractPublicState, isServerSyncInProgress } from '../firebase/gameSync.js';
import { resolvePower } from '../engine/powerResolver.js';
import { setupVisibilityHandler } from '../firebase/config.js';

/**
 * Main multiplayer hook. Call this in App or the top-level component.
 */
export function useMultiplayer() {
    const roomCode = useMultiplayerStore(s => s.roomCode);
    const isHost = useMultiplayerStore(s => s.isHost);
    const myUid = useMultiplayerStore(s => s.myUid);
    const remotePlayers = useMultiplayerStore(s => s.remotePlayers);
    const connectionStatus = useMultiplayerStore(s => s.connectionStatus);

    const isOnline = roomCode !== null;
    const unsubsRef = useRef([]);
    const lastSyncHashRef = useRef(null);
    const prevRemoteUidsRef = useRef([]);
    const settingsSyncTimerRef = useRef(null);

    // Keep Firebase alive across tab switches
    useEffect(() => {
        if (!isOnline) return;
        setupVisibilityHandler();

        // Re-establish presence when tab becomes visible (read fresh state to avoid stale closure)
        const handleVisibility = () => {
            if (document.visibilityState !== 'visible') return;
            const mp = useMultiplayerStore.getState();
            if (!mp.roomCode) return;
            reconnectPresence(mp.roomCode, mp.myUid, mp.isHost).catch(() => {});
        };
        document.addEventListener('visibilitychange', handleVisibility);
        return () => document.removeEventListener('visibilitychange', handleVisibility);
    }, [isOnline, roomCode, myUid, isHost]);

    // Host: subscribe to players and actions
    useEffect(() => {
        if (!isOnline || !roomCode) return;

        const unsubs = [];

        // Subscribe to player list
        const unsubPlayers = subscribeToPlayers(roomCode, (players) => {
            useMultiplayerStore.getState().setRemotePlayers(players);
        });
        unsubs.push(unsubPlayers);

        // Subscribe to meta
        const unsubMeta = subscribeToMeta(roomCode, (meta) => {
            if (meta) {
                useMultiplayerStore.getState().setConnected();
                if (!isHost) {
                    // Host ended the game entirely
                    if (meta.status === 'finished') {
                        useMultiplayerStore.getState().setHostDisconnected(true);
                        useMultiplayerStore.getState().reset();
                        useGameStore.getState().advancePhase(PHASES.IDLE);
                    }
                    // Host returned to lobby (play again)
                    if (meta.status === 'lobby') {
                        useGameStore.getState().resetGame();
                        useGameStore.getState().advancePhase(PHASES.LOBBY);
                    }
                }
            }
        });
        unsubs.push(unsubMeta);

        if (isHost) {
            // Host subscribes to actions from remote players
            const unsubActions = subscribeToActions(roomCode, (actions) => {
                if (!actions) return;
                Object.entries(actions).forEach(async ([uid, action]) => {
                    try {
                        handleRemoteAction(uid, action);
                        // Clear action AFTER successful handling to prevent loss on error
                        await processAction(roomCode, uid, action);
                    } catch (err) {
                        console.error('Action processing failed for', uid, err);
                    }
                });
            });
            unsubs.push(unsubActions);
        } else {
            // Remote player subscribes to game state
            const unsubState = subscribeToGameState(roomCode, (serverState) => {
                if (!serverState) return;
                // Ignore reset state when host returns to lobby (handled via meta subscription)
                if (serverState.phase === 'idle' || serverState.phase === 'lobby') return;
                // Detect host leaving
                if (serverState.hostLeft) {
                    useMultiplayerStore.getState().setHostDisconnected(true);
                    useMultiplayerStore.getState().reset();
                    useGameStore.getState().advancePhase(PHASES.IDLE);
                    return;
                }
                const currentAssignments = useGameStore.getState().assignments;
                const merged = mergeServerState(serverState, currentAssignments);
                if (merged) {
                    useGameStore.setState(merged);
                }
            });
            unsubs.push(unsubState);

            // Remote player subscribes to their private data
            if (myUid) {
                const unsubPrivate = subscribeToPrivateData(roomCode, myUid, (data) => {
                    if (!data) return;
                    // Merge private role/word into local assignments
                    const state = useGameStore.getState();
                    let found = false;
                    const updatedAssignments = state.assignments.map(a => {
                        if (a.playerId === myUid) {
                            found = true;
                            return { ...a, role: data.role, word: data.word, partnerId: data.partnerId, duelistRivalId: data.duelistRivalId, loversPartnerId: data.loversPartnerId };
                        }
                        return a;
                    });
                    // Fallback: if publicAssignments hasn't arrived yet, create the entry
                    if (!found) {
                        updatedAssignments.push({
                            playerId: myUid,
                            role: data.role,
                            word: data.word,
                            hasSeenRole: false,
                            partnerId: data.partnerId || null,
                            duelistRivalId: data.duelistRivalId || null,
                            loversPartnerId: data.loversPartnerId || null,
                        });
                    }
                    useGameStore.setState({ assignments: updatedAssignments });
                });
                unsubs.push(unsubPrivate);
            }
        }

        unsubsRef.current = unsubs;

        return () => {
            unsubs.forEach(unsub => unsub());
            unsubsRef.current = [];
        };
    }, [isOnline, roomCode, isHost, myUid]);

    // Host: subscribe to zustand store for real-time sync
    // Uses hash-based change detection instead of a hand-written field whitelist.
    // This eliminates the entire class of "forgot to add field to sync trigger" bugs.
    useEffect(() => {
        if (!isOnline || !isHost || !roomCode) return;

        const unsub = useGameStore.subscribe((state) => {
            if (state.phase === PHASES.IDLE || state.phase === PHASES.SETUP) return;
            // Skip sync when server is handling the write (prevents race condition)
            if (isServerSyncInProgress()) return;

            const newHash = JSON.stringify(extractPublicState(state));
            if (newHash !== lastSyncHashRef.current) {
                lastSyncHashRef.current = newHash;
                syncToFirebase(roomCode, state, remotePlayers).catch(console.error);
            }
        });

        return unsub;
    }, [isOnline, isHost, roomCode, remotePlayers]);

    // Host: sync settings store to Firebase (debounced) so remote players see live preview
    useEffect(() => {
        if (!isOnline || !isHost || !roomCode) return;

        // Write initial settings
        const writeCurrentSettings = () => {
            const s = useSettingsStore.getState();
            writeSettings(roomCode, {
                players: s.players,
                enabledRoles: s.enabledRoles,
                undercoverCount: s.undercoverCount,
                timerEnabled: s.timerEnabled,
                timerDuration: s.timerDuration,
                wordDifficulty: s.wordDifficulty,
                amnesicMode: s.amnesicMode,
                blindMode: s.blindMode,
                falafelAutoMode: s.falafelAutoMode,
                whitehatCount: s.whitehatCount,
            }).catch(console.error);
        };

        // Write immediately on mount
        writeCurrentSettings();

        // Subscribe to settings changes with debounce
        const unsub = useSettingsStore.subscribe(() => {
            clearTimeout(settingsSyncTimerRef.current);
            settingsSyncTimerRef.current = setTimeout(writeCurrentSettings, 300);
        });

        return () => {
            unsub();
            clearTimeout(settingsSyncTimerRef.current);
        };
    }, [isOnline, isHost, roomCode]);

    // Host: detect when a remote player leaves mid-game and handle gracefully
    useEffect(() => {
        if (!isOnline || !isHost) return;

        const currentUids = remotePlayers.map(p => p.uid);
        const prevUids = prevRemoteUidsRef.current;

        // Find players who were in the previous list but are now gone
        const departedUids = prevUids.filter(uid => !currentUids.includes(uid));

        for (const uid of departedUids) {
            const store = useGameStore.getState();
            const phase = store.phase;

            // Skip if game isn't active
            if (phase === PHASES.IDLE || phase === PHASES.LOBBY || phase === PHASES.SETUP || phase === PHASES.GAME_OVER) continue;

            // If in ROLE_REVEAL, mark their role as seen
            if (phase === PHASES.ROLE_REVEAL) {
                store.markRoleSeen(uid);
            }

            // If in DESCRIPTION and they're the current speaker, auto-advance
            if (phase === PHASES.DESCRIPTION) {
                const currentSpeakerId = store.speakingOrder[store.activePlayerIndex];
                if (currentSpeakerId === uid) {
                    store.recordClue(uid, '[left]');
                    if (store.activePlayerIndex >= store.speakingOrder.length - 1) {
                        store.advancePhase(PHASES.VOTING);
                    } else {
                        store.advanceSpeaker();
                    }
                }
            }

            // Remove from speaking order for future rounds
            if (store.removePlayerFromGame) {
                store.removePlayerFromGame(uid);
            }
        }

        prevRemoteUidsRef.current = currentUids;
    }, [isOnline, isHost, remotePlayers]);

    // Handle actions from remote players (host only)
    const handleRemoteAction = useCallback((uid, action) => {
        if (!action || !action.type) return;

        const store = useGameStore.getState();

        switch (action.type) {
            case 'VOTE':
                store.castVote(uid, action.targetId, action.isGhost || false);
                break;
            case 'CLUE_RECORDED':
                store.recordClue(uid, action.clue || '');
                // Advance to next speaker or voting after recording clue
                if (store.activePlayerIndex >= store.speakingOrder.length - 1) {
                    store.advancePhase(PHASES.VOTING);
                } else {
                    store.advanceSpeaker();
                }
                break;
            case 'ROLE_SEEN':
                store.markRoleSeen(uid);
                break;
            case 'FALAFEL_PICK':
                store.setFalafelToken(action.targetId);
                break;
            case 'WHITEHAT_GUESS': {
                const r = resolvePower('WHITEHAT_GUESS', store, { guess: action.guess });
                if (r.correct) {
                    const whitehatId = store.assignments.find(a => a.role === 'whitehat')?.playerId;
                    setTimeout(() => store.setWinner('whitehat', whitehatId ? [whitehatId] : []), 2000);
                } else {
                    setTimeout(() => store.advancePhase(PHASES.WIN_CHECK), 2000);
                }
                break;
            }
            case 'REVENGER_PICK':
                store.markRevengerPowerUsed();
                store.setPendingElimination(action.targetId);
                break;
            case 'GODDESS_PICK': {
                // Always called on host in online mode — use atomic setState
                const goddessElimRole = store.assignments.find(a => a.playerId === action.targetId)?.role || null;
                useGameStore.setState({
                    pendingEliminationId: action.targetId,
                    pendingEliminationRole: goddessElimRole,
                    phase: PHASES.ELIMINATION,
                });
                break;
            }
            case 'ADVANCE_SPEAKER':
                store.advanceSpeaker();
                break;
            default:
                console.warn('Unknown remote action:', action.type);
        }
    }, []);

    // Send action to host (remote player only)
    const sendAction = useCallback(async (action) => {
        if (!roomCode || !myUid || isHost) return;
        await fbSendAction(roomCode, myUid, action);
    }, [roomCode, myUid, isHost]);

    return {
        isOnline,
        isHost,
        isRemote: isOnline && !isHost,
        roomCode,
        myUid,
        remotePlayers,
        connectionStatus,
        sendAction,
    };
}
