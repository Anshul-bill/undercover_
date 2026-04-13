/**
 * @module multiplayerStore
 * Zustand store for multiplayer session state (not persisted).
 */

import { create } from 'zustand';

export const useMultiplayerStore = create((set, get) => ({
    // Room state
    roomCode: null,
    isHost: false,
    myUid: null,
    myName: null,

    // Remote players who joined via room code
    // Each: { uid, name, connected }
    remotePlayers: [],

    // Connection status
    connectionStatus: 'disconnected', // disconnected | connecting | connected | error
    error: null,
    hostDisconnected: false,

    // Derived
    get isOnline() {
        return get().roomCode !== null;
    },

    // Actions
    setRoom: (roomCode, isHost, myUid, myName) => {
        set({ roomCode, isHost, myUid, myName, connectionStatus: 'connecting', error: null });
    },

    setConnected: () => {
        set({ connectionStatus: 'connected' });
    },

    setError: (error) => {
        set({ connectionStatus: 'error', error });
    },

    setHostDisconnected: (val) => {
        set({ hostDisconnected: val });
    },

    setRemotePlayers: (players) => {
        set({ remotePlayers: players });
    },

    addRemotePlayer: (uid, name) => {
        const { remotePlayers } = get();
        if (remotePlayers.find(p => p.uid === uid)) return;
        set({ remotePlayers: [...remotePlayers, { uid, name, connected: true }] });
    },

    removeRemotePlayer: (uid) => {
        set({ remotePlayers: get().remotePlayers.filter(p => p.uid !== uid) });
    },

    updateRemotePlayerConnection: (uid, connected) => {
        set({
            remotePlayers: get().remotePlayers.map(p =>
                p.uid === uid ? { ...p, connected } : p
            ),
        });
    },

    leaveRoom: () => {
        set({
            roomCode: null,
            isHost: false,
            myUid: null,
            myName: null,
            remotePlayers: [],
            connectionStatus: 'disconnected',
            error: null,
            hostDisconnected: false,
        });
    },

    reset: () => {
        set({
            roomCode: null,
            isHost: false,
            myUid: null,
            myName: null,
            remotePlayers: [],
            connectionStatus: 'disconnected',
            error: null,
            hostDisconnected: false,
        });
    },
}));
