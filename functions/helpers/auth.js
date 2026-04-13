const admin = require('firebase-admin');
const { HttpsError } = require('firebase-functions/v2/https');

async function verifyHost(roomCode, uid) {
    const snap = await admin.database().ref(`rooms/${roomCode}/meta/hostUid`).once('value');
    if (!snap.exists() || snap.val() !== uid) {
        throw new HttpsError('permission-denied', 'Only the host can perform this action');
    }
}

async function verifyRoomExists(roomCode) {
    const snap = await admin.database().ref(`rooms/${roomCode}/meta`).once('value');
    if (!snap.exists()) {
        throw new HttpsError('not-found', 'Room not found');
    }
    return snap.val();
}

module.exports = { verifyHost, verifyRoomExists };
