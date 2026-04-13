/**
 * @module voteCounter
 * Vote tallying engine for Undercover game.
 * Rewritten: Ghost votes are now regular votes (isGhostVote flag for display only).
 * Supports 6 Falafel effects: SHIELD, GOLDEN_SEED, DOUBLE_VOTE, FOOD_POISON, BURNT_BILL, THE_TARGET.
 * Supports Boomerang vote redirection.
 */

import { parseId } from './utils.js';

/**
 * Tallies votes for the current round.
 * @param {Array} votes - All votes in the game
 * @param {number} currentRound
 * @param {Object} options - { falafelTarget, falafelEffect, boomerangPlayerId, boomerangPowerUsed }
 * @returns {{tally: Object, result: string, eliminated: number|null, tied: number[], falafelProtected: boolean, falafelShielded: boolean, shieldedPlayerId: number|null, falafelEffect: string|null, boomerangTriggered: boolean}}
 */
export function tallyVotes(votes, currentRound, options = {}) {
    const { falafelTarget, falafelEffect, boomerangPlayerId, boomerangPowerUsed } = options;

    // Get all votes for the current round (including ghost open votes)
    const roundVotes = votes.filter(v => v.round === currentRound);

    // Build tally with falafel effects applied
    let tally = {};

    for (const vote of roundVotes) {
        // FOOD_POISON: skip this voter entirely
        if (falafelEffect === 'FOOD_POISON' && parseId(vote.voterId) === parseId(falafelTarget)) {
            continue;
        }

        tally[vote.targetId] = (tally[vote.targetId] || 0) + 1;

        // DOUBLE_VOTE: if this voter is the falafel target, count their vote twice
        if (falafelEffect === 'DOUBLE_VOTE' && parseId(vote.voterId) === parseId(falafelTarget)) {
            tally[vote.targetId] = (tally[vote.targetId] || 0) + 1;
        }
    }

    // THE_TARGET: double all votes against falafelTarget
    if (falafelEffect === 'THE_TARGET' && falafelTarget && tally[falafelTarget]) {
        tally[falafelTarget] = tally[falafelTarget] * 2;
    }

    // Handle empty tally
    if (Object.keys(tally).length === 0) {
        return { result: 'TIE', eliminated: null, tied: [], tally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: false };
    }

    const maxVotes = Math.max(...Object.values(tally));
    const leaders = Object.keys(tally)
        .filter(id => tally[id] === maxVotes)
        .map(parseId);

    if (leaders.length > 1) {
        return { result: 'TIE', eliminated: null, tied: leaders, tally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: false };
    }

    const eliminatedId = leaders[0];

    // SHIELD: if the eliminated player is the shielded target, eliminate 2nd-highest instead
    if (falafelEffect === 'SHIELD' && falafelTarget && eliminatedId === parseId(falafelTarget)) {
        const sortedEntries = Object.entries(tally)
            .filter(([id]) => parseId(id) !== parseId(falafelTarget))
            .sort((a, b) => b[1] - a[1]);

        if (sortedEntries.length > 0) {
            const secondHighest = sortedEntries[0];
            const secondId = parseId(secondHighest[0]);
            // Check if there's a tie for second place
            const secondTied = sortedEntries.filter(([, v]) => v === secondHighest[1]);
            if (secondTied.length > 1) {
                return { result: 'TIE', eliminated: null, tied: secondTied.map(([id]) => parseId(id)), tally, falafelProtected: false, falafelShielded: true, shieldedPlayerId: falafelTarget, falafelEffect, boomerangTriggered: false };
            }
            return { result: 'MAJORITY', eliminated: secondId, tied: null, tally, falafelProtected: false, falafelShielded: true, shieldedPlayerId: falafelTarget, falafelEffect, boomerangTriggered: false };
        }
        // No second target — full protection
        return { result: 'PROTECTED', eliminated: null, tied: null, tally, falafelProtected: true, falafelShielded: true, shieldedPlayerId: falafelTarget, falafelEffect, boomerangTriggered: false };
    }

    // Check Boomerang: if the eliminated player is the Boomerang and power hasn't been used
    if (boomerangPlayerId && eliminatedId === parseId(boomerangPlayerId) && !boomerangPowerUsed) {
        // Redirect all votes that targeted the Boomerang back to the voters
        const redirectedTally = {};
        for (const vote of roundVotes) {
            // Skip FOOD_POISON voter in redirect too
            if (falafelEffect === 'FOOD_POISON' && parseId(vote.voterId) === parseId(falafelTarget)) {
                continue;
            }

            let voteWeight = 1;
            if (falafelEffect === 'DOUBLE_VOTE' && parseId(vote.voterId) === parseId(falafelTarget)) {
                voteWeight = 2;
            }

            if (parseId(vote.targetId) === parseId(boomerangPlayerId)) {
                // This vote bounces back to the voter
                redirectedTally[vote.voterId] = (redirectedTally[vote.voterId] || 0) + voteWeight;
            } else {
                redirectedTally[vote.targetId] = (redirectedTally[vote.targetId] || 0) + voteWeight;
            }
        }

        // THE_TARGET: double all votes against falafelTarget in redirected tally
        if (falafelEffect === 'THE_TARGET' && falafelTarget && redirectedTally[falafelTarget]) {
            redirectedTally[falafelTarget] = redirectedTally[falafelTarget] * 2;
        }

        if (Object.keys(redirectedTally).length === 0) {
            return { result: 'TIE', eliminated: null, tied: [], tally: redirectedTally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: true };
        }

        const redirectedMax = Math.max(...Object.values(redirectedTally));
        const redirectedLeaders = Object.keys(redirectedTally)
            .filter(id => redirectedTally[id] === redirectedMax)
            .map(parseId);

        if (redirectedLeaders.length > 1) {
            return { result: 'TIE', eliminated: null, tied: redirectedLeaders, tally: redirectedTally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: true };
        }

        return {
            result: 'MAJORITY',
            eliminated: redirectedLeaders[0],
            tied: null,
            tally: redirectedTally,
            falafelProtected: false,
            falafelShielded: false,
            shieldedPlayerId: null,
            falafelEffect: falafelEffect || null,
            boomerangTriggered: true,
            boomerangVotesRedirected: roundVotes.filter(v => parseId(v.targetId) === parseId(boomerangPlayerId)).length,
        };
    }

    return { result: 'MAJORITY', eliminated: eliminatedId, tied: null, tally, falafelProtected: false, falafelShielded: false, shieldedPlayerId: null, falafelEffect: falafelEffect || null, boomerangTriggered: false };
}

/**
 * Finds the voter whose vote created or completed the majority.
 * @param {Array} votes
 * @param {number} currentRound
 * @returns {number|null}
 */
export function getDecidingVoter(votes, currentRound) {
    const roundVotes = votes
        .filter(v => v.round === currentRound)
        .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    if (roundVotes.length === 0) return null;

    const runningTally = {};
    const totalVoters = roundVotes.length;
    const majorityThreshold = Math.floor(totalVoters / 2) + 1;

    for (const vote of roundVotes) {
        runningTally[vote.targetId] = (runningTally[vote.targetId] || 0) + 1;
        if (runningTally[vote.targetId] >= majorityThreshold) {
            return vote.voterId;
        }
    }

    // If no strong majority, return last voter for leading candidate
    const tally = {};
    for (const vote of roundVotes) {
        tally[vote.targetId] = (tally[vote.targetId] || 0) + 1;
    }
    if (Object.keys(tally).length === 0) return null;
    const maxVotes = Math.max(...Object.values(tally));
    const leaderId = parseId(Object.keys(tally).find(id => tally[id] === maxVotes));
    const leaderVotes = roundVotes.filter(v => v.targetId === leaderId);
    return leaderVotes[leaderVotes.length - 1]?.voterId || null;
}
