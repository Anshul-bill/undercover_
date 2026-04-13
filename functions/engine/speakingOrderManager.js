const { shuffle } = require('./utils.js');

function buildSpeakingOrder(activePlayers, previousOrder) {
    const ids = activePlayers.map(p => p.id);
    if (!previousOrder || previousOrder.length === 0 || ids.length <= 2) {
        return shuffle(ids);
    }
    const prevFirst = previousOrder[0];
    for (let attempt = 0; attempt < 10; attempt++) {
        const order = shuffle([...ids]);
        if (order[0] !== prevFirst) return order;
    }
    return shuffle(ids);
}

module.exports = { buildSpeakingOrder };
