const admin = require('firebase-admin');
const { HttpsError } = require('firebase-functions/v2/https');
const { verifyHost } = require('../helpers/auth.js');
const { checkWinConditions } = require('../engine/winCondition.js');
const { ghostContributedToKill } = require('../engine/ghostResolver.js');
const { buildSpeakingOrder } = require('../engine/speakingOrderManager.js');
const { rollFalafelEffect } = require('../engine/powerResolver.js');
const { shuffle, parseId } = require('../engine/utils.js');

async function checkWinAndAdvanceHandler(request) {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated');

    const { roomCode } = request.data;
    if (!roomCode) throw new HttpsError('invalid-argument', 'Missing roomCode');

    await verifyHost(roomCode, uid);

    const db = admin.database();

    const [gsSnap, ssSnap] = await Promise.all([
        db.ref(`rooms/${roomCode}/gameState`).once('value'),
        db.ref(`rooms/${roomCode}/serverState`).once('value'),
    ]);

    if (!gsSnap.exists()) throw new HttpsError('not-found', 'Game state not found');

    const gs = gsSnap.val();
    const ss = ssSnap.val() || {};
    const assignments = ss.assignments || [];
    const fullSpecialState = ss.specialState || {};

    // Check win conditions using server-side full assignments
    const state = { assignments, eliminated: gs.eliminated || [] };
    const result = checkWinConditions(state);

    const updates = {};
    const basePath = `rooms/${roomCode}/gameState`;

    if (result.winner) {
        // Compute stats
        const statsUpdate = {};

        // Check ghost contribution
        if (result.winner === 'civilians' && fullSpecialState.ghostPlayerId) {
            const ucEliminations = (gs.eliminated || []).filter(e => e.role === 'undercover');
            for (const uc of ucEliminations) {
                if (ghostContributedToKill(gs.votes || [], uc.playerId, fullSpecialState.ghostPlayerId, uc.round)) {
                    statsUpdate.ghostSealedTheWin = true;
                    break;
                }
            }
        }

        const finalWinner = statsUpdate.ghostSealedTheWin ? 'civilians_ghost' : result.winner;

        // Revealed assignments for game over
        const revealedAssignments = assignments.map(a => ({
            playerId: a.playerId, role: a.role, word: a.word,
        }));

        updates[`${basePath}/gameOver`] = true;
        updates[`${basePath}/winner`] = finalWinner;
        updates[`${basePath}/winnerPlayerIds`] = result.winnerPlayerIds;
        updates[`${basePath}/phase`] = 'game_over';
        updates[`${basePath}/revealedAssignments`] = revealedAssignments;
        updates[`${basePath}/wordPair`] = ss.wordPair || null;
        if (Object.keys(statsUpdate).length > 0) {
            updates[`${basePath}/stats`] = { ...(gs.stats || {}), ...statsUpdate };
        }

        await db.ref().update(updates);
        return { winner: finalWinner, winnerPlayerIds: result.winnerPlayerIds };
    }

    // No winner — start new round
    const config = gs.config || {};
    const eliminatedIds = new Set((gs.eliminated || []).map(e => e.playerId));
    const activePlayers = (config.players || []).filter(p => !eliminatedIds.has(p.id)).map(p => ({ id: p.id }));

    const newOrder = buildSpeakingOrder(activePlayers, gs.speakingOrder || []);

    // Mr. Mime for this round
    let roundMemePlayerId = null;
    if ((config.enabledRoles || []).includes('mrmeme') && activePlayers.length > 0) {
        roundMemePlayerId = shuffle(activePlayers.map(p => p.id))[0];
    }

    // Falafel auto-mode
    let falafelTarget = null;
    let falafelEffect = null;
    const vendorAlive = fullSpecialState.falafelVendorAlive;
    const autoMode = config.falafelAutoMode;
    if (vendorAlive && autoMode) {
        const ghostIds = new Set((fullSpecialState.ghostPlayers || []).map(id => parseId(id)));
        const eligible = activePlayers.filter(p =>
            parseId(p.id) !== parseId(fullSpecialState.falafelVendorId) && !ghostIds.has(parseId(p.id))
        );
        if (eligible.length > 0) {
            falafelTarget = shuffle(eligible.map(p => p.id))[0];
            falafelEffect = rollFalafelEffect();
        }
    }

    const needsFalafelManual = vendorAlive && !autoMode;
    const nextPhase = roundMemePlayerId
        ? 'mime_reveal'
        : needsFalafelManual
            ? 'falafel_token'
            : 'description';

    const newRound = (gs.currentRound || 1) + 1;

    updates[`${basePath}/currentRound`] = newRound;
    updates[`${basePath}/activePlayerIndex`] = 0;
    updates[`${basePath}/speakingOrder`] = newOrder;
    updates[`${basePath}/currentVoterIndex`] = 0;
    updates[`${basePath}/votes`] = [];
    updates[`${basePath}/tieBreakVote`] = false;
    updates[`${basePath}/votingReveal`] = false;
    updates[`${basePath}/pendingEliminationId`] = null;
    updates[`${basePath}/pendingEliminationRole`] = null;
    updates[`${basePath}/falafelTarget`] = falafelTarget;
    updates[`${basePath}/falafelEffect`] = falafelEffect;
    updates[`${basePath}/roundMemePlayerId`] = roundMemePlayerId;
    updates[`${basePath}/phase`] = nextPhase;
    updates[`${basePath}/stats/totalRounds`] = newRound - 1;

    await db.ref().update(updates);
    return { winner: null, nextRound: newRound };
}

module.exports = { checkWinAndAdvanceHandler };
