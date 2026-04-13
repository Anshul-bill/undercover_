/**
 * @module duelistResolver
 * Duelist role mechanics for Undercover game.
 * Rewritten: Points-based. First eliminated loses 2 pts, other gains 2 pts.
 * No duel challenges or partner-finding.
 */

import { parseId } from './utils.js';

/**
 * Checks if a player is a Duelist (either A or B).
 * @param {number} playerId
 * @param {Object} state
 * @returns {boolean}
 */
export function isDuelist(playerId, state) {
    const assignment = state.assignments.find(a => a.playerId === playerId);
    return assignment && (assignment.role === 'duelists_a' || assignment.role === 'duelists_b');
}

/**
 * Gets both duelist player IDs.
 * @param {Object} state
 * @returns {{duelistA: number|null, duelistB: number|null}}
 */
export function getDuelists(state) {
    return {
        duelistA: state.specialState.duelist_a_id,
        duelistB: state.specialState.duelist_b_id,
    };
}

/**
 * Resolves duelist points when one is eliminated.
 * @param {number} eliminatedId
 * @param {Object} state
 * @returns {{eliminatedDelta: number, otherDelta: number, otherId: number|null}}
 */
export function resolveDuelistElimination(eliminatedId, state) {
    if (!isDuelist(eliminatedId, state)) {
        return { eliminatedDelta: 0, otherDelta: 0, otherId: null };
    }

    const assignment = state.assignments.find(a => a.playerId === eliminatedId);
    const otherId = assignment.role === 'duelists_a'
        ? state.specialState.duelist_b_id
        : state.specialState.duelist_a_id;

    // Only award points if the other duelist hasn't already been eliminated
    const otherAlreadyEliminated = state.eliminated.some(e => parseId(e.playerId) === parseId(otherId));
    if (otherAlreadyEliminated) {
        return { eliminatedDelta: 0, otherDelta: 0, otherId: null };
    }

    return {
        eliminatedDelta: -2,
        otherDelta: 2,
        otherId,
    };
}
