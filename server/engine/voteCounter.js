const { parseId } = require('./utils.js');

function tallyVotes(votes, currentRound, options = {}) {
    const { falafelTarget, falafelEffect, boomerangPlayerId, boomerangPowerUsed } = options;
    const roundVotes = votes.filter(v => v.round === currentRound);
    let tally = {};

    for (const vote of roundVotes) {
        if (falafelEffect === 'FOOD_POISON' && falafelTarget && parseId(vote.voterId) === parseId(falafelTarget)) continue;
        tally[vote.targetId] = (tally[vote.targetId] || 0) + 1;
        if (falafelEffect === 'DOUBLE_VOTE' && falafelTarget && parseId(vote.voterId) === parseId(falafelTarget)) {
            tally[vote.targetId] = (tally[vote.targetId] || 0) + 1;
        }
    }

    if (falafelEffect === 'THE_TARGET' && falafelTarget && tally[falafelTarget]) {
        tally[falafelTarget] = tally[falafelTarget] * 2;
    }

    if (Object.keys(tally).length === 0) {
        return { result: 'TIE', eliminated: null, tied: [], tally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: false };
    }

    const maxVotes = Math.max(...Object.values(tally));
    const leaders = Object.keys(tally).filter(id => tally[id] === maxVotes).map(parseId);

    if (leaders.length > 1) {
        return { result: 'TIE', eliminated: null, tied: leaders, tally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: false };
    }

    const eliminatedId = leaders[0];

    if (falafelEffect === 'SHIELD' && falafelTarget && eliminatedId === parseId(falafelTarget)) {
        const sortedEntries = Object.entries(tally).filter(([id]) => parseId(id) !== parseId(falafelTarget)).sort((a, b) => b[1] - a[1]);
        if (sortedEntries.length > 0) {
            const secondHighest = sortedEntries[0];
            const secondId = parseId(secondHighest[0]);
            const secondTied = sortedEntries.filter(([, v]) => v === secondHighest[1]);
            if (secondTied.length > 1) {
                return { result: 'TIE', eliminated: null, tied: secondTied.map(([id]) => parseId(id)), tally, falafelProtected: false, falafelShielded: true, shieldedPlayerId: falafelTarget, falafelEffect, boomerangTriggered: false };
            }
            return { result: 'MAJORITY', eliminated: secondId, tied: null, tally, falafelProtected: false, falafelShielded: true, shieldedPlayerId: falafelTarget, falafelEffect, boomerangTriggered: false };
        }
        return { result: 'PROTECTED', eliminated: null, tied: null, tally, falafelProtected: true, falafelShielded: true, shieldedPlayerId: falafelTarget, falafelEffect, boomerangTriggered: false };
    }

    if (boomerangPlayerId && eliminatedId === parseId(boomerangPlayerId) && !boomerangPowerUsed) {
        const redirectedTally = {};
        for (const vote of roundVotes) {
            if (falafelEffect === 'FOOD_POISON' && parseId(vote.voterId) === parseId(falafelTarget)) continue;
            let voteWeight = 1;
            if (falafelEffect === 'DOUBLE_VOTE' && parseId(vote.voterId) === parseId(falafelTarget)) voteWeight = 2;
            if (parseId(vote.targetId) === parseId(boomerangPlayerId)) {
                redirectedTally[vote.voterId] = (redirectedTally[vote.voterId] || 0) + voteWeight;
            } else {
                redirectedTally[vote.targetId] = (redirectedTally[vote.targetId] || 0) + voteWeight;
            }
        }
        if (falafelEffect === 'THE_TARGET' && falafelTarget && redirectedTally[falafelTarget]) {
            redirectedTally[falafelTarget] = redirectedTally[falafelTarget] * 2;
        }
        if (Object.keys(redirectedTally).length === 0) {
            return { result: 'TIE', eliminated: null, tied: [], tally: redirectedTally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: true };
        }
        const redirectedMax = Math.max(...Object.values(redirectedTally));
        const redirectedLeaders = Object.keys(redirectedTally).filter(id => redirectedTally[id] === redirectedMax).map(parseId);
        if (redirectedLeaders.length > 1) {
            return { result: 'TIE', eliminated: null, tied: redirectedLeaders, tally: redirectedTally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: true };
        }
        return { result: 'MAJORITY', eliminated: redirectedLeaders[0], tied: null, tally: redirectedTally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: true, boomerangVotesRedirected: roundVotes.filter(v => parseId(v.targetId) === parseId(boomerangPlayerId)).length };
    }

    return { result: 'MAJORITY', eliminated: eliminatedId, tied: null, tally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: false };
}

module.exports = { tallyVotes };
