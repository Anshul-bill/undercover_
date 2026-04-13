/**
 * @module wordSelector
 * Selects a word pair for the current session from available pairs.
 * Now supports difficulty filtering.
 */

const DIFFICULTY_MAP = { easy: 1, medium: 2, hard: 3 };

/**
 * Selects a word pair from the available pairs, preferring least-played.
 * @param {Array} wordPairs - All available word pairs (read-only)
 * @param {string} currentSessionId
 * @param {Object} wordUsageMap
 * @param {string} difficulty - 'easy' | 'medium' | 'hard' | 'mixed'
 * @returns {Object} The selected word pair
 */
export function selectWordPair(wordPairs, currentSessionId, wordUsageMap = {}, difficulty = 'mixed') {
    if (!wordPairs || wordPairs.length === 0) {
        throw new Error('No word pairs available');
    }

    // Filter by difficulty if not mixed
    let filteredPairs = wordPairs;
    if (difficulty !== 'mixed' && DIFFICULTY_MAP[difficulty]) {
        const level = DIFFICULTY_MAP[difficulty];
        const diffFiltered = wordPairs.filter(p => p.difficulty === level);
        if (diffFiltered.length > 0) {
            filteredPairs = diffFiltered;
        }
        // Fall back to all pairs if no matches for the difficulty
    }

    // Merge persisted usage data
    const pairsWithUsage = filteredPairs.map(p => ({
        ...p,
        timesPlayed: wordUsageMap[p.id]?.timesPlayed ?? 0,
        lastPlayedSession: wordUsageMap[p.id]?.lastPlayedSession ?? null,
    }));

    // Filter out pairs used this session
    const unused = pairsWithUsage.filter(p => p.lastPlayedSession !== currentSessionId);
    const pool = unused.length > 0 ? unused : pairsWithUsage;

    // Sort by times played (ascending), pick from least-played quartile
    const sorted = [...pool].sort((a, b) => a.timesPlayed - b.timesPlayed);
    const quartileSize = Math.max(1, Math.floor(sorted.length * 0.25));
    const quartile = sorted.slice(0, quartileSize);

    // Random pick from the least-played quartile
    const selected = quartile[Math.floor(Math.random() * quartile.length)];

    return {
        id: selected.id,
        civilian: selected.civilian,
        undercover: selected.undercover,
        category: selected.category,
    };
}
