const { parseId } = require('./utils.js');

function ghostContributedToKill(votes, eliminatedPlayerId, ghostPlayerId, currentRound) {
    if (!ghostPlayerId) return false;
    return votes.some(v =>
        parseId(v.voterId) === parseId(ghostPlayerId) &&
        parseId(v.targetId) === parseId(eliminatedPlayerId) &&
        v.round === currentRound
    );
}

module.exports = { ghostContributedToKill };
