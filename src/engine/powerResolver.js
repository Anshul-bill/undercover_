/**
 * @module powerResolver
 * Pure logic layer for special power resolution.
 * Removed: JOYFOOL_CHECK (now automatic), BOOMERANG_TRIGGERED (handled in voteCounter)
 */
import { isUndercoverTeam } from './winCondition.js';

/**
 * Resolve a power type — returns computed results only.
 * @param {string} powerType
 * @param {Object} state
 * @param {Object} payload
 * @returns {Object}
 */
export function resolvePower(powerType, state, payload = {}) {
    switch (powerType) {
        case 'WHITEHAT_GUESS':
            // Guard: if wordPair or guess is missing, never accidentally return true
            if (!state.wordPair?.civilian || !payload.guess) return { correct: false };
            return {
                correct: payload.guess.trim().toLowerCase() ===
                    state.wordPair.civilian.trim().toLowerCase(),
            };

        case 'GHOST_FINAL_ACCUSATION':
            return {
                correct: payload.accusedPlayerId != null &&
                    isUndercoverTeam(
                        state.assignments.find(a => a.playerId === payload.accusedPlayerId)?.role
                    ),
            };

        default:
            return {};
    }
}

/**
 * Rolls a random Falafel Vendor effect.
 * 50% chance protective pool, 50% chance sabotage pool, then uniform within pool.
 * @returns {string} One of: SHIELD, GOLDEN_SEED, DOUBLE_VOTE, FOOD_POISON, BURNT_BILL, THE_TARGET
 */
export function rollFalafelEffect() {
    const isProtect = Math.random() < 0.5;
    const protective = ['SHIELD', 'GOLDEN_SEED', 'DOUBLE_VOTE'];
    const sabotage = ['FOOD_POISON', 'BURNT_BILL', 'THE_TARGET'];
    const pool = isProtect ? protective : sabotage;
    return pool[Math.floor(Math.random() * pool.length)];
}
