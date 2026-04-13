/**
 * @module roles
 * Role definitions for all 12 roles in Undercover.
 */

export const ROLES = {
    civilian: {
        id: 'civilian',
        name: 'Civilian',
        team: 'civilian',
        color: '#4A90D9',
        artworkFile: 'the_civilian.png',
        isOptional: false,
        isPairRole: false,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'You know the real word. Find the Undercover.',
        winDesc: 'Eliminate all Undercovers and Mr. White Hat.',
    },
    undercover: {
        id: 'undercover',
        name: 'Undercover',
        team: 'undercover',
        color: '#E74C3C',
        artworkFile: 'Mr_Black.png',
        isOptional: false,
        isPairRole: false,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'You have a different word. Blend in and survive.',
        winDesc: 'Survive until only 2 players remain.',
    },
    whitehat: {
        id: 'whitehat',
        name: 'Mr. White Hat',
        team: 'solo',
        color: '#F39C12',
        artworkFile: 'Mr_White.png',
        isOptional: true,
        isPairRole: false,
        hasWord: false,
        minPlayers: 4,
        shortDesc: 'You have NO word. Listen. Guess right to win alone.',
        winDesc: 'Guess the Civilian word when eliminated.',
    },
    joyfool: {
        id: 'joyfool',
        name: 'Joy Fool',
        team: 'civilian',
        color: '#9B59B6',
        artworkFile: 'the_joy_fool.png',
        isOptional: true,
        isPairRole: false,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'Get eliminated first for +4 bonus points.',
        winDesc: 'First eliminated = +4 bonus points.',
    },
    boomerang: {
        id: 'boomerang',
        name: 'The Boomerang',
        team: 'civilian',
        color: '#1ABC9C',
        artworkFile: 'the_boomerrang.png',
        isOptional: true,
        isPairRole: false,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'Votes against you bounce back to the voters.',
        winDesc: 'Win with Civilians.',
    },
    goddess: {
        id: 'goddess',
        name: 'Goddess of Justice',
        team: 'civilian',
        color: '#F1C40F',
        artworkFile: 'Goddess_of_justice.png',
        isOptional: true,
        isPairRole: false,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'Everyone knows you. Tied votes? You decide — even after elimination.',
        winDesc: 'Win with Civilians.',
    },
    ghost: {
        id: 'ghost',
        name: 'The Ghost',
        team: 'civilian',
        color: '#BDC3C7',
        artworkFile: 'the_ghost.png',
        isOptional: true,
        isPairRole: false,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'After elimination, vote openly alongside living players.',
        winDesc: 'Win with Civilians. Your votes keep counting.',
    },
    lovers: {
        id: 'lovers',
        name: 'Lovers',
        team: 'civilian',
        color: '#E91E63',
        artworkFile: 'the_lovers.png',
        isOptional: true,
        isPairRole: true,
        hasWord: true,
        minPlayers: 5,
        shortDesc: 'If one dies, both die. No choice.',
        winDesc: 'Win with Civilians. Both die together.',
    },
    mrmeme: {
        id: 'mrmeme',
        name: 'Mr. Mime',
        team: 'civilian',
        color: '#FF6B35',
        artworkFile: 'mr_memer.png',
        isOptional: true,
        isPairRole: false,
        isRoundModifier: true,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'Each round, a random player must describe using gestures only. Only activate if all players can physically see each other.',
        winDesc: 'Win with Civilians.',
    },
    falafelvendor: {
        id: 'falafelvendor',
        name: 'Falafel Vendor',
        team: 'civilian',
        color: '#27AE60',
        artworkFile: 'the_falal-vendor.png',
        isOptional: true,
        isPairRole: false,
        hasWord: true,
        minPlayers: 4,
        shortDesc: 'Give a falafel token each round — randomly protects or sabotages.',
        winDesc: 'Win with Civilians.',
    },
    revenger: {
        id: 'revenger',
        name: 'The Revenger',
        team: 'civilian',
        color: '#8E44AD',
        artworkFile: 'The_revenger.png',
        isOptional: true,
        isPairRole: false,
        hasWord: true,
        minPlayers: 5,
        shortDesc: 'When eliminated, immediately take someone down with you.',
        winDesc: 'Win with Civilians.',
    },
    duelists: {
        id: 'duelists',
        name: 'The Duelists',
        team: 'split',
        color: '#E74C3C',
        colorB: '#2C3E50',
        artworkFile: 'the_duelists.png',
        isOptional: true,
        isPairRole: true,
        hasWord: true,
        minPlayers: 5,
        shortDesc: 'First Duelist eliminated loses 2 pts. Other gains 2 pts.',
        winDesc: 'Points-based competition within the main game.',
    },
};

/**
 * Gets a role definition by ID, handling duelists_a / duelists_b sub-roles.
 */
export function getRoleById(roleId) {
    if (roleId === 'duelists_a' || roleId === 'duelists_b') {
        return {
            ...ROLES.duelists,
            id: roleId,
            name: roleId === 'duelists_a' ? 'Duelist A' : 'Duelist B',
            team: roleId === 'duelists_a' ? 'civilian' : 'undercover',
            color: roleId === 'duelists_a' ? '#E74C3C' : '#2C3E50',
        };
    }
    return ROLES[roleId] || null;
}

/**
 * Returns all optional roles that can be toggled in settings.
 */
export function getOptionalRoles() {
    return Object.values(ROLES).filter(r => r.isOptional);
}
