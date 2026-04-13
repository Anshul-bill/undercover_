/**
 * @module balanceChecker
 * Role balance validation for Undercover game.
 * Returns illegal/warning/balanced status with violations, warnings, and good matches.
 */

import { ROLES } from '../data/roles.js';

/**
 * Checks role balance for the given configuration.
 * @param {string[]} enabledRoles - IDs of enabled optional roles
 * @param {number} playerCount - Total number of players
 * @param {number} undercoverCount - Number of undercovers
 * @returns {{status: string, violations: Array, warnings: Array, goodMatches: Array}}
 */
export function checkRoleBalance(enabledRoles, playerCount, undercoverCount) {
    const violations = [];
    const warnings = [];
    const goodMatches = [];

    // --- ILLEGAL CHECKS ---

    // Undercover count too high: ucCount > floor(playerCount / 2) - 1
    const maxUC = Math.floor(playerCount / 2) - 1;
    if (undercoverCount > maxUC) {
        violations.push({
            code: 'TOO_MANY_UNDERCOVER',
            message: `Too many Undercovers: ${undercoverCount} exceeds max of ${maxUC} for ${playerCount} players.`,
        });
    }

    // Pair/single roles that require minimum player counts
    for (const roleId of enabledRoles) {
        const role = ROLES[roleId];
        if (role && role.minPlayers && playerCount < role.minPlayers) {
            violations.push({
                code: 'MIN_PLAYERS_' + roleId.toUpperCase(),
                message: `${role.name} requires ${role.minPlayers}+ players.`,
            });
        }
    }

    // Goddess + high undercover count: ucCount >= ceil(playerCount / 3)
    if (enabledRoles.includes('goddess')) {
        const goddessThreshold = Math.ceil(playerCount / 3);
        if (undercoverCount >= goddessThreshold) {
            violations.push({
                code: 'GODDESS_HIGH_UC',
                message: `Goddess + ${undercoverCount} Undercovers is illegal (max ${goddessThreshold - 1} for ${playerCount} players).`,
            });
        }
    }

    // Calculate civilian slots
    let usedSlots = undercoverCount;
    for (const roleId of enabledRoles) {
        const role = ROLES[roleId];
        if (!role) continue;
        if (role.isRoundModifier) continue; // mrmeme doesn't consume a slot
        if (role.isPairRole) {
            usedSlots += 2;
        } else {
            usedSlots += 1;
        }
    }
    const civilianSlots = playerCount - usedSlots;
    if (civilianSlots <= 0) {
        violations.push({
            code: 'NO_CIVILIAN_SLOTS',
            message: `No Civilian slots remain (${civilianSlots} available). Remove some roles.`,
        });
    }

    // --- WARNING CHECKS ---

    // Goddess + moderate undercover count (below illegal but elevated)
    if (enabledRoles.includes('goddess') && !violations.some(v => v.code === 'GODDESS_HIGH_UC')) {
        if (undercoverCount >= 2) {
            warnings.push({
                code: 'GODDESS_MODERATE_UC',
                message: 'Goddess + multiple Undercovers gives tie advantage to Undercover team.',
            });
        }
    }

    // WhiteHat + Duelists
    if (enabledRoles.includes('whitehat') && enabledRoles.includes('duelists')) {
        warnings.push({
            code: 'WHITEHAT_DUELISTS',
            message: 'White Hat + Duelists is a difficult combination.',
        });
    }

    // Boomerang + Revenger
    if (enabledRoles.includes('boomerang') && enabledRoles.includes('revenger')) {
        warnings.push({
            code: 'BOOMERANG_REVENGER',
            message: 'Boomerang + Revenger causes back-to-back elimination events.',
        });
    }

    // Ghost + Falafel Vendor
    if (enabledRoles.includes('ghost') && enabledRoles.includes('falafelvendor')) {
        warnings.push({
            code: 'GHOST_FALAFEL',
            message: 'Ghost + Falafel Vendor creates complex vote interactions.',
        });
    }

    // --- GOOD MATCHES ---

    // WhiteHat + MrMeme: "The Silent Spy"
    if (enabledRoles.includes('whitehat') && enabledRoles.includes('mrmeme')) {
        goodMatches.push({
            code: 'WHITE_MEME',
            label: 'The Silent Spy',
            message: 'White Hat + Mr. Mime is a great combination.',
            roles: ['whitehat', 'mrmeme'],
        });
    }

    // Undercover + Revenger: "Dangerous Enemy"
    if (enabledRoles.includes('revenger')) {
        goodMatches.push({
            code: 'DANGEROUS_ENEMY',
            label: 'Dangerous Enemy',
            message: 'Undercover + Revenger is active.',
            roles: ['undercover', 'revenger'],
        });
    }

    // --- DETERMINE STATUS ---
    let status;
    if (violations.length > 0) {
        status = 'illegal';
    } else if (warnings.length > 0) {
        status = 'warning';
    } else {
        status = 'balanced';
    }

    return { status, violations, warnings, goodMatches };
}
