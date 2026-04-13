import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { createRoom, joinRoom, leaveRoom, subscribeToSettings } from '../firebase/roomManager.js';
import { playSound } from '../engine/soundManager.js';
import { Copy, Check, Users, Wifi, WifiOff, ArrowLeft, LogOut } from 'lucide-react';
import SettingsScreen from './SettingsScreen.jsx';

// Pre-warm the server on Render.com (free tier sleeps after 15 min inactivity)
const SERVER_URL = import.meta.env.VITE_SERVER_URL;
let serverWarmed = false;
function warmServer() {
    if (serverWarmed || !SERVER_URL) return;
    serverWarmed = true;
    fetch(`${SERVER_URL}/`, { method: 'GET' }).catch(() => {});
}

export default function LobbyScreen() {
    const {
        roomCode, isHost, myUid, remotePlayers, connectionStatus,
        setRoom, setConnected, setError, leaveRoom: leaveStore,
    } = useMultiplayerStore();
    const { advancePhase } = useGameStore();

    const [mode, setMode] = useState(roomCode ? 'lobby' : 'choice'); // choice | create | join | lobby
    const [joinCode, setJoinCode] = useState('');
    const [playerName, setPlayerName] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setLocalError] = useState(null);
    const [copied, setCopied] = useState(false);
    const [hostSettings, setHostSettings] = useState(null);

    // Pre-warm server as soon as user enters multiplayer lobby
    useEffect(() => { warmServer(); }, []);

    // Auto-advance to lobby if already in a room
    useEffect(() => {
        if (roomCode && mode !== 'lobby') {
            setMode('lobby');
        }
    }, [roomCode]);

    // Remote player: subscribe to host's settings for live preview
    useEffect(() => {
        if (!roomCode || isHost) return;
        const unsub = subscribeToSettings(roomCode, (settings) => {
            setHostSettings(settings);
        });
        return unsub;
    }, [roomCode, isHost]);

    const handleCreateRoom = async () => {
        setLoading(true);
        setLocalError(null);
        try {
            const { roomCode: code, uid } = await createRoom();
            setRoom(code, true, uid, 'Host');
            setConnected();
            setMode('lobby');
            playSound('pop');
        } catch (err) {
            setLocalError(err.message || 'Failed to create room');
            setError(err.message);
        } finally {
            setLoading(false);
        }
    };

    const handleJoinRoom = async () => {
        if (!joinCode.trim() || !playerName.trim()) return;
        setLoading(true);
        setLocalError(null);
        try {
            const { uid } = await joinRoom(joinCode.trim().toUpperCase(), playerName.trim());
            setRoom(joinCode.trim().toUpperCase(), false, uid, playerName.trim());
            setConnected();
            setMode('lobby');
            playSound('pop');
        } catch (err) {
            setLocalError(err.message || 'Failed to join room');
        } finally {
            setLoading(false);
        }
    };

    const handleLeaveRoom = async () => {
        if (roomCode && myUid) {
            try {
                await leaveRoom(roomCode, myUid, isHost);
            } catch {}
        }
        leaveStore();
        setMode('choice');
    };

    const handleCopyCode = () => {
        if (roomCode) {
            navigator.clipboard.writeText(roomCode).catch(() => {});
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    const handleStartGame = () => {
        playSound('tap');
        advancePhase(PHASES.SETUP);
    };

    const handleBack = () => {
        useGameStore.getState().advancePhase(PHASES.IDLE);
        leaveStore();
    };

    // ── CHOICE: Create or Join ──
    if (mode === 'choice') {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <button
                    onClick={handleBack}
                    className="absolute top-4 left-4 p-2 rounded-lg cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                >
                    <ArrowLeft className="w-5 h-5" />
                </button>

                <Users className="w-12 h-12 mb-4" style={{ color: 'var(--accent)' }} />
                <h2 className="font-heading text-2xl mb-2" style={{ color: 'var(--text-primary)' }}>
                    PLAY ONLINE
                </h2>
                <p className="font-body text-sm mb-8 text-center" style={{ color: 'var(--text-secondary)' }}>
                    Create a room for friends to join, or enter a room code
                </p>

                <div className="flex flex-col gap-4 w-full max-w-xs">
                    <motion.button
                        className="w-full py-4 rounded-lg font-heading text-xl cursor-pointer flex items-center justify-center gap-3"
                        style={{
                            background: 'var(--danger)',
                            color: 'white',
                            boxShadow: '6px 6px 0px rgba(231,76,60,0.3)',
                        }}
                        onClick={handleCreateRoom}
                        disabled={loading}
                        whileTap={{ scale: 0.97 }}
                    >
                        {loading ? 'CREATING...' : 'CREATE ROOM'}
                    </motion.button>

                    <motion.button
                        className="w-full py-4 rounded-lg font-heading text-xl cursor-pointer"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--border-strong)',
                            color: 'var(--text-primary)',
                            boxShadow: 'var(--shadow-brutal-md)',
                        }}
                        onClick={() => setMode('join')}
                        whileTap={{ scale: 0.97 }}
                    >
                        JOIN ROOM
                    </motion.button>
                </div>

                {error && (
                    <p className="font-body text-sm mt-4" style={{ color: 'var(--danger)' }}>
                        {error}
                    </p>
                )}
            </motion.div>
        );
    }

    // ── JOIN: Enter code + name ──
    if (mode === 'join') {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <button
                    onClick={() => { setMode('choice'); setLocalError(null); }}
                    className="absolute top-4 left-4 p-2 rounded-lg cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                >
                    <ArrowLeft className="w-5 h-5" />
                </button>

                <h2 className="font-heading text-2xl mb-6" style={{ color: 'var(--text-primary)' }}>
                    JOIN ROOM
                </h2>

                <div className="flex flex-col gap-4 w-full max-w-xs">
                    <input
                        type="text"
                        value={playerName}
                        onChange={(e) => setPlayerName(e.target.value)}
                        placeholder="Your name"
                        maxLength={12}
                        className="w-full px-4 py-3 rounded-lg font-heading text-lg text-center"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--border-strong)',
                            color: 'var(--text-primary)',
                            outline: 'none',
                        }}
                    />

                    <input
                        type="text"
                        value={joinCode}
                        onChange={(e) => setJoinCode(e.target.value.toUpperCase().slice(0, 6))}
                        placeholder="ROOM CODE"
                        maxLength={6}
                        className="w-full px-4 py-3 rounded-lg font-mono text-2xl text-center tracking-[0.3em]"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--border-strong)',
                            color: 'var(--text-primary)',
                            outline: 'none',
                        }}
                    />

                    <motion.button
                        className="w-full py-4 rounded-lg font-heading text-xl cursor-pointer"
                        style={{
                            background: joinCode.length >= 5 && playerName.trim()
                                ? 'var(--danger)' : 'var(--bg-elevated)',
                            color: joinCode.length >= 5 && playerName.trim()
                                ? 'white' : 'var(--text-disabled)',
                            boxShadow: joinCode.length >= 5 && playerName.trim()
                                ? '6px 6px 0px rgba(231,76,60,0.3)' : 'none',
                        }}
                        onClick={handleJoinRoom}
                        disabled={loading || joinCode.length < 5 || !playerName.trim()}
                        whileTap={{ scale: 0.97 }}
                    >
                        {loading ? 'JOINING...' : 'JOIN'}
                    </motion.button>
                </div>

                {error && (
                    <p className="font-body text-sm mt-4" style={{ color: 'var(--danger)' }}>
                        {error}
                    </p>
                )}
            </motion.div>
        );
    }

    // Build unified player list for joinee view
    const localPlayers = hostSettings?.players || [];
    const totalPlayers = localPlayers.length + remotePlayers.length;

    // ── LOBBY: Show room code, players, start button ──
    return (
        <motion.div
            className="fixed inset-0 flex flex-col items-center px-6 pt-14 pb-8 overflow-y-auto"
            style={{ background: 'var(--bg-base)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
        >
            {/* Leave button */}
            <button
                onClick={handleLeaveRoom}
                className="fixed top-4 left-4 z-10 p-2 rounded-lg cursor-pointer flex items-center gap-1"
                style={{ color: 'var(--text-secondary)' }}
            >
                <LogOut className="w-4 h-4" />
                <span className="font-body text-xs">LEAVE</span>
            </button>

            {/* Connection indicator */}
            <div className="fixed top-4 right-4 z-10 flex items-center gap-1">
                {connectionStatus === 'connected' ? (
                    <Wifi className="w-4 h-4" style={{ color: 'var(--success)' }} />
                ) : (
                    <WifiOff className="w-4 h-4" style={{ color: 'var(--danger)' }} />
                )}
            </div>

            {/* Room code — shown for both host and joinee */}
            <motion.div
                className="text-center mb-6"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: 'easeOut' }}
            >
                <p className="font-body text-sm mb-2" style={{ color: 'var(--text-secondary)' }}>
                    ROOM CODE
                </p>
                <motion.button
                    onClick={handleCopyCode}
                    className="flex items-center gap-3 px-6 py-3 rounded-xl cursor-pointer mx-auto"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '3px solid var(--border-strong)',
                        boxShadow: '6px 6px 0px var(--border-subtle)',
                    }}
                    whileTap={{ scale: 0.97 }}
                >
                    <span className="font-mono text-3xl tracking-[0.3em] font-bold"
                        style={{ color: 'var(--text-primary)' }}>
                        {roomCode}
                    </span>
                    <span className="w-5 h-5 inline-flex items-center justify-center">
                        {copied ? (
                            <Check className="w-5 h-5" style={{ color: 'var(--success)' }} />
                        ) : (
                            <Copy className="w-5 h-5" style={{ color: 'var(--text-secondary)' }} />
                        )}
                    </span>
                </motion.button>
                {isHost ? (
                    <p className="font-body text-xs mt-2" style={{ color: 'var(--text-disabled)' }}>
                        Share this code with friends to join
                    </p>
                ) : (
                    <motion.p
                        className="font-body text-sm mt-3"
                        style={{ color: 'var(--text-secondary)' }}
                        animate={{ opacity: [0.5, 1, 0.5] }}
                        transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
                    >
                        Waiting for host to start...
                    </motion.p>
                )}
            </motion.div>

            {/* ── PLAYERS SECTION ── */}
            <motion.div
                className="w-full max-w-sm mb-6"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
            >
                <div className="flex items-center gap-2 mb-3">
                    <Users className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                    <p className="font-heading text-sm uppercase tracking-wider"
                        style={{ color: 'var(--accent)' }}>
                        PLAYERS ({totalPlayers})
                    </p>
                </div>

                <div className="space-y-2" style={{ minHeight: '120px' }}>
                    <AnimatePresence>
                        {/* Host's local players (joinee only) */}
                        {!isHost && localPlayers.map((p, i) => (
                            <motion.div
                                key={`local-${p.id}`}
                                className="flex items-center gap-3 px-4 py-2.5 rounded-lg"
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: '1px solid var(--border-strong)',
                                }}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.3, delay: i * 0.04, ease: 'easeOut' }}
                            >
                                <div className="w-2 h-2 rounded-full"
                                    style={{ background: 'var(--text-disabled)' }} />
                                <span className="font-heading text-sm flex-1"
                                    style={{ color: 'var(--text-primary)' }}>
                                    {p.name}
                                </span>
                                <span className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                                    style={{ background: 'var(--bg-surface)', color: 'var(--text-disabled)' }}>
                                    LOCAL
                                </span>
                            </motion.div>
                        ))}

                        {/* Online players */}
                        {remotePlayers.map((p, i) => (
                            <motion.div
                                key={p.uid}
                                className="flex items-center gap-3 px-4 py-2.5 rounded-lg"
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: '1px solid var(--border-strong)',
                                }}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                transition={{ duration: 0.3, delay: (localPlayers.length + i) * 0.04, ease: 'easeOut' }}
                            >
                                <div className="w-2 h-2 rounded-full"
                                    style={{ background: p.connected ? 'var(--success)' : 'var(--text-disabled)' }} />
                                <span className="font-heading text-sm flex-1"
                                    style={{ color: 'var(--text-primary)' }}>
                                    {p.name}
                                    {p.uid === myUid && (
                                        <span className="font-body text-xs ml-1.5" style={{ color: 'var(--text-disabled)' }}>(you)</span>
                                    )}
                                </span>
                                {p.connected ? (
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                                        style={{ background: 'rgba(46,204,113,0.1)', color: 'var(--success)' }}>
                                        ONLINE
                                    </span>
                                ) : (
                                    <span className="font-mono text-[10px] px-1.5 py-0.5 rounded"
                                        style={{ background: 'var(--bg-surface)', color: 'var(--text-disabled)' }}>
                                        OFFLINE
                                    </span>
                                )}
                            </motion.div>
                        ))}
                    </AnimatePresence>

                    {totalPlayers === 0 && (
                        <p className="font-body text-sm text-center py-4"
                            style={{ color: 'var(--text-disabled)' }}>
                            No one has joined yet...
                        </p>
                    )}
                </div>
            </motion.div>

            {/* ── FULL SETTINGS PREVIEW (joinee only) ── */}
            {!isHost && hostSettings && (
                <motion.div
                    className="w-full max-w-2xl mb-6"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.2, ease: 'easeOut' }}
                >
                    <SettingsScreen readOnly settings={hostSettings} />
                </motion.div>
            )}

            {/* Host: proceed to settings */}
            {isHost && (
                <div className="mt-auto w-full max-w-xs">
                    <motion.button
                        className="w-full py-4 rounded-lg font-heading text-xl cursor-pointer"
                        style={{
                            background: 'var(--danger)',
                            color: 'white',
                            boxShadow: '6px 6px 0px rgba(231,76,60,0.3)',
                        }}
                        onClick={handleStartGame}
                        whileTap={{ scale: 0.97 }}
                    >
                        SETUP GAME
                    </motion.button>
                    <p className="font-body text-xs text-center mt-2"
                        style={{ color: 'var(--text-disabled)' }}>
                        You can also add local players in the next screen
                    </p>
                </div>
            )}
        </motion.div>
    );
}
