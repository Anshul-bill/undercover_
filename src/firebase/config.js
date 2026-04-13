/**
 * @module firebase/config
 * Firebase initialization and anonymous auth.
 */

import { initializeApp } from 'firebase/app';
import { getDatabase, goOnline, goOffline } from 'firebase/database';
import { getAuth, signInAnonymously } from 'firebase/auth';

const firebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
    databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
};

let app = null;
let db = null;
let auth = null;

export function ensureInit() {
    if (!app) {
        app = initializeApp(firebaseConfig);
        db = getDatabase(app);
        auth = getAuth(app);
    }
    return { app, db, auth };
}

export function getDb() {
    return ensureInit().db;
}

export function getFirebaseAuth() {
    return ensureInit().auth;
}

/**
 * Sign in anonymously. Returns the user UID.
 */
export async function ensureAuth() {
    const { auth } = ensureInit();
    if (!auth.currentUser) {
        await signInAnonymously(auth);
    }
    return auth.currentUser.uid;
}

/**
 * Keep Firebase connection alive when the tab is backgrounded.
 * Browsers throttle/close WebSockets in background tabs — this forces
 * a reconnect when the tab becomes visible again, preventing onDisconnect
 * from firing prematurely.
 */
let visibilityListenerAdded = false;
export function setupVisibilityHandler() {
    if (visibilityListenerAdded) return;
    visibilityListenerAdded = true;

    document.addEventListener('visibilitychange', () => {
        const { db } = ensureInit();
        if (document.visibilityState === 'visible') {
            // Tab came back — force reconnect
            goOnline(db);
        }
    });
}
