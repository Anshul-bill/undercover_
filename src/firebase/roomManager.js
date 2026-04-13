/**
 * @module firebase/roomManager
 * Room lifecycle: create, join, leave, subscribe.
 */

import {
    ref, set, get as fbGet, onValue, onDisconnect, remove, update,
    serverTimestamp, push,
} from 'firebase/database';
import { getDb, ensureAuth } from './config.js';

// Characters for room codes (no ambiguous 0/O/I/1/L)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomCode(len = 5) {
    let code = '';
    for (let i = 0; i < len; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    return code;
}

/**
 * Generate a unique room code (collision-checked).
 */
async function generateRoomCode() {
    const db = getDb();
    for (let attempt = 0; attempt < 10; attempt++) {
        const code = randomCode(5);
        const snap = await fbGet(ref(db, `rooms/${code}/meta`));
        if (!snap.exists()) return code;
    }
    // Fallback to 6-char code
    return randomCode(6);
}

/**
 * Create a new room. Returns { roomCode, uid }.
 */
export async function createRoom() {
    const uid = await ensureAuth();
    const db = getDb();
    const roomCode = await generateRoomCode();

    await set(ref(db, `rooms/${roomCode}`), {
        meta: {
            hostUid: uid,
            createdAt: Date.now(),
            status: 'lobby',
        },
    });

    // Set up disconnect handler — mark host as disconnected
    const connRef = ref(db, `rooms/${roomCode}/meta/hostConnected`);
    await set(connRef, true);
    onDisconnect(connRef).set(false);

    return { roomCode, uid };
}

/**
 * Join an existing room. Returns { uid, roomData }.
 */
export async function joinRoom(roomCode, playerName) {
    const uid = await ensureAuth();
    const db = getDb();

    // Validate room exists and is in lobby
    const metaSnap = await fbGet(ref(db, `rooms/${roomCode}/meta`));
    if (!metaSnap.exists()) {
        throw new Error('Room not found');
    }

    const meta = metaSnap.val();

    // Check room age (4 hour max) — auto-delete expired rooms
    if (Date.now() - meta.createdAt > 4 * 60 * 60 * 1000) {
        remove(ref(db, `rooms/${roomCode}`)).catch(() => {});
        throw new Error('Room has expired');
    }

    if (meta.status !== 'lobby') {
        throw new Error('Game already in progress');
    }

    // Add self to players
    const playerRef = ref(db, `rooms/${roomCode}/players/${uid}`);
    await set(playerRef, {
        name: playerName,
        connected: true,
        joinedAt: Date.now(),
    });

    // Set up disconnect handler
    onDisconnect(playerRef).update({ connected: false });

    return { uid };
}

/**
 * Re-establish presence after tab switch / reconnection.
 * Resets connected flags and re-registers onDisconnect handlers.
 */
export async function reconnectPresence(roomCode, uid, isHost) {
    const db = getDb();
    if (isHost) {
        const connRef = ref(db, `rooms/${roomCode}/meta/hostConnected`);
        await set(connRef, true);
        onDisconnect(connRef).set(false);
    } else {
        const playerRef = ref(db, `rooms/${roomCode}/players/${uid}`);
        await update(playerRef, { connected: true });
        onDisconnect(playerRef).update({ connected: false });
    }
}

/**
 * Leave a room. Host leaving always deletes the entire room.
 */
export async function leaveRoom(roomCode, uid, isHost) {
    const db = getDb();

    if (isHost) {
        // Host leaving always cleans up the entire room
        await remove(ref(db, `rooms/${roomCode}`));
        return;
    }

    // Remove self from players
    await remove(ref(db, `rooms/${roomCode}/players/${uid}`));
}

/**
 * Subscribe to room players. Returns unsubscribe function.
 */
export function subscribeToPlayers(roomCode, callback) {
    const db = getDb();
    const playersRef = ref(db, `rooms/${roomCode}/players`);
    return onValue(playersRef, (snap) => {
        const val = snap.val() || {};
        const players = Object.entries(val).map(([uid, data]) => ({
            uid,
            name: data.name,
            connected: data.connected,
        }));
        callback(players);
    });
}

/**
 * Subscribe to room meta (status, hostUid, etc). Returns unsubscribe function.
 */
export function subscribeToMeta(roomCode, callback) {
    const db = getDb();
    return onValue(ref(db, `rooms/${roomCode}/meta`), (snap) => {
        callback(snap.val());
    });
}

/**
 * Subscribe to game state (public). Returns unsubscribe function.
 */
export function subscribeToGameState(roomCode, callback) {
    const db = getDb();
    return onValue(ref(db, `rooms/${roomCode}/gameState`), (snap) => {
        callback(snap.val());
    });
}

/**
 * Subscribe to private data for a player. Returns unsubscribe function.
 */
export function subscribeToPrivateData(roomCode, uid, callback) {
    const db = getDb();
    return onValue(ref(db, `rooms/${roomCode}/private/${uid}`), (snap) => {
        callback(snap.val());
    });
}

/**
 * Subscribe to actions (host only). Returns unsubscribe function.
 */
export function subscribeToActions(roomCode, callback) {
    const db = getDb();
    return onValue(ref(db, `rooms/${roomCode}/actions`), (snap) => {
        callback(snap.val());
    });
}

/**
 * Write game state to Firebase (host only).
 */
export async function writeGameState(roomCode, gameState) {
    const db = getDb();
    await set(ref(db, `rooms/${roomCode}/gameState`), gameState);
}

/**
 * Write private data for a specific player (host only).
 */
export async function writePrivateData(roomCode, uid, data) {
    const db = getDb();
    await set(ref(db, `rooms/${roomCode}/private/${uid}`), data);
}

/**
 * Send an action to the host (remote player only).
 */
export async function sendAction(roomCode, uid, action) {
    const db = getDb();
    await set(ref(db, `rooms/${roomCode}/actions/${uid}`), {
        ...action,
        timestamp: Date.now(),
    });
}

/**
 * Clear an action (host only, after processing).
 */
export async function clearAction(roomCode, uid) {
    const db = getDb();
    await remove(ref(db, `rooms/${roomCode}/actions/${uid}`));
}

/**
 * Update room status (lobby -> playing -> finished).
 */
export async function updateRoomStatus(roomCode, status) {
    const db = getDb();
    await update(ref(db, `rooms/${roomCode}/meta`), { status });
}

/**
 * Write game settings to Firebase (host only, for remote preview).
 */
export async function writeSettings(roomCode, settings) {
    const db = getDb();
    await set(ref(db, `rooms/${roomCode}/settings`), settings);
}

/**
 * Subscribe to game settings (remote players). Returns unsubscribe function.
 */
export function subscribeToSettings(roomCode, callback) {
    const db = getDb();
    return onValue(ref(db, `rooms/${roomCode}/settings`), (snap) => {
        callback(snap.val());
    });
}

/**
 * Host ends game and notifies remote players. Marks room as finished.
 */
export async function hostEndGame(roomCode) {
    const db = getDb();
    await update(ref(db, `rooms/${roomCode}/meta`), { status: 'finished' });
    await update(ref(db, `rooms/${roomCode}/gameState`), { hostLeft: true, phase: 'idle' });
}

/**
 * Cleanup room entirely.
 */
export async function cleanupRoom(roomCode) {
    const db = getDb();
    await remove(ref(db, `rooms/${roomCode}`));
}
