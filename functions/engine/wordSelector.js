const DIFFICULTY_MAP = { easy: 1, medium: 2, hard: 3 };

function selectWordPair(wordPairs, currentSessionId, wordUsageMap = {}, difficulty = 'mixed') {
    if (!wordPairs || wordPairs.length === 0) {
        throw new Error('No word pairs available');
    }

    let filteredPairs = wordPairs;
    if (difficulty !== 'mixed' && DIFFICULTY_MAP[difficulty]) {
        const level = DIFFICULTY_MAP[difficulty];
        const diffFiltered = wordPairs.filter(p => p.difficulty === level);
        if (diffFiltered.length > 0) filteredPairs = diffFiltered;
    }

    const pairsWithUsage = filteredPairs.map(p => ({
        ...p,
        timesPlayed: wordUsageMap[p.id]?.timesPlayed ?? 0,
        lastPlayedSession: wordUsageMap[p.id]?.lastPlayedSession ?? null,
    }));

    const unused = pairsWithUsage.filter(p => p.lastPlayedSession !== currentSessionId);
    const pool = unused.length > 0 ? unused : pairsWithUsage;

    const sorted = [...pool].sort((a, b) => a.timesPlayed - b.timesPlayed);
    const quartileSize = Math.max(1, Math.floor(sorted.length * 0.25));
    const quartile = sorted.slice(0, quartileSize);

    const selected = quartile[Math.floor(Math.random() * quartile.length)];
    return { id: selected.id, civilian: selected.civilian, undercover: selected.undercover, category: selected.category };
}

module.exports = { selectWordPair };
