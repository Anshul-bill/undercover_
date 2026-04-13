/**
 * @module firebase/gameSync
 * Bridge between Zustand gameStore and Firebase for multiplayer.
 *
 * Host: writes public gameState to Firebase after mutations.
 * Remote players: read gameState, write actions.
 */

import { writeGameState, writePrivateData, clearAction } from './roomManager.js';

// When true, the host's zustand sync subscriber skips syncing to Firebase.
// Used when the server is handling the write to prevent race conditions.
let serverSyncInProgress = false;
export function setServerSyncInProgress(val) { serverSyncInProgress = val; }
export function isServerSyncInProgress() { return serverSyncInProgress; }

/**
 * Extract public game state from the full Zustand state (excludes private role/word data).
 */
export function extractPublicState(state) {
    return {
        phase: state.phase,
        currentRound: state.currentRound,
        activePlayerIndex: state.activePlayerIndex,
        speakingOrder: state.speakingOrder,
        clueHistory: state.clueHistory,
        currentVoterIndex: state.currentVoterIndex,
        votes: state.votes,
        tieBreakVote: state.tieBreakVote,
        votingReveal: state.votingReveal || false,
        pendingEliminationId: state.pendingEliminationId,
        pendingEliminationRole: state.pendingEliminationRole,
        eliminated: state.eliminated,
        gameOver: state.gameOver,
        winner: state.winner,
        winnerPlayerIds: state.winnerPlayerIds,
        falafelTarget: state.falafelTarget,
        falafelEffect: state.falafelEffect,
        roundMemePlayerId: state.roundMemePlayerId,
        playerPoints: state.playerPoints,
        pointsLog: state.pointsLog,
        stats: state.stats,
        config: state.config,
        // Assignments WITHOUT word data for public view
        // (remote players get their own word/role via private channel)
        publicAssignments: state.assignments.map(a => ({
            playerId: a.playerId,
            hasSeenRole: a.hasSeenRole,
            // role is hidden until elimination or game over
        })),
        // Include full assignments on game over (all roles revealed)
        ...(state.gameOver ? {
            revealedAssignments: state.assignments.map(a => ({
                playerId: a.playerId,
                role: a.role,
                word: a.word,
            })),
            wordPair: state.wordPair,
        } : {}),
        // Special state (some fields are public, some hidden)
        specialState: {
            ghostPlayers: state.specialState.ghostPlayers,
            falafelVendorAlive: state.specialState.falafelVendorAlive,
            boomerangPowerUsed: state.specialState.boomerangPowerUsed,
            revengerPowerUsed: state.specialState.revengerPowerUsed,
            // Hide identity of special role holders until relevant
            goddessPlayerId: state.specialState.goddessPlayerId,
            falafelVendorId: state.specialState.falafelVendorId,
        },
        sessionId: state.sessionId,
        basePointsAwarded: state.basePointsAwarded,
        firstEliminatedPlayerId: state.firstEliminatedPlayerId,
    };
}

/**
 * Sync full game state to Firebase (host only).
 * Writes public state + private data for each remote player.
 */
export async function syncToFirebase(roomCode, state, remotePlayers) {
    // Don't sync SETUP phase to remote players — host-only screen
    if (state.phase === 'setup') return;

    const publicState = extractPublicState(state);

    // Write public state
    await writeGameState(roomCode, publicState);

    // Write private data for each remote player
    for (const rp of remotePlayers) {
        const assignment = state.assignments.find(a => a.playerId === rp.uid);
        if (assignment) {
            await writePrivateData(roomCode, rp.uid, {
                role: assignment.role,
                word: assignment.word,
                partnerId: assignment.partnerId,
                duelistRivalId: assignment.duelistRivalId,
                loversPartnerId: assignment.loversPartnerId,
            });
        }
    }
}

/**
 * Process an action from a remote player (host only).
 * Returns the action type so the caller can handle it.
 */
export async function processAction(roomCode, uid, action) {
    // Clear the action immediately to prevent re-processing
    await clearAction(roomCode, uid);
    return action;
}

/**
 * Merge server game state into the local Zustand store (remote player).
 * Only merges fields that come from the server, preserves local UI state.
 */
export function mergeServerState(serverState, currentAssignments = []) {
    if (!serverState) return null;

    return {
        phase: serverState.phase,
        currentRound: serverState.currentRound,
        activePlayerIndex: serverState.activePlayerIndex,
        speakingOrder: serverState.speakingOrder || [],
        clueHistory: serverState.clueHistory || [],
        currentVoterIndex: serverState.currentVoterIndex,
        votes: serverState.votes || [],
        tieBreakVote: serverState.tieBreakVote,
        votingReveal: serverState.votingReveal || false,
        pendingEliminationId: serverState.pendingEliminationId,
        pendingEliminationRole: serverState.pendingEliminationRole || null,
        eliminated: serverState.eliminated || [],
        gameOver: serverState.gameOver,
        winner: serverState.winner,
        winnerPlayerIds: serverState.winnerPlayerIds || [],
        falafelTarget: serverState.falafelTarget,
        falafelEffect: serverState.falafelEffect,
        roundMemePlayerId: serverState.roundMemePlayerId,
        playerPoints: serverState.playerPoints || {},
        pointsLog: serverState.pointsLog || [],
        stats: serverState.stats || {},
        config: serverState.config,
        specialState: serverState.specialState || {},
        sessionId: serverState.sessionId,
        basePointsAwarded: serverState.basePointsAwarded,
        firstEliminatedPlayerId: serverState.firstEliminatedPlayerId,
        // Merge public assignments while preserving existing local data (role/word from private channel)
        ...(serverState.publicAssignments ? {
            assignments: serverState.publicAssignments.map(pa => {
                const existing = currentAssignments.find(a => a.playerId === pa.playerId);
                return {
                    playerId: pa.playerId,
                    hasSeenRole: pa.hasSeenRole,
                    role: existing?.role || null,
                    word: existing?.word || null,
                    partnerId: existing?.partnerId || null,
                    duelistRivalId: existing?.duelistRivalId || null,
                    loversPartnerId: existing?.loversPartnerId || null,
                };
            }),
        } : {}),
        // Game over: override with full revealed assignments (only when gameOver is true)
        ...(serverState.gameOver && serverState.revealedAssignments ? {
            assignments: serverState.revealedAssignments,
            wordPair: serverState.wordPair,
        } : {}),
    };
}
