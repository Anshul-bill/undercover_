import { describe, it, expect } from 'vitest';
import {
  isGhostPlayer,
  getGhostVoters,
  ghostContributedToKill,
} from '../ghostResolver.js';

function makeVote(voterId, targetId, round, overrides = {}) {
  return {
    voterId,
    targetId,
    round,
    isGhostVote: false,
    timestamp: Date.now(),
    ...overrides,
  };
}

describe('isGhostPlayer', () => {
  it('returns true when the playerId is in the ghostPlayers array', () => {
    const state = {
      specialState: { ghostPlayers: [2, 5, 7] },
    };
    expect(isGhostPlayer(5, state)).toBe(true);
  });

  it('returns false when the playerId is not in the ghostPlayers array', () => {
    const state = {
      specialState: { ghostPlayers: [2, 5, 7] },
    };
    expect(isGhostPlayer(3, state)).toBe(false);
  });

  it('returns true when ghostPlayers contains a string UID and we check with the same UID', () => {
    const state = {
      specialState: { ghostPlayers: [1, 'uid1', 3] },
    };
    expect(isGhostPlayer('uid1', state)).toBe(true);
  });

  it('returns false when ghostPlayers is empty', () => {
    const state = {
      specialState: { ghostPlayers: [] },
    };
    expect(isGhostPlayer(1, state)).toBe(false);
  });

  it('handles mixed integer and string ghost players correctly', () => {
    const state = {
      specialState: { ghostPlayers: [1, 'firebase_ghost_uid', 3] },
    };
    expect(isGhostPlayer(1, state)).toBe(true);
    expect(isGhostPlayer('firebase_ghost_uid', state)).toBe(true);
    expect(isGhostPlayer(3, state)).toBe(true);
    expect(isGhostPlayer(2, state)).toBe(false);
    expect(isGhostPlayer('other_uid', state)).toBe(false);
  });
});

describe('getGhostVoters', () => {
  it('returns the list of ghost player IDs from state', () => {
    const state = {
      specialState: { ghostPlayers: [2, 5] },
    };
    const result = getGhostVoters(state);
    expect(result).toEqual(expect.arrayContaining([2, 5]));
  });

  it('returns an empty array when there are no ghost players', () => {
    const state = {
      specialState: { ghostPlayers: [] },
    };
    const result = getGhostVoters(state);
    expect(result).toEqual([]);
  });

  it('returns mixed-type IDs when ghostPlayers contains both integers and strings', () => {
    const state = {
      specialState: { ghostPlayers: [1, 'uid_ghost'] },
    };
    const result = getGhostVoters(state);
    expect(result).toContain(1);
    expect(result).toContain('uid_ghost');
  });
});

describe('ghostContributedToKill', () => {
  it('returns true when the ghost voted for the eliminated player in the current round', () => {
    const votes = [
      makeVote(5, 3, 1, { isGhostVote: true }),
      makeVote(1, 3, 1),
      makeVote(2, 3, 1),
    ];
    expect(ghostContributedToKill(votes, 3, 5, 1)).toBe(true);
  });

  it('returns true with mixed IDs: ghost has string UID, voted for integer target', () => {
    const votes = [
      makeVote('ghost_uid', 3, 1, { isGhostVote: true }),
      makeVote(1, 3, 1),
      makeVote(2, 3, 1),
    ];
    // parseId normalizes, so integer target 3 should match
    expect(ghostContributedToKill(votes, 3, 'ghost_uid', 1)).toBe(true);
  });

  it('returns true when ghost with integer ID votes for a string UID target', () => {
    const votes = [
      makeVote(5, 'uid_target', 2, { isGhostVote: true }),
      makeVote(1, 'uid_target', 2),
    ];
    expect(ghostContributedToKill(votes, 'uid_target', 5, 2)).toBe(true);
  });

  it('returns false when the ghost voted in a different round', () => {
    const votes = [
      makeVote(5, 3, 1, { isGhostVote: true }),
      makeVote(1, 3, 2),
      makeVote(2, 3, 2),
    ];
    // Ghost voted in round 1 but we're checking round 2
    expect(ghostContributedToKill(votes, 3, 5, 2)).toBe(false);
  });

  it('returns false when ghostPlayerId is null', () => {
    const votes = [
      makeVote(1, 3, 1),
      makeVote(2, 3, 1),
    ];
    expect(ghostContributedToKill(votes, 3, null, 1)).toBe(false);
  });

  it('returns false when the ghost voted for a different target', () => {
    const votes = [
      makeVote(5, 4, 1, { isGhostVote: true }),
      makeVote(1, 3, 1),
      makeVote(2, 3, 1),
    ];
    expect(ghostContributedToKill(votes, 3, 5, 1)).toBe(false);
  });

  it('returns false when there are no votes at all', () => {
    expect(ghostContributedToKill([], 3, 5, 1)).toBe(false);
  });
});
