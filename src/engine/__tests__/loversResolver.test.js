import { describe, it, expect } from 'vitest';
import { getPartner, getAutoEliminatePartner } from '../loversResolver.js';

describe('getPartner', () => {
  it('returns lover B when lover A is the given playerId', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [],
    };
    expect(getPartner(1, state)).toBe(2);
  });

  it('returns lover A when lover B is the given playerId', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [],
    };
    expect(getPartner(2, state)).toBe(1);
  });

  it('returns null when playerId is not a lover', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [],
    };
    expect(getPartner(3, state)).toBeNull();
  });

  it('returns null when both lover IDs are null (no lovers in game)', () => {
    const state = {
      specialState: { loversAId: null, loversBId: null },
      eliminated: [],
    };
    expect(getPartner(1, state)).toBeNull();
  });

  it('handles mixed IDs: loversAId is integer 1, loversBId is string "uid2"', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 'uid2' },
      eliminated: [],
    };
    expect(getPartner(1, state)).toBe('uid2');
    expect(getPartner('uid2', state)).toBe(1);
  });

  it('handles both lovers being string UIDs', () => {
    const state = {
      specialState: { loversAId: 'uid_a', loversBId: 'uid_b' },
      eliminated: [],
    };
    expect(getPartner('uid_a', state)).toBe('uid_b');
    expect(getPartner('uid_b', state)).toBe('uid_a');
  });
});

describe('getAutoEliminatePartner', () => {
  it('returns lover B when lover A is eliminated and B is still alive', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [],
    };
    expect(getAutoEliminatePartner(1, state)).toBe(2);
  });

  it('returns lover A when lover B is eliminated and A is still alive', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [],
    };
    expect(getAutoEliminatePartner(2, state)).toBe(1);
  });

  it('returns null when lover A is eliminated but B is already eliminated', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [{ playerId: 2 }],
    };
    expect(getAutoEliminatePartner(1, state)).toBeNull();
  });

  it('returns null when lover B is eliminated but A is already eliminated', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [{ playerId: 1 }],
    };
    expect(getAutoEliminatePartner(2, state)).toBeNull();
  });

  it('returns null when both lover IDs are null', () => {
    const state = {
      specialState: { loversAId: null, loversBId: null },
      eliminated: [],
    };
    expect(getAutoEliminatePartner(1, state)).toBeNull();
  });

  it('returns null when the eliminated player is not a lover', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 2 },
      eliminated: [],
    };
    expect(getAutoEliminatePartner(5, state)).toBeNull();
  });

  it('handles mixed IDs: loversAId is 1, loversBId is "uid2", A eliminated → returns "uid2"', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 'uid2' },
      eliminated: [],
    };
    expect(getAutoEliminatePartner(1, state)).toBe('uid2');
  });

  it('handles mixed IDs: string UID lover eliminated, integer partner still alive', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 'uid2' },
      eliminated: [],
    };
    expect(getAutoEliminatePartner('uid2', state)).toBe(1);
  });

  it('handles mixed IDs: string UID lover eliminated, integer partner already eliminated', () => {
    const state = {
      specialState: { loversAId: 1, loversBId: 'uid2' },
      eliminated: [{ playerId: 1 }],
    };
    expect(getAutoEliminatePartner('uid2', state)).toBeNull();
  });

  it('handles string UID in eliminated array matching string lover ID', () => {
    const state = {
      specialState: { loversAId: 'uid_a', loversBId: 'uid_b' },
      eliminated: [{ playerId: 'uid_b' }],
    };
    expect(getAutoEliminatePartner('uid_a', state)).toBeNull();
  });
});
