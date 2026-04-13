/**
 * @module gameStore
 * Zustand store for complete game state — persisted to localStorage.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { assignRoles } from '../engine/roleAssigner.js';
import { buildSpeakingOrder } from '../engine/speakingOrderManager.js';
import { useSettingsStore } from './settingsStore.js';
import { shuffle, parseId } from '../engine/utils.js';
import { rollFalafelEffect } from '../engine/powerResolver.js';

/**
 * Phase enum — removed: GHOST_CLUE_CHECK, POWER_FALAFEL, GHOST_VOTE,
 * LOVER_SACRIFICE, JOYFOOL_REVEAL, DUEL_CHALLENGE, DUEL_RESPONSE
 */
export const PHASES = {
    IDLE: 'idle',
    LOBBY: 'lobby',
    SETUP: 'setup',
    ROLE_REVEAL: 'role_reveal',
    GODDESS_REVEAL: 'goddess_reveal',
    MIME_REVEAL: 'mime_reveal',
    DESCRIPTION: 'description',
    FALAFEL_TOKEN: 'falafel_token',
    VOTING: 'voting',
    VOTE_REVEAL: 'vote_reveal',
    TIE_RESOLUTION: 'tie_resolution',
    BOOMERANG_POWER: 'boomerang_power',
    ELIMINATION: 'elimination',
    WHITEHAT_GUESS: 'whitehat_guess',
    REVENGER_POWER: 'revenger_power',
    WIN_CHECK: 'win_check',
    GAME_OVER: 'game_over',
};

export function generateSessionId() {
    return 'sess_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
}


const initialState = {
    // Meta
    sessionId: null,
    version: '2.0',

    // Config (snapshotted at init)
    config: {
        players: [],
        enabledRoles: [],
        totalPlayers: 0,
        timerEnabled: true,
        timerDuration: 20,
        wordDifficulty: 'mixed',
        amnesicMode: true,
        blindMode: true,
        falafelAutoMode: false,
    },

    // Word pair
    wordPair: {
        id: null,
        civilian: null,
        undercover: null,
        category: null,
    },

    // Role assignments
    assignments: [],

    // Special role state
    specialState: {
        joyFoolPlayerId: null,
        goddessPlayerId: null,
        ghostPlayerId: null,
        ghostPlayers: [], // ghost players who vote openly after elimination
        loversAId: null,
        loversBId: null,
        falafelVendorId: null,
        falafelVendorAlive: false,
        revengerPlayerId: null,
        revengerPowerAvailable: false,
        revengerPowerUsed: false,
        duelist_a_id: null,
        duelist_b_id: null,
        boomerangPlayerId: null,
        boomerangPowerUsed: false,
        boomerangAlive: false,
    },

    // Points system (Duelists, Joy Fool)
    playerPoints: {},
    pointsLog: [],
    firstEliminatedPlayerId: null,
    basePointsAwarded: false,

    // Falafel token state (per round)
    falafelTarget: null,
    falafelEffect: null,

    // Mr. Mime round modifier
    roundMemePlayerId: null,

    // Game progress
    phase: PHASES.IDLE,
    currentRound: 0,
    activePlayerIndex: 0,
    speakingOrder: [],

    // Description history
    clueHistory: [],

    // Voting
    currentVoterIndex: 0,
    votes: [],
    tieBreakVote: false,
    votingReveal: false,

    // Pending elimination stored in state
    pendingEliminationId: null,
    pendingEliminationRole: null,

    // Eliminations
    eliminated: [],

    // Win state
    gameOver: false,
    winner: null,
    winnerPlayerIds: [],

    // Word usage tracking (persisted)
    wordUsageMap: {},

    // Stats
    stats: {
        totalRounds: 0,
        firstEliminated: null,
        mostAccused: null,
        powersActivated: [],
        ghostSealedTheWin: false,
    },

    // UI state (not persisted)
    ui: {
        roleRevealCurrentIndex: 0,
        powerScreenActive: false,
        powerScreenType: null,
        currentPhaseLabel: '',
    },
};

export const useGameStore = create(
    persist(
        (set, get) => ({
            ...initialState,

            // ===== ACTIONS =====

            /**
             * Initialize a new game.
             */
            initGame: (players, enabledRoles, wordPair, sessionId) => {
                if (!sessionId) sessionId = generateSessionId();
                const { undercoverCount, timerEnabled, timerDuration, wordDifficulty, amnesicMode, blindMode, falafelAutoMode, whitehatCount } = useSettingsStore.getState();
                const { assignments, warning } = assignRoles(players, enabledRoles, undercoverCount, { whitehatCount });

                // Randomly swap civilian/undercover words — either can be assigned to either team
                const swap = Math.random() < 0.5;
                const civilianWord = swap ? wordPair.undercover : wordPair.civilian;
                const undercoverWord = swap ? wordPair.civilian : wordPair.undercover;

                // Build word assignments
                // Falafel Vendor is now civilian team — gets civilian word
                const fullAssignments = assignments.map(a => {
                    const role = a.role;
                    let word = null;

                    if (role === 'whitehat') {
                        word = null;
                    } else if (role === 'undercover' || role === 'duelists_b') {
                        word = undercoverWord;
                    } else {
                        word = civilianWord;
                    }

                    return {
                        playerId: a.playerId,
                        role: a.role,
                        word,
                        hasSeenRole: false,
                        partnerId: a.partnerId || null,
                        duelistRivalId: a.duelistRivalId || null,
                        loversPartnerId: a.loversPartnerId || null,
                    };
                });

                // Build special state from assignments
                const specialState = { ...initialState.specialState };

                for (const a of fullAssignments) {
                    switch (a.role) {
                        case 'joyfool':
                            specialState.joyFoolPlayerId = a.playerId;
                            break;
                        case 'goddess':
                            specialState.goddessPlayerId = a.playerId;
                            break;
                        case 'ghost':
                            specialState.ghostPlayerId = a.playerId;
                            break;
                        case 'lovers':
                            if (!specialState.loversAId) {
                                specialState.loversAId = a.playerId;
                            } else {
                                specialState.loversBId = a.playerId;
                            }
                            break;
                        case 'falafelvendor':
                            specialState.falafelVendorId = a.playerId;
                            specialState.falafelVendorAlive = true;
                            break;
                        case 'revenger':
                            specialState.revengerPlayerId = a.playerId;
                            specialState.revengerPowerAvailable = true;
                            break;
                        case 'duelists_a':
                            specialState.duelist_a_id = a.playerId;
                            break;
                        case 'duelists_b':
                            specialState.duelist_b_id = a.playerId;
                            break;
                        case 'boomerang':
                            specialState.boomerangPlayerId = a.playerId;
                            specialState.boomerangAlive = true;
                            break;
                    }
                }

                const speakingOrder = buildSpeakingOrder(
                    players.map(p => ({ id: p.id })),
                    null
                );

                // Initialize player points to 0 for all players
                const playerPoints = {};
                players.forEach(p => { playerPoints[p.id] = 0; });

                // Pick random Mr. Mime player for round 1 if mrmeme is enabled
                let roundMemePlayerId = null;
                if (enabledRoles.includes('mrmeme')) {
                    const shuffled = shuffle(players.map(p => p.id));
                    roundMemePlayerId = shuffled[0];
                }

                set({
                    sessionId,
                    config: {
                        players: [...players],
                        enabledRoles: [...enabledRoles],
                        totalPlayers: players.length,
                        timerEnabled,
                        timerDuration,
                        wordDifficulty,
                        amnesicMode,
                        blindMode,
                        falafelAutoMode,
                    },
                    wordPair: {
                        id: wordPair.id,
                        civilian: civilianWord,
                        undercover: undercoverWord,
                        category: wordPair.category,
                    },
                    assignments: fullAssignments,
                    specialState,
                    playerPoints,
                    pointsLog: [],
                    firstEliminatedPlayerId: null,
                    basePointsAwarded: false,
                    // Falafel auto mode: pre-assign for round 1
                    falafelTarget: (falafelAutoMode && specialState.falafelVendorAlive) ? (() => {
                        const eligible = players.filter(p => p.id !== specialState.falafelVendorId);
                        if (eligible.length === 0) return null;
                        return shuffle(eligible.map(p => p.id))[0];
                    })() : null,
                    falafelEffect: (falafelAutoMode && specialState.falafelVendorAlive) ? rollFalafelEffect() : null,
                    roundMemePlayerId,
                    phase: PHASES.ROLE_REVEAL,
                    currentRound: 1,
                    activePlayerIndex: 0,
                    speakingOrder,
                    clueHistory: [],
                    currentVoterIndex: 0,
                    votes: [],
                    tieBreakVote: false,
                    votingReveal: false,
                    pendingEliminationId: null,
                    pendingEliminationRole: null,
                    eliminated: [],
                    gameOver: false,
                    winner: null,
                    winnerPlayerIds: [],
                    stats: { ...initialState.stats },
                    ui: { ...initialState.ui },
                });
            },

            /**
             * Advance to a new phase.
             */
            advancePhase: (nextPhase) => {
                const state = get();
                if (state.gameOver && nextPhase !== PHASES.GAME_OVER) {
                    return;
                }
                set({ phase: nextPhase });
            },

            /**
             * Record a player's clue.
             */
            recordClue: (playerId, clueText) => {
                const { clueHistory, currentRound } = get();
                set({
                    clueHistory: [
                        ...clueHistory,
                        {
                            round: currentRound,
                            playerId,
                            clue: clueText || '',
                            timestamp: Date.now(),
                        },
                    ],
                });
            },

            /**
             * Cast a vote (works for both living players and ghost players).
             */
            castVote: (voterId, targetId, isGhost = false) => {
                const { votes, currentRound } = get();
                set({
                    votes: [
                        ...votes,
                        {
                            voterId,
                            targetId,
                            round: currentRound,
                            isGhostVote: isGhost,
                            timestamp: Date.now(),
                        },
                    ],
                });
            },

            /**
             * Eliminate a player.
             * Idempotent — if already eliminated, do nothing.
             */
            eliminatePlayer: (playerId) => {
                const state = get();

                // Guard: if already eliminated, do nothing
                if (state.eliminated.some(e => e.playerId === playerId)) {
                    return;
                }

                const assignment = state.assignments.find(a => a.playerId === playerId);
                const role = assignment?.role || 'unknown';
                const voteCount = state.votes.filter(
                    v => v.targetId === playerId && v.round === state.currentRound
                ).length;

                const newEliminated = [
                    ...state.eliminated,
                    {
                        playerId,
                        round: state.currentRound,
                        role,
                        voteCount,
                    },
                ];

                // Update special state
                const newSpecialState = { ...state.specialState };

                // Ghost: add to ghostPlayers for open voting
                if (playerId === newSpecialState.ghostPlayerId) {
                    newSpecialState.ghostPlayers = [...newSpecialState.ghostPlayers, playerId];
                }

                // Falafel vendor alive tracking
                if (playerId === newSpecialState.falafelVendorId) {
                    newSpecialState.falafelVendorAlive = false;
                }

                // Boomerang power used tracking
                if (playerId === newSpecialState.boomerangPlayerId) {
                    newSpecialState.boomerangPowerUsed = true;
                    newSpecialState.boomerangAlive = false;
                }

                // Revenger power tracking
                if (playerId === newSpecialState.revengerPlayerId) {
                    newSpecialState.revengerPowerAvailable = false;
                }

                // Set firstEliminatedPlayerId before any point awards
                const isFirstElimination = state.firstEliminatedPlayerId === null;
                const newStats = { ...state.stats };
                if (!newStats.firstEliminated) {
                    newStats.firstEliminated = playerId;
                }

                // Compute point awards atomically
                const newPlayerPoints = { ...state.playerPoints };
                const newPointsLog = [...state.pointsLog];

                const addPoints = (pid, delta, reason) => {
                    newPlayerPoints[pid] = (newPlayerPoints[pid] || 0) + delta;
                    newPointsLog.push({ playerId: pid, delta, reason, round: state.currentRound });
                };

                // Joy Fool: +4 if first elimination
                if (isFirstElimination && role === 'joyfool') {
                    addPoints(playerId, 4, 'Joy Fool — First Blood');
                }

                // Duelists: first eliminated duelist loses 2, other gains 2
                if (role === 'duelists_a' || role === 'duelists_b') {
                    const otherDuelistId = role === 'duelists_a'
                        ? state.specialState.duelist_b_id
                        : state.specialState.duelist_a_id;
                    const otherAlreadyEliminated = state.eliminated.some(e => e.playerId === otherDuelistId);
                    if (otherDuelistId && !otherAlreadyEliminated) {
                        addPoints(playerId, -2, 'Duelist — Eliminated First');
                        addPoints(otherDuelistId, 2, 'Duelist — Rival Fell');
                    }
                }

                // Single atomic commit
                set({
                    eliminated: newEliminated,
                    specialState: newSpecialState,
                    stats: newStats,
                    firstEliminatedPlayerId: isFirstElimination ? playerId : state.firstEliminatedPlayerId,
                    playerPoints: newPlayerPoints,
                    pointsLog: newPointsLog,
                });
            },

            /**
             * Mark a player as having seen their role.
             */
            markRoleSeen: (playerId) => {
                const { assignments } = get();
                set({
                    assignments: assignments.map(a =>
                        a.playerId === playerId ? { ...a, hasSeenRole: true } : a
                    ),
                });
            },

            /**
             * Advance the speaking turn to the next player.
             */
            advanceSpeaker: () => {
                const { activePlayerIndex } = get();
                set({ activePlayerIndex: activePlayerIndex + 1 });
            },

            /**
             * Remove a player from the active game (when they leave mid-game).
             * Filters them from speakingOrder and adjusts activePlayerIndex.
             * Does NOT remove from assignments/config (needed for game history).
             */
            removePlayerFromGame: (playerId) => {
                const { speakingOrder, activePlayerIndex } = get();
                const playerIdx = speakingOrder.indexOf(playerId);
                if (playerIdx === -1) return;

                const newOrder = speakingOrder.filter(id => id !== playerId);
                let newActiveIdx = activePlayerIndex;
                // If removed player was before current speaker, shift index back
                if (playerIdx < activePlayerIndex) {
                    newActiveIdx = Math.max(0, activePlayerIndex - 1);
                }
                // Clamp to valid range
                newActiveIdx = Math.min(newActiveIdx, newOrder.length - 1);
                set({ speakingOrder: newOrder, activePlayerIndex: newActiveIdx });
            },

            /**
             * Advance the voter index.
             */
            advanceVoter: () => {
                const { currentVoterIndex } = get();
                set({ currentVoterIndex: currentVoterIndex + 1 });
            },

            /**
             * Set the pending elimination player ID.
             */
            setPendingElimination: (playerId) => {
                const role = get().assignments.find(a => a.playerId === playerId)?.role || null;
                set({ pendingEliminationId: playerId, pendingEliminationRole: role });
            },

            /**
             * Clear the pending elimination.
             */
            clearPendingElimination: () => {
                set({ pendingEliminationId: null, pendingEliminationRole: null });
            },

            /**
             * Set speaking order.
             */
            setSpeakingOrder: (newOrder) => {
                set({ speakingOrder: newOrder });
            },

            /**
             * Mark Revenger power as used.
             */
            markRevengerPowerUsed: () => {
                const state = get();
                set({
                    specialState: {
                        ...state.specialState,
                        revengerPowerUsed: true,
                        revengerPowerAvailable: false,
                    },
                });
            },

            /**
             * Mark Boomerang power as used (one-time use).
             */
            markBoomerangPowerUsed: () => {
                const state = get();
                set({
                    specialState: {
                        ...state.specialState,
                        boomerangPowerUsed: true,
                    },
                });
            },

            /**
             * Set/clear tie break vote flag.
             */
            setTieBreakVote: (val) => {
                set({ tieBreakVote: val });
            },

            /**
             * Update stats with partial object.
             */
            updateStats: (partial) => {
                const state = get();
                set({
                    stats: { ...state.stats, ...partial },
                });
            },

            /**
             * Add points to a player (raw — no log).
             */
            addPoints: (playerId, delta) => {
                const state = get();
                set({
                    playerPoints: {
                        ...state.playerPoints,
                        [playerId]: (state.playerPoints[playerId] || 0) + delta,
                    },
                });
            },

            /**
             * Award points to a player with logging.
             */
            awardPoints: (playerId, delta, reason) => {
                const state = get();
                set({
                    playerPoints: {
                        ...state.playerPoints,
                        [playerId]: (state.playerPoints[playerId] || 0) + delta,
                    },
                    pointsLog: [
                        ...state.pointsLog,
                        {
                            playerId,
                            delta,
                            reason,
                            round: state.currentRound,
                            timestamp: Date.now(),
                        },
                    ],
                });
            },

            /**
             * Award points to many players with logging (batch).
             */
            awardPointsToMany: (playerIds, delta, reason) => {
                const state = get();
                const newPlayerPoints = { ...state.playerPoints };
                const newEntries = [];
                for (const pid of playerIds) {
                    newPlayerPoints[pid] = (newPlayerPoints[pid] || 0) + delta;
                    newEntries.push({
                        playerId: pid,
                        delta,
                        reason,
                        round: state.currentRound,
                        timestamp: Date.now(),
                    });
                }
                set({
                    playerPoints: newPlayerPoints,
                    pointsLog: [...state.pointsLog, ...newEntries],
                });
            },

            /**
             * Set falafel token target and roll random effect.
             */
            setFalafelToken: (targetId) => {
                const effect = rollFalafelEffect();
                set({ falafelTarget: targetId, falafelEffect: effect });
            },

            /**
             * Record word pair usage in persistent map.
             */
            recordWordPairUsed: (pairId, sessionId) => {
                const state = get();
                set({
                    wordUsageMap: {
                        ...state.wordUsageMap,
                        [pairId]: {
                            timesPlayed: (state.wordUsageMap[pairId]?.timesPlayed ?? 0) + 1,
                            lastPlayedSession: sessionId,
                        },
                    },
                });
            },

            /**
             * Start a new round.
             */
            startNewRound: () => {
                const state = get();
                const eliminatedIds = new Set(state.eliminated.map(e => e.playerId));
                const activePlayers = state.config.players
                    .filter(p => !eliminatedIds.has(p.id))
                    .map(p => ({ id: p.id }));

                const newOrder = buildSpeakingOrder(activePlayers, state.speakingOrder);

                // Pick random Mr. Mime player for this round if enabled
                let roundMemePlayerId = null;
                if (state.config.enabledRoles.includes('mrmeme') && activePlayers.length > 0) {
                    const shuffled = shuffle(activePlayers.map(p => p.id));
                    roundMemePlayerId = shuffled[0];
                }

                // Falafel auto mode: randomly assign target + effect (skip FALAFEL_TOKEN phase)
                let falafelTarget = null;
                let falafelEffect = null;
                const vendorAlive = state.specialState.falafelVendorAlive;
                const autoMode = state.config.falafelAutoMode;

                if (vendorAlive && autoMode) {
                    // Pick a random active player excluding the vendor
                    const ghostIds = new Set((state.specialState.ghostPlayers || []).map(id => parseId(id)));
                    const eligible = activePlayers.filter(p =>
                        parseId(p.id) !== parseId(state.specialState.falafelVendorId) && !ghostIds.has(parseId(p.id))
                    );
                    if (eligible.length > 0) {
                        const shuffled = shuffle(eligible.map(p => p.id));
                        falafelTarget = shuffled[0];
                        falafelEffect = rollFalafelEffect();
                    }
                }

                // Determine next phase: skip FALAFEL_TOKEN when auto mode is on
                const needsFalafelManual = vendorAlive && !autoMode;
                const nextPhase = roundMemePlayerId
                    ? PHASES.MIME_REVEAL
                    : needsFalafelManual
                        ? PHASES.FALAFEL_TOKEN
                        : PHASES.DESCRIPTION;

                set({
                    currentRound: state.currentRound + 1,
                    activePlayerIndex: 0,
                    speakingOrder: newOrder,
                    currentVoterIndex: 0,
                    votes: [],
                    tieBreakVote: false,
                    votingReveal: false,
                    pendingEliminationId: null,
                    pendingEliminationRole: null,
                    falafelTarget,
                    falafelEffect,
                    roundMemePlayerId,
                    phase: nextPhase,
                    stats: { ...state.stats, totalRounds: state.currentRound },
                });
            },

            /**
             * Set the game winner.
             */
            setWinner: (winner, winnerPlayerIds) => {
                set({
                    gameOver: true,
                    winner,
                    winnerPlayerIds: winnerPlayerIds || [],
                    phase: PHASES.GAME_OVER,
                });
            },

            /**
             * Full game reset.
             */
            resetGame: () => {
                const { wordUsageMap } = get();
                set({ ...initialState, wordUsageMap });
            },

            // ===== HELPERS =====

            /**
             * Get active (non-eliminated) players.
             */
            getActivePlayers: () => {
                const state = get();
                const eliminatedIds = new Set(state.eliminated.map(e => e.playerId));
                return state.config.players.filter(p => !eliminatedIds.has(p.id));
            },

            /**
             * Get the assignment for a player.
             */
            getPlayerAssignment: (playerId) => {
                return get().assignments.find(a => a.playerId === playerId) || null;
            },

            /**
             * Get player name by ID.
             */
            getPlayerName: (playerId) => {
                const player = get().config.players.find(p => p.id === playerId);
                return player ? player.name : 'Unknown';
            },

            /**
             * Compute the most accused player (for stats).
             */
            computeMostAccused: () => {
                const { votes } = get();
                const tally = {};
                for (const v of votes) {
                    tally[v.targetId] = (tally[v.targetId] || 0) + 1;
                }
                let maxId = null;
                let maxCount = 0;
                for (const [id, count] of Object.entries(tally)) {
                    if (count > maxCount) {
                        maxCount = count;
                        maxId = Number(id);
                    }
                }
                return maxId;
            },
        }),
        {
            name: 'undercover_session_v2',
            partialize: (state) => ({
                sessionId: state.sessionId,
                version: state.version,
                config: state.config,
                wordPair: state.wordPair,
                assignments: state.assignments,
                specialState: state.specialState,
                playerPoints: state.playerPoints,
                pointsLog: state.pointsLog,
                firstEliminatedPlayerId: state.firstEliminatedPlayerId,
                basePointsAwarded: state.basePointsAwarded,
                falafelTarget: state.falafelTarget,
                falafelEffect: state.falafelEffect,
                roundMemePlayerId: state.roundMemePlayerId,
                phase: state.phase,
                currentRound: state.currentRound,
                activePlayerIndex: state.activePlayerIndex,
                speakingOrder: state.speakingOrder,
                clueHistory: state.clueHistory,
                currentVoterIndex: state.currentVoterIndex,
                votes: state.votes,
                tieBreakVote: state.tieBreakVote,
                pendingEliminationId: state.pendingEliminationId,
                eliminated: state.eliminated,
                gameOver: state.gameOver,
                winner: state.winner,
                winnerPlayerIds: state.winnerPlayerIds,
                stats: state.stats,
                wordUsageMap: state.wordUsageMap,
            }),
        }
    )
);
