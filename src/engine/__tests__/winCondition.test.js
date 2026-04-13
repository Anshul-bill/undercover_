import { describe, it, expect } from 'vitest';
import {
  isCivilianTeam,
  isUndercoverTeam,
  checkWinConditions,
} from '../winCondition.js';

describe('isCivilianTeam', () => {
  const civilianRoles = [
    'civilian',
    'joyfool',
    'boomerang',
    'goddess',
    'ghost',
    'lovers',
    'mrmeme',
    'revenger',
    'falafelvendor',
    'duelists_a',
  ];

  civilianRoles.forEach((role) => {
    it(`returns true for "${role}"`, () => {
      expect(isCivilianTeam(role)).toBe(true);
    });
  });

  it('returns false for "undercover"', () => {
    expect(isCivilianTeam('undercover')).toBe(false);
  });

  it('returns false for "duelists_b"', () => {
    expect(isCivilianTeam('duelists_b')).toBe(false);
  });

  it('returns false for "whitehat"', () => {
    expect(isCivilianTeam('whitehat')).toBe(false);
  });
});

describe('isUndercoverTeam', () => {
  it('returns true for "undercover"', () => {
    expect(isUndercoverTeam('undercover')).toBe(true);
  });

  it('returns true for "duelists_b"', () => {
    expect(isUndercoverTeam('duelists_b')).toBe(true);
  });

  it('returns false for "civilian"', () => {
    expect(isUndercoverTeam('civilian')).toBe(false);
  });

  it('returns false for "whitehat"', () => {
    expect(isUndercoverTeam('whitehat')).toBe(false);
  });

  it('returns false for "ghost"', () => {
    expect(isUndercoverTeam('ghost')).toBe(false);
  });
});

describe('checkWinConditions', () => {
  it('returns civilians win when all undercover players are eliminated and no whitehat exists', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'undercover' },
        { playerId: 4, role: 'civilian' },
      ],
      eliminated: [{ playerId: 3 }],
    };
    const result = checkWinConditions(state);
    expect(result.winner).toBe('civilians');
    expect(result.winnerPlayerIds).toEqual(expect.arrayContaining([1, 2, 4]));
  });

  it('returns undercover win when UC count >= remaining non-UC count', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 2, role: 'undercover' },
        { playerId: 3, role: 'undercover' },
        { playerId: 4, role: 'civilian' },
      ],
      eliminated: [{ playerId: 1 }, { playerId: 4 }],
    };
    const result = checkWinConditions(state);
    expect(result.winner).toBe('undercover');
    expect(result.winnerPlayerIds).toEqual(expect.arrayContaining([2, 3]));
  });

  it('returns draw when there are 0 active players', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 2, role: 'undercover' },
      ],
      eliminated: [{ playerId: 1 }, { playerId: 2 }],
    };
    const result = checkWinConditions(state);
    expect(result.winner).toBe('draw');
  });

  it('returns null winner when the game should continue', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'undercover' },
        { playerId: 4, role: 'civilian' },
      ],
      eliminated: [],
    };
    const result = checkWinConditions(state);
    expect(result.winner).toBeNull();
  });

  it('handles mixed IDs: remote player (string UID) as undercover who is eliminated → civilians win', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 'firebase_uid_abc', role: 'undercover' },
        { playerId: 2, role: 'civilian' },
        { playerId: 3, role: 'civilian' },
      ],
      eliminated: [{ playerId: 'firebase_uid_abc' }],
    };
    const result = checkWinConditions(state);
    expect(result.winner).toBe('civilians');
    expect(result.winnerPlayerIds).toEqual(expect.arrayContaining([1, 2, 3]));
    expect(result.winnerPlayerIds).not.toContain('firebase_uid_abc');
  });

  it('handles mixed IDs in eliminated array with string playerId matching assignment', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'civilian' },
        { playerId: 'uid_uc_1', role: 'undercover' },
        { playerId: 'uid_civ_2', role: 'civilian' },
        { playerId: 3, role: 'civilian' },
      ],
      eliminated: [{ playerId: 'uid_uc_1' }],
    };
    const result = checkWinConditions(state);
    expect(result.winner).toBe('civilians');
    expect(result.winnerPlayerIds).toEqual(
      expect.arrayContaining([1, 'uid_civ_2', 3])
    );
  });

  it('returns undercover win with mixed IDs when UC outnumbers remaining civilians', () => {
    const state = {
      assignments: [
        { playerId: 1, role: 'undercover' },
        { playerId: 'uid_uc_2', role: 'undercover' },
        { playerId: 'uid_civ_1', role: 'civilian' },
        { playerId: 3, role: 'civilian' },
      ],
      eliminated: [{ playerId: 'uid_civ_1' }, { playerId: 3 }],
    };
    const result = checkWinConditions(state);
    expect(result.winner).toBe('undercover');
    expect(result.winnerPlayerIds).toEqual(
      expect.arrayContaining([1, 'uid_uc_2'])
    );
  });
});
