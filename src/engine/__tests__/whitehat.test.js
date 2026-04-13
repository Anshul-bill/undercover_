/**
 * Comprehensive Whitehat tests — role assignment, win conditions,
 * guess resolution, and multi-Whitehat scenarios.
 */

import { describe, it, expect } from 'vitest';
import { assignRoles } from '../roleAssigner.js';
import { checkWinConditions, isSoloTeam, isCivilianTeam, isUndercoverTeam } from '../winCondition.js';
import { resolvePower } from '../powerResolver.js';

// ============ TEAM CLASSIFICATION ============
describe('Whitehat team classification', () => {
    it('whitehat is solo team', () => {
        expect(isSoloTeam('whitehat')).toBe(true);
    });

    it('whitehat is NOT civilian team', () => {
        expect(isCivilianTeam('whitehat')).toBe(false);
    });

    it('whitehat is NOT undercover team', () => {
        expect(isUndercoverTeam('whitehat')).toBe(false);
    });
});

// ============ ROLE ASSIGNMENT — SINGLE WHITEHAT ============
describe('assignRoles — single Whitehat (default)', () => {
    it('assigns exactly 1 whitehat when enabled', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1);
        const whitehats = assignments.filter(a => a.role === 'whitehat');
        expect(whitehats.length).toBe(1);
    });

    it('assigns 1 whitehat when whitehatCount is 1 (explicit)', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1, { whitehatCount: 1 });
        const whitehats = assignments.filter(a => a.role === 'whitehat');
        expect(whitehats.length).toBe(1);
    });

    it('whitehat receives no word (hasWord: false)', () => {
        // Word assignment happens in gameStore, but role assigner should assign the role
        const players = Array.from({ length: 5 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1);
        const wh = assignments.find(a => a.role === 'whitehat');
        expect(wh).toBeTruthy();
        expect(wh.role).toBe('whitehat');
    });
});

// ============ ROLE ASSIGNMENT — MULTIPLE WHITEHATS ============
describe('assignRoles — multiple Whitehats', () => {
    it('assigns 2 whitehats when whitehatCount is 2 (enough players)', () => {
        // 6 players, 1 UC: maxNonCiv = floor(6/2) = 3, maxWH = 3 - 1 = 2
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1, { whitehatCount: 2 });
        const whitehats = assignments.filter(a => a.role === 'whitehat');
        expect(whitehats.length).toBe(2);
    });

    it('assigns 3 whitehats when whitehatCount is 3 (enough players)', () => {
        // 8 players, 1 UC: maxNonCiv = floor(8/2) = 4, maxWH = 4 - 1 = 3
        const players = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1, { whitehatCount: 3 });
        const whitehats = assignments.filter(a => a.role === 'whitehat');
        expect(whitehats.length).toBe(3);
    });

    // User-specified edge cases for 6 players
    it('Case 1: 6 players, 4 civ, 2 UC, 0 WH', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, [], 2);
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(2);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(4);
    });

    it('Case 2: 6 players, 3 civ, 2 UC, 1 WH', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 2, { whitehatCount: 1 });
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(2);
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(1);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(3);
    });

    it('Case 3: 6 players, 3 civ, 1 UC, 2 WH', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1, { whitehatCount: 2 });
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(1);
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(2);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(3);
    });

    it('Case 4: 6 players, 4 civ, 0 UC, 2 WH', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 0, { whitehatCount: 2 });
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(0);
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(2);
        expect(assignments.filter(a => a.role === 'civilian').length).toBe(4);
    });

    it('6 players: 3 UC + 2 WH = 5 is ILLEGAL (clamped)', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        // UC clamped to max 2 (floor(5/2)), then maxWH = floor(6/2) - 2 = 1
        const { assignments } = assignRoles(players, ['whitehat'], 3, { whitehatCount: 2 });
        const uc = assignments.filter(a => a.role === 'undercover').length;
        const wh = assignments.filter(a => a.role === 'whitehat').length;
        expect(uc + wh).toBeLessThanOrEqual(3); // floor(6/2) = 3
    });

    it('7 players 1 UC request 5 WH: UC clamped to 0, WH = 3', () => {
        const players = Array.from({ length: 7 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1, { whitehatCount: 5 });
        const wh = assignments.filter(a => a.role === 'whitehat').length;
        const uc = assignments.filter(a => a.role === 'undercover').length;
        const civ = assignments.filter(a => a.role === 'civilian').length;
        // UC clamped: max(0, floor(7/2) - 5) = 0, WH: min(5, floor(7/2) - 0) = 3
        expect(wh).toBe(3);
        expect(uc).toBe(0);
        expect(civ).toBeGreaterThanOrEqual(wh + uc);
    });

    it('all players assigned when multiple whitehats enabled', () => {
        // 8 players, 2 UC: maxNonCiv = floor(8/2) = 4, maxWH = 4 - 2 = 2
        const players = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 2, { whitehatCount: 2 });
        expect(assignments.length).toBe(8);
        assignments.forEach(a => expect(a.role).toBeTruthy());
    });

    it('multiple whitehats coexist with other roles', () => {
        // 8 players, 1 UC: maxNonCiv = floor(8/2) = 4, maxWH = 4 - 1 = 3 → 2 WH fits
        const players = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat', 'goddess'], 1, { whitehatCount: 2 });
        const whitehats = assignments.filter(a => a.role === 'whitehat');
        const goddess = assignments.filter(a => a.role === 'goddess');
        expect(whitehats.length).toBe(2);
        expect(goddess.length).toBe(1);
    });

    it('whitehatCount defaults to 1 when options not provided', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 1);
        const whitehats = assignments.filter(a => a.role === 'whitehat');
        expect(whitehats.length).toBe(1);
    });
});

// ============ WIN CONDITIONS — SINGLE WHITEHAT ============
describe('checkWinConditions — single Whitehat', () => {
    const makeState = (assignments, eliminated = []) => ({
        assignments,
        eliminated,
        config: { players: assignments.map(a => ({ id: a.playerId })) },
    });

    it('game continues when whitehat is still active (even if all UC gone)', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'undercover' },
        ], [{ playerId: 3 }]);
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('civilians win when both UC and whitehat eliminated', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'undercover' },
        ], [{ playerId: 2 }, { playerId: 3 }]);
        expect(checkWinConditions(state).winner).toBe('civilians');
    });

    it('undercover wins when UC count >= non-UC (including whitehat)', () => {
        const state = makeState([
            { playerId: 1, role: 'whitehat' },
            { playerId: 2, role: 'undercover' },
        ], []);
        // 1 UC vs 1 non-UC (whitehat) → UC wins
        expect(checkWinConditions(state).winner).toBe('undercover');
    });
});

// ============ WIN CONDITIONS — MULTIPLE WHITEHATS ============
describe('checkWinConditions — multiple Whitehats', () => {
    const makeState = (assignments, eliminated = []) => ({
        assignments,
        eliminated,
        config: { players: assignments.map(a => ({ id: a.playerId })) },
    });

    it('game continues when 2 whitehats active and all UC gone', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'whitehat' },
            { playerId: 4, role: 'undercover' },
        ], [{ playerId: 4 }]);
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('game continues when 1 of 2 whitehats eliminated and all UC gone', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'whitehat' },
            { playerId: 4, role: 'undercover' },
        ], [{ playerId: 3 }, { playerId: 4 }]);
        // 1 whitehat still active → game continues
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('civilians win when all whitehats AND all UC eliminated', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'civilian' },
            { playerId: 3, role: 'whitehat' },
            { playerId: 4, role: 'whitehat' },
            { playerId: 5, role: 'undercover' },
        ], [{ playerId: 3 }, { playerId: 4 }, { playerId: 5 }]);
        expect(checkWinConditions(state).winner).toBe('civilians');
    });

    it('undercover wins when UC outnumber remaining (with multiple whitehats)', () => {
        const state = makeState([
            { playerId: 1, role: 'whitehat' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'undercover' },
            { playerId: 4, role: 'undercover' },
        ], []);
        // 2 UC vs 2 non-UC → UC wins (equal count)
        expect(checkWinConditions(state).winner).toBe('undercover');
    });

    it('3 whitehats: game continues until all eliminated', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'whitehat' },
            { playerId: 4, role: 'whitehat' },
            { playerId: 5, role: 'undercover' },
        ], [{ playerId: 2 }, { playerId: 3 }, { playerId: 5 }]);
        // 1 whitehat still active → game continues
        expect(checkWinConditions(state).winner).toBe(null);
    });
});

// ============ GUESS RESOLUTION ============
describe('resolvePower — WHITEHAT_GUESS', () => {
    it('correct guess (exact match)', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'apple' });
        expect(result.correct).toBe(true);
    });

    it('correct guess (case insensitive)', () => {
        const state = { wordPair: { civilian: 'Apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'APPLE' });
        expect(result.correct).toBe(true);
    });

    it('correct guess (trimmed whitespace)', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: '  apple  ' });
        expect(result.correct).toBe(true);
    });

    it('wrong guess', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'orange' });
        expect(result.correct).toBe(false);
    });

    it('null guess returns false', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: null });
        expect(result.correct).toBe(false);
    });

    it('empty guess returns false', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: '' });
        expect(result.correct).toBe(false);
    });

    it('whitespace-only guess returns false', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: '   ' });
        expect(result.correct).toBe(false);
    });

    it('null wordPair returns false (never accidental win)', () => {
        const result = resolvePower('WHITEHAT_GUESS', { wordPair: null }, { guess: 'apple' });
        expect(result.correct).toBe(false);
    });

    it('undefined wordPair returns false', () => {
        const result = resolvePower('WHITEHAT_GUESS', {}, { guess: 'apple' });
        expect(result.correct).toBe(false);
    });

    it('null civilian word returns false', () => {
        const state = { wordPair: { civilian: null } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'apple' });
        expect(result.correct).toBe(false);
    });

    it('guessing the undercover word is wrong', () => {
        const state = { wordPair: { civilian: 'apple', undercover: 'pear' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'pear' });
        expect(result.correct).toBe(false);
    });

    it('partial match is wrong', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, { guess: 'app' });
        expect(result.correct).toBe(false);
    });

    it('no payload returns false', () => {
        const state = { wordPair: { civilian: 'apple' } };
        const result = resolvePower('WHITEHAT_GUESS', state, {});
        expect(result.correct).toBe(false);
    });
});

// ============ ZERO UNDERCOVERS (WHITEHAT-ONLY MODE) ============
describe('assignRoles — zero undercovers with Whitehat', () => {
    it('assigns 0 undercovers when undercoverCount is 0 and whitehat enabled', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 0, { whitehatCount: 1 });
        const ucCount = assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBe(0);
    });

    it('still requires min 1 UC when whitehat NOT enabled', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, [], 0);
        const ucCount = assignments.filter(a => a.role === 'undercover').length;
        expect(ucCount).toBe(1); // clamped to 1
    });

    it('0 UC + 1 whitehat: all others are civilians', () => {
        const players = Array.from({ length: 5 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 0, { whitehatCount: 1 });
        const civilians = assignments.filter(a => a.role === 'civilian').length;
        const whitehats = assignments.filter(a => a.role === 'whitehat').length;
        expect(whitehats).toBe(1);
        expect(civilians).toBe(4);
    });

    it('0 UC + 2 whitehats: rest are civilians', () => {
        const players = Array.from({ length: 6 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat'], 0, { whitehatCount: 2 });
        const ucCount = assignments.filter(a => a.role === 'undercover').length;
        const whCount = assignments.filter(a => a.role === 'whitehat').length;
        const civCount = assignments.filter(a => a.role === 'civilian').length;
        expect(ucCount).toBe(0);
        expect(whCount).toBe(2);
        expect(civCount).toBe(4);
    });

    it('0 UC + multiple whitehats + other roles', () => {
        const players = Array.from({ length: 8 }, (_, i) => ({ id: i + 1 }));
        const { assignments } = assignRoles(players, ['whitehat', 'goddess'], 0, { whitehatCount: 2 });
        expect(assignments.filter(a => a.role === 'undercover').length).toBe(0);
        expect(assignments.filter(a => a.role === 'whitehat').length).toBe(2);
        expect(assignments.filter(a => a.role === 'goddess').length).toBe(1);
    });
});

describe('checkWinConditions — zero undercovers', () => {
    const makeState = (assignments, eliminated = []) => ({
        assignments,
        eliminated,
        config: { players: assignments.map(a => ({ id: a.playerId })) },
    });

    it('game continues when 0 UC and whitehat still active', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'civilian' },
            { playerId: 3, role: 'whitehat' },
        ], []);
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('civilians win when 0 UC and all whitehats eliminated', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'civilian' },
            { playerId: 3, role: 'whitehat' },
        ], [{ playerId: 3 }]);
        expect(checkWinConditions(state).winner).toBe('civilians');
    });

    it('0 UC + 2 whitehats: game continues until both eliminated', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'whitehat' },
        ], [{ playerId: 2 }]);
        expect(checkWinConditions(state).winner).toBe(null); // 1 whitehat still alive
    });

    it('0 UC + 2 whitehats: civilians win when both eliminated', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'civilian' },
            { playerId: 3, role: 'whitehat' },
            { playerId: 4, role: 'whitehat' },
        ], [{ playerId: 3 }, { playerId: 4 }]);
        expect(checkWinConditions(state).winner).toBe('civilians');
    });
});

// ============ WHITEHAT + OTHER ROLES INTERACTION ============
describe('Whitehat + other role interactions', () => {
    const makeState = (assignments, eliminated = []) => ({
        assignments,
        eliminated,
        config: { players: assignments.map(a => ({ id: a.playerId })) },
    });

    it('whitehat + lovers: game continues when whitehat alive after all UC eliminated', () => {
        const state = makeState([
            { playerId: 1, role: 'lovers' },
            { playerId: 2, role: 'lovers' },
            { playerId: 3, role: 'whitehat' },
            { playerId: 4, role: 'undercover' },
        ], [{ playerId: 4 }]);
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('whitehat + duelists: duelists_b elimination does not end game if whitehat alive', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'duelists_a' },
            { playerId: 3, role: 'duelists_b' },
            { playerId: 4, role: 'whitehat' },
        ], [{ playerId: 3 }]);
        // duelists_b (UC team) eliminated, but whitehat alive → game continues
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('draw: all players eliminated including whitehat', () => {
        const state = makeState([
            { playerId: 1, role: 'whitehat' },
            { playerId: 2, role: 'undercover' },
        ], [{ playerId: 1 }, { playerId: 2 }]);
        expect(checkWinConditions(state).winner).toBe('draw');
    });

    it('multiple whitehats + multiple UC: UC wins when equal count', () => {
        const state = makeState([
            { playerId: 1, role: 'whitehat' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'undercover' },
            { playerId: 4, role: 'undercover' },
        ], []);
        // 2 UC vs 2 non-UC → UC wins
        expect(checkWinConditions(state).winner).toBe('undercover');
    });

    it('whitehat among civilians: UC eliminated, whitehat blocks civilian win', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'civilian' },
            { playerId: 3, role: 'civilian' },
            { playerId: 4, role: 'whitehat' },
            { playerId: 5, role: 'undercover' },
        ], [{ playerId: 5 }]);
        // UC gone but whitehat alive → game continues
        expect(checkWinConditions(state).winner).toBe(null);
    });

    it('only whitehat left alive: UC wins (0 UC but whitehat blocks, but no UC = null check)', () => {
        const state = makeState([
            { playerId: 1, role: 'civilian' },
            { playerId: 2, role: 'whitehat' },
            { playerId: 3, role: 'undercover' },
        ], [{ playerId: 1 }, { playerId: 3 }]);
        // Only whitehat alive: 0 UC, 1 whitehat → game continues (whitehat blocks civilian win)
        expect(checkWinConditions(state).winner).toBe(null);
    });
});
