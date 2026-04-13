const admin = require('firebase-admin');
const { HttpsError } = require('firebase-functions/v2/https');
const { verifyHost } = require('../helpers/auth.js');
const { tallyVotes } = require('../engine/voteCounter.js');

async function tallyAndProceedHandler(request) {
    const uid = request.auth?.uid;
    if (!uid) throw new HttpsError('unauthenticated', 'Must be authenticated');

    const { roomCode, tieBreakVote } = request.data;
    if (!roomCode) throw new HttpsError('invalid-argument', 'Missing roomCode');

    await verifyHost(roomCode, uid);

    const db = admin.database();

    // Read current game state
    const [gsSnap, ssSnap] = await Promise.all([
        db.ref(`rooms/${roomCode}/gameState`).once('value'),
        db.ref(`rooms/${roomCode}/serverState`).once('value'),
    ]);

    if (!gsSnap.exists()) throw new HttpsError('not-found', 'Game state not found');

    const gs = gsSnap.val();
    const ss = ssSnap.val() || {};

    // Tally votes
    const tallyResult = tallyVotes(gs.votes || [], gs.currentRound, {
        falafelTarget: gs.falafelTarget,
        falafelEffect: gs.falafelEffect,
        boomerangPlayerId: gs.specialState?.boomerangPlayerId,
        boomerangPowerUsed: gs.specialState?.boomerangPowerUsed,
    });

    const updates = {};
    const basePath = `rooms/${roomCode}/gameState`;

    if (tallyResult.result === 'PROTECTED') {
        updates[`${basePath}/votingReveal`] = false;
        updates[`${basePath}/phase`] = 'description';
    } else if (tallyResult.result === 'TIE') {
        const goddessActive = !!(ss.specialState?.goddessPlayerId);
        if (goddessActive) {
            updates[`${basePath}/votingReveal`] = false;
            updates[`${basePath}/phase`] = 'tie_resolution';
        } else if (!tieBreakVote) {
            updates[`${basePath}/votingReveal`] = false;
            updates[`${basePath}/tieBreakVote`] = true;
            // Stay in voting phase for revote — client handles UI reset
        } else {
            updates[`${basePath}/votingReveal`] = false;
            updates[`${basePath}/tieBreakVote`] = false;
            updates[`${basePath}/phase`] = 'win_check';
        }
    } else {
        // MAJORITY — eliminate the player
        const elimRole = (ss.assignments || []).find(a => a.playerId === tallyResult.eliminated)?.role || null;
        updates[`${basePath}/votingReveal`] = false;
        updates[`${basePath}/pendingEliminationId`] = tallyResult.eliminated;
        updates[`${basePath}/pendingEliminationRole`] = elimRole;
        updates[`${basePath}/phase`] = 'elimination';
    }

    // Mark boomerang power as used if triggered
    if (tallyResult.boomerangTriggered) {
        updates[`${basePath}/specialState/boomerangPowerUsed`] = true;
        updates[`rooms/${roomCode}/serverState/specialState/boomerangPowerUsed`] = true;
    }

    await db.ref().update(updates);

    return { result: tallyResult.result, eliminated: tallyResult.eliminated, tally: tallyResult.tally, boomerangTriggered: tallyResult.boomerangTriggered };
}

module.exports = { tallyAndProceedHandler };
