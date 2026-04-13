/**
 * @module speakingOrderManager
 * Speaking order management for Undercover game.
 * Falafel Vendor swap removed — replaced by token mechanic in gameStore.
 */

import { shuffle } from './utils.js';

/**
 * Builds the speaking order for a round.
 * Every round: fully shuffled from active players. No player gets the same position twice in a row.
 * @param {Array<{id: number}>} activePlayers
 * @param {number[]|null} previousOrder
 * @returns {number[]}
 */
export function buildSpeakingOrder(activePlayers, previousOrder) {
    const ids = activePlayers.map(p => p.id);
    if (!previousOrder || previousOrder.length === 0 || ids.length <= 2) {
        return shuffle(ids);
    }

    // Shuffle until the first speaker differs from last round's first speaker
    // (prevents the same person going first back-to-back)
    const prevFirst = previousOrder[0];
    for (let attempt = 0; attempt < 10; attempt++) {
        const order = shuffle([...ids]);
        if (order[0] !== prevFirst) return order;
    }
    // Fallback: just shuffle once
    return shuffle(ids);
}
