import React, { useState, useCallback, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { getRoleById } from '../data/roles.js';
import { getBlindDisplayInfo } from '../engine/blindMode.js';
import Timer from '../components/Timer.jsx';
import PlayerCard from '../components/PlayerCard.jsx';
import { Mic, ChevronRight, Zap, RotateCcw, HelpCircle, Eye, Lock, Wifi } from 'lucide-react';
import RestartModal from '../components/RestartModal.jsx';
import RulesScreen from './RulesScreen.jsx';
import { warmUpAudio } from '../engine/soundManager.js';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { sendAction } from '../firebase/roomManager.js';

export default function DescriptionScreen() {
    const {
        sessionId, speakingOrder, activePlayerIndex, config, assignments,
        eliminated, clueHistory, currentRound, advancePhase,
        advanceSpeaker, recordClue, specialState, phase,
        roundMemePlayerId, falafelTarget, falafelEffect,
        setFalafelToken, awardPoints,
    } = useGameStore();

    // Multiplayer state
    const { roomCode, isHost, myUid } = useMultiplayerStore();
    const isOnline = roomCode !== null;
    const isRemote = isOnline && !isHost;

    // Read timer settings from game config (snapshotted at init)
    const timerEnabled = config.timerEnabled !== false;
    const timerDuration = config.timerDuration || 20;

    const [clueText, setClueText] = useState('');

    const [showRestartModal, setShowRestartModal] = useState(false);
    const [showRules, setShowRules] = useState(false);
    const [showAmnesicOverlay, setShowAmnesicOverlay] = useState(false);
    const [amnesicSelectedPlayer, setAmnesicSelectedPlayer] = useState(null);
    const [amnesicPassDevice, setAmnesicPassDevice] = useState(false);
    const [amnesicWord, setAmnesicWord] = useState(null);
    const [amnesicRole, setAmnesicRole] = useState(null);
    const [amnesicHolding, setAmnesicHolding] = useState(false);
    const [amnesicHoldProgress, setAmnesicHoldProgress] = useState(0);
    const [amnesicCountdown, setAmnesicCountdown] = useState(5);
    const [falafelPickTarget, setFalafelPickTarget] = useState(null);
    const [falafelNotification, setFalafelNotification] = useState(null); // {effect, targetName}
    const historyRef = useRef(null);
    const amnesicTimerRef = useRef(null);
    const amnesicHoldRef = useRef(null);
    const amnesicHoldStartRef = useRef(null);
    const falafelTimeoutRef = useRef(null);

    // Cleanup rAF and timeouts on unmount
    useEffect(() => {
        return () => {
            cancelAnimationFrame(amnesicHoldRef.current);
            clearTimeout(amnesicTimerRef.current);
            clearTimeout(falafelTimeoutRef.current);
        };
    }, []);

    const eliminatedIds = new Set(eliminated.map(e => e.playerId));
    const activePlayers = config.players.filter(p => !eliminatedIds.has(p.id));
    const currentSpeakerId = speakingOrder[activePlayerIndex];
    const currentSpeaker = config.players.find(p => p.id === currentSpeakerId);

    // Is the current speaker a remote player?
    const isCurrentSpeakerRemote = isOnline && typeof currentSpeakerId === 'string';
    // Is this remote player the current speaker?
    const isMyTurn = isRemote && currentSpeakerId === myUid;

    const isLastSpeaker = activePlayerIndex >= speakingOrder.length - 1;

    // Mr. Mime: check if current speaker is the mime player
    const isMemePlayer = roundMemePlayerId && currentSpeakerId === roundMemePlayerId;
    const memePlayerName = roundMemePlayerId
        ? config.players.find(p => p.id === roundMemePlayerId)?.name
        : null;

    // Ghost players from specialState
    const ghostPlayerIds = new Set(specialState.ghostPlayers || []);

    // Scroll clue history to bottom on new entry (smooth)
    useEffect(() => {
        if (historyRef.current) {
            historyRef.current.scrollTo({ top: historyRef.current.scrollHeight, behavior: 'smooth' });
        }
    }, [clueHistory.length]);

    // Amnesic auto-close timer with visible countdown
    useEffect(() => {
        if (amnesicWord !== null) {
            setAmnesicCountdown(5);
            const countdownInterval = setInterval(() => {
                setAmnesicCountdown(prev => {
                    if (prev <= 1) {
                        clearInterval(countdownInterval);
                        setAmnesicWord(null);
                        setAmnesicRole(null);
                        setAmnesicSelectedPlayer(null);
                        setAmnesicPassDevice(false);
                        setAmnesicHolding(false);
                        setAmnesicHoldProgress(0);
                        setShowAmnesicOverlay(false);
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
            return () => clearInterval(countdownInterval);
        }
    }, [amnesicWord]);

    const actionGuardRef = useRef(false);
    const [remoteClueSubmitted, setRemoteClueSubmitted] = useState(false);

    // Reset remoteClueSubmitted when speaker changes
    useEffect(() => {
        setRemoteClueSubmitted(false);
    }, [activePlayerIndex]);

    const handleDone = useCallback(() => {
        if (actionGuardRef.current) return;
        actionGuardRef.current = true;
        setTimeout(() => { actionGuardRef.current = false; }, 500);
        warmUpAudio(); // user gesture — ensure AudioContext is running for next timer

        // Remote player: send clue to host instead of modifying store directly
        if (isRemote && isMyTurn) {
            const clue = isMemePlayer ? '(gestures only)' : (clueText.trim() || '');
            sendAction(roomCode, myUid, { type: 'CLUE_RECORDED', clue });
            setClueText('');
            setRemoteClueSubmitted(true);
            return;
        }

        if (isMemePlayer) {
            recordClue(currentSpeakerId, '(gestures only)');
        } else if (clueText.trim()) {
            recordClue(currentSpeakerId, clueText.trim());
        }
        setClueText('');

        if (isLastSpeaker) {
            advancePhase(PHASES.VOTING);
        } else {
            advanceSpeaker();
        }
    }, [clueText, currentSpeakerId, isLastSpeaker, isMemePlayer, recordClue, advancePhase, advanceSpeaker, isRemote, isMyTurn, roomCode, myUid]);

    const handleTimerExpire = useCallback(() => {
        handleDone();
    }, [handleDone]);

    // Amnesic mode: select player then show pass-the-device screen
    const handleAmnesicPlayerSelect = useCallback((playerId) => {
        setAmnesicSelectedPlayer(playerId);
        setAmnesicPassDevice(true);
    }, []);

    // Amnesic mode: player confirmed they have the device, show hold screen
    const handleAmnesicReady = useCallback(() => {
        setAmnesicPassDevice(false);
        setAmnesicHolding(true);
        setAmnesicHoldProgress(0);
    }, []);

    // Amnesic mode: hold-to-reveal handlers
    const startAmnesicHold = useCallback(() => {
        if (!amnesicHolding) return;
        amnesicHoldStartRef.current = Date.now();
        const animate = () => {
            const elapsed = Date.now() - amnesicHoldStartRef.current;
            const progress = Math.min(elapsed / 800, 1);
            setAmnesicHoldProgress(progress);
            if (progress >= 1) {
                const assignment = assignments.find(a => a.playerId === amnesicSelectedPlayer);
                setAmnesicHolding(false);
                setAmnesicHoldProgress(0);
                setAmnesicWord(assignment?.word || '???');
                if (assignment) {
                    const { displayRole } = getBlindDisplayInfo(assignment, config.blindMode);
                    setAmnesicRole(displayRole);
                } else {
                    setAmnesicRole(null);
                }
                return;
            }
            amnesicHoldRef.current = requestAnimationFrame(animate);
        };
        amnesicHoldRef.current = requestAnimationFrame(animate);
    }, [amnesicHolding, assignments, amnesicSelectedPlayer]);

    const cancelAmnesicHold = useCallback(() => {
        cancelAnimationFrame(amnesicHoldRef.current);
        setAmnesicHoldProgress(0);
    }, []);

    // Falafel Token phase: select target, award pick-time effects, show notification
    const handleFalafelTokenSelect = useCallback((targetId) => {
        if (!targetId) return;
        if (falafelTimeoutRef.current) clearTimeout(falafelTimeoutRef.current);
        setFalafelToken(targetId);
        const effect = useGameStore.getState().falafelEffect;
        const targetName = config.players.find(p => p.id === targetId)?.name || '???';

        if (effect === 'GOLDEN_SEED') {
            awardPoints(targetId, 2, 'Falafel — Golden Seed');
        } else if (effect === 'BURNT_BILL') {
            awardPoints(targetId, -2, 'Falafel — Burnt Bill');
        }

        setFalafelNotification({ effect, targetName });
        falafelTimeoutRef.current = setTimeout(() => {
            setFalafelNotification(null);
            advancePhase(PHASES.DESCRIPTION);
        }, 2500);
    }, [setFalafelToken, advancePhase, awardPoints, config.players]);

    // ── Falafel Token Phase ──
    if (phase === PHASES.FALAFEL_TOKEN) {
        const falafelVendorName = config.players.find(p => p.id === specialState.falafelVendorId)?.name || 'Falafel Vendor';

        // Show notification after token is assigned
        if (falafelNotification) {
            const EFFECT_DISPLAY = {
                SHIELD: { label: 'SHIELD', desc: 'If they get majority votes, they survive.', color: '#27AE60' },
                GOLDEN_SEED: { label: 'GOLDEN SEED', desc: `+2 points to ${falafelNotification.targetName}!`, color: '#F1C40F' },
                DOUBLE_VOTE: { label: 'DOUBLE VOTE', desc: 'Their vote counts twice this round.', color: '#3498DB' },
                FOOD_POISON: { label: 'FOOD POISON', desc: 'They cannot vote this round.', color: '#9B59B6' },
                BURNT_BILL: { label: 'BURNT BILL', desc: `-2 points to ${falafelNotification.targetName}.`, color: '#E74C3C' },
                THE_TARGET: { label: 'THE TARGET', desc: 'All votes against them count double.', color: '#E67E22' },
            };
            const display = EFFECT_DISPLAY[falafelNotification.effect] || { label: '???', desc: '', color: 'var(--text-secondary)' };

            return (
                <motion.div
                    className="fixed inset-0 flex flex-col items-center justify-center p-6"
                    style={{ background: 'var(--bg-base)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    <motion.div
                        className="flex flex-col items-center"
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    >
                        <Zap className="w-12 h-12 mb-4" style={{ color: display.color }} />
                        <p className="font-body text-sm mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Falafel given to <strong style={{ color: 'var(--text-primary)' }}>{falafelNotification.targetName}</strong>
                        </p>
                        <h2 className="font-display text-3xl mt-2 uppercase tracking-wider"
                            style={{ color: display.color, textShadow: `0 0 30px ${display.color}40` }}
                        >
                            {display.label}
                        </h2>
                        <p className="font-body text-sm mt-3 text-center max-w-xs" style={{ color: 'var(--text-secondary)' }}>
                            {display.desc}
                        </p>
                    </motion.div>
                </motion.div>
            );
        }

        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center p-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
            >
                <Zap className="w-10 h-10 mb-4" style={{ color: '#27AE60' }} />
                <h2 className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                    Falafel Token
                </h2>
                <p className="font-body text-sm mb-6 text-center" style={{ color: 'var(--text-secondary)' }}>
                    {falafelVendorName}, choose a player to give your falafel token to:
                </p>
                <div className="flex flex-wrap gap-3 justify-center max-w-sm">
                    {activePlayers
                        .filter(p => p.id !== specialState.falafelVendorId && !ghostPlayerIds.has(p.id))
                        .map(p => (
                            <motion.button
                                key={p.id}
                                onClick={() => handleFalafelTokenSelect(p.id)}
                                className="px-5 py-3 rounded-lg font-heading text-base cursor-pointer"
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: '2px solid #27AE60',
                                    color: 'var(--text-primary)',
                                    boxShadow: '3px 3px 0px rgba(39,174,96,0.3)',
                                }}
                                whileTap={{ scale: 0.95 }}
                                whileHover={{ translate: '-2px -2px' }}
                            >
                                {p.name}
                            </motion.button>
                        ))}
                </div>
            </motion.div>
        );
    }

    if (!currentSpeaker) return null;

    // ── Eliminated remote players just spectate ──
    if (isRemote && myUid) {
        const amIEliminated = eliminated.some(e => e.playerId === myUid);
        if (amIEliminated) {
            return (
                <motion.div
                    className="fixed inset-0 flex flex-col items-center justify-center px-6"
                    style={{ background: 'var(--bg-base)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    <Eye className="w-12 h-12 mb-4" style={{ color: 'var(--text-secondary)' }} />
                    <h2 className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                        You are eliminated
                    </h2>
                    <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                        Watching the round...
                    </p>
                </motion.div>
            );
        }
    }

    // ── Remote player: waiting after submitting clue ──
    if (isRemote && remoteClueSubmitted) {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center p-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <Mic className="w-10 h-10 mb-4" style={{ color: 'var(--success)' }} />
                <h2 className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                    Clue submitted!
                </h2>
                <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Waiting for other players...
                </p>
            </motion.div>
        );
    }

    // ── Remote player: not their turn — read-only view ──
    if (isRemote && !isMyTurn && currentSpeaker) {
        const roundCluesReadOnly = clueHistory.reduce((acc, clue) => {
            (acc[clue.round] = acc[clue.round] || []).push(clue);
            return acc;
        }, {});

        return (
            <motion.div
                className="fixed inset-0 flex flex-col"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
            >
                <div className="p-4 pb-0">
                    <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Round {currentRound} &bull; Speaker {activePlayerIndex + 1}/{speakingOrder.length}
                    </span>
                    <div className="overflow-hidden mt-3" style={{ minHeight: '72px' }}>
                        <motion.div
                            key={currentSpeakerId}
                            className="flex items-center gap-4 p-4 rounded-lg"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '2px solid var(--text-primary)',
                                boxShadow: '6px 6px 0px var(--border-strong)',
                            }}
                            initial={{ x: 40, opacity: 0 }}
                            animate={{ x: 0, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                        >
                            <Mic className="w-6 h-6 flex-shrink-0" style={{ color: 'var(--text-primary)' }} />
                            <div className="flex-1">
                                <h2 className="font-heading text-xl" style={{ color: 'var(--text-primary)' }}>
                                    {currentSpeaker.name}
                                </h2>
                                <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                                    {isMemePlayer ? 'is gesturing...' : 'is speaking...'}
                                </p>
                            </div>
                        </motion.div>
                    </div>
                </div>

                {/* Player row */}
                <div className="flex gap-2 px-4 py-3 overflow-x-auto scrollbar-hide">
                    {activePlayers
                        .filter(p => p.id !== currentSpeakerId)
                        .map(player => (
                            <div key={player.id} className="relative">
                                <PlayerCard
                                    player={player}
                                    status="active"
                                />
                            </div>
                        ))}
                    {eliminated.map(e => {
                        const player = config.players.find(p => p.id === e.playerId);
                        return player ? (
                            <div key={player.id} className="relative">
                                <PlayerCard
                                    player={player}
                                    status={ghostPlayerIds.has(e.playerId) ? 'ghost' : 'eliminated'}
                                />
                            </div>
                        ) : null;
                    })}
                </div>

                {/* Clue history (read-only) */}
                <div
                    ref={historyRef}
                    className="flex-1 mx-4 my-3 rounded-lg p-3 overflow-y-auto"
                    style={{
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                        minHeight: '120px',
                        maxHeight: '50vh',
                    }}
                >
                    {Object.keys(roundCluesReadOnly).length === 0 ? (
                        <p className="font-body text-sm text-center py-8" style={{ color: 'var(--text-disabled)' }}>
                            No clues yet. The first speaker begins...
                        </p>
                    ) : (
                        Object.entries(roundCluesReadOnly).map(([round, clues]) => (
                            <div key={round}>
                                {Number(round) > 1 && (
                                    <div className="flex items-center gap-2 my-2">
                                        <div className="flex-1 h-px" style={{ background: 'var(--border-subtle)' }} />
                                        <span className="font-mono text-xs" style={{ color: 'var(--text-disabled)' }}>
                                            Round {round}
                                        </span>
                                        <div className="flex-1 h-px" style={{ background: 'var(--border-subtle)' }} />
                                    </div>
                                )}
                                {clues.map((clue, i) => {
                                    const playerName = config.players.find(p => p.id === clue.playerId)?.name || '?';
                                    return (
                                        <div key={`${round}-${i}`} className="font-body text-sm mb-1">
                                            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                                {playerName}:
                                            </span>{' '}
                                            <span style={{ color: 'var(--text-secondary)' }}>
                                                {clue.clue || '(no clue recorded)'}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        ))
                    )}
                </div>

                {/* Waiting indicator */}
                <div className="p-4 pt-2 flex items-center justify-center gap-2"
                    style={{ borderTop: '1px solid var(--border-subtle)' }}
                >
                    <Wifi className="w-4 h-4" style={{ color: 'var(--text-disabled)' }} />
                    <span className="font-body text-sm" style={{ color: 'var(--text-disabled)' }}>
                        Waiting for {currentSpeaker?.name || '...'} to finish...
                    </span>
                </div>

                {/* Amnesic Mode: MY WORD button (remote watching view) */}
                <AnimatePresence>
                {config.amnesicMode && (
                    <motion.button
                        onClick={() => {
                            if (myUid) {
                                setAmnesicSelectedPlayer(myUid);
                                setAmnesicPassDevice(false);
                                setAmnesicHolding(true);
                                setAmnesicHoldProgress(0);
                            }
                            setShowAmnesicOverlay(true);
                        }}
                        className="fixed bottom-4 right-4 px-3 py-2 rounded-lg font-body text-xs cursor-pointer z-40"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '1px solid var(--border-strong)',
                            color: 'var(--text-secondary)',
                            boxShadow: '2px 2px 0px var(--border-subtle)',
                        }}
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                    >
                        <Eye className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
                        MY WORD
                    </motion.button>
                )}
                </AnimatePresence>

                {/* Amnesic Mode overlay (remote watching view) */}
                <AnimatePresence>
                    {showAmnesicOverlay && (
                        <motion.div
                            className="fixed inset-0 z-50 flex items-center justify-center"
                            style={{ background: 'rgba(0,0,0,0.92)' }}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            onClick={() => {
                                if (!amnesicWord && !amnesicPassDevice && !amnesicHolding) {
                                    setShowAmnesicOverlay(false);
                                    setAmnesicSelectedPlayer(null);
                                }
                            }}
                        >
                            {amnesicWord ? (
                                <motion.div
                                    className="text-center p-8"
                                    initial={{ scale: 0.8, opacity: 0 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    exit={{ scale: 0.8, opacity: 0 }}
                                >
                                    <p className="font-body text-sm mb-3" style={{ color: 'rgba(255,255,255,0.6)' }}>
                                        Your word is:
                                    </p>
                                    <p className="font-heading text-4xl" style={{ color: 'white' }}>
                                        {amnesicWord}
                                    </p>
                                    {amnesicRole && (
                                        <>
                                            <p className="font-heading text-lg mt-3" style={{ color: amnesicRole.color }}>
                                                {amnesicRole.name}
                                            </p>
                                            {!['civilian', 'undercover'].includes(amnesicRole.id) && (
                                                <p className="font-body text-xs mt-2 px-4" style={{ color: 'rgba(255,255,255,0.5)' }}>
                                                    {amnesicRole.shortDesc}
                                                </p>
                                            )}
                                        </>
                                    )}
                                    <motion.p
                                        key={amnesicCountdown}
                                        className="font-mono text-lg mt-4"
                                        style={{ color: 'rgba(255,255,255,0.6)' }}
                                        initial={{ scale: 1.2, opacity: 0.5 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={{ duration: 0.2 }}
                                    >
                                        {amnesicCountdown}
                                    </motion.p>
                                </motion.div>
                            ) : amnesicHolding && amnesicSelectedPlayer ? (
                                <motion.div
                                    className="flex flex-col items-center justify-center p-6"
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    exit={{ opacity: 0 }}
                                    onClick={(e) => e.stopPropagation()}
                                >
                                    <h2 className="font-heading text-2xl mb-2 text-center" style={{ color: 'white' }}>
                                        {config.players.find(p => p.id === amnesicSelectedPlayer)?.name}
                                    </h2>
                                    <p className="font-body text-sm mb-12 text-center" style={{ color: 'rgba(255,255,255,0.6)' }}>
                                        Hold the button to reveal your word
                                    </p>
                                    <div className="relative w-32 h-32">
                                        <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 120 120">
                                            <circle cx="60" cy="60" r="54" fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth="4" />
                                            <circle cx="60" cy="60" r="54" fill="none" stroke="var(--warning)" strokeWidth="4" strokeLinecap="round"
                                                strokeDasharray={`${2 * Math.PI * 54}`}
                                                strokeDashoffset={`${2 * Math.PI * 54 * (1 - amnesicHoldProgress)}`}
                                            />
                                        </svg>
                                        <button
                                            onMouseDown={startAmnesicHold}
                                            onMouseUp={cancelAmnesicHold}
                                            onMouseLeave={cancelAmnesicHold}
                                            onTouchStart={startAmnesicHold}
                                            onTouchEnd={cancelAmnesicHold}
                                            onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && startAmnesicHold()}
                                            onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancelAmnesicHold()}
                                            aria-label="Hold to reveal your word"
                                            className="absolute inset-2 rounded-full flex items-center justify-center cursor-pointer transition-all duration-150"
                                            style={{
                                                background: amnesicHoldProgress > 0 ? 'rgba(243, 156, 18, 0.15)' : 'var(--bg-elevated)',
                                                border: '2px solid var(--border-strong)',
                                            }}
                                        >
                                            <Eye className="w-8 h-8" style={{ color: amnesicHoldProgress > 0 ? 'var(--warning)' : 'var(--text-secondary)' }} />
                                        </button>
                                    </div>
                                </motion.div>
                            ) : null}
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        );
    }

    // Group clue history by round
    const roundClues = clueHistory.reduce((acc, clue) => {
        (acc[clue.round] = acc[clue.round] || []).push(clue);
        return acc;
    }, {});

    return (
        <motion.div
            className="fixed inset-0 flex flex-col"
            style={{ background: 'var(--bg-base)' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
        >
            {/* Mr. Mime announcement banner */}
            <motion.div
                className="mx-4 mt-3 mb-0 px-4 py-2 rounded-lg text-center font-body text-sm"
                style={{
                    background: 'var(--bg-elevated)',
                    border: '2px dashed var(--warning)',
                    color: 'var(--warning)',
                    overflow: 'hidden',
                }}
                initial={false}
                animate={memePlayerName && activePlayerIndex === 0
                    ? { opacity: 1, y: 0, maxHeight: 60, marginTop: 12, paddingTop: 8, paddingBottom: 8 }
                    : { opacity: 0, y: -10, maxHeight: 0, marginTop: 0, paddingTop: 0, paddingBottom: 0 }
                }
                transition={{ duration: 0.25 }}
            >
                <strong>{memePlayerName}</strong> must describe using gestures only this round.
            </motion.div>

            {/* Top: Active speaker */}
            <div className="p-4 pb-0">
                <div className="flex items-center justify-between mb-3">
                    <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Round {currentRound} &bull; Speaker {activePlayerIndex + 1}/{speakingOrder.length}
                    </span>
                    <div className="flex items-center gap-1">
                        <button
                            onClick={() => setShowRules(true)}
                            className="p-1.5 rounded-md cursor-pointer transition-all hover:bg-bg-surface"
                            style={{ color: 'var(--text-disabled)' }}
                            title="Rules"
                            aria-label="Show rules"
                        >
                            <HelpCircle className="w-4 h-4" />
                        </button>
                        <button
                            onClick={() => setShowRestartModal(true)}
                            className="p-1.5 rounded-md cursor-pointer transition-all hover:bg-bg-surface"
                            style={{ color: 'var(--text-disabled)' }}
                            title="Restart game"
                            aria-label="Restart game"
                        >
                            <RotateCcw className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Bug 16 fix: NO role colors — neutral styling for ALL speakers */}
                <motion.div
                    key={currentSpeakerId}
                    className="flex items-center gap-4 p-4 rounded-lg"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '2px solid var(--text-primary)',
                        boxShadow: '6px 6px 0px var(--border-strong)',
                    }}
                    initial={{ x: 40, opacity: 0 }}
                    animate={{ x: 0, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                >
                    <Mic className="w-6 h-6 flex-shrink-0" style={{ color: 'var(--text-primary)' }} />
                    <div className="flex-1">
                        <h2 className="font-heading text-xl" style={{ color: 'var(--text-primary)' }}>
                            {currentSpeaker.name}
                        </h2>
                        <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                            {isMemePlayer ? 'is gesturing...' : 'is speaking...'}
                        </p>
                    </div>
                </motion.div>
            </div>

            {/* Player row */}
            <div className="flex gap-2 px-4 py-3 overflow-x-auto scrollbar-hide">
                {activePlayers
                    .filter(p => p.id !== currentSpeakerId)
                    .map(player => (
                        <div key={player.id} className="relative">
                            <PlayerCard
                                player={player}
                                status="active"
                            />
                        </div>
                    ))}
                {eliminated.map(e => {
                    const player = config.players.find(p => p.id === e.playerId);
                    return player ? (
                        <div key={player.id} className="relative">
                            <PlayerCard
                                player={player}
                                status={ghostPlayerIds.has(e.playerId) ? 'ghost' : 'eliminated'}
                            />
                        </div>
                    ) : null;
                })}
            </div>

            {/* Clue history */}
            <div
                ref={historyRef}
                className="flex-1 mx-4 mb-3 rounded-lg p-3 overflow-y-auto"
                style={{
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border-subtle)',
                    maxHeight: '40vh',
                }}
            >
                {Object.keys(roundClues).length === 0 ? (
                    <p className="font-body text-sm text-center py-8" style={{ color: 'var(--text-disabled)' }}>
                        No clues yet. The first speaker begins...
                    </p>
                ) : (
                    Object.entries(roundClues).map(([round, clues]) => (
                        <div key={round}>
                            {Number(round) > 1 && (
                                <div className="flex items-center gap-2 my-2">
                                    <div className="flex-1 h-px" style={{ background: 'var(--border-subtle)' }} />
                                    <span className="font-mono text-xs" style={{ color: 'var(--text-disabled)' }}>
                                        Round {round}
                                    </span>
                                    <div className="flex-1 h-px" style={{ background: 'var(--border-subtle)' }} />
                                </div>
                            )}
                            {clues.map((clue, i) => {
                                const playerName = config.players.find(p => p.id === clue.playerId)?.name || '?';
                                return (
                                    <motion.div
                                        key={`${round}-${i}`}
                                        className="font-body text-sm mb-1"
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                    >
                                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                            {playerName}:
                                        </span>{' '}
                                        <span style={{ color: 'var(--text-secondary)' }}>
                                            {clue.clue || '(no clue recorded)'}
                                        </span>
                                    </motion.div>
                                );
                            })}
                        </div>
                    ))
                )}
            </div>

            {/* Bottom: Timer + controls */}
            <div className="p-4 pt-2 flex flex-col items-center gap-3"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
            >
                {isHost && isCurrentSpeakerRemote ? (
                    /* Host view: remote player is speaking — show waiting indicator */
                    <div className="flex items-center gap-2 px-4 py-3">
                        <Wifi className="w-4 h-4" style={{ color: 'var(--accent)' }} />
                        <span className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                            Waiting for <strong style={{ color: 'var(--text-primary)' }}>{currentSpeaker.name}</strong> to submit their clue...
                        </span>
                    </div>
                ) : isMemePlayer ? (
                    /* Mr. Mime: gesturing indicator + done button */
                    <div className="flex flex-col items-center gap-3">
                        <div className="flex items-center gap-2 px-6 py-3 rounded-full"
                            style={{ background: 'var(--bg-elevated)', border: '2px dashed var(--warning)' }}
                        >
                            <motion.span
                                className="text-2xl"
                                style={{ display: 'inline-block' }}
                                animate={{ scale: [1, 1.2, 1], rotate: [0, 10, -10, 0] }}
                                transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                            >
                                🤌
                            </motion.span>
                            <span className="font-mono text-sm font-bold" style={{ color: 'var(--warning)' }}>
                                GESTURING...
                            </span>
                        </div>
                        <motion.button
                            className="px-6 py-3 rounded-lg font-heading text-lg cursor-pointer flex items-center gap-2"
                            style={{
                                background: 'var(--danger)',
                                color: 'white',
                                boxShadow: '5px 5px 0px rgba(231,76,60,0.3)',
                            }}
                            onClick={handleDone}
                            whileTap={{ scale: 0.95 }}
                            whileHover={{ translate: '-2px -2px' }}
                        >
                            {isLastSpeaker ? 'VOTE' : 'DONE'}
                            <ChevronRight className="w-5 h-5" />
                        </motion.button>
                    </div>
                ) : (
                    /* Normal speaker: clue input + timer + done */
                    <>
                        <div className="flex gap-2 w-full max-w-md">
                            <input
                                type="text"
                                value={clueText}
                                onChange={(e) => setClueText(e.target.value)}
                                placeholder="Type clue (optional)..."
                                className="flex-1 px-3 py-2 rounded-md font-body text-sm"
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: '1px solid var(--border-strong)',
                                    color: 'var(--text-primary)',
                                    outline: 'none',
                                }}
                                onKeyDown={(e) => e.key === 'Enter' && handleDone()}
                            />
                        </div>

                        <div className="flex items-center gap-6">
                            {timerEnabled && phase === PHASES.DESCRIPTION ? (
                                <Timer
                                    key={`${sessionId}-${currentRound}-${activePlayerIndex}`}
                                    durationSeconds={timerDuration}
                                    onExpire={handleTimerExpire}
                                />
                            ) : timerEnabled ? (
                                <div className="relative w-[120px] h-[120px]" />
                            ) : (
                                <div className="flex items-center gap-2 px-4 py-2 rounded-full"
                                    style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-strong)' }}
                                >
                                    <motion.div
                                        className="w-3 h-3 rounded-full"
                                        style={{ background: 'var(--success)' }}
                                        animate={{ opacity: [1, 0.3, 1] }}
                                        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                                    />
                                    <span className="font-mono text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                                        SPEAKING
                                    </span>
                                </div>
                            )}
                            <motion.button
                                className="px-6 py-3 rounded-lg font-heading text-lg cursor-pointer flex items-center gap-2"
                                style={{
                                    background: 'var(--danger)',
                                    color: 'white',
                                    boxShadow: '5px 5px 0px rgba(231,76,60,0.3)',
                                }}
                                onClick={handleDone}
                                whileTap={{ scale: 0.95 }}
                                whileHover={{ translate: '-2px -2px' }}
                            >
                                {isLastSpeaker ? 'VOTE' : 'DONE'}
                                <ChevronRight className="w-5 h-5" />
                            </motion.button>
                        </div>
                    </>
                )}
            </div>

            {/* Amnesic Mode: MY WORD button */}
            <AnimatePresence>
            {config.amnesicMode && (
                <motion.button
                    onClick={() => {
                        if (isRemote && myUid) {
                            setAmnesicSelectedPlayer(myUid);
                            setAmnesicPassDevice(false);
                            setAmnesicHolding(true);
                            setAmnesicHoldProgress(0);
                        }
                        setShowAmnesicOverlay(true);
                    }}
                    className="fixed bottom-4 right-4 px-3 py-2 rounded-lg font-body text-xs cursor-pointer z-40"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        color: 'var(--text-secondary)',
                        boxShadow: '2px 2px 0px var(--border-subtle)',
                    }}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                >
                    <Eye className="inline w-3.5 h-3.5 mr-1 -mt-0.5" />
                    MY WORD
                </motion.button>
            )}
            </AnimatePresence>

            {/* Amnesic Mode overlay */}
            <AnimatePresence>
                {showAmnesicOverlay && (
                    <motion.div
                        className="fixed inset-0 z-50 flex items-center justify-center"
                        style={{ background: 'rgba(0,0,0,0.92)' }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={() => {
                            if (!amnesicWord && !amnesicPassDevice && !amnesicHolding) {
                                setShowAmnesicOverlay(false);
                                setAmnesicSelectedPlayer(null);
                            }
                        }}
                    >
                        {amnesicWord ? (
                            /* Show the player's word for 5 seconds */
                            <motion.div
                                className="text-center p-8"
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.8, opacity: 0 }}
                            >
                                <p className="font-body text-sm mb-3" style={{ color: 'rgba(255,255,255,0.6)' }}>
                                    Your word is:
                                </p>
                                <p className="font-heading text-4xl" style={{ color: 'white' }}>
                                    {amnesicWord}
                                </p>
                                {amnesicRole && (
                                    <>
                                        <p className="font-heading text-lg mt-3" style={{ color: amnesicRole.color }}>
                                            {amnesicRole.name}
                                        </p>
                                        {!['civilian', 'undercover'].includes(amnesicRole.id) && (
                                            <p className="font-body text-xs mt-2 px-4" style={{ color: 'rgba(255,255,255,0.5)' }}>
                                                {amnesicRole.shortDesc}
                                            </p>
                                        )}
                                    </>
                                )}
                                <motion.p
                                    key={amnesicCountdown}
                                    className="font-mono text-lg mt-4"
                                    style={{ color: 'rgba(255,255,255,0.6)' }}
                                    initial={{ scale: 1.2, opacity: 0.5 }}
                                    animate={{ scale: 1, opacity: 1 }}
                                    transition={{ duration: 0.2 }}
                                >
                                    {amnesicCountdown}
                                </motion.p>
                            </motion.div>
                        ) : amnesicHolding && amnesicSelectedPlayer ? (
                            /* Hold to reveal screen */
                            <motion.div
                                className="flex flex-col items-center justify-center p-6"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                                onClick={(e) => e.stopPropagation()}
                            >
                                <h2 className="font-heading text-2xl mb-2 text-center" style={{ color: 'white' }}>
                                    {config.players.find(p => p.id === amnesicSelectedPlayer)?.name}
                                </h2>
                                <p className="font-body text-sm mb-12 text-center" style={{ color: 'rgba(255,255,255,0.6)' }}>
                                    Hold the button to reveal your word
                                </p>
                                <div className="relative w-32 h-32">
                                    <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 120 120">
                                        <circle
                                            cx="60" cy="60" r="54"
                                            fill="none"
                                            stroke="rgba(255,255,255,0.15)"
                                            strokeWidth="4"
                                        />
                                        <circle
                                            cx="60" cy="60" r="54"
                                            fill="none"
                                            stroke="var(--warning)"
                                            strokeWidth="4"
                                            strokeLinecap="round"
                                            strokeDasharray={`${2 * Math.PI * 54}`}
                                            strokeDashoffset={`${2 * Math.PI * 54 * (1 - amnesicHoldProgress)}`}
                                        />
                                    </svg>
                                    <button
                                        onMouseDown={startAmnesicHold}
                                        onMouseUp={cancelAmnesicHold}
                                        onMouseLeave={cancelAmnesicHold}
                                        onTouchStart={startAmnesicHold}
                                        onTouchEnd={cancelAmnesicHold}
                                        onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && startAmnesicHold()}
                                        onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancelAmnesicHold()}
                                        aria-label="Hold to reveal your word"
                                        className="absolute inset-2 rounded-full flex items-center justify-center cursor-pointer transition-all duration-150"
                                        style={{
                                            background: amnesicHoldProgress > 0
                                                ? 'rgba(243, 156, 18, 0.15)'
                                                : 'var(--bg-elevated)',
                                            border: '2px solid var(--border-strong)',
                                        }}
                                    >
                                        <Eye
                                            className="w-8 h-8"
                                            style={{ color: amnesicHoldProgress > 0 ? 'var(--warning)' : 'var(--text-secondary)' }}
                                        />
                                    </button>
                                </div>
                            </motion.div>
                        ) : amnesicPassDevice && amnesicSelectedPlayer ? (
                            /* Pass the device screen */
                            <motion.div
                                className="text-center p-6"
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.9, opacity: 0 }}
                                onClick={(e) => e.stopPropagation()}
                            >
                                <Lock className="w-12 h-12 mb-4 mx-auto" style={{ color: 'var(--text-secondary)' }} />
                                <h2 className="font-heading text-2xl mb-2" style={{ color: 'white' }}>
                                    Pass the device to
                                </h2>
                                <p className="font-display text-3xl mb-8" style={{ color: 'var(--warning)' }}>
                                    {config.players.find(p => p.id === amnesicSelectedPlayer)?.name}
                                </p>
                                <motion.button
                                    whileTap={{ scale: 0.97 }}
                                    onClick={handleAmnesicReady}
                                    className="px-8 py-4 rounded-lg font-heading text-lg cursor-pointer"
                                    style={{
                                        background: 'var(--bg-elevated)',
                                        border: '2px solid var(--border-strong)',
                                        color: 'var(--text-primary)',
                                        boxShadow: 'var(--shadow-brutal-md)',
                                    }}
                                >
                                    I&apos;M READY
                                </motion.button>
                            </motion.div>
                        ) : (
                            /* Player selector */
                            <motion.div
                                className="text-center p-6 max-w-sm w-full"
                                initial={{ scale: 0.9, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.9, opacity: 0 }}
                                onClick={(e) => e.stopPropagation()}
                            >
                                <p className="font-heading text-lg mb-5" style={{ color: 'white' }}>
                                    Who are you?
                                </p>
                                <div className="flex flex-wrap gap-3 justify-center">
                                    {config.players.map(p => (
                                        <motion.button
                                            key={p.id}
                                            onClick={() => handleAmnesicPlayerSelect(p.id)}
                                            className="px-5 py-3 rounded-lg font-heading text-base cursor-pointer"
                                            style={{
                                                background: 'rgba(255,255,255,0.1)',
                                                border: '1px solid rgba(255,255,255,0.3)',
                                                color: 'white',
                                            }}
                                            whileTap={{ scale: 0.95 }}
                                            whileHover={{ background: 'rgba(255,255,255,0.2)' }}
                                        >
                                            {p.name}
                                        </motion.button>
                                    ))}
                                </div>
                            </motion.div>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            <RestartModal open={showRestartModal} onClose={() => setShowRestartModal(false)} />
            <AnimatePresence>
                {showRules && <RulesScreen isModal onClose={() => setShowRules(false)} />}
            </AnimatePresence>
        </motion.div>
    );
}
