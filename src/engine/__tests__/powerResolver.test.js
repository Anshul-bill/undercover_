import { describe, it, expect } from 'vitest';
import { resolvePower, rollFalafelEffect } from '../powerResolver.js';

describe('resolvePower - WHITEHAT_GUESS', () => {
  const baseState = {
    assignments: [
      { playerId: 1, role: 'civilian', word: 'apple' },
      { playerId: 2, role: 'undercover', word: 'pear' },
      { playerId: 3, role: 'whitehat', word: null },
    ],
    wordPair: { civilian: 'apple', undercover: 'pear' },
  };

  it('returns correct: true for an exact match guess', () => {
    const result = resolvePower('WHITEHAT_GUESS', baseState, { guess: 'apple' });
    expect(result.correct).toBe(true);
  });

  it('returns correct: true for a case-insensitive guess', () => {
    const result = resolvePower('WHITEHAT_GUESS', baseState, { guess: 'Apple' });
    expect(result.correct).toBe(true);
  });

  it('returns correct: true for a guess with leading/trailing whitespace', () => {
    const result = resolvePower('WHITEHAT_GUESS', baseState, { guess: '  apple  ' });
    expect(result.correct).toBe(true);
  });

  it('returns correct: false for a wrong guess', () => {
    const result = resolvePower('WHITEHAT_GUESS', baseState, { guess: 'banana' });
    expect(result.correct).toBe(false);
  });

  it('returns correct: false for the undercover word', () => {
    const result = resolvePower('WHITEHAT_GUESS', baseState, { guess: 'pear' });
    expect(result.correct).toBe(false);
  });

  it('returns correct: false for an empty string guess', () => {
    const result = resolvePower('WHITEHAT_GUESS', baseState, { guess: '' });
    expect(result.correct).toBe(false);
  });

  it('returns correct: true for a guess with mixed case and whitespace', () => {
    const result = resolvePower('WHITEHAT_GUESS', baseState, { guess: '  APPLE  ' });
    expect(result.correct).toBe(true);
  });
});

describe('rollFalafelEffect', () => {
  const VALID_EFFECTS = [
    'SHIELD',
    'GOLDEN_SEED',
    'DOUBLE_VOTE',
    'FOOD_POISON',
    'BURNT_BILL',
    'THE_TARGET',
  ];

  it('returns a string', () => {
    const result = rollFalafelEffect();
    expect(typeof result).toBe('string');
  });

  it('returns one of the 6 valid falafel effects', () => {
    const result = rollFalafelEffect();
    expect(VALID_EFFECTS).toContain(result);
  });

  it('always returns a valid effect across many rolls', () => {
    for (let i = 0; i < 100; i++) {
      const result = rollFalafelEffect();
      expect(VALID_EFFECTS).toContain(result);
    }
  });

  it('produces at least 2 different effects over many rolls (not stuck on one)', () => {
    const results = new Set();
    for (let i = 0; i < 200; i++) {
      results.add(rollFalafelEffect());
    }
    // With 6 possible effects and 200 rolls, we should see at least 2 different ones
    expect(results.size).toBeGreaterThanOrEqual(2);
  });
});
