/**
 * Exhaustive edge case tests — covers every untested branch, null/undefined
 * guards, combined effect interactions, blind mode, balance checker deep
 * cases, and boundary conditions across all engine modules.
 */

import { describe, it, expect } from 'vitest';
import { tallyVotes, getDecidingVoter } from '../voteCounter.js';
import { checkWinConditions, isCivilianTeam, isUndercoverTeam, isSoloTeam } from '../winCondition.js';
import { assignRoles } from '../roleAssigner.js';
import { resolvePower, rollFalafelEffect } from '../powerResolver.js';
import { isGhostPlayer, getGhostVoters, ghostContributedToKill } from '../ghostResolver.js';
import { getPartner, getAutoEliminatePartner } from '../loversResolver.js';
import { isDuelist, getDuelists, resolveDuelistElimination } from '../duelistResolver.js';
import { buildSpeakingOrder } from '../speakingOrderManager.js';
import { checkRoleBalance } from '../balanceChecker.js';
import { getBlindDisplayInfo } from '../blindMode.js';
import { shuffle, parseId } from '../utils.js';

// ============================================================
// BLIND MODE (no existing tests)
// ============================================================
describe('blindMode — getBlindDisplayInfo', () => {
    it('masks undercover as civilian when blind mode enabled', () => {
        const result = getBlindDisplayInfo({ role: 'undercover' }, true);
        expect(result.isBlindMasked).toBe(true);
        expect(result.displayRole.id).toBe('civilian');
    });

    it('does NOT mask undercover when blind mode disabled', () => {
        const result = getBlindDisplayInfo({ role: 'undercover' }, false);
        expect(result.isBlindMasked).toBe(false);
        expect(result.displayRole.id).toBe('undercover');
    });

    it('does NOT mask civilian (no change needed)', () => {
        const result = getBlindDisplayInfo({ role: 'civilian' }, true);
        expect(result.isBlindMasked).toBe(false);
        expect(result.displayRole.id).toBe('civilian');
    });

    it('does NOT mask duelists_b (has rival-reveal screen)', () => {
        const result = getBlindDisplayInfo({ role: 'duelists_b' }, true);
        expect(result.isBlindMasked).toBe(false);
        expect(result.displayRole.id).toBe('duelists_b');
    });

    it('does NOT mask whitehat', () => {
        const result = getBlindDisplayInfo({ role: 'whitehat' }, true);
        expect(result.isBlindMasked).toBe(false);
        expect(result.displayRole.id).toBe('whitehat');
    });

    it('does NOT mask goddess', () => {
        const result = getBlindDisplayInfo({ role: 'goddess' }, true);
        expect(result.isBlindMasked).toBe(false);
    });

    it('handles blindMode = false for all roles', () => {
        const roles = ['civilian', 'undercover', 'whitehat', 'goddess', 'ghost', 'falafelvendor'];
        roles.forEach(role => {
            const result = getBlindDisplayInfo({ role }, false);
            expect(result.isBlindMasked).toBe(false);
        });
    });
});

// ============================================================
// VOTE COUNTER — combined effect interactions
// ============================================================
describe('tallyVotes — GOLDEN_SEED and BURNT_BILL during voting', () => {
    it('GOLDEN_SEED does not affect vote tallying (points only)', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 2, round: 1 },
        ];
        const result = tallyVotes(votes, 1, { falafelEffect: 'GOLDEN_SEED', falafelTarget: 1 });
        expect(result.tally[2]).toBe(2);
        expect(result.eliminated).toBe(2);
    });

    it('BURNT_BILL does not affect vote tallying (points only)', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 2, round: 1 },
        ];
        const result = tallyVotes(votes, 1, { falafelEffect: 'BURNT_BILL', falafelTarget: 1 });
        expect(result.tally[2]).toBe(2);
        expect(result.eliminated).toBe(2);
    });
});

describe('tallyVotes — Boomerang + Falafel combined', () => {
    it('SHIELD + Boomerang: boomerang triggers first, shield irrelevant', () => {
        // Players: 1, 2, 3. Player 3 is boomerang. Player 2 is shielded.
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            boomerangPlayerId: 3,
            boomerangPowerUsed: false,
            falafelEffect: 'SHIELD',
            falafelTarget: 2,
        });
        expect(result.boomerangTriggered).toBe(true);
        // Votes redirect: player 1's vote → player 1, player 2's vote → player 2
        // Tie between 1 and 2
        expect(result.result).toBe('TIE');
    });

    it('THE_TARGET + Boomerang: THE_TARGET doubles in redirected tally', () => {
        // Players: 1, 2, 3, 4. Player 4 is boomerang. Player 1 is THE_TARGET.
        const votes = [
            { voterId: 1, targetId: 4, round: 1 },
            { voterId: 2, targetId: 4, round: 1 },
            { voterId: 3, targetId: 2, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            boomerangPlayerId: 4,
            boomerangPowerUsed: false,
            falafelEffect: 'THE_TARGET',
            falafelTarget: 1,
        });
        expect(result.boomerangTriggered).toBe(true);
        // Redirect: voter 1 → 1 (1 vote), voter 2 → 2 (1 vote), voter 3 → 2 (non-boomerang, normal)
        // THE_TARGET doubles votes against player 1: 1 * 2 = 2
        // Player 1: 2 votes, Player 2: 2 votes → TIE
        expect(result.result).toBe('TIE');
    });

    it('DOUBLE_VOTE + Boomerang: double vote counts in redirect', () => {
        // Player 1 has DOUBLE_VOTE. Player 3 is boomerang.
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            boomerangPlayerId: 3,
            boomerangPowerUsed: false,
            falafelEffect: 'DOUBLE_VOTE',
            falafelTarget: 1,
        });
        expect(result.boomerangTriggered).toBe(true);
        // Redirect: voter 1 → 1 (weight 2), voter 2 → 2 (weight 1)
        // Player 1: 2, Player 2: 1 → Player 1 eliminated
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe(1);
    });

    it('FOOD_POISON + Boomerang: poisoned voter skipped in redirect', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            boomerangPlayerId: 3,
            boomerangPowerUsed: false,
            falafelEffect: 'FOOD_POISON',
            falafelTarget: 1,
        });
        expect(result.boomerangTriggered).toBe(true);
        // Player 1 is poisoned: skipped. Player 2 → 2 (redirected).
        // Only player 2 gets 1 vote → eliminated
        expect(result.eliminated).toBe(2);
    });

    it('THE_TARGET with no votes against target (no effect)', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 2, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'THE_TARGET',
            falafelTarget: 99, // nobody voted for 99
        });
        expect(result.tally[2]).toBe(2);
        expect(result.eliminated).toBe(2);
    });

    it('SHIELD when shielded player has 0 votes (no effect)', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 2, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'SHIELD',
            falafelTarget: 99,
        });
        expect(result.falafelShielded).toBe(false);
        expect(result.eliminated).toBe(2);
    });

    it('SHIELD when shielded player is sole target and no 2nd place', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 2, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'SHIELD',
            falafelTarget: 2,
        });
        // Shielded, no 2nd place → PROTECTED
        expect(result.result).toBe('PROTECTED');
        expect(result.falafelShielded).toBe(true);
    });
});

describe('tallyVotes — Boomerang empty redirect', () => {
    it('Boomerang redirect with all voters poisoned: tally empty before boomerang check', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            boomerangPlayerId: 2,
            boomerangPowerUsed: false,
            falafelEffect: 'FOOD_POISON',
            falafelTarget: 1,
        });
        // Poisoned voter's vote is skipped → empty tally → TIE returned before boomerang check
        expect(result.boomerangTriggered).toBe(false);
        expect(result.result).toBe('TIE');
        expect(result.eliminated).toBe(null);
    });
});

describe('getDecidingVoter — deep edge cases', () => {
    it('returns correct voter when majority forms exactly at threshold', () => {
        // 4 voters, majority threshold = 3
        const votes = [
            { voterId: 1, targetId: 5, round: 1 },
            { voterId: 2, targetId: 5, round: 1 },
            { voterId: 3, targetId: 5, round: 1 },
            { voterId: 4, targetId: 6, round: 1 },
        ];
        const result = getDecidingVoter(votes, 1);
        expect(result).toBe(3); // 3rd vote for player 5 formed majority
    });

    it('returns last voter for leading candidate when no clear majority', () => {
        // 3 voters, all vote for different targets
        const votes = [
            { voterId: 1, targetId: 4, round: 1 },
            { voterId: 2, targetId: 5, round: 1 },
            { voterId: 3, targetId: 4, round: 1 },
        ];
        const result = getDecidingVoter(votes, 1);
        expect(result).toBe(3); // last vote for player 4 (the leader)
    });

    it('ignores votes from wrong round', () => {
        const votes = [
            { voterId: 1, targetId: 2, round: 1 },
            { voterId: 3, targetId: 2, round: 2 },
        ];
        expect(getDecidingVoter(votes, 2)).toBe(3);
    });
});

// ============================================================
// WIN CONDITIONS — null/undefined guards
// ============================================================
describe('checkWinConditions — defensive checks', () => {
    it('handles empty assignments array', () => {
        const state = { assignments: [], eliminated: [], config: { players: [] } };
        const result = checkWinConditions(state);
        expect(result.winner).toBe('draw'); // 0 active players
    });

    it('handles role = null in assignments', () => {
        const state = {
            assignments: [{ playerId: 1, role: null }],
            eliminated: [],
            config: { players: [{ id: 1 }] },
        };
        const result = checkWinConditions(state);
        // null is not UC, not WH → civilian win (0 UC, 0 WH)
        expect(result.winner).toBe('civilians');
    });

    it('handles role = undefined in assignments', () => {
        const state = {
            assignments: [{ playerId: 1 }],
            eliminated: [],
            config: { players: [{ id: 1 }] },
        };
        const result = checkWinConditions(state);
        expect(result.winner).toBe('civilians');
    });

    it('1 UC left alone → UC wins', () => {
        const state = {
            assignments: [{ playerId: 1, role: 'undercover' }],
            eliminated: [],
            config: { players: [{ id: 1 }] },
        };
        const result = checkWinConditions(state);
        expect(result.winner).toBe('undercover');
    });

    it('team classification edge cases', () => {
        expect(isCivilianTeam(null)).toBe(false);
        expect(isCivilianTeam(undefined)).toBe(false);
        expect(isCivilianTeam('')).toBe(false);
        expect(isUndercoverTeam(null)).toBe(false);
        expect(isUndercoverTeam('')).toBe(false);
        expect(isSoloTeam(null)).toBe(false);
        expect(isSoloTeam('')).toBe(false);
        expect(isSoloTeam('WHITEHAT')).toBe(false); // case sensitive
    });
});

// ============================================================
// ROLE ASSIGNER — boundary & illegal configurations
// ============================================================
describe('assignRoles — boundary cases', () => {
    it('2 players with lovers enabled: too many slots but no crash', () => {
        const players = [{ id: 1 }, { id: 2 }];
        const { assignments } = assignRoles(players, ['lovers'], 1);
        // 1 UC + 2 lovers = 3 slots for 2 players → negative civilians
        expect(assignments.length).toBe(2);
        assignments.forEach(a => expect(a.role).toBeTruthy());
    });

    it('invalid role ID in enabledRoles is silently added', () => {
        const players = Array.from({ length: 5 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['fakeRole'], 1);
        // fakeRole is treated as a single role slot
        expect(assignments.length).toBe(5);
        const fakeCount = assignments.filter(a => a.role === 'fakeRole').length;
        expect(fakeCount).toBe(1);
    });

    it('UC count at exact boundary: floor((n-1)/2)', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        // floor(5/2) = 2
        const { assignments } = assignRoles(players, [], 2);
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(2);
    });

    it('UC count above boundary gets clamped', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, [], 5);
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(2);
    });

    it('lovers + duelists both enabled: partners linked correctly', () => {
        const players = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['lovers', 'duelists'], 1);
        const lovers = assignments.filter(a => a.role === 'lovers');
        const duelA = assignments.find(a => a.role === 'duelists_a');
        const duelB = assignments.find(a => a.role === 'duelists_b');
        if (lovers.length === 2) {
            expect(lovers[0].loversPartnerId).toBe(lovers[1].playerId);
            expect(lovers[1].loversPartnerId).toBe(lovers[0].playerId);
        }
        if (duelA && duelB) {
            expect(duelA.duelistRivalId).toBe(duelB.playerId);
            expect(duelB.duelistRivalId).toBe(duelA.playerId);
        }
    });

    it('whitehatCount = 0 still assigns 1 via else branch', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1, { whitehatCount: 0 });
        // whitehatCount = 0, condition `> 1` is false → else branch adds 1
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(1);
    });

    it('3 players minimum: 1 UC + 2 civilians', () => {
        const players = [{ id: 1 }, { id: 2 }, { id: 3 }];
        const { assignments } = assignRoles(players, [], 1);
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(1);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(2);
    });

    it('no duplicate player IDs in assignments', () => {
        const players = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['goddess', 'ghost', 'falafelvendor'], 2);
        const ids = assignments.map(a => a.playerId);
        expect(new Set(ids).size).toBe(ids.length);
    });
});

// ============================================================
// GHOST RESOLVER — null/undefined guards
// ============================================================
describe('ghostResolver — defensive checks', () => {
    it('isGhostPlayer with missing specialState.ghostPlayers', () => {
        expect(isGhostPlayer(1, { specialState: {} })).toBe(false);
    });

    it('isGhostPlayer with null specialState.ghostPlayers', () => {
        expect(isGhostPlayer(1, { specialState: { ghostPlayers: null } })).toBe(false);
    });

    it('getGhostVoters with null ghostPlayers', () => {
        expect(getGhostVoters({ specialState: { ghostPlayers: null } })).toEqual([]);
    });

    it('ghostContributedToKill with empty votes array', () => {
        expect(ghostContributedToKill([], 2, 1, 1)).toBe(false);
    });

    it('ghostContributedToKill with vote.round undefined', () => {
        const votes = [{ voterId: 1, targetId: 2 }]; // no round field
        expect(ghostContributedToKill(votes, 2, 1, 1)).toBe(false);
    });

    it('isGhostPlayer with playerId = 0 (falsy but valid)', () => {
        expect(isGhostPlayer(0, { specialState: { ghostPlayers: [0, 1] } })).toBe(true);
    });
});

// ============================================================
// LOVERS RESOLVER — defensive checks
// ============================================================
describe('loversResolver — defensive checks', () => {
    it('getPartner when loversAId = loversBId (same player)', () => {
        const state = { specialState: { loversAId: 1, loversBId: 1 } };
        // Returns 1 (self-partner) — degenerate but shouldn't crash
        expect(getPartner(1, state)).toBe(1);
    });

    it('getAutoEliminatePartner with playerId = 0', () => {
        const state = { specialState: { loversAId: 0, loversBId: 1 }, eliminated: [] };
        expect(getAutoEliminatePartner(0, state)).toBe(1);
    });

    it('getAutoEliminatePartner when partner is in eliminated with string ID', () => {
        const state = {
            specialState: { loversAId: 'uid_a', loversBId: 'uid_b' },
            eliminated: [{ playerId: 'uid_b' }],
        };
        expect(getAutoEliminatePartner('uid_a', state)).toBe(null);
    });
});

// ============================================================
// DUELIST RESOLVER — defensive checks
// ============================================================
describe('duelistResolver — defensive checks', () => {
    it('getDuelists returns nulls when no duelists', () => {
        const state = { specialState: {} };
        const result = getDuelists(state);
        expect(result.duelistA).toBe(undefined);
        expect(result.duelistB).toBe(undefined);
    });

    it('resolveDuelistElimination when both duelists eliminated (chain)', () => {
        const state = {
            specialState: { duelist_a_id: 1, duelist_b_id: 2 },
            assignments: [
                { playerId: 1, role: 'duelists_a' },
                { playerId: 2, role: 'duelists_b' },
            ],
            eliminated: [{ playerId: 2 }], // B already out
        };
        const result = resolveDuelistElimination(1, state);
        expect(result.eliminatedDelta).toBe(0);
        expect(result.otherDelta).toBe(0);
    });

    it('isDuelist with playerId = 0 (falsy but valid)', () => {
        const state = {
            specialState: { duelist_a_id: 0, duelist_b_id: 1 },
            assignments: [{ playerId: 0, role: 'duelists_a' }],
        };
        expect(isDuelist(0, state)).toBe(true);
    });
});

// ============================================================
// BALANCE CHECKER — deep edge cases
// ============================================================
describe('checkRoleBalance — deep edge cases', () => {
    it('0 players: any UC is illegal', () => {
        const result = checkRoleBalance([], 0, 1);
        expect(result.status).toBe('illegal');
    });

    it('1 player: any UC is illegal', () => {
        const result = checkRoleBalance([], 1, 1);
        expect(result.status).toBe('illegal');
    });

    it('2 players, 0 UC: balanced', () => {
        const result = checkRoleBalance([], 2, 0);
        expect(result.status).toBe('balanced');
    });

    it('mrmeme is round modifier (no slot consumed)', () => {
        const result = checkRoleBalance(['mrmeme'], 4, 1);
        // mrmeme doesn't consume a slot, so still balanced
        expect(result.violations.some(v => v.code === 'NO_CIVILIAN_SLOTS')).toBe(false);
    });

    it('goddess with high UC is illegal', () => {
        // 6 players: goddessThreshold = ceil(6/3) = 2
        const result = checkRoleBalance(['goddess'], 6, 2);
        expect(result.violations.some(v => v.code === 'GODDESS_HIGH_UC')).toBe(true);
    });

    it('goddess with UC below threshold is OK', () => {
        const result = checkRoleBalance(['goddess'], 6, 1);
        expect(result.violations.some(v => v.code === 'GODDESS_HIGH_UC')).toBe(false);
    });

    it('non-existent role ID does not crash', () => {
        const result = checkRoleBalance(['nonexistent_role'], 6, 1);
        // nonexistent role: ROLES['nonexistent_role'] = undefined
        // minPlayers check skips it, slot count skips it (no role object)
        expect(result).toBeTruthy();
    });

    it('all single roles enabled with few players: no civilian slots', () => {
        const result = checkRoleBalance(
            ['goddess', 'ghost', 'whitehat', 'falafelvendor', 'boomerang'],
            5, 1
        );
        // 1 UC + 5 roles = 6 slots for 5 players → no civilian slots
        expect(result.violations.some(v => v.code === 'NO_CIVILIAN_SLOTS')).toBe(true);
    });

    it('good match: whitehat + mrmeme', () => {
        const result = checkRoleBalance(['whitehat', 'mrmeme'], 6, 1);
        expect(result.goodMatches.some(m => m.code === 'WHITE_MEME')).toBe(true);
    });

    it('good match: undercover + revenger (always present since UC always exist)', () => {
        const result = checkRoleBalance(['revenger'], 6, 1);
        expect(result.goodMatches.some(m => m.code === 'DANGEROUS_ENEMY')).toBe(true);
    });

    it('warning: whitehat + duelists', () => {
        const result = checkRoleBalance(['whitehat', 'duelists'], 8, 1);
        expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('warning: boomerang + revenger', () => {
        const result = checkRoleBalance(['boomerang', 'revenger'], 6, 1);
        expect(result.warnings.length).toBeGreaterThan(0);
    });

    it('warning: ghost + falafelvendor', () => {
        const result = checkRoleBalance(['ghost', 'falafelvendor'], 6, 1);
        expect(result.warnings.length).toBeGreaterThan(0);
    });
});

// ============================================================
// SPEAKING ORDER — deep edge cases
// ============================================================
describe('buildSpeakingOrder — deep edge cases', () => {
    it('with previousOrder containing eliminated player IDs', () => {
        // Previous had [1,2,3,4], now only [1,3,4] active
        const players = [{ id: 1 }, { id: 3 }, { id: 4 }];
        const order = buildSpeakingOrder(players, [1, 2, 3, 4]);
        expect(order.length).toBe(3);
        expect(order).not.toContain(2);
    });

    it('previousOrder has different players than current (complete roster change)', () => {
        const players = [{ id: 5 }, { id: 6 }, { id: 7 }];
        const order = buildSpeakingOrder(players, [1, 2, 3]);
        expect(order.length).toBe(3);
        expect([...order].sort()).toEqual([5, 6, 7]);
    });

    it('all shuffles produce valid output (100 iterations)', () => {
        const players = Array.from({ length: 5 }, (_, i) => ({ id: i + 1 }));
        for (let i = 0; i < 100; i++) {
            const order = buildSpeakingOrder(players, [1, 2, 3, 4, 5]);
            expect(order.length).toBe(5);
            expect([...order].sort()).toEqual([1, 2, 3, 4, 5]);
        }
    });

    it('with mixed string/number IDs in previous order', () => {
        const players = [{ id: 1 }, { id: 'uid_a' }, { id: 3 }];
        const order = buildSpeakingOrder(players, [1, 'uid_a', 3]);
        expect(order.length).toBe(3);
    });
});

// ============================================================
// PARSERID — deep edge cases
// ============================================================
describe('parseId — deep edge cases', () => {
    it('leading zeros: "007" converts to 7', () => {
        expect(parseId('007')).toBe(7);
    });

    it('boolean true returns as-is', () => {
        expect(parseId(true)).toBe(true);
    });

    it('boolean false returns as-is', () => {
        expect(parseId(false)).toBe(false);
    });

    it('negative number string "-1" returns as string (regex rejects)', () => {
        expect(parseId('-1')).toBe('-1');
    });

    it('decimal "3.14" returns as string', () => {
        expect(parseId('3.14')).toBe('3.14');
    });

    it('number 0 returns 0', () => {
        expect(parseId(0)).toBe(0);
    });
});

// ============================================================
// POWER RESOLVER — rollFalafelEffect distribution
// ============================================================
describe('rollFalafelEffect — distribution', () => {
    it('produces all 6 possible effects over 300 rolls', () => {
        const seen = new Set();
        for (let i = 0; i < 300; i++) {
            seen.add(rollFalafelEffect());
        }
        expect(seen.size).toBe(6);
    });

    it('each roll returns a string', () => {
        for (let i = 0; i < 20; i++) {
            expect(typeof rollFalafelEffect()).toBe('string');
        }
    });
});

// ============================================================
// SHUFFLE — edge cases
// ============================================================
describe('shuffle — additional edge cases', () => {
    it('array of length 2 preserves both elements', () => {
        const result = shuffle([10, 20]);
        expect(result.length).toBe(2);
        expect(result.sort()).toEqual([10, 20]);
    });

    it('does not modify original array', () => {
        const original = [1, 2, 3, 4, 5];
        const copy = [...original];
        shuffle(original);
        expect(original).toEqual(copy);
    });

    it('produces different orderings over many calls', () => {
        const arr = [1, 2, 3, 4, 5, 6, 7, 8];
        const results = new Set();
        for (let i = 0; i < 50; i++) {
            results.add(JSON.stringify(shuffle(arr)));
        }
        expect(results.size).toBeGreaterThan(1);
    });
});

// ============================================================
// WHITEHAT COUNT — comprehensive player/UC combinations
// ============================================================
describe('assignRoles — whitehat count across player sizes', () => {
    const testWH = (players, uc, requestedWH, expectedWH) => {
        const p = Array.from({ length: players }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(p, ['whitehat'], uc, { whitehatCount: requestedWH });
        const actual = assignments.filter(a => a.role === 'whitehat').length;
        return actual;
    };

    it('4 players, 1 UC, request 1 WH → 1 WH', () => {
        expect(testWH(4, 1, 1, 1)).toBe(1);
    });

    it('4 players, 1 UC, request 3 WH → UC clamped to 0, WH = 2', () => {
        expect(testWH(4, 1, 3, 2)).toBe(2);
    });

    it('6 players, 0 UC, request 3 WH → 3 WH', () => {
        expect(testWH(6, 0, 3, 3)).toBe(3);
    });

    it('6 players, 2 UC, request 2 WH → UC clamped to 1, WH = 2', () => {
        expect(testWH(6, 2, 2, 2)).toBe(2);
    });

    it('8 players, 1 UC, request 3 WH → 3 WH', () => {
        expect(testWH(8, 1, 3, 3)).toBe(3);
    });

    it('8 players, 2 UC, request 3 WH → UC clamped to 1, WH = 3', () => {
        expect(testWH(8, 2, 3, 3)).toBe(3);
    });

    it('10 players, 1 UC, request 4 WH → 4 WH', () => {
        expect(testWH(10, 1, 4, 4)).toBe(4);
    });

    it('10 players, 0 UC, request 5 WH → 5 WH', () => {
        expect(testWH(10, 0, 5, 5)).toBe(5);
    });

    it('12 players, 2 UC, request 4 WH → 4 WH', () => {
        expect(testWH(12, 2, 4, 4)).toBe(4);
    });

    it('civilians always >= UC + WH', () => {
        for (let n = 4; n <= 12; n++) {
            for (let uc = 0; uc <= 3; uc++) {
                for (let wh = 1; wh <= 5; wh++) {
                    const p = Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
                    const { assignments } = assignRoles(p, ['whitehat'], uc, { whitehatCount: wh });
                    const civCount = assignments.filter(a => a.role === 'civilian').length;
                    const ucCount = assignments.filter(a => a.role === 'undercover').length;
                    const whCount = assignments.filter(a => a.role === 'whitehat').length;
                    // Civilians must be >= non-civilians
                    expect(civCount).toBeGreaterThanOrEqual(ucCount + whCount);
                }
            }
        }
    });
});
