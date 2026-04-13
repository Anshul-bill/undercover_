import { describe, it, expect } from 'vitest';
import { tallyVotes, getDecidingVoter } from '../voteCounter.js';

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

describe('tallyVotes', () => {
  it('determines a basic majority when one player has the most votes', () => {
    const votes = [
      makeVote(1, 2, 1),
      makeVote(3, 2, 1),
      makeVote(4, 2, 1),
      makeVote(5, 3, 1),
    ];
    const result = tallyVotes(votes, 1);
    expect(result.result).toBe('MAJORITY');
    expect(result.eliminated).toBe(2);
  });

  it('detects a tie when two players have equal votes', () => {
    const votes = [
      makeVote(1, 2, 1),
      makeVote(3, 2, 1),
      makeVote(4, 5, 1),
      makeVote(6, 5, 1),
    ];
    const result = tallyVotes(votes, 1);
    expect(result.result).toBe('TIE');
    expect(result.tied).toEqual(expect.arrayContaining([2, 5]));
    expect(result.tied).toHaveLength(2);
  });

  it('returns a TIE with empty tied array when there are no votes', () => {
    const result = tallyVotes([], 1);
    expect(result.result).toBe('TIE');
    expect(result.tied).toEqual([]);
  });

  it('tallies correctly with mixed ID types (string UIDs and integer IDs)', () => {
    const votes = [
      makeVote('uid1', 2, 1),
      makeVote(3, 'uid2', 1),
      makeVote(4, 2, 1),
      makeVote('uid5', 2, 1),
    ];
    const result = tallyVotes(votes, 1);
    expect(result.eliminated).toBe(2);
    // Check the tally includes the correct target counts
    expect(result.tally[2]).toBe(3);
    expect(result.tally['uid2']).toBe(1);
  });

  describe('FOOD_POISON effect', () => {
    it('skips the vote of the falafelTarget player', () => {
      const votes = [
        makeVote(1, 3, 1),
        makeVote(2, 3, 1),
        makeVote(3, 4, 1), // player 3 is poisoned, vote should be skipped
        makeVote(4, 5, 1),
      ];
      const result = tallyVotes(votes, 1, {
        falafelEffect: 'FOOD_POISON',
        falafelTarget: 3,
      });
      // Player 3's vote for 4 should be skipped
      // Tally: 3 gets 2 votes, 5 gets 1 vote
      expect(result.eliminated).toBe(3);
    });

    it('skips the vote when falafelTarget is a string UID', () => {
      const votes = [
        makeVote('uid1', 3, 1), // uid1 is poisoned, vote should be skipped
        makeVote(2, 3, 1),
        makeVote(4, 3, 1),
        makeVote(5, 2, 1),
      ];
      const result = tallyVotes(votes, 1, {
        falafelEffect: 'FOOD_POISON',
        falafelTarget: 'uid1',
      });
      // uid1's vote skipped, so tally: 3 gets 2 votes, 2 gets 1 vote
      expect(result.eliminated).toBe(3);
    });
  });

  describe('DOUBLE_VOTE effect', () => {
    it('counts the falafelTarget voter\'s vote twice', () => {
      const votes = [
        makeVote(1, 3, 1), // player 1 is the falafelTarget, vote counts double
        makeVote(2, 4, 1),
        makeVote(5, 4, 1),
      ];
      const result = tallyVotes(votes, 1, {
        falafelEffect: 'DOUBLE_VOTE',
        falafelTarget: 1,
      });
      // Player 1 votes for 3 (counts as 2), players 2 and 5 vote for 4 (2 total)
      // Tie or 3 wins depends on implementation; 3 gets 2, 4 gets 2 → TIE
      expect(result.tally[3]).toBe(2);
      expect(result.tally[4]).toBe(2);
    });
  });

  describe('SHIELD effect', () => {
    it('protects the falafelTarget from elimination and eliminates 2nd highest', () => {
      const votes = [
        makeVote(1, 3, 1),
        makeVote(2, 3, 1),
        makeVote(4, 3, 1),
        makeVote(5, 6, 1),
        makeVote(7, 6, 1),
      ];
      const result = tallyVotes(votes, 1, {
        falafelEffect: 'SHIELD',
        falafelTarget: 3,
      });
      // Player 3 has most votes but is shielded; 6 is 2nd highest
      expect(result.eliminated).toBe(6);
    });

    it('returns PROTECTED result when there is no 2nd highest target', () => {
      const votes = [
        makeVote(1, 3, 1),
        makeVote(2, 3, 1),
        makeVote(4, 3, 1),
      ];
      const result = tallyVotes(votes, 1, {
        falafelEffect: 'SHIELD',
        falafelTarget: 3,
      });
      // Player 3 is shielded and there is no 2nd target
      expect(result.result).toBe('PROTECTED');
    });
  });

  describe('THE_TARGET effect', () => {
    it('doubles votes against the falafelTarget', () => {
      const votes = [
        makeVote(1, 3, 1),  // vote against 3 (falafelTarget) → counts as 2
        makeVote(2, 3, 1),  // vote against 3 (falafelTarget) → counts as 2
        makeVote(4, 5, 1),
        makeVote(6, 5, 1),
        makeVote(7, 5, 1),
      ];
      const result = tallyVotes(votes, 1, {
        falafelEffect: 'THE_TARGET',
        falafelTarget: 3,
      });
      // Votes against 3: 2 votes * 2 = 4 effective votes
      // Votes against 5: 3 votes
      expect(result.eliminated).toBe(3);
    });
  });

  describe('Boomerang effect', () => {
    it('redirects votes back to voters when the eliminated player is the boomerangPlayerId', () => {
      const votes = [
        makeVote(1, 3, 1),
        makeVote(2, 3, 1),
        makeVote(4, 3, 1),
        makeVote(5, 1, 1),
      ];
      const result = tallyVotes(votes, 1, { boomerangPlayerId: 3 });
      // Player 3 would be eliminated (3 votes), but boomerang redirects:
      // voters 1, 2, 4 each get 1 vote back. Player 1 also has 1 vote from player 5.
      // So player 1 gets 2 votes total, players 2 and 4 get 1 each.
      expect(result.eliminated).toBe(1);
    });

    it('handles boomerangPlayerId as a Firebase UID string', () => {
      const votes = [
        makeVote(1, 'uid_boom', 1),
        makeVote(2, 'uid_boom', 1),
        makeVote(4, 'uid_boom', 1),
        makeVote(5, 1, 1),
      ];
      const result = tallyVotes(votes, 1, { boomerangPlayerId: 'uid_boom' });
      // boomerang triggers for uid_boom; voters 1, 2, 4 each get a vote back
      // player 1 has 2 votes (one from redirect + one from player 5)
      expect(result.eliminated).toBe(1);
    });

    it('skips poisoned voter in boomerang redirect when combined with FOOD_POISON', () => {
      const votes = [
        makeVote(1, 3, 1),  // player 1 is poisoned → skipped
        makeVote(2, 3, 1),
        makeVote(4, 3, 1),
        makeVote(5, 2, 1),
      ];
      const result = tallyVotes(votes, 1, {
        boomerangPlayerId: 3,
        falafelEffect: 'FOOD_POISON',
        falafelTarget: 1,
      });
      // Player 1's vote is skipped (poisoned).
      // Player 3 gets 2 votes (from 2 and 4). Boomerang redirects to 2 and 4.
      // Player 2: 1 (redirect) + 1 (from player 5) = 2
      // Player 4: 1 (redirect)
      expect(result.eliminated).toBe(2);
    });
  });
});

describe('getDecidingVoter', () => {
  it('returns the voter who reached majority for the winning target', () => {
    const votes = [
      makeVote(1, 3, 1),
      makeVote(2, 3, 1),
      makeVote(4, 3, 1),
      makeVote(5, 6, 1),
    ];
    const result = getDecidingVoter(votes, 1);
    expect(typeof result).toBe('number');
    // The deciding voter is the one whose vote pushed player 3 to majority
    expect(result).not.toBeNull();
  });

  it('returns null when there are no votes', () => {
    const result = getDecidingVoter([], 1);
    expect(result).toBeNull();
  });

  it('works with mixed ID types in votes', () => {
    const votes = [
      makeVote('uid1', 3, 1),
      makeVote(2, 3, 1),
      makeVote('uid3', 3, 1),
      makeVote(4, 5, 1),
    ];
    const result = getDecidingVoter(votes, 1);
    // Should return a valid voter (could be string or number)
    expect(result).not.toBeNull();
  });
});
