/**
 * Client-side server API wrappers.
 * Calls the Express server on Render.com for server-authoritative game logic.
 * Falls back gracefully if server is unavailable.
 */

import { getFirebaseAuth } from './config.js';

// Server URL — set via env var, defaults to localhost for dev
const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001';

/**
 * Get Firebase Auth ID token for server authentication.
 */
async function getIdToken() {
    const auth = getFirebaseAuth();
    if (!auth.currentUser) throw new Error('Not authenticated');
    return auth.currentUser.getIdToken();
}

/**
 * Make an authenticated POST request to the game server.
 */
async function serverPost(endpoint, body) {
    const token = await getIdToken();
    const res = await fetch(`${SERVER_URL}${endpoint}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ error: 'Server error' }));
        throw new Error(err.error || `Server responded with ${res.status}`);
    }
    return res.json();
}

/**
 * Call the server-side initializeGame endpoint.
 */
export async function callInitializeGame(params) {
    return serverPost('/api/initializeGame', params);
}

/**
 * Call the server-side tallyAndProceed endpoint.
 */
export async function callTallyAndProceed(params) {
    return serverPost('/api/tallyAndProceed', params);
}

/**
 * Call the server-side checkWinAndAdvance endpoint.
 */
export async function callCheckWinAndAdvance(params) {
    return serverPost('/api/checkWinAndAdvance', params);
}
