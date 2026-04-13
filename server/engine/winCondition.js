function isCivilianTeam(role) {
    return ['civilian', 'joyfool', 'boomerang', 'goddess', 'ghost',
        'lovers', 'mrmeme', 'revenger', 'falafelvendor', 'duelists_a'].includes(role);
}

function isUndercoverTeam(role) {
    return ['undercover', 'duelists_b'].includes(role);
}

function isSoloTeam(role) {
    return role === 'whitehat';
}

function checkWinConditions(state) {
    const eliminatedIds = new Set(state.eliminated.map(e => e.playerId));
    const activePlayers = state.assignments.filter(a => !eliminatedIds.has(a.playerId));

    if (activePlayers.length === 0) {
        return { winner: 'draw', winnerPlayerIds: [] };
    }

    const activeUndercoverCount = activePlayers.filter(p => isUndercoverTeam(p.role)).length;
    const activeWhiteHatCount = activePlayers.filter(p => p.role === 'whitehat').length;
    const nonUndercoverCount = activePlayers.length - activeUndercoverCount;

    if (activeUndercoverCount >= 1 && activeUndercoverCount >= nonUndercoverCount) {
        return { winner: 'undercover', winnerPlayerIds: activePlayers.filter(p => isUndercoverTeam(p.role)).map(p => p.playerId) };
    }

    if (activeUndercoverCount === 0 && activeWhiteHatCount === 0) {
        return { winner: 'civilians', winnerPlayerIds: activePlayers.map(p => p.playerId) };
    }

    return { winner: null, winnerPlayerIds: [] };
}

module.exports = { isCivilianTeam, isUndercoverTeam, isSoloTeam, checkWinConditions };
