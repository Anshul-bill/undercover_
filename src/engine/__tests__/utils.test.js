import { describe, it, expect } from 'vitest';
import { parseId, shuffle } from '../utils.js';

describe('parseId', () => {
  it('returns an integer unchanged when given an integer input', () => {
    expect(parseId(1)).toBe(1);
  });

  it('converts a numeric string "2" to the number 2', () => {
    const result = parseId('2');
    expect(result).toBe(2);
    expect(typeof result).toBe('number');
  });

  it('preserves a Firebase UID string that contains non-digit characters', () => {
    const uid = 'abc123xyz';
    const result = parseId(uid);
    expect(result).toBe('abc123xyz');
    expect(typeof result).toBe('string');
  });

  it('preserves a mixed alphanumeric string like "123abc" (not all digits)', () => {
    const result = parseId('123abc');
    expect(result).toBe('123abc');
    expect(typeof result).toBe('string');
  });

  it('converts "0" to the number 0', () => {
    const result = parseId('0');
    expect(result).toBe(0);
    expect(typeof result).toBe('number');
  });

  it('returns undefined when given undefined', () => {
    expect(parseId(undefined)).toBeUndefined();
  });

  it('returns null when given null', () => {
    expect(parseId(null)).toBeNull();
  });

  it('converts a large numeric string to a number', () => {
    const result = parseId('999999');
    expect(result).toBe(999999);
    expect(typeof result).toBe('number');
  });

  it('preserves a string with only special characters', () => {
    const result = parseId('---');
    expect(result).toBe('---');
    expect(typeof result).toBe('string');
  });

  it('preserves a realistic Firebase UID', () => {
    const uid = 'Xk9fZpL2mQhR7wYvT3nA';
    const result = parseId(uid);
    expect(result).toBe(uid);
    expect(typeof result).toBe('string');
  });
});

describe('shuffle', () => {
  it('returns an array that is not the same reference as the input', () => {
    const original = [1, 2, 3, 4, 5];
    const result = shuffle(original);
    expect(result).not.toBe(original);
  });

  it('returns an array of the same length', () => {
    const original = [1, 2, 3, 4, 5];
    const result = shuffle(original);
    expect(result).toHaveLength(original.length);
  });

  it('contains all the same elements as the original', () => {
    const original = [1, 2, 3, 4, 5];
    const result = shuffle(original);
    expect(result.sort()).toEqual(original.sort());
  });

  it('does not mutate the original array', () => {
    const original = [1, 2, 3, 4, 5];
    const copy = [...original];
    shuffle(original);
    expect(original).toEqual(copy);
  });

  it('handles an empty array', () => {
    const result = shuffle([]);
    expect(result).toEqual([]);
  });

  it('handles a single-element array', () => {
    const result = shuffle([42]);
    expect(result).toEqual([42]);
  });

  it('works with mixed-type ID arrays (integers and strings)', () => {
    const original = [1, 'abc123', 2, 'xyz789', 3];
    const result = shuffle(original);
    expect(result).toHaveLength(5);
    expect(result.sort()).toEqual(original.sort());
  });
});
