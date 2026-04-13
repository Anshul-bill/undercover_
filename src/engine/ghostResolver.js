/**
 * @module ghostResolver
 * Ghost role mechanics for Undercover game.
 * Rewritten: Ghost now votes openly alongside living players.
 * No separate ghost vote phase.
 */

import { parseId } from './utils.js';

/**
 * Checks if a player is a ghost (eliminated ghost player who votes openly).
 * @param {number} playerId
 * @param {Object} state
 * @returns {boolean}
 */
export function isGhostPlayer(playerId, state) {
    return (state.specialState.ghostPlayers || []).includes(playerId);
}

/**
 * Gets all ghost players who should vote in the current round.
 * @param {Object} state
 * @returns {number[]} Array of ghost player IDs
 */
export function getGhostVoters(state) {
    return state.specialState.ghostPlayers || [];
}

/**
 * Checks if the ghost contributed to an elimination through their open vote.
 * @param {Array} votes
 * @param {number} eliminatedPlayerId
 * @param {number} ghostPlayerId
 * @param {number} currentRound
 * @returns {boolean}
 */
export function ghostContributedToKill(votes, eliminatedPlayerId, ghostPlayerId, currentRound) {
    if (!ghostPlayerId) return false;
    return votes.some(v =>
        parseId(v.voterId) === parseId(ghostPlayerId) &&
        parseId(v.targetId) === parseId(eliminatedPlayerId) &&
        v.round === currentRound
    );
}
