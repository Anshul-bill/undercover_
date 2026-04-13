import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSettingsStore } from '../store/settingsStore.js';
import { useGameStore, PHASES, generateSessionId } from '../store/gameStore.js';
import { ROLES, getOptionalRoles, getRoleById } from '../data/roles.js';
import { selectWordPair } from '../engine/wordSelector.js';
import { wordPairs } from '../data/wordPairs.js';
import RoleArtwork from '../components/RoleArtwork.jsx';
import { Plus, X, Users, Settings, Play, AlertTriangle, ChevronLeft, Clock, Minus, Sparkles, ShieldAlert, Wifi } from 'lucide-react';
import { playSound } from '../engine/soundManager.js';
import { checkRoleBalance } from '../engine/balanceChecker.js';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { updateRoomStatus } from '../firebase/roomManager.js';
import { syncToFirebase } from '../firebase/gameSync.js';
import { callInitializeGame } from '../firebase/cloudFunctions.js';

const DIFFICULTY_OPTIONS = ['easy', 'medium', 'hard', 'mixed'];

export default function SettingsScreen({ readOnly = false, settings = null }) {
    const storeValues = useSettingsStore();
    const { addPlayer, removePlayer, toggleRole, setUndercoverCount, setTimerEnabled, setTimerDuration, setWordDifficulty, toggleAmnesicMode, toggleBlindMode, toggleFalafelAutoMode, setWhitehatCount } = storeValues;
    const resolvedSettings = readOnly && settings ? {
        players: settings.players || [],
        enabledRoles: settings.enabledRoles || [],
        undercoverCount: settings.undercoverCount ?? 1,
        timerEnabled: settings.timerEnabled ?? false,
        timerDuration: settings.timerDuration ?? 20,
        wordDifficulty: settings.wordDifficulty || 'medium',
        amnesicMode: settings.amnesicMode ?? false,
        blindMode: settings.blindMode ?? false,
        falafelAutoMode: settings.falafelAutoMode ?? false,
    } : storeValues;
    const { players, enabledRoles, undercoverCount, timerEnabled, timerDuration, wordDifficulty, amnesicMode, blindMode, falafelAutoMode, whitehatCount } = resolvedSettings;
    const { initGame, advancePhase, wordUsageMap, recordWordPairUsed } = useGameStore();
    const { roomCode, remotePlayers, isHost } = useMultiplayerStore();
    const isOnline = readOnly || roomCode !== null;
    const [nameInput, setNameInput] = useState('');

    const optionalRoles = getOptionalRoles();

    // In online mode, combine local + remote players for total count
    const allPlayers = readOnly && settings
        ? [...(settings.players || []), ...remotePlayers.map(rp => ({ id: rp.uid, name: rp.name, type: 'remote' }))]
        : isOnline
            ? [...players, ...remotePlayers.map(rp => ({ id: rp.uid, name: rp.name, type: 'remote' }))]
            : players;
    // Calculate civilian count
    const totalSlots = allPlayers.length;
    const maxUndercover = Math.max(1, Math.floor(totalSlots / 2) - 1);
    const whitehatEnabled = enabledRoles.includes('whitehat');
    const minUC = whitehatEnabled ? 0 : 1;
    const effectiveUC = Math.max(minUC, Math.min(undercoverCount, maxUndercover));
    let usedSlots = effectiveUC;
    enabledRoles.forEach(r => {
        const role = ROLES[r];
        if (role?.isPairRole) usedSlots += 2;
        else usedSlots += 1;
    });
    const civilianCount = Math.max(0, totalSlots - usedSlots);

    // Balance checker
    const balanceResult = allPlayers.length >= 4
        ? checkRoleBalance(enabledRoles, allPlayers.length, effectiveUC)
        : { status: 'balanced', violations: [], warnings: [], goodMatches: [] };

    const canStart = allPlayers.length >= 4 && balanceResult.status !== 'illegal';
    const [shakeStart, setShakeStart] = useState(false);
    const [toastDismissedKey, setToastDismissedKey] = useState(null);
    const removeCooldownRef = useRef(false);

    // Reset toast dismiss when settings change
    useEffect(() => {
        setToastDismissedKey(null);
    }, [enabledRoles, players.length, undercoverCount]);

    const handleAddPlayer = () => {
        if (nameInput.trim() && players.length < 12) {
            addPlayer(nameInput.trim());
            setNameInput('');
        }
    };

    const [startingGame, setStartingGame] = useState(false);

    // Bug 11 fix: pass wordUsageMap, record usage after selection
    const handleStartGame = async () => {
        playSound('tap');

        // Online mode: use Cloud Function for server-authoritative game init
        if (isOnline && roomCode) {
            setStartingGame(true);
            try {
                // Race against timeout — Render free tier cold starts can take 30s+
                const timeoutPromise = new Promise((_, reject) =>
                    setTimeout(() => reject(new Error('Server timeout')), 8000)
                );
                const result = await Promise.race([callInitializeGame({
                    roomCode,
                    localPlayers: players,
                    enabledRoles: [...enabledRoles],
                    undercoverCount,
                    whitehatCount,
                    wordDifficulty,
                    timerEnabled,
                    timerDuration,
                    amnesicMode,
                    blindMode,
                    falafelAutoMode,
                }), timeoutPromise]);
                // Apply server result directly — do NOT call initGame locally
                if (result.success) {
                    // Build host's local assignments (local players have full data, remote have null)
                    const hostAssignments = result.hostAssignments || [];
                    const remoteStubs = (result.gameState.publicAssignments || [])
                        .filter(pa => !hostAssignments.some(ha => ha.playerId === pa.playerId))
                        .map(pa => ({ ...pa, role: null, word: null }));

                    useGameStore.setState({
                        sessionId: result.sessionId,
                        config: result.gameState.config,
                        wordPair: result.wordPair,
                        assignments: [...hostAssignments, ...remoteStubs],
                        specialState: result.specialState,
                        playerPoints: result.gameState.playerPoints || {},
                        pointsLog: [],
                        firstEliminatedPlayerId: null,
                        basePointsAwarded: false,
                        falafelTarget: result.gameState.falafelTarget,
                        falafelEffect: result.gameState.falafelEffect,
                        roundMemePlayerId: result.gameState.roundMemePlayerId,
                        phase: 'role_reveal',
                        currentRound: 1,
                        activePlayerIndex: 0,
                        speakingOrder: result.gameState.speakingOrder,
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
                    });
                }
            } catch (err) {
                console.error('Cloud Function initializeGame failed:', err);
                // Fallback to local init
                const sessionId = generateSessionId();
                const pair = selectWordPair([...wordPairs], sessionId, wordUsageMap || {}, wordDifficulty);
                initGame(allPlayers, enabledRoles, pair, sessionId);
                recordWordPairUsed(pair.id, sessionId);
                await updateRoomStatus(roomCode, 'playing');
                const state = useGameStore.getState();
                await syncToFirebase(roomCode, state, remotePlayers);
            } finally {
                setStartingGame(false);
            }
            return;
        }

        // Offline mode: local init (unchanged)
        const sessionId = generateSessionId();
        const pair = selectWordPair([...wordPairs], sessionId, wordUsageMap || {}, wordDifficulty);
        initGame(allPlayers, enabledRoles, pair, sessionId);
        recordWordPairUsed(pair.id, sessionId);
    };

    // Toast data for balance checker — collect ALL applicable messages
    const toastItems = [];
    if (balanceResult.status === 'illegal') {
        balanceResult.violations.forEach(v => toastItems.push({ type: 'danger', text: v.message }));
    } else if (balanceResult.status === 'warning') {
        balanceResult.warnings.forEach(w => toastItems.push({ type: 'warning', text: w.message }));
    }
    if (civilianCount < 2 && civilianCount > 0 && players.length >= 4 && balanceResult.status !== 'illegal') {
        toastItems.push({ type: 'warning', text: `Only ${civilianCount} Civilian — game may feel unbalanced.` });
    }
    if (balanceResult.goodMatches.length > 0 && balanceResult.status === 'balanced') {
        balanceResult.goodMatches.forEach(m => toastItems.push({ type: 'success', text: `${m.label} — ${m.message}` }));
    }
    const getToastStyle = (type) => ({
        color: type === 'danger' ? 'var(--danger)' : type === 'warning' ? 'var(--warning)' : 'var(--success)',
        Icon: type === 'danger' ? ShieldAlert : type === 'warning' ? AlertTriangle : Sparkles,
    });
    const borderType = toastItems.find(t => t.type === 'danger')?.type
        || toastItems.find(t => t.type === 'warning')?.type
        || 'success';
    const borderColor = getToastStyle(borderType).color;
    const toastContentKey = toastItems.map(t => t.text).join('|');
    const toastVisible = toastItems.length > 0 && toastDismissedKey !== toastContentKey;

    return (
        <motion.div
            className={readOnly ? "w-full" : "fixed inset-0 flex flex-col overflow-y-auto"}
            style={{ background: readOnly ? 'transparent' : 'var(--bg-base)' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
        >
            <div className={readOnly ? "w-full" : "w-full max-w-2xl mx-auto px-4 py-6"}>
                {/* Header */}
                {readOnly ? (
                    <div className="flex items-center gap-2 mb-4">
                        <Settings className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                        <span className="font-heading text-sm uppercase tracking-wider"
                            style={{ color: 'var(--text-secondary)' }}>
                            GAME SETTINGS
                        </span>
                    </div>
                ) : (
                <div className="flex items-center gap-3 mb-6">
                    <button
                        onClick={() => advancePhase(isOnline ? PHASES.LOBBY : PHASES.IDLE)}
                        className="p-2 rounded-lg cursor-pointer transition-all hover:bg-bg-surface"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>
                    <Settings className="w-6 h-6" style={{ color: 'var(--text-secondary)' }} />
                    <h1 className="font-heading text-2xl" style={{ color: 'var(--text-primary)' }}>
                        Game Setup
                    </h1>
                </div>
                )}

                {/* === PLAYER SETUP === */}
                {!readOnly && <section className="mb-8">
                    <div className="flex items-center gap-2 mb-3">
                        <Users className="w-5 h-5" style={{ color: 'var(--text-secondary)' }} />
                        <h2 className="font-heading text-lg" style={{ color: 'var(--text-primary)' }}>
                            Players ({allPlayers.length}/12)
                        </h2>
                    </div>

                    {/* Add player input */}
                    <div className="flex gap-2 mb-3">
                        <input
                            type="text"
                            value={nameInput}
                            onChange={(e) => setNameInput(e.target.value)}
                            placeholder="Enter player name..."
                            className="flex-1 px-3 py-2 rounded-md font-body text-sm"
                            style={{
                                background: 'var(--bg-surface)',
                                border: '2px solid var(--border-strong)',
                                color: 'var(--text-primary)',
                                outline: 'none',
                            }}
                            onKeyDown={(e) => e.key === 'Enter' && handleAddPlayer()}
                            maxLength={20}
                        />
                        <button
                            onClick={handleAddPlayer}
                            disabled={players.length >= 12 || !nameInput.trim()}
                            className="px-4 py-2 rounded-md font-heading text-sm cursor-pointer transition-all hover:translate-x-[-1px] hover:translate-y-[-1px]"
                            style={{
                                background: players.length >= 12 ? 'var(--bg-surface)' : 'var(--success)',
                                color: players.length >= 12 ? 'var(--text-disabled)' : 'white',
                                opacity: players.length >= 12 ? 0.5 : 1,
                                boxShadow: 'var(--shadow-brutal-sm)',
                            }}
                        >
                            <Plus className="w-4 h-4 inline -mt-0.5" /> ADD
                        </button>
                    </div>

                    {/* Player list */}
                    <div className="space-y-2">
                        <AnimatePresence>
                        {players.map((player, i) => (
                            <motion.div
                                key={player.id}
                                className="flex items-center justify-between px-3 py-2 rounded-md overflow-hidden"
                                style={{
                                    background: 'var(--bg-surface)',
                                    border: '1px solid var(--border-subtle)',
                                }}
                                initial={{ opacity: 0, x: -10 }}
                                animate={{ opacity: 1, x: 0 }}
                                exit={{ opacity: 0, x: -20, height: 0, marginBottom: 0, paddingTop: 0, paddingBottom: 0 }}
                                transition={{ delay: i * 0.03, exit: { duration: 0.2, delay: 0 } }}
                            >
                                <span className="font-body text-sm" style={{ color: 'var(--text-primary)' }}>
                                    {i + 1}. {player.name}
                                </span>
                                <button
                                    onClick={() => {
                                        if (removeCooldownRef.current) return;
                                        removeCooldownRef.current = true;
                                        removePlayer(player.id);
                                        setTimeout(() => { removeCooldownRef.current = false; }, 250);
                                    }}
                                    className="p-1 rounded cursor-pointer transition-all hover:bg-bg-elevated"
                                    style={{ color: 'var(--text-secondary)' }}
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </motion.div>
                        ))}
                        </AnimatePresence>
                    </div>

                    {/* Remote players (online mode) */}
                    {isOnline && remotePlayers.length > 0 && (
                        <div className="mt-4">
                            <div className="flex items-center gap-2 mb-2">
                                <Wifi className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                                <span className="font-heading text-sm" style={{ color: 'var(--accent)' }}>
                                    Online Players ({remotePlayers.length})
                                </span>
                            </div>
                            <div className="space-y-2">
                                <AnimatePresence>
                                {remotePlayers.map((rp, i) => (
                                    <motion.div
                                        key={rp.uid}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        exit={{ opacity: 0, x: 10 }}
                                        transition={{ duration: 0.25, delay: i * 0.05 }}
                                        className="flex items-center justify-between px-3 py-2 rounded-md"
                                        style={{
                                            background: 'var(--bg-surface)',
                                            border: '1px solid var(--accent)',
                                            borderLeft: '3px solid var(--accent)',
                                        }}
                                    >
                                        <div className="flex items-center gap-2">
                                            <motion.div
                                                className="w-2 h-2 rounded-full"
                                                animate={{ background: rp.connected ? 'var(--success)' : 'var(--text-disabled)' }}
                                                transition={{ duration: 0.3 }}
                                            />
                                            <span className="font-body text-sm" style={{ color: 'var(--text-primary)' }}>
                                                {rp.name}
                                            </span>
                                        </div>
                                        <span className="font-mono text-[10px]" style={{ color: 'var(--accent)' }}>
                                            ONLINE
                                        </span>
                                    </motion.div>
                                ))}
                                </AnimatePresence>
                            </div>
                        </div>
                    )}

                    {allPlayers.length < 4 && (
                        <p className="font-body text-xs mt-2" style={{ color: 'var(--warning)' }}>
                            Need at least 4 players to start
                        </p>
                    )}
                </section>}

                {/* === UNDERCOVER COUNT === */}
                <section className="mb-8">
                    <h2 className="font-heading text-lg mb-3" style={{ color: 'var(--text-primary)' }}>
                        Undercover Agents: {effectiveUC}
                    </h2>
                    <div className="flex items-center gap-3">
                        <button
                            onClick={readOnly ? undefined : () => setUndercoverCount(Math.max(minUC, undercoverCount - 1))}
                            disabled={readOnly || effectiveUC <= minUC}
                            className={`w-10 h-10 rounded-lg font-heading text-xl flex items-center justify-center transition-all ${readOnly ? '' : 'cursor-pointer'}`}
                            style={{
                                background: (readOnly || effectiveUC <= minUC) ? 'var(--bg-surface)' : 'var(--bg-elevated)',
                                border: '2px solid var(--border-strong)',
                                color: (readOnly || effectiveUC <= minUC) ? 'var(--text-disabled)' : 'var(--text-primary)',
                                opacity: (readOnly || effectiveUC <= minUC) ? 0.5 : 1,
                                pointerEvents: readOnly ? 'none' : undefined,
                            }}
                        >
                            <Minus className="w-4 h-4" />
                        </button>
                        <div
                            className="flex-1 h-10 rounded-lg flex items-center justify-center font-mono text-lg font-bold"
                            style={{
                                background: 'var(--bg-surface)',
                                border: '2px solid var(--danger)',
                                color: 'var(--danger)',
                            }}
                        >
                            <AnimatePresence mode="wait">
                                <motion.span
                                    key={undercoverCount}
                                    initial={{ scale: 0.8, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    exit={{ scale: 0.8, opacity: 0 }}
                                    transition={{ duration: 0.15 }}
                                >
                                    {effectiveUC}
                                </motion.span>
                            </AnimatePresence>
                        </div>
                        <button
                            onClick={readOnly ? undefined : () => setUndercoverCount(Math.min(maxUndercover, undercoverCount + 1))}
                            disabled={readOnly || effectiveUC >= maxUndercover || maxUndercover <= 1}
                            className={`w-10 h-10 rounded-lg font-heading text-xl flex items-center justify-center transition-all ${readOnly ? '' : 'cursor-pointer'}`}
                            style={{
                                background: (readOnly || effectiveUC >= maxUndercover) ? 'var(--bg-surface)' : 'var(--bg-elevated)',
                                border: '2px solid var(--border-strong)',
                                color: (readOnly || effectiveUC >= maxUndercover) ? 'var(--text-disabled)' : 'var(--text-primary)',
                                opacity: (readOnly || effectiveUC >= maxUndercover || maxUndercover <= 1) ? 0.5 : 1,
                                pointerEvents: readOnly ? 'none' : undefined,
                            }}
                        >
                            <Plus className="w-4 h-4" />
                        </button>
                    </div>
                    <p className="font-body text-xs mt-2" style={{ color: 'var(--text-disabled)' }}>
                        {whitehatEnabled ? `Min 0, max ${maxUndercover}` : `Max ${maxUndercover}`} for {allPlayers.length} players
                    </p>
                </section>

                {/* === TIMER === */}
                <section className="mb-8">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <Clock className="w-5 h-5" style={{ color: 'var(--text-secondary)' }} />
                            <h2 className="font-heading text-lg" style={{ color: 'var(--text-primary)' }}>
                                Timer
                            </h2>
                        </div>
                        <button
                            onClick={readOnly ? undefined : () => setTimerEnabled(!timerEnabled)}
                            className={`flex items-center gap-2 ${readOnly ? '' : 'cursor-pointer'}`}
                            style={{ pointerEvents: readOnly ? 'none' : undefined }}
                        >
                            <span className="font-mono text-xs font-bold" style={{
                                color: timerEnabled ? 'var(--success)' : 'var(--text-disabled)',
                            }}>
                                {timerEnabled ? 'ON' : 'OFF'}
                            </span>
                            <div
                                className="w-10 h-5 rounded-full relative transition-all"
                                style={{
                                    background: timerEnabled ? 'var(--success)' : 'var(--border-strong)',
                                }}
                            >
                                <motion.div
                                    className="absolute top-0.5 w-4 h-4 rounded-full"
                                    style={{ background: 'white' }}
                                    animate={{ left: timerEnabled ? '22px' : '2px' }}
                                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                                />
                            </div>
                        </button>
                    </div>
                    <div style={{ opacity: timerEnabled ? 1 : 0.35, pointerEvents: (readOnly || !timerEnabled) ? 'none' : 'auto' }}>
                        <p className="font-mono text-sm mb-2" style={{ color: 'var(--text-secondary)' }}>
                            Duration: {timerDuration}s
                        </p>
                        <input
                            type="range"
                            min="10"
                            max="30"
                            value={timerDuration}
                            onChange={readOnly ? undefined : (e) => setTimerDuration(Number(e.target.value))}
                            className="w-full accent-[var(--danger)]"
                            disabled={readOnly || !timerEnabled}
                        />
                        <div className="flex justify-between font-mono text-xs" style={{ color: 'var(--text-disabled)' }}>
                            <span>10s</span>
                            <span>30s</span>
                        </div>
                    </div>
                </section>

                {/* === WORD DIFFICULTY === */}
                <section className="mb-8">
                    <h2 className="font-heading text-lg mb-3" style={{ color: 'var(--text-primary)' }}>
                        Word Difficulty
                    </h2>
                    <div className="flex gap-2">
                        {DIFFICULTY_OPTIONS.map(diff => {
                            const isActive = wordDifficulty === diff;
                            return (
                                <button
                                    key={diff}
                                    onClick={readOnly ? undefined : () => setWordDifficulty(diff)}
                                    className={`flex-1 py-2 rounded-lg font-heading text-sm transition-all ${readOnly ? '' : 'cursor-pointer'}`}
                                    style={{
                                        background: isActive ? 'var(--danger)' : 'var(--bg-surface)',
                                        color: isActive ? 'white' : 'var(--text-secondary)',
                                        border: isActive ? '2px solid var(--danger)' : '2px solid var(--border-subtle)',
                                        boxShadow: isActive ? 'var(--shadow-brutal-sm)' : 'none',
                                        pointerEvents: readOnly ? 'none' : undefined,
                                    }}
                                >
                                    {diff.toUpperCase()}
                                </button>
                            );
                        })}
                    </div>
                </section>

                {/* === AMNESIC MODE === */}
                <section className="mb-8">
                    <div className="flex items-center justify-between mb-1">
                        <h2 className="font-heading text-lg" style={{ color: 'var(--text-primary)' }}>
                            Amnesic Mode
                        </h2>
                        <button
                            onClick={readOnly ? undefined : toggleAmnesicMode}
                            className={`flex items-center gap-2 ${readOnly ? '' : 'cursor-pointer'}`}
                            style={{ pointerEvents: readOnly ? 'none' : undefined }}
                        >
                            <span className="font-mono text-xs font-bold" style={{
                                color: amnesicMode ? 'var(--success)' : 'var(--text-disabled)',
                            }}>
                                {amnesicMode ? 'ON' : 'OFF'}
                            </span>
                            <div
                                className="w-10 h-5 rounded-full relative transition-all"
                                style={{
                                    background: amnesicMode ? 'var(--success)' : 'var(--border-strong)',
                                }}
                            >
                                <motion.div
                                    className="absolute top-0.5 w-4 h-4 rounded-full"
                                    style={{ background: 'white' }}
                                    animate={{ left: amnesicMode ? '22px' : '2px' }}
                                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                                />
                            </div>
                        </button>
                    </div>
                    <p className="font-body text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Allows players to secretly re-check their word mid-game.
                    </p>
                </section>

                {/* === BLIND UNDERCOVER === */}
                <section className="mb-8">
                    <div className="flex items-center justify-between mb-1">
                        <h2 className="font-heading text-lg" style={{ color: 'var(--text-primary)' }}>
                            Blind Undercover
                        </h2>
                        <button
                            onClick={readOnly ? undefined : toggleBlindMode}
                            className={`flex items-center gap-2 ${readOnly ? '' : 'cursor-pointer'}`}
                            style={{ pointerEvents: readOnly ? 'none' : undefined }}
                        >
                            <span className="font-mono text-xs font-bold" style={{
                                color: blindMode ? 'var(--success)' : 'var(--text-disabled)',
                            }}>
                                {blindMode ? 'ON' : 'OFF'}
                            </span>
                            <div
                                className="w-10 h-5 rounded-full relative transition-all"
                                style={{
                                    background: blindMode ? 'var(--success)' : 'var(--border-strong)',
                                }}
                            >
                                <motion.div
                                    className="absolute top-0.5 w-4 h-4 rounded-full"
                                    style={{ background: 'white' }}
                                    animate={{ left: blindMode ? '22px' : '2px' }}
                                    transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                                />
                            </div>
                        </button>
                    </div>
                    <p className="font-body text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Nobody knows who the Undercover is — not even them. They see &quot;Civilian&quot; but get the undercover word.
                    </p>
                </section>

                {/* === ROLE TOGGLES === */}
                <section className="mb-8">
                    <h2 className="font-heading text-lg mb-3" style={{ color: 'var(--text-primary)' }}>
                        Optional Roles
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {optionalRoles.map(role => {
                            const isEnabled = enabledRoles.includes(role.id);
                            const needsMorePlayers = role.minPlayers && allPlayers.length < role.minPlayers;
                            const isDisabled = needsMorePlayers;
                            const hasGoodMatch = balanceResult.goodMatches.some(m => m.roles?.includes(role.id));

                            return (
                                <motion.div
                                    key={role.id}
                                    className={`relative overflow-hidden rounded-lg text-left transition-all duration-200 ${readOnly ? '' : 'cursor-pointer'}`}
                                    style={{
                                        background: isEnabled && !isDisabled
                                            ? `linear-gradient(135deg, ${role.color}12, var(--bg-surface))`
                                            : 'var(--bg-surface)',
                                        border: isEnabled && !isDisabled
                                            ? `2px solid ${role.color}`
                                            : '2px solid var(--border-subtle)',
                                        borderLeft: isEnabled && !isDisabled ? `4px solid ${role.color}` : undefined,
                                        opacity: isDisabled ? 0.5 : 1,
                                        cursor: readOnly ? 'default' : (isDisabled ? 'not-allowed' : 'pointer'),
                                        transition: 'all 0.2s ease',
                                    }}
                                    onClick={readOnly ? undefined : () => !isDisabled && toggleRole(role.id)}
                                    whileTap={readOnly ? {} : (!isDisabled ? { scale: 0.98 } : {})}
                                >
                                    {/* Artwork background */}
                                    {role.artworkFile && (
                                        <div className="absolute right-0 top-0 bottom-0 w-24 opacity-20 overflow-hidden">
                                            <RoleArtwork roleId={role.id} />
                                        </div>
                                    )}

                                    <div className="relative p-3">
                                        <div className="flex items-center justify-between mb-1">
                                            <span className="font-heading text-base" style={{
                                                color: isEnabled && !isDisabled ? role.color : 'var(--text-primary)',
                                            }}>
                                                {role.name}
                                            </span>
                                            {isDisabled ? (
                                                <span className="font-mono text-[10px] px-2 py-0.5 rounded-full" style={{
                                                    background: 'rgba(243,156,18,0.15)',
                                                    color: 'var(--warning)',
                                                }}>
                                                    Requires {role.minPlayers}+ players
                                                </span>
                                            ) : (
                                                <div
                                                    className="w-10 h-5 rounded-full relative transition-all"
                                                    style={{
                                                        background: isEnabled ? role.color : 'var(--border-strong)',
                                                    }}
                                                >
                                                    <motion.div
                                                        className="absolute top-0.5 w-4 h-4 rounded-full"
                                                        style={{ background: 'white' }}
                                                        animate={{ left: isEnabled ? '22px' : '2px' }}
                                                        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                                                    />
                                                </div>
                                            )}
                                        </div>

                                        <p className="font-body text-xs" style={{ color: 'var(--text-secondary)' }}>
                                            {role.shortDesc}
                                        </p>

                                        {/* Mr. Mime visibility note */}
                                        {role.id === 'mrmeme' && (
                                            <p className="font-body text-[10px] mt-1 italic" style={{ color: 'var(--warning)' }}>
                                                Only activate if all players can physically see each other.
                                            </p>
                                        )}

                                        {/* Falafel Vendor auto mode toggle */}
                                        {role.id === 'falafelvendor' && isEnabled && !isDisabled && (
                                            <div
                                                className="flex items-center justify-between mt-2 px-2 py-1.5 rounded"
                                                style={{ background: 'rgba(39,174,96,0.08)' }}
                                                onClick={(e) => e.stopPropagation()}
                                            >
                                                <span className="font-body text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                                    Auto mode (keeps identity secret)
                                                </span>
                                                <div
                                                    className="w-8 h-4 rounded-full relative cursor-pointer flex-shrink-0"
                                                    style={{ background: falafelAutoMode ? '#27AE60' : 'var(--border-strong)' }}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        if (!readOnly) toggleFalafelAutoMode();
                                                    }}
                                                >
                                                    <motion.div
                                                        className="absolute top-0.5 w-3 h-3 rounded-full"
                                                        style={{ background: 'white' }}
                                                        animate={{ left: falafelAutoMode ? '17px' : '2px' }}
                                                        transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                                                    />
                                                </div>
                                            </div>
                                        )}

                                        {/* Whitehat player count */}
                                        {role.id === 'whitehat' && isEnabled && !isDisabled && (() => {
                                            // UC + WH <= floor(players / 2) — equal split allowed
                                            const maxNonCivilian = Math.floor(totalSlots / 2);
                                            const maxWH = Math.max(1, maxNonCivilian - effectiveUC);
                                            const effectiveWH = Math.min(whitehatCount, maxWH);
                                            return (
                                                <span
                                                    className="inline-flex items-center ml-2 rounded-full overflow-hidden"
                                                    style={{ border: '1px solid var(--border-subtle)', height: '18px', verticalAlign: 'middle' }}
                                                    onClick={(e) => e.stopPropagation()}
                                                >
                                                    <motion.button
                                                        onClick={(e) => { e.stopPropagation(); if (!readOnly && effectiveWH > 1) setWhitehatCount(effectiveWH - 1); }}
                                                        className="px-1 h-full flex items-center justify-center cursor-pointer"
                                                        style={{
                                                            background: 'transparent',
                                                            color: effectiveWH <= 1 ? 'var(--text-disabled)' : '#F39C12',
                                                        }}
                                                        whileTap={effectiveWH > 1 ? { scale: 0.7 } : {}}
                                                    >
                                                        <Minus className="w-2 h-2" />
                                                    </motion.button>
                                                    <AnimatePresence mode="wait">
                                                        <motion.span
                                                            key={effectiveWH}
                                                            className="font-mono text-[10px] font-bold leading-none"
                                                            style={{ color: '#F39C12', minWidth: '10px', textAlign: 'center' }}
                                                            initial={{ y: -8, opacity: 0 }}
                                                            animate={{ y: 0, opacity: 1 }}
                                                            exit={{ y: 8, opacity: 0 }}
                                                            transition={{ duration: 0.12 }}
                                                        >
                                                            {effectiveWH}
                                                        </motion.span>
                                                    </AnimatePresence>
                                                    <motion.button
                                                        onClick={(e) => { e.stopPropagation(); if (!readOnly && effectiveWH < maxWH) setWhitehatCount(effectiveWH + 1); }}
                                                        className="px-1 h-full flex items-center justify-center cursor-pointer"
                                                        style={{
                                                            background: 'transparent',
                                                            color: effectiveWH >= maxWH ? 'var(--text-disabled)' : '#F39C12',
                                                        }}
                                                        whileTap={effectiveWH < maxWH ? { scale: 0.7 } : {}}
                                                    >
                                                        <Plus className="w-2 h-2" />
                                                    </motion.button>
                                                </span>
                                            );
                                        })()}

                                        {/* Team badge */}
                                        <span className="inline-block mt-1 px-2 py-0.5 rounded-full font-mono text-[10px]"
                                            style={{
                                                background: role.team === 'undercover' ? 'rgba(231,76,60,0.15)' : role.team === 'solo' ? 'rgba(241,196,15,0.15)' : role.team === 'split' ? 'rgba(155,89,182,0.15)' : 'rgba(74,144,217,0.15)',
                                                color: role.team === 'undercover' ? 'var(--danger)' : role.team === 'solo' ? '#F1C40F' : role.team === 'split' ? '#9B59B6' : 'var(--role-civilian)',
                                            }}
                                        >
                                            {role.team === 'undercover' ? '!! UNDERCOVER TEAM' :
                                                role.team === 'split' ? 'SPLIT TEAMS' :
                                                    role.team === 'solo' ? 'SOLO' : 'CIVILIAN'}
                                        </span>

                                        {/* Good match sparkle badge */}
                                        {hasGoodMatch && isEnabled && (
                                            <motion.span
                                                key={hasGoodMatch ? 'sparkle-visible' : 'sparkle-hidden'}
                                                className="inline-block ml-2 font-mono text-[10px] px-1.5 py-0.5 rounded-full"
                                                style={{
                                                    background: 'rgba(39,174,96,0.15)',
                                                    color: 'var(--success)',
                                                }}
                                                initial={{ opacity: 0, scale: 0.8 }}
                                                animate={{ opacity: 1, scale: 1 }}
                                                transition={{ duration: 0.2 }}
                                            >
                                                ✨
                                            </motion.span>
                                        )}

                                        {/* Pair role warning */}
                                        {role.isPairRole && isEnabled && !isDisabled && (
                                            <span className="inline-block ml-2 font-mono text-[10px]" style={{ color: 'var(--warning)' }}>
                                                +2 players
                                            </span>
                                        )}
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                </section>


                {/* === START BUTTON === */}
                {!readOnly && <motion.button
                    className="w-full py-4 rounded-lg font-heading text-xl cursor-pointer transition-all duration-200 mb-8"
                    style={{
                        background: canStart ? 'var(--danger)' : 'var(--bg-surface)',
                        color: canStart ? 'white' : 'var(--text-disabled)',
                        boxShadow: canStart ? '6px 6px 0px rgba(231,76,60,0.3)' : 'none',
                        opacity: canStart ? 1 : 0.5,
                    }}
                    onClick={canStart ? handleStartGame : () => {
                        setShakeStart(true);
                        setTimeout(() => setShakeStart(false), 500);
                    }}
                    whileTap={canStart ? { scale: 0.97 } : {}}
                    whileHover={canStart ? { translate: '-2px -2px' } : {}}
                    animate={shakeStart ? { x: [0, -8, 8, -8, 8, 0] } : { x: 0 }}
                    transition={shakeStart ? { duration: 0.4 } : {}}
                    disabled={startingGame}
                >
                    <Play className="inline w-6 h-6 mr-2 -mt-1" />
                    {startingGame ? 'STARTING...' : 'START GAME'}
                </motion.button>}
            </div>

            {/* Floating balance toast */}
            {!readOnly && (
            <AnimatePresence>
                {toastVisible && (
                    <motion.div
                        key={toastItems.map(t => t.type).join('-')}
                        className="fixed bottom-24 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md"
                        style={{ x: '-50%' }}
                        initial={{ opacity: 0, y: 40 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 40 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                    >
                        <div style={{
                            position: 'relative',
                            background: 'rgba(30, 30, 35, 0.92)',
                            backdropFilter: 'blur(12px)',
                            WebkitBackdropFilter: 'blur(12px)',
                            borderRadius: 12,
                            padding: '10px 36px 10px 14px',
                            borderLeft: `3px solid ${borderColor}`,
                            border: `1px solid color-mix(in srgb, ${borderColor} 25%, transparent)`,
                            boxShadow: '0 8px 32px rgba(0,0,0,0.4), 0 0 0 1px rgba(255,255,255,0.05)',
                        }}>
                            <button
                                onClick={() => setToastDismissedKey(toastContentKey)}
                                className="absolute top-2 right-2 cursor-pointer"
                                style={{
                                    width: 14, height: 14, borderRadius: '50%',
                                    background: 'var(--danger)', border: 'none',
                                    boxShadow: '0 0 6px rgba(231,76,60,0.4)',
                                }}
                            />
                            {toastItems.map((item, i) => {
                                const { color, Icon } = getToastStyle(item.type);
                                return (
                                    <div key={i} className="flex items-start gap-2" style={i > 0 ? { marginTop: 6 } : {}}>
                                        <Icon className="w-4 h-4 flex-shrink-0 mt-0.5" style={{ color }} />
                                        <p className="font-body text-sm" style={{ color }}>{item.text}</p>
                                    </div>
                                );
                            })}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
            )}
        </motion.div>
    );
}
