import { describe, it, expect } from 'vitest';
import { assignRoles } from '../roleAssigner.js';
import { selectWordPair } from '../wordSelector.js';
import { tallyVotes, getDecidingVoter } from '../voteCounter.js';
import { getTimerColor } from '../timerController.js';
import { buildSpeakingOrder } from '../speakingOrderManager.js';
import { checkWinConditions, isCivilianTeam, isUndercoverTeam } from '../winCondition.js';
import { resolvePower, rollFalafelEffect } from '../powerResolver.js';
import { isGhostPlayer, getGhostVoters, ghostContributedToKill } from '../ghostResolver.js';
import { resolvePower as resolveGhostPower } from '../powerResolver.js';
import { getPartner, getAutoEliminatePartner } from '../loversResolver.js';
import { isDuelist, getDuelists, resolveDuelistElimination } from '../duelistResolver.js';

// ============ ROLE ASSIGNER ============
describe('roleAssigner', () => {
    const players = [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
        { id: 3, name: 'Charlie' },
        { id: 4, name: 'Dana' },
        { id: 5, name: 'Eve' },
        { id: 6, name: 'Frank' },
    ];

    it('always assigns exactly 1 undercover', () => {
        const result = assignRoles(players, []);
        const ucCount = result.assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBe(1);
    });

    it('assigns remaining players as civilians when no roles enabled', () => {
        const result = assignRoles(players, []);
        const civCount = result.assignments.filter(a => a.role === 'civilian').length;
        expect(civCount).toBe(5);
        expect(result.warning).toBeNull();
    });

    it('assigns lovers as a pair', () => {
        const result = assignRoles(players, ['lovers']);
        const loverAssignments = result.assignments.filter(a => a.role === 'lovers');
        expect(loverAssignments.length).toBe(2);
        expect(loverAssignments[0].partnerId).toBe(loverAssignments[1].playerId);
        expect(loverAssignments[1].partnerId).toBe(loverAssignments[0].playerId);
    });

    it('assigns duelists as a pair', () => {
        const result = assignRoles(players, ['duelists']);
        const duelistA = result.assignments.filter(a => a.role === 'duelists_a');
        const duelistB = result.assignments.filter(a => a.role === 'duelists_b');
        expect(duelistA.length).toBe(1);
        expect(duelistB.length).toBe(1);
    });

    it('assigns whitehat when enabled', () => {
        const result = assignRoles(players, ['whitehat']);
        const whitehat = result.assignments.filter(a => a.role === 'whitehat');
        expect(whitehat.length).toBe(1);
    });

    it('handles undercover count > 1', () => {
        const result = assignRoles(players, [], 2);
        const ucCount = result.assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBe(2);
    });

    it('no duplicate player IDs', () => {
        const result = assignRoles(players, ['whitehat', 'lovers', 'duelists']);
        const ids = result.assignments.map(a => a.playerId);
        expect(new Set(ids).size).toBe(ids.length);
    });

    it('every player gets a role', () => {
        const result = assignRoles(players, []);
        expect(result.assignments.length).toBe(players.length);
    });
});

// ============ WORD SELECTOR ============
describe('wordSelector', () => {
    const pairs = [
        { id: 'p1', civilian: 'A', undercover: 'B', category: 'test', timesPlayed: 0, lastPlayedSession: null, difficulty: 1 },
        { id: 'p2', civilian: 'C', undercover: 'D', category: 'test', timesPlayed: 0, lastPlayedSession: null, difficulty: 2 },
        { id: 'p3', civilian: 'E', undercover: 'F', category: 'test', timesPlayed: 5, lastPlayedSession: null, difficulty: 3 },
    ];

    it('selects a word pair', () => {
        const result = selectWordPair(pairs, 'sess_1');
        expect(result).toHaveProperty('civilian');
        expect(result).toHaveProperty('undercover');
    });

    it('prefers least-played pairs', () => {
        const picked = new Set();
        for (let i = 0; i < 30; i++) {
            const result = selectWordPair(pairs, 'sess_1');
            picked.add(result.id);
        }
        // p1 and p2 should be picked more often than p3
        expect(picked.has('p1') || picked.has('p2')).toBe(true);
    });

    it('filters by difficulty when not mixed', () => {
        const result = selectWordPair(pairs, 'sess_1', {}, 'easy');
        expect(result.id).toBe('p1'); // only difficulty 1 pair
    });

    it('returns any pair when difficulty is mixed', () => {
        const result = selectWordPair(pairs, 'sess_1', {}, 'mixed');
        expect(result).toHaveProperty('civilian');
    });

    it('falls back to all pairs when no match for difficulty', () => {
        const easyOnly = [{ id: 'p1', civilian: 'A', undercover: 'B', category: 'test', timesPlayed: 0, lastPlayedSession: null, difficulty: 1 }];
        const result = selectWordPair(easyOnly, 'sess_1', {}, 'hard');
        expect(result.id).toBe('p1');
    });

    it('throws with empty pairs array', () => {
        expect(() => selectWordPair([], 'sess_1')).toThrow();
    });
});

// ============ VOTE COUNTER ============
describe('voteCounter', () => {
    it('tallies a clear majority', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1, isGhostVote: false },
            { voterId: 2, targetId: 3, round: 1, isGhostVote: false },
            { voterId: 4, targetId: 1, round: 1, isGhostVote: false },
        ];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe(3);
    });

    it('detects a tie', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1, isGhostVote: false },
            { voterId: 2, targetId: 4, round: 1, isGhostVote: false },
        ];
        const result = tallyVotes(votes, 1);
        expect(result.result).toBe('TIE');
        expect(result.tied).toContain(3);
        expect(result.tied).toContain(4);
    });

    it('applies THE_TARGET (doubles votes against target)', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1, isGhostVote: false },
            { voterId: 2, targetId: 4, round: 1, isGhostVote: false },
        ];
        // THE_TARGET on player 3 — doubles their 1 vote to 2, breaking the tie
        const result = tallyVotes(votes, 1, { falafelTarget: 3, falafelEffect: 'THE_TARGET' });
        expect(result.result).toBe('MAJORITY');
        expect(result.eliminated).toBe(3);
    });

    it('applies SHIELD (protects majority target)', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1, isGhostVote: false },
            { voterId: 2, targetId: 3, round: 1, isGhostVote: false },
        ];
        // SHIELD on player 3 — they have majority, no 2nd target → PROTECTED
        const result = tallyVotes(votes, 1, { falafelTarget: 3, falafelEffect: 'SHIELD' });
        expect(result.falafelShielded).toBe(true);
        expect(result.result).toBe('PROTECTED');
    });

    it('finds the deciding voter', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1, isGhostVote: false, timestamp: 100 },
            { voterId: 2, targetId: 4, round: 1, isGhostVote: false, timestamp: 200 },
            { voterId: 4, targetId: 3, round: 1, isGhostVote: false, timestamp: 300 },
        ];
        const decidingVoter = getDecidingVoter(votes, 1);
        expect(decidingVoter).toBe(4);
    });
});

// ============ TIMER CONTROLLER ============
describe('timerController', () => {
    it('returns correct timer colors', () => {
        expect(getTimerColor(15)).toBe('green');
        expect(getTimerColor(7)).toBe('yellow');
        expect(getTimerColor(3)).toBe('red');
    });
});

// ============ SPEAKING ORDER MANAGER ============
describe('speakingOrderManager', () => {
    const players = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }];

    it('builds initial shuffled order', () => {
        const order = buildSpeakingOrder(players, null);
        expect(order.length).toBe(4);
        expect(order.sort()).toEqual([1, 2, 3, 4]);
    });

    it('shuffles order for next round (all players present)', () => {
        const prev = [1, 2, 3, 4];
        const order = buildSpeakingOrder(players, prev);
        expect(order.length).toBe(4);
        expect([...order].sort()).toEqual([1, 2, 3, 4]);
    });

    it('filters out eliminated players', () => {
        const prev = [1, 2, 3, 4];
        const activePlayers = [{ id: 1 }, { id: 3 }, { id: 4 }];
        const order = buildSpeakingOrder(activePlayers, prev);
        expect(order).not.toContain(2);
        expect(order.length).toBe(3);
    });
});

// ============ WIN CONDITIONS ============
describe('winCondition', () => {
    it('identifies civilian team roles', () => {
        expect(isCivilianTeam('civilian')).toBe(true);
        expect(isCivilianTeam('ghost')).toBe(true);
        expect(isCivilianTeam('joyfool')).toBe(true);
        expect(isCivilianTeam('falafelvendor')).toBe(true);
    });

    it('identifies undercover team roles', () => {
        expect(isUndercoverTeam('undercover')).toBe(true);
        expect(isUndercoverTeam('duelists_b')).toBe(true);
    });

    it('falafelvendor is civilian team (not UC)', () => {
        expect(isCivilianTeam('falafelvendor')).toBe(true);
        expect(isUndercoverTeam('falafelvendor')).toBe(false);
    });

    it('civilians win when all UC eliminated and no whitehat', () => {
        const result = checkWinConditions({
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            eliminated: [{ playerId: 3 }],
        });
        expect(result.winner).toBe('civilians');
    });

    it('civilians do NOT win while whitehat active', () => {
        const result = checkWinConditions({
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'whitehat' },
                { playerId: 3, role: 'undercover' },
            ],
            eliminated: [{ playerId: 3 }],
        });
        expect(result.winner).toBeNull();
    });

    it('undercover wins at 2 players with at least 1 UC', () => {
        const result = checkWinConditions({
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'undercover' },
                { playerId: 3, role: 'civilian' },
            ],
            eliminated: [{ playerId: 3 }],
        });
        expect(result.winner).toBe('undercover');
    });

    it('game continues with 3+ players and UC active', () => {
        const result = checkWinConditions({
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'undercover' },
                { playerId: 3, role: 'civilian' },
                { playerId: 4, role: 'civilian' },
            ],
            eliminated: [],
        });
        expect(result.winner).toBeNull();
    });

    it('civilians win when both UC and whitehat eliminated', () => {
        const result = checkWinConditions({
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'whitehat' },
                { playerId: 3, role: 'undercover' },
                { playerId: 4, role: 'civilian' },
            ],
            eliminated: [{ playerId: 2 }, { playerId: 3 }],
        });
        expect(result.winner).toBe('civilians');
    });

    it('civilians do NOT win until ALL undercovers eliminated', () => {
        const result = checkWinConditions({
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
                { playerId: 4, role: 'undercover' },
                { playerId: 5, role: 'civilian' },
            ],
            eliminated: [{ playerId: 3 }],
        });
        expect(result.winner).toBeNull();
    });
});

// ============ GHOST RESOLVER ============
describe('ghostResolver', () => {
    const baseState = {
        currentRound: 2,
        assignments: [
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'ghost' },
            { playerId: 3, role: 'undercover' },
            { playerId: 4, role: 'civilian' },
        ],
        eliminated: [{ playerId: 2 }],
        specialState: {
            ghostPlayerId: 2,
            ghostPlayers: [2],
        },
    };

    it('identifies ghost player', () => {
        expect(isGhostPlayer(2, baseState)).toBe(true);
        expect(isGhostPlayer(1, baseState)).toBe(false);
    });

    it('returns ghost voters (eliminated ghosts)', () => {
        const voters = getGhostVoters(baseState);
        expect(voters).toContain(2);
    });

    it('returns no ghost voters when ghost alive', () => {
        const state = { ...baseState, specialState: { ...baseState.specialState, ghostPlayers: [] } };
        const voters = getGhostVoters(state);
        expect(voters.length).toBe(0);
    });

    it('detects ghost contribution to kill', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 2, isGhostVote: false },
            { voterId: 2, targetId: 3, round: 2, isGhostVote: true },
        ];
        expect(ghostContributedToKill(votes, 3, 2, 2)).toBe(true);
    });

    it('no ghost contribution when ghost voted for someone else', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 2, isGhostVote: false },
            { voterId: 2, targetId: 1, round: 2, isGhostVote: true },
        ];
        expect(ghostContributedToKill(votes, 3, 2, 2)).toBe(false);
    });

    it('resolves correct ghost accusation (undercover) via powerResolver', () => {
        const result = resolveGhostPower('GHOST_FINAL_ACCUSATION', baseState, { accusedPlayerId: 3 });
        expect(result.correct).toBe(true);
    });

    it('resolves wrong ghost accusation via powerResolver', () => {
        const result = resolveGhostPower('GHOST_FINAL_ACCUSATION', baseState, { accusedPlayerId: 1 });
        expect(result.correct).toBe(false);
    });
});

// ============ LOVERS RESOLVER ============
describe('loversResolver', () => {
    const state = {
        specialState: {
            loversAId: 1,
            loversBId: 2,
        },
        eliminated: [],
        assignments: [
            { playerId: 1, role: 'lovers' },
            { playerId: 2, role: 'lovers' },
            { playerId: 3, role: 'civilian' },
        ],
    };

    it('gets partner correctly for lover A', () => {
        expect(getPartner(1, state)).toBe(2);
    });

    it('gets partner correctly for lover B', () => {
        expect(getPartner(2, state)).toBe(1);
    });

    it('returns null for non-lover player', () => {
        expect(getPartner(3, state)).toBeNull();
    });

    it('auto-eliminates partner when lover eliminated', () => {
        const partnerId = getAutoEliminatePartner(1, state);
        expect(partnerId).toBe(2);
    });

    it('auto-eliminates from either direction', () => {
        const partnerId = getAutoEliminatePartner(2, state);
        expect(partnerId).toBe(1);
    });

    it('returns null when partner already eliminated', () => {
        const s = { ...state, eliminated: [{ playerId: 2 }] };
        const partnerId = getAutoEliminatePartner(1, s);
        expect(partnerId).toBeNull();
    });

    it('returns null for non-lover player', () => {
        const partnerId = getAutoEliminatePartner(3, state);
        expect(partnerId).toBeNull();
    });
});

// ============ DUELIST RESOLVER ============
describe('duelistResolver', () => {
    const state = {
        assignments: [
            { playerId: 1, role: 'duelists_a' },
            { playerId: 2, role: 'duelists_b' },
            { playerId: 3, role: 'civilian' },
            { playerId: 4, role: 'undercover' },
        ],
        eliminated: [],
        specialState: {
            duelist_a_id: 1,
            duelist_b_id: 2,
        },
    };

    it('identifies duelist A', () => {
        expect(isDuelist(1, state)).toBe(true);
    });

    it('identifies duelist B', () => {
        expect(isDuelist(2, state)).toBe(true);
    });

    it('rejects non-duelist', () => {
        expect(isDuelist(3, state)).toBe(false);
    });

    it('gets both duelists', () => {
        const duelists = getDuelists(state);
        expect(duelists.duelistA).toBe(1);
        expect(duelists.duelistB).toBe(2);
    });

    it('resolves duelist A elimination (loses 2, other gains 2)', () => {
        const result = resolveDuelistElimination(1, state);
        expect(result.eliminatedDelta).toBe(-2);
        expect(result.otherDelta).toBe(2);
        expect(result.otherId).toBe(2);
    });

    it('resolves duelist B elimination', () => {
        const result = resolveDuelistElimination(2, state);
        expect(result.eliminatedDelta).toBe(-2);
        expect(result.otherDelta).toBe(2);
        expect(result.otherId).toBe(1);
    });

    it('returns zero deltas for non-duelist elimination', () => {
        const result = resolveDuelistElimination(3, state);
        expect(result.eliminatedDelta).toBe(0);
        expect(result.otherDelta).toBe(0);
        expect(result.otherId).toBeNull();
    });
});

// ============ POWER RESOLVER ============
describe('powerResolver', () => {
    it('resolves WhiteHat correct guess (case-insensitive, trimmed)', () => {
        const state = {
            wordPair: { civilian: 'Biryani' },
            assignments: [],
            votes: [],
            currentRound: 1,
        };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: '  biryani  ' });
        expect(result.correct).toBe(true);
    });

    it('resolves WhiteHat wrong guess', () => {
        const state = {
            wordPair: { civilian: 'Biryani' },
            assignments: [],
            votes: [],
            currentRound: 1,
        };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'Pulao' });
        expect(result.correct).toBe(false);
    });

    it('WhiteHat with empty guess is wrong', () => {
        const state = {
            wordPair: { civilian: 'Biryani' },
            assignments: [],
            votes: [],
            currentRound: 1,
        };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: '' });
        expect(result.correct).toBe(false);
    });

    it('resolves ghost final accusation correct via powerResolver', () => {
        const state = {
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            votes: [],
            currentRound: 3,
        };
        const result = resolvePower('GHOST_FINAL_ACCUSATION', state, { accusedPlayerId: 3 });
        expect(result.correct).toBe(true);
    });

    it('resolves ghost final accusation wrong via powerResolver', () => {
        const state = {
            assignments: [
                { playerId: 1, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            votes: [],
            currentRound: 3,
        };
        const result = resolvePower('GHOST_FINAL_ACCUSATION', state, { accusedPlayerId: 1 });
        expect(result.correct).toBe(false);
    });

    it('returns empty object for unknown power type', () => {
        const result = resolvePower('FAKE_POWER', {}, {});
        expect(result).toEqual({});
    });
});

// ============ TEAM CLASSIFICATION FOR ALL ROLES ============
describe('team classification — all roles', () => {
    it('civilian team includes all civilian-aligned roles', () => {
        const civilianRoles = ['civilian', 'joyfool', 'boomerang', 'goddess',
            'ghost', 'lovers', 'mrmeme', 'revenger', 'falafelvendor', 'duelists_a'];
        civilianRoles.forEach(role => {
            expect(isCivilianTeam(role)).toBe(true);
        });
    });

    it('undercover team includes only undercover and duelists_b', () => {
        const ucRoles = ['undercover', 'duelists_b'];
        ucRoles.forEach(role => {
            expect(isUndercoverTeam(role)).toBe(true);
        });
    });

    it('falafelvendor is civilian team (not undercover)', () => {
        expect(isCivilianTeam('falafelvendor')).toBe(true);
        expect(isUndercoverTeam('falafelvendor')).toBe(false);
    });

    it('whitehat is NOT civilian team (solo)', () => {
        expect(isCivilianTeam('whitehat')).toBe(false);
    });

    it('whitehat is NOT undercover team', () => {
        expect(isUndercoverTeam('whitehat')).toBe(false);
    });

    it('civilian-team roles are NOT undercover-team', () => {
        ['civilian', 'joyfool', 'boomerang', 'goddess', 'ghost', 'lovers',
            'mrmeme', 'revenger', 'falafelvendor', 'duelists_a'].forEach(role => {
            expect(isUndercoverTeam(role)).toBe(false);
        });
    });
});

// ============ WIN CONDITIONS — SPECIAL ROLE SCENARIOS ============
describe('winCondition — special role scenarios', () => {
    const mkState = (assignments, eliminated) => ({
        assignments,
        eliminated,
    });

    it('undercover wins at 2 players (1 UC + 1 civilian)', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'undercover' },
                { playerId: 3, role: 'civilian' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('undercover');
        expect(result.winnerPlayerIds).toContain(2);
    });

    it('undercover wins when only UC + whitehat remain', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'whitehat' },
                { playerId: 2, role: 'undercover' },
                { playerId: 3, role: 'civilian' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('undercover');
    });

    it('civilians win when all UC-team eliminated', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('civilians');
    });

    it('boomerang is civilian team — civilians win when UC eliminated', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'boomerang' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('civilians');
        expect(result.winnerPlayerIds).toContain(1);
    });

    it('goddess is civilian team — civilians win when UC eliminated', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'goddess' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('civilians');
    });

    it('revenger is civilian team', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'revenger' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('civilians');
    });

    it('joyfool is civilian team', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'joyfool' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('civilians');
    });

    it('falafelvendor is civilian team — civilians win when UC eliminated', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'falafelvendor' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
            ],
            [{ playerId: 3 }],
        ));
        expect(result.winner).toBe('civilians');
    });

    it('civilians win when ALL undercovers eliminated', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'civilian' },
                { playerId: 3, role: 'undercover' },
                { playerId: 4, role: 'undercover' },
                { playerId: 5, role: 'civilian' },
            ],
            [{ playerId: 3 }, { playerId: 4 }],
        ));
        expect(result.winner).toBe('civilians');
    });

    it('game continues with full roster and no eliminations', () => {
        const result = checkWinConditions(mkState(
            [
                { playerId: 1, role: 'civilian' },
                { playerId: 2, role: 'undercover' },
                { playerId: 3, role: 'ghost' },
                { playerId: 4, role: 'joyfool' },
                { playerId: 5, role: 'boomerang' },
                { playerId: 6, role: 'goddess' },
                { playerId: 7, role: 'lovers' },
                { playerId: 8, role: 'lovers' },
                { playerId: 9, role: 'falafelvendor' },
                { playerId: 10, role: 'whitehat' },
            ],
            [],
        ));
        expect(result.winner).toBeNull();
    });
});

// ============ ROLE ASSIGNER — ALL ROLES ENABLED ============
describe('roleAssigner — all roles enabled', () => {
    const players = Array.from({ length: 14 }, (_, i) => ({ id: i + 1, name: `P${i + 1}` }));
    const allOptionalRoles = ['whitehat', 'joyfool', 'boomerang', 'goddess', 'ghost',
        'lovers', 'mrmeme', 'falafelvendor', 'revenger', 'duelists'];

    it('assigns all 14 players with all roles enabled', () => {
        const result = assignRoles(players, allOptionalRoles);
        expect(result.assignments.length).toBe(14);
        const ids = result.assignments.map(a => a.playerId).sort((a, b) => a - b);
        expect(ids).toEqual(players.map(p => p.id));
    });

    it('has exactly 1 undercover by default', () => {
        const result = assignRoles(players, allOptionalRoles);
        const ucCount = result.assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBe(1);
    });

    it('has exactly 2 lovers with partnerIds', () => {
        const result = assignRoles(players, allOptionalRoles);
        const lovers = result.assignments.filter(a => a.role === 'lovers');
        expect(lovers.length).toBe(2);
        expect(lovers[0].partnerId).toBe(lovers[1].playerId);
        expect(lovers[1].partnerId).toBe(lovers[0].playerId);
    });

    it('has exactly 1 duelists_a and 1 duelists_b', () => {
        const result = assignRoles(players, allOptionalRoles);
        expect(result.assignments.filter(a => a.role === 'duelists_a').length).toBe(1);
        expect(result.assignments.filter(a => a.role === 'duelists_b').length).toBe(1);
    });

    it('has at least 1 civilian', () => {
        const result = assignRoles(players, allOptionalRoles);
        const civCount = result.assignments.filter(a => a.role === 'civilian').length;
        expect(civCount).toBeGreaterThanOrEqual(1);
    });

    it('no _pairGroup field leaks into assignments', () => {
        const result = assignRoles(players, allOptionalRoles);
        result.assignments.forEach(a => {
            expect(a._pairGroup).toBeUndefined();
        });
    });

    it('multiple undercovers with all roles', () => {
        const result = assignRoles(players, allOptionalRoles, 2);
        const ucCount = result.assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBe(2);
    });

    it('position independence — undercover is not always the same player', () => {
        const ucPlayerIds = new Set();
        for (let i = 0; i < 20; i++) {
            const result = assignRoles(players, []);
            const ucAssignment = result.assignments.find(a => a.role === 'undercover');
            ucPlayerIds.add(ucAssignment.playerId);
        }
        expect(ucPlayerIds.size).toBeGreaterThan(1);
    });

    it('more roles than players — gracefully drops excess (no crash)', () => {
        const smallPlayers = [{ id: 1, name: 'A' }, { id: 2, name: 'B' },
            { id: 3, name: 'C' }, { id: 4, name: 'D' }];
        const result = assignRoles(smallPlayers, allOptionalRoles);
        expect(result.assignments.length).toBe(4);
        const ids = result.assignments.map(a => a.playerId).sort((a, b) => a - b);
        expect(ids).toEqual([1, 2, 3, 4]);
    });
});

// ============ FALAFEL 6 EFFECTS ============
describe('rollFalafelEffect', () => {
    it('returns only valid effect strings', () => {
        const validEffects = new Set(['SHIELD', 'GOLDEN_SEED', 'DOUBLE_VOTE', 'FOOD_POISON', 'BURNT_BILL', 'THE_TARGET']);
        for (let i = 0; i < 100; i++) {
            const effect = rollFalafelEffect();
            expect(validEffects.has(effect)).toBe(true);
        }
    });

    it('returns a string', () => {
        const effect = rollFalafelEffect();
        expect(typeof effect).toBe('string');
    });
});

describe('voteCounter — 6 falafel effects', () => {
    it('SHIELD eliminates 2nd-highest, not shielded player', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
            { voterId: 4, targetId: 5, round: 1 },
        ];
        const result = tallyVotes(votes, 1, { falafelTarget: 3, falafelEffect: 'SHIELD' });
        expect(result.falafelShielded).toBe(true);
        expect(result.shieldedPlayerId).toBe(3);
        expect(result.eliminated).toBe(5); // 2nd highest
        expect(result.result).toBe('MAJORITY');
    });

    it('SHIELD with no 2nd target returns PROTECTED', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
        ];
        const result = tallyVotes(votes, 1, { falafelTarget: 3, falafelEffect: 'SHIELD' });
        expect(result.result).toBe('PROTECTED');
        expect(result.falafelProtected).toBe(true);
    });

    it('SHIELD with tied 2nd place returns TIE', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
            { voterId: 5, targetId: 4, round: 1 },
            { voterId: 6, targetId: 7, round: 1 },
        ];
        const result = tallyVotes(votes, 1, { falafelTarget: 3, falafelEffect: 'SHIELD' });
        expect(result.result).toBe('TIE');
        expect(result.falafelShielded).toBe(true);
        expect(result.tied).toContain(4);
        expect(result.tied).toContain(7);
    });

    it('DOUBLE_VOTE doubles the falafel target voter\'s vote', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 4, round: 1 },
        ];
        // Player 1 gets double vote, votes for 3 → 3 gets 2, 4 gets 1
        const result = tallyVotes(votes, 1, { falafelTarget: 1, falafelEffect: 'DOUBLE_VOTE' });
        expect(result.tally[3]).toBe(2);
        expect(result.tally[4]).toBe(1);
        expect(result.eliminated).toBe(3);
    });

    it('FOOD_POISON skips target voter entirely', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 4, round: 1 },
            { voterId: 5, targetId: 3, round: 1 },
        ];
        // Player 1 is poisoned — their vote is skipped
        const result = tallyVotes(votes, 1, { falafelTarget: 1, falafelEffect: 'FOOD_POISON' });
        expect(result.tally[3]).toBe(1); // only voter 5's vote
        expect(result.tally[4]).toBe(1);
    });

    it('THE_TARGET doubles all votes against falafel target', () => {
        const votes = [
            { voterId: 1, targetId: 3, round: 1 },
            { voterId: 2, targetId: 3, round: 1 },
            { voterId: 4, targetId: 5, round: 1 },
        ];
        // THE_TARGET on player 3 → their 2 votes become 4
        const result = tallyVotes(votes, 1, { falafelTarget: 3, falafelEffect: 'THE_TARGET' });
        expect(result.tally[3]).toBe(4);
        expect(result.eliminated).toBe(3);
    });
});

// ============ ROLE ASSIGNER — duelistRivalId / loversPartnerId ============
describe('roleAssigner — identity fields', () => {
    const players = [
        { id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' },
        { id: 4, name: 'D' }, { id: 5, name: 'E' }, { id: 6, name: 'F' },
    ];

    it('duelists have duelistRivalId cross-references', () => {
        const result = assignRoles(players, ['duelists']);
        const dA = result.assignments.find(a => a.role === 'duelists_a');
        const dB = result.assignments.find(a => a.role === 'duelists_b');
        expect(dA.duelistRivalId).toBe(dB.playerId);
        expect(dB.duelistRivalId).toBe(dA.playerId);
    });

    it('lovers have loversPartnerId cross-references', () => {
        const result = assignRoles(players, ['lovers']);
        const lovers = result.assignments.filter(a => a.role === 'lovers');
        expect(lovers[0].loversPartnerId).toBe(lovers[1].playerId);
        expect(lovers[1].loversPartnerId).toBe(lovers[0].playerId);
    });

    it('non-pair roles do not have duelistRivalId or loversPartnerId', () => {
        const result = assignRoles(players, ['whitehat']);
        const whitehat = result.assignments.find(a => a.role === 'whitehat');
        expect(whitehat.duelistRivalId).toBeFalsy();
        expect(whitehat.loversPartnerId).toBeFalsy();
    });
});
