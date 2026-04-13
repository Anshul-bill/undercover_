const { isUndercoverTeam } = require('./winCondition.js');

function resolvePower(powerType, state, payload = {}) {
    switch (powerType) {
        case 'WHITEHAT_GUESS':
            if (!state.wordPair?.civilian || !payload.guess) return { correct: false };
            return { correct: payload.guess.trim().toLowerCase() === state.wordPair.civilian.trim().toLowerCase() };
        case 'GHOST_FINAL_ACCUSATION':
            return {
                correct: payload.accusedPlayerId != null &&
                    isUndercoverTeam(state.assignments.find(a => a.playerId === payload.accusedPlayerId)?.role),
            };
        default:
            return {};
    }
}

function rollFalafelEffect() {
    const isProtect = Math.random() < 0.5;
    const protective = ['SHIELD', 'GOLDEN_SEED', 'DOUBLE_VOTE'];
    const sabotage = ['FOOD_POISON', 'BURNT_BILL', 'THE_TARGET'];
    const pool = isProtect ? protective : sabotage;
    return pool[Math.floor(Math.random() * pool.length)];
}

module.exports = { resolvePower, rollFalafelEffect };
