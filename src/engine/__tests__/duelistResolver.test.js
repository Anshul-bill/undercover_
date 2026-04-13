import { describe, it, expect } from 'vitest';
import {
  isDuelist,
  getDuelists,
  resolveDuelistElimination,
} from '../duelistResolver.js';

describe('isDuelist', () => {
  it('returns true for a player with duelists_a role', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'duelists_b' },
      ],
    };
    expect(isDuelist(1, state)).toBe(true);
  });

  it('returns true for a player with duelists_b role', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 2, role: 'duelists_b' },
      ],
    };
    expect(isDuelist(2, state)).toBe(true);
  });

  it('returns false for a non-duelist player', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 2, role: 'undercover' },
      ],
    };
    expect(isDuelist(1, state)).toBe(false);
  });

  it('handles string UID duelists', () => {
    const state = {
      assignments: [
        { playerId: 'uid_duelist', role: 'duelists_a' },
        { playerId: 2, role: 'civilian' },
      ],
    };
    expect(isDuelist('uid_duelist', state)).toBe(true);
  });
});

describe('getDuelists', () => {
  it('returns both duelists from the state', () => {
    const state = {
      specialState: { duelist_a_id: 1, duelist_b_id: 3 },
    };
    const result = getDuelists(state);
    expect(result.duelistA).toBe(1);
    expect(result.duelistB).toBe(3);
  });

  it('handles mixed ID types for duelists', () => {
    const state = {
      specialState: { duelist_a_id: 1, duelist_b_id: 'uid_b' },
    };
    const result = getDuelists(state);
    expect(result.duelistA).toBe(1);
    expect(result.duelistB).toBe('uid_b');
  });

  it('returns nulls when there are no duelists', () => {
    const state = {
      specialState: { duelist_a_id: null, duelist_b_id: null },
    };
    const result = getDuelists(state);
    expect(result.duelistA).toBeNull();
    expect(result.duelistB).toBeNull();
  });
});

describe('resolveDuelistElimination', () => {
  it('returns correct deltas when duelist A is eliminated and B is alive', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'duelists_b' },
      ],
      eliminated: [],
      specialState: { duelist_a_id: 1, duelist_b_id: 3 },
    };
    const result = resolveDuelistElimination(1, state);
    expect(result.eliminatedDelta).toBe(-2);
    expect(result.otherDelta).toBe(2);
    expect(result.otherId).toBe(3);
  });

  it('returns correct deltas when duelist B is eliminated and A is alive', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'duelists_b' },
      ],
      eliminated: [],
      specialState: { duelist_a_id: 1, duelist_b_id: 3 },
    };
    const result = resolveDuelistElimination(3, state);
    expect(result.eliminatedDelta).toBe(-2);
    expect(result.otherDelta).toBe(2);
    expect(result.otherId).toBe(1);
  });

  it('returns zero deltas when duelist A is eliminated after B is already eliminated', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'duelists_b' },
      ],
      eliminated: [{ playerId: 3 }],
      specialState: { duelist_a_id: 1, duelist_b_id: 3 },
    };
    const result = resolveDuelistElimination(1, state);
    expect(result.eliminatedDelta).toBe(0);
    expect(result.otherDelta).toBe(0);
    expect(result.otherId).toBeNull();
  });

  it('returns zero deltas when a non-duelist player is eliminated', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'duelists_b' },
      ],
      eliminated: [],
      specialState: { duelist_a_id: 1, duelist_b_id: 3 },
    };
    const result = resolveDuelistElimination(2, state);
    expect(result.eliminatedDelta).toBe(0);
    expect(result.otherDelta).toBe(0);
    expect(result.otherId).toBeNull();
  });

  it('handles mixed IDs: duelist A is integer 1, duelist B is string "uid2"', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 'uid2', role: 'duelists_b' },
        { playerId: 3, role: 'civilian' },
      ],
      eliminated: [],
      specialState: { duelist_a_id: 1, duelist_b_id: 'uid2' },
    };
    const result = resolveDuelistElimination(1, state);
    expect(result.eliminatedDelta).toBe(-2);
    expect(result.otherDelta).toBe(2);
    expect(result.otherId).toBe('uid2');
  });

  it('detects B is already eliminated when eliminated entry has string playerId', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 'uid2', role: 'duelists_b' },
        { playerId: 3, role: 'civilian' },
      ],
      eliminated: [{ playerId: 'uid2' }],
      specialState: { duelist_a_id: 1, duelist_b_id: 'uid2' },
    };
    const result = resolveDuelistElimination(1, state);
    expect(result.eliminatedDelta).toBe(0);
    expect(result.otherDelta).toBe(0);
    expect(result.otherId).toBeNull();
  });

  it('handles eliminating string UID duelist when other is an integer', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'duelists_a' },
        { playerId: 'uid2', role: 'duelists_b' },
        { playerId: 3, role: 'civilian' },
      ],
      eliminated: [],
      specialState: { duelist_a_id: 1, duelist_b_id: 'uid2' },
    };
    const result = resolveDuelistElimination('uid2', state);
    expect(result.eliminatedDelta).toBe(-2);
    expect(result.otherDelta).toBe(2);
    expect(result.otherId).toBe(1);
  });
});
