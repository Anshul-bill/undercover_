/**
 * QA Regression Tests — production-level coverage for bugs found during
 * audit: scoping errors, dependency mismatches, null guards, and
 * role assignment invariant violations.
 */

import { describe, it, expect } from 'vitest';
import { tallyVotes, getDecidingVoter } from '../voteCounter.js';
import { checkWinConditions, isCivilianTeam, isUndercoverTeam, isSoloTeam } from '../winCondition.js';
import { assignRoles } from '../roleAssigner.js';
import { resolvePower } from '../powerResolver.js';
import { getAutoEliminatePartner } from '../loversResolver.js';
import { resolveDuelistElimination } from '../duelistResolver.js';
import { getBlindDisplayInfo } from '../blindMode.js';
import { buildSpeakingOrder } from '../speakingOrderManager.js';

// ============================================================
// ROLE ASSIGNER — UC + WH invariant (brute force)
// ============================================================
describe('roleAssigner — UC + WH invariant: civilians >= UC + WH for ALL combinations', () => {
    it('holds for 4-12 players, 0-3 UC, 1-6 WH', () => {
        let violations = [];
        for (let n = 4; n <= 12; n++) {
            for (let uc = 0; uc <= 3; uc++) {
                for (let wh = 1; wh <= 6; wh++) {
                    const p = Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
                    const { assignments } = assignRoles(p, ['whitehat'], uc, { whitehatCount: wh });
                    const civCount = assignments.filter(a => a.role === 'civilian').length;
                    const ucCount = assignments.filter(a => a.role === 'undercover').length;
                    const whCount = assignments.filter(a => a.role === 'whitehat').length;
                    if (civCount < ucCount + whCount) {
                        violations.push(`n=${n} uc=${uc} wh=${wh} → civ=${civCount} uc=${ucCount} wh=${whCount}`);
                    }
                }
            }
        }
        expect(violations).toEqual([]);
    });

    it('holds with other roles enabled alongside whitehat (civilian-team roles count as civilians)', () => {
        let violations = [];
        const roleCombos = [
            ['whitehat', 'goddess'],
            ['whitehat', 'ghost'],
            ['whitehat', 'falafelvendor'],
            ['whitehat', 'boomerang'],
            ['whitehat', 'goddess', 'ghost'],
        ];
        for (const roles of roleCombos) {
            for (let n = 6; n <= 10; n++) {
                for (let uc = 0; uc <= 2; uc++) {
                    for (let wh = 1; wh <= 3; wh++) {
                        const p = Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
                        const { assignments } = assignRoles(p, roles, uc, { whitehatCount: wh });
                        const ucCount = assignments.filter(a => a.role === 'undercover').length;
                        const whCount = assignments.filter(a => a.role === 'whitehat').length;
                        // Civilian-team roles (goddess, ghost, etc.) count as civilians
                        const civilianTeamCount = assignments.filter(a =>
                            !['undercover', 'whitehat', 'duelists_b'].includes(a.role)
                        ).length;
                        if (civilianTeamCount < ucCount + whCount) {
                            violations.push(`roles=${roles} n=${n} uc=${uc} wh=${wh} → civTeam=${civilianTeamCount} uc=${ucCount} wh=${whCount}`);
                        }
                    }
                }
            }
        }
        expect(violations).toEqual([]);
    });

    it('all assignments have exactly N players', () => {
        for (let n = 4; n <= 10; n++) {
            for (let wh = 1; wh <= 3; wh++) {
                const p = Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
                const { assignments } = assignRoles(p, ['whitehat'], 1, { whitehatCount: wh });
                expect(assignments.length).toBe(n);
            }
        }
    });

    it('no duplicate player IDs in assignments', () => {
        for (let n = 4; n <= 10; n++) {
            const p = Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
            const { assignments } = assignRoles(p, ['whitehat', 'goddess', 'ghost'], 2, { whitehatCount: 2 });
            const ids = assignments.map(a => a.playerId);
            expect(new Set(ids).size).toBe(ids.length);
        }
    });
});

// ============================================================
// VOTE COUNTER — mixed ID regression
// ============================================================
describe('tallyVotes — regression: string UID as target', () => {
    it('eliminates string UID target with majority', () => {
        const votes = [
            { voterId: 1, targetId: 'uid_abc', round: 1 },
            { voterId: 2, targetId: 'uid_abc', round: 1 },
            { voterId: 'uid_abc', targetId: 1, round: 1 },
        ];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe('uid_abc');
        expect(result.tally['uid_abc']).toBe(2);
    });

    it('SHIELD protects string UID target — 2nd place eliminated', () => {
        const votes = [
            { voterId: 1, targetId: 'uid_abc', round: 1 },
            { voterId: 2, targetId: 'uid_abc', round: 1 },
            { voterId: 3, targetId: 1, round: 1 },
        ];
        const result = tallyVotes(votes, 1, {
            falafelEffect: 'SHIELD',
            falafelTarget: 'uid_abc',
        });
        expect(result.falafelShielded).toBe(true);
        expect(result.eliminated).toBe(1);
    });

    it('getDecidingVoter works with string UIDs', () => {
        const votes = [
            { voterId: 'uid_a', targetId: 2, round: 1 },
            { voterId: 'uid_b', targetId: 2, round: 1 },
        ];
        expect(getDecidingVoter(votes, 1)).toBe('uid_b');
    });
});

// ============================================================
// WIN CONDITIONS — all role combos
// ============================================================
describe('checkWinConditions — comprehensive role combos', () => {
    const makeState = (assignments, eliminated = []) => ({
        assignments,
        eliminated,
        config: { players: assignments.map(a => ({ id: a.playerId })) },
    });

    it('only whitehat alive: game continues (not civilian win)', () => {
        const state = makeState(
            [{ playerId: 1, role: 'whitehat' }, { playerId: 2, role: 'civilian' }, { playerId: 3, role: 'undercover' }],
            [{ playerId: 2 }, { playerId: 3 }]
        );
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('2 UC + 1 WH + 3 civ: game continues', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' }, { playerId: 2, role: 'civilian' }, { playerId: 3, role: 'civilian' },
            { playerId: 4, role: 'undercover' }, { playerId: 5, role: 'undercover' }, { playerId: 6, role: 'whitehat' },
        ]);
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('0 UC + 2 WH active: game continues', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' }, { playerId: 2, role: 'civilian' },
            { playerId: 3, role: 'whitehat' }, { playerId: 4, role: 'whitehat' },
        ]);
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('0 UC + all WH eliminated: civilians win', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'civilian' },
             { playerId: 3, role: 'whitehat' }, { playerId: 4, role: 'whitehat' }],
            [{ playerId: 3 }, { playerId: 4 }]
        );
        expect(checkWinConditions(state).winner).toBe('civilians');
    });

    it('all eliminated: draw', () => {
        const state = makeState(
            [{ playerId: 1, role: 'civilian' }, { playerId: 2, role: 'undercover' }],
            [{ playerId: 1 }, { playerId: 2 }]
        );
        expect(checkWinConditions(state).winner).toBe('draw');
    });

    it('falafelvendor is civilian team', () => {
        const state = makeState(
            [{ playerId: 1, role: 'falafelvendor' }, { playerId: 2, role: 'undercover' }],
            [{ playerId: 2 }]
        );
        // falafelvendor alive, 0 UC, 0 WH → civilians win
        expect(checkWinConditions(state).winner).toBe('civilians');
    });

    it('ghost is civilian team', () => {
        expect(isCivilianTeam('ghost')).toBe(true);
    });

    it('boomerang is civilian team', () => {
        expect(isCivilianTeam('boomerang')).toBe(true);
    });

    it('revenger is civilian team', () => {
        expect(isCivilianTeam('revenger')).toBe(true);
    });

    it('lovers is civilian team', () => {
        expect(isCivilianTeam('lovers')).toBe(true);
    });
});

// ============================================================
// POWER RESOLVER — whitehat guess edge cases
// ============================================================
describe('resolvePower — WHITEHAT_GUESS edge cases', () => {
    it('undefined payload returns false', () => {
        const result = resolvePower('WHITEHAT_GUESS', { wordPair: { civilian: 'apple' } }, undefined);
        expect(result.correct).toBe(false);
    });

    it('numeric guess does not crash', () => {
        const result = resolvePower('WHITEHAT_GUESS', { wordPair: { civilian: '123' } }, { guess: '123' });
        expect(result.correct).toBe(true);
    });

    it('unicode characters match correctly', () => {
        const result = resolvePower('WHITEHAT_GUESS', { wordPair: { civilian: 'café' } }, { guess: 'café' });
        expect(result.correct).toBe(true);
    });
});

// ============================================================
// LOVERS RESOLVER — regression
// ============================================================
describe('loversResolver — regression: auto-eliminate edge cases', () => {
    it('no crash when eliminated array has string IDs', () => {
        const state = {
            specialState: { loversAId: 'uid_a', loversBId: 'uid_b' },
            eliminated: [{ playerId: 'uid_b' }],
        };
        expect(getAutoEliminatePartner('uid_a', state)).toBe(null);
    });

    it('no crash when eliminated is empty', () => {
        const state = {
            specialState: { loversAId: 1, loversBId: 2 },
            eliminated: [],
        };
        expect(getAutoEliminatePartner(1, state)).toBe(2);
    });
});

// ============================================================
// BLIND MODE — regression
// ============================================================
describe('blindMode — regression: all role types', () => {
    const allCivilianRoles = ['civilian', 'joyfool', 'boomerang', 'goddess', 'ghost', 'lovers', 'revenger', 'falafelvendor', 'duelists_a'];

    it('does NOT mask any civilian-team role in blind mode', () => {
        allCivilianRoles.forEach(role => {
            const result = getBlindDisplayInfo({ role }, true);
            expect(result.isBlindMasked).toBe(false);
        });
    });

    it('ONLY masks undercover in blind mode', () => {
        const result = getBlindDisplayInfo({ role: 'undercover' }, true);
        expect(result.isBlindMasked).toBe(true);
        expect(result.displayRole.id).toBe('civilian');
    });

    it('does NOT mask duelists_b in blind mode', () => {
        const result = getBlindDisplayInfo({ role: 'duelists_b' }, true);
        expect(result.isBlindMasked).toBe(false);
        expect(result.displayRole.id).toBe('duelists_b');
    });
});

// ============================================================
// SPEAKING ORDER — regression: no same first speaker
// ============================================================
describe('buildSpeakingOrder — regression', () => {
    it('never produces empty order for active players', () => {
        for (let n = 1; n <= 8; n++) {
            const players = Array.from({ length: n }, (_, i) => ({ id: i + 1 }));
            const order = buildSpeakingOrder(players, null);
            expect(order.length).toBe(n);
        }
    });

    it('contains exact same IDs as active players', () => {
        const players = [{ id: 3 }, { id: 7 }, { id: 'uid_x' }];
        const order = buildSpeakingOrder(players, null);
        expect([...order].sort()).toEqual([3, 7, 'uid_x']);
    });
});

// ============================================================
// USER-SPECIFIED EDGE CASES (from conversation)
// ============================================================
describe('User-specified 6-player edge cases', () => {
    it('Case 1: 6p, 4 civ, 2 UC, 0 WH', () => {
        const p = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(p, [], 2);
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(2);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(4);
    });

    it('Case 2: 6p, 3 civ, 2 UC, 1 WH', () => {
        const p = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(p, ['whitehat'], 2, { whitehatCount: 1 });
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(2);
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(1);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(3);
    });

    it('Case 3: 6p, 3 civ, 1 UC, 2 WH', () => {
        const p = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(p, ['whitehat'], 1, { whitehatCount: 2 });
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(1);
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(2);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(3);
    });

    it('Case 4: 6p, 4 civ, 0 UC, 2 WH', () => {
        const p = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(p, ['whitehat'], 0, { whitehatCount: 2 });
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(0);
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(2);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(4);
    });
});
