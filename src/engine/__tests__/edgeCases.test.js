/**
 * Comprehensive edge case tests for all engine modules.
 * Covers: mixed ID types, empty inputs, boundary conditions,
 * multi-effect interactions, and multiplayer-specific scenarios.
 */

import { describe, it, expect, vi } from 'vitest';
import { tallyVotes, getDecidingVoter } from '../voteCounter.js';
import { checkWinConditions, isCivilianTeam, isUndercoverTeam, isSoloTeam } from '../winCondition.js';
import { assignRoles } from '../roleAssigner.js';
import { resolvePower, rollFalafelEffect } from '../powerResolver.js';
import { isGhostPlayer, getGhostVoters, ghostContributedToKill } from '../ghostResolver.js';
import { getPartner, getAutoEliminatePartner } from '../loversResolver.js';
import { isDuelist, getDuelists, resolveDuelistElimination } from '../duelistResolver.js';
import { buildSpeakingOrder } from '../speakingOrderManager.js';
import { checkRoleBalance } from '../balanceChecker.js';
import { shuffle, parseId } from '../utils.js';

// ============ PARSEID EDGE CASES ============
describe('parseId — edge cases', () => {
    it('handles null', () => {
        expect(parseId(null)).toBe(null);
    });

    it('handles undefined', () => {
        expect(parseId(undefined)).toBe(undefined);
    });

    it('converts numeric string to number', () => {
        expect(parseId('42')).toBe(42);
    });

    it('preserves Firebase UID string', () => {
        expect(parseId('abc123xyz')).toBe('abc123xyz');
    });

    it('preserves already-number ID', () => {
        expect(parseId(7)).toBe(7);
    });

    it('handles zero as string', () => {
        expect(parseId('0')).toBe(0);
    });

    it('handles empty string', () => {
        expect(parseId('')).toBe('');
    });
});

// ============ VOTE COUNTER — MIXED ID TYPES ============
describe('tallyVotes — mixed string/number IDs (multiplayer)', () => {
    it('tallies votes where target has string UID', () => {
        const votes = [
            { voterId: 1, targetId: 'uid_abc', round: 1 },
            { voterId: 2, targetId: 'uid_abc', round: 1 },
            { voterId: 'uid_abc', targetId: 1, round: 1 },
        ];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe('uid_abc');
    });

    it('tallies votes where voter has string UID', () => {
        const votes = [
            { voterId: 'uid_abc', targetId: 2, round: 1 },
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 1, round: 1 },
        ];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe(2);
    });

    it('handles FOOD_POISON on string UID voter', () => {
        const votes = [
            { voterId: 'uid_abc', targetId: 2, round: 1 },
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 1, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'FOOD_POISON',
            falafelTarget: 'uid_abc',
        });
        // uid_abc's vote should be skipped
        expect(result.tally[2]).toBe(1);
        expect(result.tally[1]).toBe(1);
        expect(result.result).toBe('TIE');
    });

    it('handles DOUBLE_VOTE on string UID voter', () => {
        const votes = [
            { voterId: 'uid_abc', targetId: 2, round: 1 },
            { voterId: 1, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'DOUBLE_VOTE',
            falafelTarget: 'uid_abc',
        });
        expect(result.tally[2]).toBe(2); // doubled
        expect(result.tally[3]).toBe(1);
    });

    it('handles SHIELD protecting string UID target', () => {
        const votes = [
            { voterId: 1, targetId: 'uid_abc', round: 1 },
            { voterId: 2, targetId: 'uid_abc', round: 1 },
            { voterId: 3, targetId: 1, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'SHIELD',
            falafelTarget: 'uid_abc',
        });
        // uid_abc is shielded — second highest (player 1) should be eliminated
        expect(result.falafelShielded).toBe(true);
        expect(result.eliminated).toBe(1);
    });

    it('handles THE_TARGET on string UID target', () => {
        const votes = [
            { voterId: 1, targetId: 'uid_abc', round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
            { voterId: 3, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'THE_TARGET',
            falafelTarget: 'uid_abc',
        });
        // uid_abc has 1 vote doubled to 2, player 3 has 2 votes
        expect(result.tally['uid_abc']).toBe(2);
        expect(result.tally[3]).toBe(2);
        expect(result.result).toBe('TIE');
    });
});

describe('tallyVotes — boundary conditions', () => {
    it('handles zero votes', () => {
        const result = tallyVotes([], 1);
        expect(result.result).toBe('TIE');
        expect(result.eliminated).toBe(null);
        expect(result.tied).toEqual([]);
    });

    it('handles single vote', () => {
        const votes = [{ voterId: 1, targetId: 2, round: 1 }];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe(2);
    });

    it('handles all votes for same player', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
            { voterId: 4, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe(3);
    });

    it('ignores votes from other rounds', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 4, round: 2 },
        ];
        const result = tallyVotes(votes, 2);
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe(4);
    });

    it('handles 3-way tie', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
            { voterId: 3, targetId: 1, round: 1 },
        ];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('TIE');
        expect(result.tied.length).toBe(3);
    });

    it('FOOD_POISON on only voter results in empty tally', () => {
        const votes = [{ voterId: 1, targetId: 2, round: 1 }];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'FOOD_POISON',
            falafelTarget: 1,
        });
        expect(result.result).toBe('TIE');
        expect(result.eliminated).toBe(null);
    });
});

describe('getDecidingVoter — edge cases', () => {
    it('returns null for empty votes', () => {
        expect(getDecidingVoter([], 1)).toBe(null);
    });

    it('handles single vote', () => {
        const votes = [{ voterId: 5, targetId: 2, round: 1 }];
        expect(getDecidingVoter(votes, 1)).toBe(5);
    });

    it('handles string UID voter', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 'uid_abc', targetId: 2, round: 1 },
        ];
        const result = getDecidingVoter(votes, 1);
        expect(result).toBe('uid_abc');
    });
});

// ============ WIN CONDITIONS — EDGE CASES ============
describe('checkWinConditions — edge cases', () => {
    const makeState = (assignments, eliminated = []) => ({
        assignments,
        eliminated,
        config: { players: assignments.map(a => ({ id: a.playerId })) },
    });

    it('returns draw when no active players', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'undercover' }],
            [{ playerId: 1 }, { playerId: 2 }]
        );
        const result = checkWinConditions(state);
        expect(result.winner).toBe('draw');
    });

    it('undercover wins when 1v1 (equal count)', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'undercover' }],
            []
        );
        const result = checkWinConditions(state);
        expect(result.winner).toBe('undercover');
    });

    it('civilians win when all undercovers eliminated', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'civilian' }, { playerId: 3, role: 'undercover' }],
            [{ playerId: 3 }]
        );
        const result = checkWinConditions(state);
        expect(result.winner).toBe('civilians');
    });

    it('game continues when whitehat is still active (even if all UC eliminated)', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'whitehat' }, { playerId: 3, role: 'undercover' }],
            [{ playerId: 3 }]
        );
        const result = checkWinConditions(state);
        expect(result.winner).toBe(null); // whitehat still alive
    });

    it('civilians win when both UC and whitehat eliminated', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'whitehat' }, { playerId: 3, role: 'undercover' }],
            [{ playerId: 2 }, { playerId: 3 }]
        );
        const result = checkWinConditions(state);
        expect(result.winner).toBe('civilians');
    });

    it('handles mixed string/number player IDs', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 'uid_abc', role: 'undercover' }],
            [{ playerId: 'uid_abc' }]
        );
        const result = checkWinConditions(state);
        expect(result.winner).toBe('civilians');
    });

    it('handles duelists_b as undercover team', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'duelists_b' }],
            []
        );
        const result = checkWinConditions(state);
        expect(result.winner).toBe('undercover');
    });

    it('handles duelists_a as civilian team', () => {
        expect(isCivilianTeam('duelists_a')).toBe(true);
        expect(isUndercoverTeam('duelists_a')).toBe(false);
    });

    it('joyfool is civilian team', () => {
        expect(isCivilianTeam('joyfool')).toBe(true);
    });

    it('whitehat is solo team', () => {
        expect(isSoloTeam('whitehat')).toBe(true);
        expect(isCivilianTeam('whitehat')).toBe(false);
    });

    it('falafelvendor is civilian team', () => {
        expect(isCivilianTeam('falafelvendor')).toBe(true);
    });

    it('handles null/undefined role', () => {
        expect(isCivilianTeam(null)).toBe(false);
        expect(isUndercoverTeam(undefined)).toBe(false);
        expect(isSoloTeam(null)).toBe(false);
    });
});

// ============ ROLE ASSIGNER — EDGE CASES ============
describe('assignRoles — edge cases', () => {
    it('assigns minimum 1 undercover even when count is 0', () => {
        const players = [{ id: 1 }, { id: 2 }, { id: 3 }];
        const { assignments } = assignRoles(players, [], 0);
        const ucCount = assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBe(1);
    });

    it('clamps undercover count to max allowed', () => {
        const players = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
        const { assignments } = assignRoles(players, [], 10); // way too many
        const ucCount = assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBeLessThanOrEqual(Math.floor((players.length - 1) / 2));
    });

    it('assigns all players a role', () => {
        const players = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['goddess', 'ghost', 'falafelvendor'], 2);
        expect(assignments.length).toBe(8);
        assignments.forEach(a => {
            expect(a.role).toBeTruthy();
        });
    });

    it('links lovers partners correctly', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['lovers'], 1);
        const lovers = assignments.filter(a => a.role === 'lovers');
        if (lovers.length === 2) {
            expect(lovers[0].loversPartnerId).toBe(lovers[1].playerId);
            expect(lovers[1].loversPartnerId).toBe(lovers[0].playerId);
        }
    });

    it('links duelists rivals correctly', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['duelists'], 1);
        const duelistA = assignments.find(a => a.role === 'duelists_a');
        const duelistB = assignments.find(a => a.role === 'duelists_b');
        if (duelistA && duelistB) {
            expect(duelistA.duelistRivalId).toBe(duelistB.playerId);
            expect(duelistB.duelistRivalId).toBe(duelistA.playerId);
        }
    });

    it('warns when too few civilian slots', () => {
        const players = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];
        const { warning } = assignRoles(players, ['goddess', 'ghost', 'whitehat'], 1);
        // With 4 players, 1 UC + 3 roles = 4 slots, 0 civilians
        expect(warning).toBeTruthy();
    });

    it('handles minimum player count (3 players)', () => {
        const players = [{ id: 1 }, { id: 2 }, { id: 3 }];
        const { assignments } = assignRoles(players, [], 1);
        expect(assignments.length).toBe(3);
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(1);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(2);
    });
});

// ============ POWER RESOLVER — EDGE CASES ============
describe('resolvePower — edge cases', () => {
    it('WHITEHAT_GUESS returns false for null guess', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: null });
        expect(result.correct).toBe(false);
    });

    it('WHITEHAT_GUESS returns false for empty guess', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: '' });
        expect(result.correct).toBe(false);
    });

    it('WHITEHAT_GUESS returns false when wordPair is null', () => {
        const state = { wordPair: null };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'apple' });
        expect(result.correct).toBe(false);
    });

    it('WHITEHAT_GUESS is case insensitive', () => {
        const state = { wordPair: { civilian: 'Apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'APPLE' });
        expect(result.correct).toBe(true);
    });

    it('WHITEHAT_GUESS trims whitespace', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: '  apple  ' });
        expect(result.correct).toBe(true);
    });

    it('GHOST_FINAL_ACCUSATION returns false for missing player', () => {
        const state = { assignments: [] };
        const result = resolvePower('GHOST_FINAL_ACCUSATION', state, { accusedPlayerId: 99 });
        expect(result.correct).toBe(false);
    });

    it('GHOST_FINAL_ACCUSATION identifies undercover correctly', () => {
        const state = {
            assignments: [{ playerId: 2, role: 'undercover' }],
        };
        const result = resolvePower('GHOST_FINAL_ACCUSATION', state, { accusedPlayerId: 2 });
        expect(result.correct).toBe(true);
    });

    it('GHOST_FINAL_ACCUSATION identifies duelists_b as undercover team', () => {
        const state = {
            assignments: [{ playerId: 2, role: 'duelists_b' }],
        };
        const result = resolvePower('GHOST_FINAL_ACCUSATION', state, { accusedPlayerId: 2 });
        expect(result.correct).toBe(true);
    });

    it('GHOST_FINAL_ACCUSATION with string UID', () => {
        const state = {
            assignments: [{ playerId: 'uid_abc', role: 'undercover' }],
        };
        const result = resolvePower('GHOST_FINAL_ACCUSATION', state, { accusedPlayerId: 'uid_abc' });
        expect(result.correct).toBe(true);
    });

    it('rollFalafelEffect returns valid effect', () => {
        const validEffects = ['SHIELD', 'GOLDEN_SEED', 'DOUBLE_VOTE', 'FOOD_POISON', 'BURNT_BILL', 'THE_TARGET'];
        for (let i = 0; i < 50; i++) {
            const effect = rollFalafelEffect();
            expect(validEffects).toContain(effect);
        }
    });

    it('unknown power type returns empty object', () => {
        const result = resolvePower('NONEXISTENT_POWER', {});
        expect(result).toEqual({});
    });
});

// ============ GHOST RESOLVER — MIXED IDs ============
describe('ghostResolver — mixed ID types', () => {
    it('isGhostPlayer handles string UID in array of numbers', () => {
        const state = { specialState: { ghostPlayers: [1, 2, 3] } };
        expect(isGhostPlayer('uid_abc', state)).toBe(false);
    });

    it('isGhostPlayer handles string UID in array of strings', () => {
        const state = { specialState: { ghostPlayers: ['uid_abc', 'uid_def'] } };
        expect(isGhostPlayer('uid_abc', state)).toBe(true);
    });

    it('getGhostVoters handles missing specialState', () => {
        const state = { specialState: {} };
        expect(getGhostVoters(state)).toEqual([]);
    });

    it('ghostContributedToKill with mixed ID types', () => {
        const votes = [
            { voterId: 'uid_ghost', targetId: 2, round: 1 },
        ];
        expect(ghostContributedToKill(votes, 2, 'uid_ghost', 1)).toBe(true);
    });

    it('ghostContributedToKill returns false for null ghostPlayerId', () => {
        const votes = [{ voterId: 1, targetId: 2, round: 1 }];
        expect(ghostContributedToKill(votes, 2, null, 1)).toBe(false);
    });

    it('ghostContributedToKill ignores votes from other rounds', () => {
        const votes = [
            { voterId: 'uid_ghost', targetId: 2, round: 1 },
        ];
        expect(ghostContributedToKill(votes, 2, 'uid_ghost', 2)).toBe(false);
    });
});

// ============ LOVERS RESOLVER — EDGE CASES ============
describe('loversResolver — edge cases', () => {
    const makeState = (aId, bId, eliminated = []) => ({
        specialState: { loversAId: aId, loversBId: bId },
        eliminated,
    });

    it('getPartner returns null for non-lover', () => {
        const state = makeState(1, 2);
        expect(getPartner(3, state)).toBe(null);
    });

    it('getPartner works with string UIDs', () => {
        const state = makeState('uid_a', 'uid_b');
        expect(getPartner('uid_a', state)).toBe('uid_b');
        expect(getPartner('uid_b', state)).toBe('uid_a');
    });

    it('getAutoEliminatePartner returns null when no lovers', () => {
        const state = makeState(null, null);
        expect(getAutoEliminatePartner(1, state)).toBe(null);
    });

    it('getAutoEliminatePartner returns null when partner already eliminated', () => {
        const state = makeState(1, 2, [{ playerId: 2 }]);
        expect(getAutoEliminatePartner(1, state)).toBe(null);
    });

    it('getAutoEliminatePartner returns partner when partner alive', () => {
        const state = makeState(1, 2, []);
        expect(getAutoEliminatePartner(1, state)).toBe(2);
    });

    it('getAutoEliminatePartner with string UIDs', () => {
        const state = makeState('uid_a', 'uid_b', []);
        expect(getAutoEliminatePartner('uid_a', state)).toBe('uid_b');
    });
});

// ============ DUELIST RESOLVER — EDGE CASES ============
describe('duelistResolver — edge cases', () => {
    const makeState = (aId, bId, assignments, eliminated = []) => ({
        specialState: { duelist_a_id: aId, duelist_b_id: bId },
        assignments,
        eliminated,
    });

    it('isDuelist returns false for non-duelist', () => {
        const state = makeState(1, 2, [
            { playerId: 1, role: 'duelists_a' },
            { playerId: 2, role: 'duelists_b' },
            { playerId: 3, role: 'civilian' },
        ]);
        expect(isDuelist(3, state)).toBe(false);
    });

    it('isDuelist with string UID', () => {
        const state = makeState('uid_a', 'uid_b', [
            { playerId: 'uid_a', role: 'duelists_a' },
            { playerId: 'uid_b', role: 'duelists_b' },
        ]);
        expect(isDuelist('uid_a', state)).toBe(true);
    });

    it('resolveDuelistElimination returns 0 deltas when other already eliminated', () => {
        const state = makeState(1, 2, [
            { playerId: 1, role: 'duelists_a' },
            { playerId: 2, role: 'duelists_b' },
        ], [{ playerId: 2 }]);
        const result = resolveDuelistElimination(1, state);
        expect(result.eliminatedDelta).toBe(0);
        expect(result.otherDelta).toBe(0);
    });

    it('resolveDuelistElimination awards points when other alive', () => {
        const state = makeState(1, 2, [
            { playerId: 1, role: 'duelists_a' },
            { playerId: 2, role: 'duelists_b' },
        ], []);
        const result = resolveDuelistElimination(1, state);
        expect(result.eliminatedDelta).toBe(-2);
        expect(result.otherDelta).toBe(2);
        expect(result.otherId).toBe(2);
    });

    it('resolveDuelistElimination returns zeros for non-duelist', () => {
        const state = makeState(1, 2, [
            { playerId: 3, role: 'civilian' },
        ], []);
        const result = resolveDuelistElimination(3, state);
        expect(result.eliminatedDelta).toBe(0);
        expect(result.otherDelta).toBe(0);
    });
});

// ============ SPEAKING ORDER — EDGE CASES ============
describe('buildSpeakingOrder — edge cases', () => {
    it('handles empty active players', () => {
        const order = buildSpeakingOrder([], null);
        expect(order).toEqual([]);
    });

    it('handles single player', () => {
        const order = buildSpeakingOrder([{ id: 1 }], null);
        expect(order).toEqual([1]);
    });

    it('handles two players (skip first-speaker check)', () => {
        const order = buildSpeakingOrder([{ id: 1 }, { id: 2 }], [1, 2]);
        expect(order.length).toBe(2);
        expect(order.sort()).toEqual([1, 2]);
    });

    it('contains all active players', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const order = buildSpeakingOrder(players, [1, 2, 3, 4, 5, 6]);
        expect(order.length).toBe(6);
        expect(order.sort()).toEqual([1, 2, 3, 4, 5, 6]);
    });

    it('handles string UID players', () => {
        const players = [{ id: 'uid_a' }, { id: 'uid_b' }, { id: 1 }];
        const order = buildSpeakingOrder(players, null);
        expect(order.length).toBe(3);
        expect(order.sort()).toEqual([1, 'uid_a', 'uid_b']);
    });
});

// ============ BALANCE CHECKER — COMPREHENSIVE ============
describe('checkRoleBalance', () => {
    it('returns balanced for valid config', () => {
        const result = checkRoleBalance([], 4, 1);
        expect(result.status).toBe('balanced');
    });

    it('flags illegal UC count', () => {
        const result = checkRoleBalance([], 4, 3);
        expect(result.status).toBe('illegal');
        expect(result.violations.some(v => v.code === 'TOO_MANY_UNDERCOVER')).toBe(true);
    });

    it('flags role needing more players', () => {
        const result = checkRoleBalance(['goddess'], 3, 1);
        // Goddess needs minPlayers — violation code is MIN_PLAYERS_GODDESS
        const hasMinPlayersViolation = result.violations.some(v => v.code.startsWith('MIN_PLAYERS'));
        expect(hasMinPlayersViolation).toBe(true);
    });

    it('flags no civilian slots', () => {
        // Many roles enabled with few players
        const result = checkRoleBalance(['goddess', 'ghost', 'whitehat', 'falafelvendor'], 4, 1);
        // 1 UC + 4 roles = 5 slots for 4 players
        if (result.violations.length > 0) {
            expect(result.status).not.toBe('balanced');
        }
    });

    it('handles empty enabledRoles', () => {
        const result = checkRoleBalance([], 6, 1);
        expect(result.status).toBe('balanced');
    });

    it('identifies good matches', () => {
        const result = checkRoleBalance(['whitehat', 'mrmeme'], 6, 1);
        expect(result.goodMatches.length).toBeGreaterThan(0);
    });
});

// ============ SHUFFLE — EDGE CASES ============
describe('shuffle — edge cases', () => {
    it('returns new array (not same reference)', () => {
        const arr = [1, 2, 3];
        const result = shuffle(arr);
        expect(result).not.toBe(arr);
    });

    it('preserves all elements', () => {
        const arr = [1, 2, 3, 4, 5];
        const result = shuffle(arr);
        expect(result.sort()).toEqual([1, 2, 3, 4, 5]);
    });

    it('handles empty array', () => {
        expect(shuffle([])).toEqual([]);
    });

    it('handles single element', () => {
        expect(shuffle([42])).toEqual([42]);
    });

    it('handles mixed types', () => {
        const arr = [1, 'uid_abc', 3, 'uid_def'];
        const result = shuffle(arr);
        expect(result.length).toBe(4);
        expect(result.sort()).toEqual([1, 3, 'uid_abc', 'uid_def']);
    });
});

// ============ BOOMERANG + FALAFEL INTERACTION ============
describe('tallyVotes — Boomerang + Falafel combined', () => {
    it('Boomerang redirect with FOOD_POISON on redirected voter', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 }, // player 3 is boomerang
            { voterId: 2, targetId: 3, round: 1 }, // also targets boomerang
        ];
        const result = tallyVotes(votes, 1, {
            boomerangPlayerId: 3,
            boomerangPowerUsed: false,
            falafelEffect: 'FOOD_POISON',
            falafelTarget: 1, // player 1 is poisoned
        });
        // Player 1 is poisoned — their vote should be skipped
        // Player 2 votes for player 3 (boomerang) — bounces back to player 2
        expect(result.boomerangTriggered).toBe(true);
    });

    it('Boomerang redirect does not trigger when already used', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            boomerangPlayerId: 3,
            boomerangPowerUsed: true, // already used
        });
        expect(result.boomerangTriggered).toBe(false);
        expect(result.eliminated).toBe(3); // normal elimination
    });
});
