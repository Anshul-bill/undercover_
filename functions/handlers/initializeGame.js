const admin = require('firebase-admin');
const { HttpsError } = require('firebase-functions/v2/https');
const { verifyHost } = require('../helpers/auth.js');
const { assignRoles } = require('../engine/roleAssigner.js');
const { selectWordPair } = require('../engine/wordSelector.js');
const { buildSpeakingOrder } = require('../engine/speakingOrderManager.js');
const { rollFalafelEffect } = require('../engine/powerResolver.js');
const { shuffle } = require('../engine/utils.js');
const wordPairs = require('../data/wordPairs.json');

async function initializeGameHandler(request) {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated');

    const {
        roomCode, localPlayers, enabledRoles, undercoverCount,
        whitehatCount, wordDifficulty, timerEnabled, timerDuration,
        amnesicMode, blindMode, falafelAutoMode,
    } = request.data;

    if (!roomCode || !localPlayers || !enabledRoles) {
        throw new HttpsError('invalid-argument', 'Missing required fields');
    }

    await verifyHost(roomCode, uid);

    const db = admin.database();

    // Get remote players from Firebase
    const playersSnap = await db.ref(`rooms/${roomCode}/players`).once('value');
    const remotePlayers = [];
    if (playersSnap.exists()) {
        playersSnap.forEach(child => {
            const data = child.val();
            remotePlayers.push({ id: child.key, name: data.name, type: 'remote' });
        });
    }

    // Combine local + remote players
    const allPlayers = [...localPlayers, ...remotePlayers];
    if (allPlayers.length < 4) {
        throw new HttpsError('failed-precondition', 'Need at least 4 players');
    }

    // Generate session ID
    const sessionId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    // Select word pair
    const wordPair = selectWordPair(wordPairs, sessionId, {}, wordDifficulty || 'mixed');

    // Assign roles
    const { assignments } = assignRoles(allPlayers, enabledRoles, undercoverCount || 1, { whitehatCount: whitehatCount || 1 });

    // Random word swap
    const swap = Math.random() < 0.5;
    const civilianWord = swap ? wordPair.undercover : wordPair.civilian;
    const undercoverWord = swap ? wordPair.civilian : wordPair.undercover;

    // Build full assignments with words
    const fullAssignments = assignments.map(a => {
        let word = null;
        if (a.role === 'whitehat') word = null;
        else if (a.role === 'undercover' || a.role === 'duelists_b') word = undercoverWord;
        else word = civilianWord;

        return {
            playerId: a.playerId,
            role: a.role,
            word,
            hasSeenRole: false,
            partnerId: a.partnerId || null,
            duelistRivalId: a.duelistRivalId || null,
            loversPartnerId: a.loversPartnerId || null,
        };
    });

    // Build special state
    const specialState = {
        joyFoolPlayerId: null, goddessPlayerId: null, ghostPlayerId: null,
        ghostPlayers: [], loversAId: null, loversBId: null,
        falafelVendorId: null, falafelVendorAlive: false,
        revengerPlayerId: null, revengerPowerAvailable: false, revengerPowerUsed: false,
        duelist_a_id: null, duelist_b_id: null,
        boomerangPlayerId: null, boomerangAlive: false, boomerangPowerUsed: false,
    };

    for (const a of fullAssignments) {
        switch (a.role) {
            case 'joyfool': specialState.joyFoolPlayerId = a.playerId; break;
            case 'goddess': specialState.goddessPlayerId = a.playerId; break;
            case 'ghost': specialState.ghostPlayerId = a.playerId; break;
            case 'lovers':
                if (!specialState.loversAId) specialState.loversAId = a.playerId;
                else specialState.loversBId = a.playerId;
                break;
            case 'falafelvendor':
                specialState.falafelVendorId = a.playerId;
                specialState.falafelVendorAlive = true;
                break;
            case 'revenger':
                specialState.revengerPlayerId = a.playerId;
                specialState.revengerPowerAvailable = true;
                break;
            case 'duelists_a': specialState.duelist_a_id = a.playerId; break;
            case 'duelists_b': specialState.duelist_b_id = a.playerId; break;
            case 'boomerang':
                specialState.boomerangPlayerId = a.playerId;
                specialState.boomerangAlive = true;
                break;
        }
    }

    // Speaking order
    const speakingOrder = buildSpeakingOrder(allPlayers.map(p => ({ id: p.id })), null);

    // Player points
    const playerPoints = {};
    allPlayers.forEach(p => { playerPoints[p.id] = 0; });

    // Mr. Mime for round 1
    let roundMemePlayerId = null;
    if (enabledRoles.includes('mrmeme') && allPlayers.length > 0) {
        roundMemePlayerId = shuffle(allPlayers.map(p => p.id))[0];
    }

    // Falafel auto-mode for round 1
    let falafelTarget = null;
    let falafelEffect = null;
    if (falafelAutoMode && specialState.falafelVendorAlive) {
        const eligible = allPlayers.filter(p => p.id !== specialState.falafelVendorId);
        if (eligible.length > 0) {
            falafelTarget = shuffle(eligible.map(p => p.id))[0];
            falafelEffect = rollFalafelEffect();
        }
    }

    // Public assignments (no role/word)
    const publicAssignments = fullAssignments.map(a => ({
        playerId: a.playerId,
        hasSeenRole: false,
    }));

    // Build game state
    const gameState = {
        phase: 'role_reveal',
        currentRound: 1,
        activePlayerIndex: 0,
        speakingOrder,
        clueHistory: [],
        currentVoterIndex: 0,
        votes: [],
        tieBreakVote: false,
        votingReveal: false,
        pendingEliminationId: null,
        pendingEliminationRole: null,
        eliminated: [],
        gameOver: false,
        winner: null,
        winnerPlayerIds: [],
        falafelTarget,
        falafelEffect,
        roundMemePlayerId,
        playerPoints,
        pointsLog: [],
        stats: {},
        config: {
            players: allPlayers,
            enabledRoles: [...enabledRoles],
            totalPlayers: allPlayers.length,
            timerEnabled: timerEnabled ?? true,
            timerDuration: timerDuration ?? 20,
            wordDifficulty: wordDifficulty || 'mixed',
            amnesicMode: amnesicMode ?? true,
            blindMode: blindMode ?? true,
            falafelAutoMode: falafelAutoMode ?? false,
        },
        publicAssignments,
        specialState: {
            ghostPlayers: specialState.ghostPlayers,
            falafelVendorAlive: specialState.falafelVendorAlive,
            boomerangPowerUsed: specialState.boomerangPowerUsed,
            revengerPowerUsed: specialState.revengerPowerUsed,
            goddessPlayerId: specialState.goddessPlayerId,
            falafelVendorId: specialState.falafelVendorId,
            boomerangPlayerId: specialState.boomerangPlayerId,
        },
        sessionId,
        basePointsAwarded: false,
        firstEliminatedPlayerId: null,
    };

    // Write all at once
    const updates = {};
    updates[`rooms/${roomCode}/gameState`] = gameState;
    updates[`rooms/${roomCode}/serverState/assignments`] = fullAssignments;
    updates[`rooms/${roomCode}/serverState/wordPair`] = { id: wordPair.id, civilian: civilianWord, undercover: undercoverWord, category: wordPair.category };
    updates[`rooms/${roomCode}/serverState/specialState`] = specialState;
    updates[`rooms/${roomCode}/meta/status`] = 'playing';

    // Write private data for each remote player
    for (const rp of remotePlayers) {
        const assignment = fullAssignments.find(a => String(a.playerId) === String(rp.id));
        if (assignment) {
            updates[`rooms/${roomCode}/private/${rp.id}`] = {
                role: assignment.role,
                word: assignment.word,
                partnerId: assignment.partnerId,
                duelistRivalId: assignment.duelistRivalId,
                loversPartnerId: assignment.loversPartnerId,
            };
        }
    }

    await db.ref().update(updates);

    // Return data host needs locally (their own assignments for local players)
    const hostAssignments = fullAssignments.filter(a =>
        localPlayers.some(lp => lp.id === a.playerId)
    );

    return {
        success: true,
        sessionId,
        hostAssignments,
        wordPair: { id: wordPair.id, civilian: civilianWord, undercover: undercoverWord, category: wordPair.category },
        specialState,
        gameState,
    };
}

module.exports = { initializeGameHandler };
