/**
 * @module roleAssigner
 * Role assignment engine for Undercover game.
 * Updated: mrmeme is no longer assigned as a role (it's a round modifier).
 */

import { shuffle } from './utils.js';

/**
 * Assigns roles to players based on enabled roles.
 * @param {Array<{id: number, name: string}>} players
 * @param {string[]} enabledRoles - IDs of enabled optional roles
 * @param {number} [undercoverCount=1]
 * @param {Object} [options={}] - { whitehatCount: number }
 * @returns {{assignments: Array, warning: string|null}}
 */
export function assignRoles(players, enabledRoles, undercoverCount = 1, options = {}) {
    const roleSlots = [];

    // Undercover(s) — allow 0 when Whitehat is enabled (pure deduction mode)
    // Invariant: UC + WH <= floor(n / 2) (civilian-team roles count as civilians)
    const whitehatEnabled = enabledRoles.includes('whitehat');
    const minUC = whitehatEnabled ? 0 : 1;
    const whReserve = whitehatEnabled ? Math.max(1, options.whitehatCount || 1) : 0;
    const ucMax = Math.floor((players.length - 1) / 2);
    const ucMaxWithWH = whitehatEnabled ? Math.max(0, Math.floor(players.length / 2) - whReserve) : ucMax;
    const ucCount = Math.max(minUC, Math.min(undercoverCount, ucMaxWithWH));
    for (let i = 0; i < ucCount; i++) {
        roleSlots.push({ role: 'undercover' });
    }

    // Pair roles (need partner linking after zip)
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

    // Single optional roles (mrmeme excluded — it's a round modifier, not an assigned role)
    // Process whitehat LAST so we know how many other role slots are consumed
    const singleRoles = enabledRoles.filter(r => !['lovers', 'duelists', 'mrmeme', 'whitehat'].includes(r));
    for (const role of singleRoles) {
        roleSlots.push({ role });
    }

    // Whitehat: added last — UC + WH <= floor(n / 2)
    if (whitehatEnabled) {
        const maxWH = Math.max(1, Math.floor(players.length / 2) - ucCount);
        const whCount = Math.min(options.whitehatCount || 1, maxWH);
        for (let i = 0; i < whCount; i++) {
            roleSlots.push({ role: 'whitehat' });
        }
    }

    // Fill remaining slots with civilians
    const civilianCount = players.length - roleSlots.length;
    for (let i = 0; i < civilianCount; i++) {
        roleSlots.push({ role: 'civilian' });
    }

    // Independently shuffle both arrays
    const shuffledPlayers = shuffle([...players]);
    const shuffledRoles = shuffle(roleSlots);

    // Zip them together
    const assignments = shuffledPlayers.map((player, i) => ({
        playerId: player.id,
        role: shuffledRoles[i].role,
        _pairGroup: shuffledRoles[i].pairGroup || null,
    }));

    // Link partners for pair roles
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

    // Clean up temporary _pairGroup field
    for (const a of assignments) {
        delete a._pairGroup;
    }

    const finalCivilianCount = assignments.filter(a => a.role === 'civilian').length;
    return {
        assignments,
        warning: finalCivilianCount < 2 ? 'LOW_CIVILIAN_COUNT' : null,
    };
}
