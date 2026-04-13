const { shuffle } = require('./utils.js');

function assignRoles(players, enabledRoles, undercoverCount = 1, options = {}) {
    const roleSlots = [];

    const whitehatEnabled = enabledRoles.includes('whitehat');
    const minUC = whitehatEnabled ? 0 : 1;
    const whReserve = whitehatEnabled ? Math.max(1, options.whitehatCount || 1) : 0;
    const ucMax = Math.floor((players.length - 1) / 2);
    const ucMaxWithWH = whitehatEnabled ? Math.max(0, Math.floor(players.length / 2) - whReserve) : ucMax;
    const ucCount = Math.max(minUC, Math.min(undercoverCount, ucMaxWithWH));
    for (let i = 0; i < ucCount; i++) {
        roleSlots.push({ role: 'undercover' });
    }

    const pairRoles = [];
    if (enabledRoles.includes('lovers')) {
        pairRoles.push('lovers');
        roleSlots.push({ role: 'lovers', pairGroup: 'lovers' });
        roleSlots.push({ role: 'lovers', pairGroup: 'lovers' });
    }
    if (enabledRoles.includes('duelists')) {
        pairRoles.push('duelists');
        roleSlots.push({ role: 'duelists_a', pairGroup: 'duelists' });
        roleSlots.push({ role: 'duelists_b', pairGroup: 'duelists' });
    }

    const singleRoles = enabledRoles.filter(r => !['lovers', 'duelists', 'mrmeme', 'whitehat'].includes(r));
    for (const role of singleRoles) {
        roleSlots.push({ role });
    }

    if (whitehatEnabled) {
        const maxWH = Math.max(1, Math.floor(players.length / 2) - ucCount);
        const whCount = Math.min(options.whitehatCount || 1, maxWH);
        for (let i = 0; i < whCount; i++) {
            roleSlots.push({ role: 'whitehat' });
        }
    }

    const civilianCount = players.length - roleSlots.length;
    for (let i = 0; i < civilianCount; i++) {
        roleSlots.push({ role: 'civilian' });
    }

    const shuffledPlayers = shuffle([...players]);
    const shuffledRoles = shuffle(roleSlots);

    const assignments = shuffledPlayers.map((player, i) => ({
        playerId: player.id,
        role: shuffledRoles[i].role,
        _pairGroup: shuffledRoles[i].pairGroup || null,
    }));

    for (const pairName of pairRoles) {
        const group = pairName === 'duelists' ? 'duelists' : pairName;
        const members = assignments.filter(a => a._pairGroup === group);
        if (members.length === 2) {
            members[0].partnerId = members[1].playerId;
            members[1].partnerId = members[0].playerId;
            if (group === 'duelists') {
                members[0].duelistRivalId = members[1].playerId;
                members[1].duelistRivalId = members[0].playerId;
            }
            if (group === 'lovers') {
                members[0].loversPartnerId = members[1].playerId;
                members[1].loversPartnerId = members[0].playerId;
            }
        }
    }

    for (const a of assignments) { delete a._pairGroup; }

    const finalCivilianCount = assignments.filter(a => a.role === 'civilian').length;
    return {
        assignments,
        warning: finalCivilianCount < 2 ? 'LOW_CIVILIAN_COUNT' : null,
    };
}

module.exports = { assignRoles };
