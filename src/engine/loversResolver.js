/**
 * @module loversResolver
 * Lovers role mechanics for Undercover game.
 * Rewritten: When one Lover is eliminated, the other is automatically eliminated.
 * No sacrifice choice.
 */

/**
 * Gets the partner of a Lover player.
 * @param {number} playerId
 * @param {Object} state
 * @returns {number|null}
 */
export function getPartner(playerId, state) {
    const { loversAId, loversBId } = state.specialState;
    if (playerId === loversAId) return loversBId;
    if (playerId === loversBId) return loversAId;
    return null;
}

/**
 * Checks if the eliminated player is a Lover and returns the partner to auto-eliminate.
 * @param {number} eliminatedPlayerId
 * @param {Object} state
 * @returns {number|null} Partner ID to eliminate, or null
 */
export function getAutoEliminatePartner(eliminatedPlayerId, state) {
    const partnerId = getPartner(eliminatedPlayerId, state);
    if (partnerId == null) return null;

    // Check if partner is still active (not already eliminated)
    const isPartnerEliminated = state.eliminated.some(e => e.playerId === partnerId);
    if (isPartnerEliminated) return null;

    return partnerId;
}
