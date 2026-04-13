/**
 * @module settingsStore
 * Zustand store for game settings — persisted to localStorage.
 */

import { create } from 'zustand';
import { persist } from 'zustand/middleware';

// Bug 13 fix: incrementing counter instead of Date.now()
let playerIdCounter = 1;

export const useSettingsStore = create(
    persist(
        (set, get) => ({
            // State
            players: [],
            enabledRoles: [],
            undercoverCount: 1,
            timerEnabled: true,
            timerDuration: 20,
            wordDifficulty: 'mixed',
            amnesicMode: true,
            blindMode: true,
            falafelAutoMode: false,
            whitehatCount: 1,

            // Actions
            addPlayer: (name) => {
                const { players } = get();
                const trimmed = name.trim();
                if (!trimmed || players.length >= 12) return;
                set({
                    players: [...players, { id: playerIdCounter++, name: trimmed }],
                });
            },

            removePlayer: (id) => {
                set({ players: get().players.filter(p => p.id !== id) });
            },

            updatePlayerName: (id, name) => {
                set({
                    players: get().players.map(p =>
                        p.id === id ? { ...p, name: name.trim() } : p
                    ),
                });
            },

            toggleRole: (roleId) => {
                const { enabledRoles } = get();
                if (enabledRoles.includes(roleId)) {
                    set({ enabledRoles: enabledRoles.filter(r => r !== roleId) });
                } else {
                    set({ enabledRoles: [...enabledRoles, roleId] });
                }
            },

            setUndercoverCount: (count) => {
                set({ undercoverCount: count });
            },

            setTimerEnabled: (enabled) => {
                set({ timerEnabled: enabled });
            },

            setTimerDuration: (seconds) => {
                set({ timerDuration: Math.min(30, Math.max(10, seconds)) });
            },

            setWordDifficulty: (level) => {
                set({ wordDifficulty: level });
            },

            toggleAmnesicMode: () => {
                set(state => ({ amnesicMode: !state.amnesicMode }));
            },

            toggleBlindMode: () => {
                set(state => ({ blindMode: !state.blindMode }));
            },

            toggleFalafelAutoMode: () => {
                set(state => ({ falafelAutoMode: !state.falafelAutoMode }));
            },

            setWhitehatCount: (count) => {
                set({ whitehatCount: Math.max(1, count) });
            },

            resetSettings: () => {
                set({ players: [], enabledRoles: [], undercoverCount: 1, timerEnabled: true, timerDuration: 20, wordDifficulty: 'mixed', amnesicMode: true, blindMode: true, falafelAutoMode: false, whitehatCount: 1 });
            },
        }),
        {
            name: 'undercover_settings_v1',
            onRehydrate: (state) => {
                // Reset player ID counter to be higher than any existing player IDs
                if (state?.players?.length > 0) {
                    const maxId = Math.max(...state.players.map(p => p.id));
                    playerIdCounter = maxId + 1;
                }
            },
        }
    )
);
