/**
 * @module winCondition
 * Win condition checking for Undercover game.
 * Updated: Falafel Vendor is now civilian team. Joy Fool and Duelists no longer have solo wins.
 * Lovers standalone win removed (auto-eliminate makes it impossible).
 */

/**
 * Checks if a role is on the civilian team.
 * Falafel Vendor is now civilian team.
 */
export function isCivilianTeam(role) {
    return ['civilian', 'joyfool', 'boomerang', 'goddess', 'ghost',
        'lovers', 'mrmeme', 'revenger', 'falafelvendor', 'duelists_a'].includes(role);
}

/**
 * Checks if a role is on the undercover team.
 * Falafel Vendor removed from undercover team.
 */
export function isUndercoverTeam(role) {
    return ['undercover', 'duelists_b'].includes(role);
}

/**
 * Checks if a role is a solo-win team.
 */
export function isSoloTeam(role) {
    return role === 'whitehat';
}

function getActivePlayers(state) {
    const eliminatedIds = new Set(state.eliminated.map(e => e.playerId));
    return state.assignments.filter(a => !eliminatedIds.has(a.playerId));
}

/**
 * Checks all win conditions.
 *
 * Check order:
 * 1. Mr. White Hat solo win — handled in WHITEHAT_GUESS phase (not here)
 * 2. Draw: 0 active players
 * 3. Undercover win: UC count >= non-UC count (outnumber or match)
 * 4. Civilian win: 0 Undercovers AND 0 WhiteHats active
 * 5. Return null if game continues
 *
 * @param {Object} state
 * @returns {{winner: string|null, winnerPlayerIds: number[]}}
 */
export function checkWinConditions(state) {
    const activePlayers = getActivePlayers(state);

    // Draw: no active players (e.g., lovers auto-elimination chain)
    if (activePlayers.length === 0) {
        return { winner: 'draw', winnerPlayerIds: [] };
    }

    const activeUndercoverCount = activePlayers.filter(p =>
        isUndercoverTeam(p.role)
    ).length;

    const activeWhiteHatCount = activePlayers.filter(p =>
        p.role === 'whitehat'
    ).length;

    // Undercover win: UC count >= non-UC count (outnumber or match remaining players)
    const nonUndercoverCount = activePlayers.length - activeUndercoverCount;
    if (activeUndercoverCount >= 1 && activeUndercoverCount >= nonUndercoverCount) {
        const undercoverPlayers = activePlayers
            .filter(p => isUndercoverTeam(p.role))
            .map(p => p.playerId);
        return { winner: 'undercover', winnerPlayerIds: undercoverPlayers };
    }

    // Civilian win: no undercovers AND no white hats active
    if (activeUndercoverCount === 0 && activeWhiteHatCount === 0) {
        const civilianPlayers = activePlayers.map(p => p.playerId);
        return { winner: 'civilians', winnerPlayerIds: civilianPlayers };
    }

    // Game continues
    return { winner: null, winnerPlayerIds: [] };
}
