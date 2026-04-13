import React, { useState, useRef, useCallback, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { getRoleById } from '../data/roles.js';
import { getBlindDisplayInfo } from '../engine/blindMode.js';
import RoleArtwork, { ARTWORK_MAP } from '../components/RoleArtwork.jsx';
import { Eye, Lock, CheckCircle, Heart, Swords } from 'lucide-react';
import { playSound } from '../engine/soundManager.js';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { sendAction } from '../firebase/roomManager.js';

const BG_COLORS = {
    undercover: '#0D0D0D',
    whitehat: '#000000',
    boomerang: '#0A0F0E',
    goddess: '#0A0800',
    ghost: '#050508',
    duelists_a: '#0A0000',
    duelists_b: '#000005',
    revenger: '#110818',
    civilian: '#0D0B08',
    joyfool: '#0A0510',
    lovers: '#0E1208',
    mrmeme: '#140D0A',
    falafelvendor: '#060D08',
};

const AUTO_LOCK_DURATION = 30;
const SECOND_SCREEN_AUTO_LOCK = 10;

export default function RoleRevealScreen() {
    const {
        assignments, config, advancePhase, markRoleSeen,
        specialState, phase, roundMemePlayerId, eliminated,
    } = useGameStore();

    const { roomCode, myUid, isHost } = useMultiplayerStore();
    const isOnline = roomCode !== null;
    const isRemote = isOnline && !isHost;

    // In online mode, host only cycles through local players (remote see their role on their own device)
    const localAssignments = isOnline && isHost
        ? assignments.filter(a => {
            const player = config.players.find(p => p.id === a.playerId);
            return !player || player.type !== 'remote';
        })
        : assignments;

    const [currentIndex, setCurrentIndex] = useState(0);
    const [screenState, setScreenState] = useState('pass'); // pass | waiting | holding | revealed
    const [holdProgress, setHoldProgress] = useState(0);
    const [autoLockTimer, setAutoLockTimer] = useState(AUTO_LOCK_DURATION);
    const holdTimerRef = useRef(null);
    const holdStartRef = useRef(null);
    const autoLockRef = useRef(null);

    // Second screen state (for Duelists / Lovers identity reveal)
    const [secondScreenState, setSecondScreenState] = useState('none'); // none | waiting | holding | revealed
    const [secondHoldProgress, setSecondHoldProgress] = useState(0);
    const [secondAutoLockTimer, setSecondAutoLockTimer] = useState(SECOND_SCREEN_AUTO_LOCK);
    const secondHoldTimerRef = useRef(null);
    const secondHoldStartRef = useRef(null);
    const secondAutoLockRef = useRef(null);

    // Cleanup rAF and intervals on unmount
    useEffect(() => {
        return () => {
            cancelAnimationFrame(holdTimerRef.current);
            cancelAnimationFrame(secondHoldTimerRef.current);
            clearInterval(autoLockRef.current);
            clearInterval(secondAutoLockRef.current);
        };
    }, []);

    const currentAssignment = localAssignments[currentIndex];
    const currentPlayer = config.players.find(p => p.id === currentAssignment?.playerId);
    const { displayRole, isBlindMasked } = currentAssignment
        ? getBlindDisplayInfo(currentAssignment, config.blindMode)
        : { displayRole: null, isBlindMasked: false };
    const role = displayRole;
    const bgColor = BG_COLORS[isBlindMasked ? 'civilian' : currentAssignment?.role] || '#0D0E14';

    // Check if current player needs a second screen
    const needsSecondScreen = currentAssignment && (
        ((currentAssignment.role === 'duelists_a' || currentAssignment.role === 'duelists_b') && currentAssignment.duelistRivalId) ||
        (currentAssignment.role === 'lovers' && currentAssignment.loversPartnerId)
    );

    // Preload artwork so it's cached before the reveal animation
    useEffect(() => {
        const roleId = isBlindMasked ? 'civilian' : currentAssignment?.role;
        if (roleId) {
            const artwork = ARTWORK_MAP[roleId];
            if (artwork) {
                const img = new Image();
                img.src = `/assets/roles/${artwork.file}`;
            }
        }
    }, [currentAssignment?.role, isBlindMasked]);

    // Shared: proceed to next player or advance phase
    const proceedToNextPlayer = useCallback(() => {
        const nextIndex = currentIndex + 1;
        if (nextIndex >= localAssignments.length) {
            const needsFalafelManual = specialState.falafelVendorAlive && !config.falafelAutoMode;
            const nextPhase = specialState.goddessPlayerId
                ? PHASES.GODDESS_REVEAL
                : roundMemePlayerId
                    ? PHASES.MIME_REVEAL
                    : needsFalafelManual
                        ? PHASES.FALAFEL_TOKEN
                        : PHASES.DESCRIPTION;
            advancePhase(nextPhase);
            return;
        }
        setCurrentIndex(nextIndex);
        setScreenState('pass');
        setSecondScreenState('none');
        setHoldProgress(0);
        setSecondHoldProgress(0);
        setAutoLockTimer(AUTO_LOCK_DURATION);
        setSecondAutoLockTimer(SECOND_SCREEN_AUTO_LOCK);
    }, [currentIndex, localAssignments.length, advancePhase, specialState.goddessPlayerId, specialState.falafelVendorAlive, roundMemePlayerId]);

    // After first reveal: either enter second screen or proceed
    const handleSeenIt = useCallback(() => {
        clearInterval(autoLockRef.current);
        markRoleSeen(currentAssignment.playerId);
        if (needsSecondScreen) {
            setScreenState('seen');
            setSecondScreenState('waiting');
            setSecondHoldProgress(0);
            setSecondAutoLockTimer(SECOND_SCREEN_AUTO_LOCK);
            return;
        }
        proceedToNextPlayer();
    }, [currentAssignment, markRoleSeen, needsSecondScreen, proceedToNextPlayer]);

    // After second reveal: proceed to next player
    const handleSecondSeenIt = useCallback(() => {
        clearInterval(secondAutoLockRef.current);
        proceedToNextPlayer();
    }, [proceedToNextPlayer]);

    // Auto-lock countdown for first reveal
    useEffect(() => {
        if (screenState === 'revealed') {
            setAutoLockTimer(AUTO_LOCK_DURATION);
            autoLockRef.current = setInterval(() => {
                setAutoLockTimer(prev => {
                    if (prev <= 1) {
                        clearInterval(autoLockRef.current);
                        handleSeenIt();
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
            return () => clearInterval(autoLockRef.current);
        }
    }, [screenState, handleSeenIt]);

    // Auto-lock countdown for second reveal
    useEffect(() => {
        if (secondScreenState === 'revealed') {
            setSecondAutoLockTimer(SECOND_SCREEN_AUTO_LOCK);
            secondAutoLockRef.current = setInterval(() => {
                setSecondAutoLockTimer(prev => {
                    if (prev <= 1) {
                        clearInterval(secondAutoLockRef.current);
                        handleSecondSeenIt();
                        return 0;
                    }
                    return prev - 1;
                });
            }, 1000);
            return () => clearInterval(secondAutoLockRef.current);
        }
    }, [secondScreenState, handleSecondSeenIt]);

    // First hold-to-reveal
    const startHold = useCallback(() => {
        if (screenState !== 'waiting') return;
        setScreenState('holding');
        holdStartRef.current = Date.now();

        const animate = () => {
            const elapsed = Date.now() - holdStartRef.current;
            const progress = Math.min(elapsed / 800, 1);
            setHoldProgress(progress);

            if (progress >= 1) {
                setScreenState('revealed');
                playSound('reveal');
                return;
            }
            holdTimerRef.current = requestAnimationFrame(animate);
        };
        holdTimerRef.current = requestAnimationFrame(animate);
    }, [screenState]);

    const cancelHold = useCallback(() => {
        if (screenState !== 'holding') return;
        cancelAnimationFrame(holdTimerRef.current);
        setHoldProgress(0);
        setScreenState('waiting');
    }, [screenState]);

    // Second hold-to-reveal
    const startSecondHold = useCallback(() => {
        if (secondScreenState !== 'waiting') return;
        setSecondScreenState('holding');
        secondHoldStartRef.current = Date.now();

        const animate = () => {
            const elapsed = Date.now() - secondHoldStartRef.current;
            const progress = Math.min(elapsed / 800, 1);
            setSecondHoldProgress(progress);

            if (progress >= 1) {
                setSecondScreenState('revealed');
                return;
            }
            secondHoldTimerRef.current = requestAnimationFrame(animate);
        };
        secondHoldTimerRef.current = requestAnimationFrame(animate);
    }, [secondScreenState]);

    const cancelSecondHold = useCallback(() => {
        if (secondScreenState !== 'holding') return;
        cancelAnimationFrame(secondHoldTimerRef.current);
        setSecondHoldProgress(0);
        setSecondScreenState('waiting');
    }, [secondScreenState]);

    // ── REMOTE PLAYER VIEW ──
    // Remote players see only their own role directly on their device
    if (isRemote && myUid) {
        // Eliminated remote players just wait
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
                    <p className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                        You are eliminated
                    </p>
                    <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                        Waiting for the round to continue...
                    </p>
                </motion.div>
            );
        }

        const myAssignment = assignments.find(a => a.playerId === myUid);
        if (!myAssignment || !myAssignment.role) {
            return (
                <motion.div
                    className="fixed inset-0 flex flex-col items-center justify-center px-6"
                    style={{ background: 'var(--bg-base)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    <motion.div
                        className="w-8 h-8 rounded-full border-4 border-t-transparent"
                        style={{ borderColor: 'var(--border-strong)', borderTopColor: 'transparent' }}
                        animate={{ rotate: 360 }}
                        transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                    />
                    <p className="font-body text-sm mt-4" style={{ color: 'var(--text-secondary)' }}>
                        Loading your role...
                    </p>
                </motion.div>
            );
        }

        const myPlayer = config.players.find(p => p.id === myUid);
        const { displayRole: myDisplayRole, isBlindMasked: myBlindMasked } = getBlindDisplayInfo(myAssignment, config.blindMode);
        const myBgColor = BG_COLORS[myBlindMasked ? 'civilian' : myAssignment.role] || '#0D0E14';

        if (myAssignment.hasSeenRole) {
            return (
                <motion.div
                    className="fixed inset-0 flex flex-col items-center justify-center px-6"
                    style={{ background: 'var(--bg-base)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    <CheckCircle className="w-12 h-12 mb-4" style={{ color: 'var(--success)' }} />
                    <p className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                        Role confirmed!
                    </p>
                    <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                        Waiting for other players...
                    </p>
                </motion.div>
            );
        }

        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: myBgColor }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                    className="flex flex-col items-center"
                >
                    <div className="w-[200px] h-[250px] mb-6 rounded-2xl overflow-hidden">
                        <RoleArtwork roleId={myBlindMasked ? 'civilian' : myAssignment.role} />
                    </div>
                    <h1
                        className="font-display text-center uppercase"
                        style={{
                            fontSize: 'clamp(2.5rem, 8vw, 5rem)',
                            color: myDisplayRole.color,
                            lineHeight: 1,
                        }}
                    >
                        {myDisplayRole.name}
                    </h1>
                    {myAssignment.role === 'whitehat' ? (
                        <div className="mt-4 text-center">
                            <p className="font-heading text-2xl font-bold" style={{ color: '#FFFFFF' }}>
                                YOU HAVE NO WORD.
                            </p>
                            <p className="font-body text-lg mt-2" style={{ color: '#F39C12' }}>
                                Listen. Guess. Win alone.
                            </p>
                        </div>
                    ) : (
                        <motion.p
                            className="font-heading text-4xl font-bold mt-4"
                            style={{ color: 'var(--text-primary)' }}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.3 }}
                        >
                            {myAssignment.word}
                        </motion.p>
                    )}
                    <p className="font-body text-xs mt-3 text-center max-w-xs" style={{ color: 'var(--text-secondary)' }}>
                        {myDisplayRole.winDesc}
                    </p>
                </motion.div>

                <motion.button
                    className="mt-8 w-full max-w-sm py-4 rounded-lg font-heading text-lg cursor-pointer"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '2px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-brutal-md)',
                    }}
                    onClick={async () => {
                        playSound('reveal');
                        await sendAction(roomCode, myUid, { type: 'ROLE_SEEN' });
                        markRoleSeen(myUid);
                    }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.5 }}
                    whileTap={{ scale: 0.97 }}
                >
                    <CheckCircle className="inline-block w-5 h-5 mr-2 -mt-0.5" />
                    GOT IT
                </motion.button>
            </motion.div>
        );
    }

    if (!currentAssignment || !currentPlayer || !role) return null;

    // "Pass the device" screen — shown before each player reveals
    if (screenState === 'pass') {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <Lock className="w-12 h-12 mb-4" style={{ color: 'var(--text-secondary)' }} />
                <h2 className="font-heading text-2xl mb-2" style={{ color: 'var(--text-primary)' }}>
                    Pass the device to
                </h2>
                <p className="font-display text-3xl mb-8" style={{ color: 'var(--warning)' }}>
                    {currentPlayer.name}
                </p>
                <p className="font-body text-sm mb-8" style={{ color: 'var(--text-secondary)' }}>
                    Player {currentIndex + 1} of {localAssignments.length}
                </p>
                <motion.button
                    whileTap={{ scale: 0.97 }}
                    onClick={() => setScreenState('waiting')}
                    className="px-8 py-4 rounded-lg font-heading text-lg cursor-pointer transition-all duration-200"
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
        );
    }

    // ── SECOND PRIVATE SCREEN (Duelists / Lovers identity) ──
    if (secondScreenState !== 'none') {
        const isDuelist = currentAssignment.role === 'duelists_a' || currentAssignment.role === 'duelists_b';
        const partnerId = isDuelist ? currentAssignment.duelistRivalId : currentAssignment.loversPartnerId;
        const partnerName = config.players.find(p => p.id === partnerId)?.name || '???';
        const accentColor = isDuelist ? '#E74C3C' : '#E91E63';
        const SecondIcon = isDuelist ? Swords : Heart;

        return (
            <motion.div
                className="fixed inset-0 flex flex-col"
                style={{ background: bgColor }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.3 }}
            >
                {/* Top bar */}
                <div className="flex justify-between items-center p-4">
                    <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {isDuelist ? 'RIVAL REVEAL' : 'PARTNER REVEAL'}
                    </span>
                    <AnimatePresence>
                        {secondScreenState === 'revealed' && (
                            <motion.span
                                className="font-mono text-xs"
                                style={{
                                    color: secondAutoLockTimer <= 3 ? 'var(--danger)' : 'var(--text-secondary)'
                                }}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                exit={{ opacity: 0 }}
                            >
                                {secondAutoLockTimer}s
                            </motion.span>
                        )}
                    </AnimatePresence>
                </div>

                <AnimatePresence mode="wait">
                    {/* Waiting / Holding for second reveal */}
                    {(secondScreenState === 'waiting' || secondScreenState === 'holding') && (
                        <motion.div
                            key="second-hold"
                            className="flex-1 flex flex-col items-center justify-center px-6"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                        >
                            <SecondIcon className="w-10 h-10 mb-4" style={{ color: accentColor }} />
                            <h2 className="font-heading text-xl mb-2 text-center" style={{ color: 'var(--text-primary)' }}>
                                {currentPlayer.name}
                            </h2>
                            <p className="font-body text-sm mb-2 text-center" style={{ color: 'var(--text-secondary)' }}>
                                {isDuelist
                                    ? 'There is one more thing you need to see...'
                                    : 'There is one more thing you need to see...'
                                }
                            </p>
                            <p className="font-body text-xs mb-12 text-center" style={{ color: accentColor }}>
                                Hold the button to reveal
                            </p>

                            {/* Hold-to-reveal button */}
                            <div className="relative w-32 h-32">
                                <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 120 120">
                                    <circle
                                        cx="60" cy="60" r="54"
                                        fill="none"
                                        stroke="var(--border-subtle)"
                                        strokeWidth="4"
                                    />
                                    <circle
                                        cx="60" cy="60" r="54"
                                        fill="none"
                                        stroke={accentColor}
                                        strokeWidth="4"
                                        strokeLinecap="round"
                                        strokeDasharray={`${2 * Math.PI * 54}`}
                                        strokeDashoffset={`${2 * Math.PI * 54 * (1 - secondHoldProgress)}`}
                                    />
                                </svg>
                                <button
                                    onMouseDown={startSecondHold}
                                    onMouseUp={cancelSecondHold}
                                    onMouseLeave={cancelSecondHold}
                                    onTouchStart={startSecondHold}
                                    onTouchEnd={cancelSecondHold}
                                    onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && startSecondHold()}
                                    onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancelSecondHold()}
                                    aria-label="Hold to reveal partner identity"
                                    className="absolute inset-2 rounded-full flex items-center justify-center cursor-pointer transition-all duration-150"
                                    style={{
                                        background: secondScreenState === 'holding'
                                            ? `${accentColor}20`
                                            : 'var(--bg-elevated)',
                                        border: '2px solid var(--border-strong)',
                                    }}
                                >
                                    <Eye
                                        className="w-8 h-8"
                                        style={{ color: secondScreenState === 'holding' ? accentColor : 'var(--text-secondary)' }}
                                    />
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {/* Second screen revealed */}
                    {secondScreenState === 'revealed' && (
                        <motion.div
                            key="second-reveal"
                            className="flex-1 flex flex-col items-center justify-center px-6"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                        >
                            <motion.div
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                transition={{ type: 'spring', stiffness: 300, damping: 20 }}
                                className="flex flex-col items-center"
                            >
                                <SecondIcon className="w-14 h-14 mb-6" style={{ color: accentColor }} />

                                <p className="font-heading text-lg mb-2 text-center uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                                    {isDuelist ? 'YOUR RIVAL IS' : 'YOUR PARTNER IS'}
                                </p>

                                <motion.h1
                                    className="font-display text-center"
                                    style={{
                                        fontSize: 'clamp(2.5rem, 8vw, 4.5rem)',
                                        color: accentColor,
                                        lineHeight: 1.1,
                                        textShadow: `0 0 40px ${accentColor}50`,
                                    }}
                                    initial={{ letterSpacing: '0.2em', opacity: 0 }}
                                    animate={{ letterSpacing: '0em', opacity: 1 }}
                                    transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                                >
                                    {partnerName}
                                </motion.h1>

                                <motion.div
                                    className="mt-6 max-w-xs text-center"
                                    initial={{ y: 10, opacity: 0 }}
                                    animate={{ y: 0, opacity: 1 }}
                                    transition={{ delay: 0.3 }}
                                >
                                    {isDuelist ? (
                                        <>
                                            <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                                                The first of you eliminated loses 2 points.
                                            </p>
                                            <p className="font-body text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                                                The other gains 2 points.
                                            </p>
                                        </>
                                    ) : (
                                        <>
                                            <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                                                If either of you is eliminated,
                                            </p>
                                            <p className="font-body text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
                                                you both fall instantly.
                                            </p>
                                        </>
                                    )}
                                </motion.div>

                                <motion.p
                                    className="font-body text-xs mt-4 text-center italic"
                                    style={{ color: accentColor, opacity: 0.7 }}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 0.7 }}
                                    transition={{ delay: 0.5 }}
                                >
                                    {isDuelist
                                        ? 'No one else knows about this duel.'
                                        : 'Protect each other \u2014 quietly.'
                                    }
                                </motion.p>
                            </motion.div>

                            {/* Got It button */}
                            <motion.button
                                className="mt-10 w-full max-w-sm py-4 rounded-lg font-heading text-lg cursor-pointer transition-all duration-200 hover:brightness-110"
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: `2px solid ${accentColor}40`,
                                    color: 'var(--text-primary)',
                                    boxShadow: 'var(--shadow-brutal-md)',
                                }}
                                onClick={handleSecondSeenIt}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 0.6 }}
                                whileTap={{ scale: 0.97 }}
                            >
                                <CheckCircle className="inline-block w-5 h-5 mr-2 -mt-0.5" />
                                GOT IT
                            </motion.button>
                        </motion.div>
                    )}
                </AnimatePresence>
            </motion.div>
        );
    }

    return (
        <motion.div
            className="fixed inset-0 flex flex-col"
            style={{ background: bgColor }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
        >
            {/* Top bar */}
            <div className="flex justify-between items-center p-4">
                <span className="font-mono text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Player {currentIndex + 1} of {localAssignments.length}
                </span>
                <AnimatePresence>
                {screenState === 'revealed' && (
                    <motion.span
                        className="font-mono text-xs"
                        style={{
                            color: autoLockTimer <= 5 ? 'var(--danger)' : 'var(--text-secondary)'
                        }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        {autoLockTimer}s
                    </motion.span>
                )}
                </AnimatePresence>
            </div>

            <AnimatePresence mode="wait">
                {/* Waiting / Holding state */}
                {(screenState === 'waiting' || screenState === 'holding') && (
                    <motion.div
                        key="hold"
                        className="flex-1 flex flex-col items-center justify-center px-6"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <h2 className="font-heading text-2xl mb-2 text-center" style={{ color: 'var(--text-primary)' }}>
                            {currentPlayer.name}
                        </h2>
                        <p className="font-body text-sm mb-12 text-center" style={{ color: 'var(--text-secondary)' }}>
                            Hold the button to reveal your role
                        </p>

                        {/* Hold-to-reveal button with progress ring */}
                        <div className="relative w-32 h-32">
                            <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 120 120">
                                <circle
                                    cx="60" cy="60" r="54"
                                    fill="none"
                                    stroke="var(--border-subtle)"
                                    strokeWidth="4"
                                />
                                <circle
                                    cx="60" cy="60" r="54"
                                    fill="none"
                                    stroke="var(--warning)"
                                    strokeWidth="4"
                                    strokeLinecap="round"
                                    strokeDasharray={`${2 * Math.PI * 54}`}
                                    strokeDashoffset={`${2 * Math.PI * 54 * (1 - holdProgress)}`}
                                    style={{ transition: holdProgress === 0 ? 'stroke-dashoffset 0.2s ease' : 'none' }}
                                />
                            </svg>
                            <button
                                onMouseDown={startHold}
                                onMouseUp={cancelHold}
                                onMouseLeave={cancelHold}
                                onTouchStart={startHold}
                                onTouchEnd={cancelHold}
                                onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && startHold()}
                                onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && cancelHold()}
                                aria-label="Hold to reveal your word"
                                className="absolute inset-2 rounded-full flex items-center justify-center cursor-pointer transition-all duration-150"
                                style={{
                                    background: screenState === 'holding'
                                        ? 'rgba(243, 156, 18, 0.15)'
                                        : 'var(--bg-elevated)',
                                    border: '2px solid var(--border-strong)',
                                }}
                            >
                                <Eye
                                    className="w-8 h-8"
                                    style={{ color: screenState === 'holding' ? 'var(--warning)' : 'var(--text-secondary)' }}
                                />
                            </button>
                        </div>
                    </motion.div>
                )}

                {/* Revealed state */}
                {screenState === 'revealed' && (() => {
                    const activeRole = isBlindMasked ? 'civilian' : currentAssignment.role;
                    const isGhost = activeRole === 'ghost';
                    const isBoomerang = activeRole === 'boomerang';
                    const isJoyFool = activeRole === 'joyfool';
                    const isCivilian = activeRole === 'civilian';
                    const isUC = activeRole === 'undercover';
                    const isWH = activeRole === 'whitehat';
                    const isGoddess = activeRole === 'goddess';
                    const isLovers = activeRole === 'lovers';
                    const isFalafel = activeRole === 'falafelvendor';
                    const isDuelists = activeRole === 'duelists' || activeRole === 'duelists_a' || activeRole === 'duelists_b';
                    return (
                    <motion.div
                        key="reveal"
                        className="flex-1 flex flex-col items-center relative overflow-hidden"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                    >
                        {/* Artwork layer */}
                        <motion.div
                            className="absolute inset-0"
                            initial={{ y: 100, opacity: 0 }}
                            animate={{ y: 0, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                        >
                            {/* Civilian paranoia sway */}
                            <motion.div
                                className="w-full h-full"
                                animate={isCivilian ? { y: [0, -3, 0] } : {}}
                                transition={isCivilian ? { duration: 4, repeat: Infinity, ease: 'easeInOut' } : {}}
                            >
                                {/* Falafel vendor brightness pulse */}
                                <motion.div
                                    className="w-full h-full"
                                    animate={isFalafel ? { filter: ['brightness(0.9)', 'brightness(1.1)', 'brightness(0.9)'] } : {}}
                                    transition={isFalafel ? { duration: 3, repeat: Infinity, ease: 'easeInOut' } : {}}
                                >
                                    <RoleArtwork roleId={isBlindMasked ? 'civilian' : currentAssignment.role} />
                                </motion.div>
                            </motion.div>
                        </motion.div>

                        {/* Role-specific overlay effects */}
                        {/* Undercover: pulsing eclipse panels */}
                        {isUC && [0, 1, 2].map(i => (
                            <motion.div
                                key={`eclipse-${i}`}
                                className="absolute pointer-events-none"
                                style={{
                                    top: `${20 + i * 25}%`, left: '10%', right: '10%', height: '15%',
                                    background: `linear-gradient(90deg, transparent, ${role.color}15, transparent)`,
                                }}
                                animate={{ opacity: [0.2, 0.6, 0.2] }}
                                transition={{ duration: 2, repeat: Infinity, delay: i * 0.15, ease: 'easeInOut' }}
                            />
                        ))}

                        {/* WhiteHat: earth glow pulse */}
                        {isWH && (
                            <motion.div
                                className="absolute pointer-events-none"
                                style={{
                                    top: '30%', left: '50%', width: '40%', height: '40%',
                                    transform: 'translate(-50%, -50%)',
                                    borderRadius: '50%',
                                    background: `radial-gradient(circle, ${role.color}30 0%, transparent 70%)`,
                                }}
                                animate={{ opacity: [0.15, 0.4, 0.15] }}
                                transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                            />
                        )}

                        {/* Goddess: wing shimmer */}
                        {isGoddess && (
                            <motion.div
                                className="absolute inset-0 pointer-events-none"
                                style={{
                                    background: `linear-gradient(135deg, transparent 30%, ${role.color}08 50%, transparent 70%)`,
                                }}
                                animate={{ opacity: [0.3, 0.7, 0.3] }}
                                transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
                            />
                        )}

                        {/* Duelists: color tint overlay */}
                        {isDuelists && (
                            <motion.div
                                className="absolute inset-0 pointer-events-none"
                                style={{
                                    background: activeRole === 'duelists_b'
                                        ? 'rgba(44, 62, 80, 0.15)'
                                        : 'rgba(231, 76, 60, 0.1)',
                                }}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ duration: 0.5 }}
                            />
                        )}

                        {/* Lovers: sun/moon glow */}
                        {isLovers && (
                            <>
                                <motion.div
                                    className="absolute pointer-events-none"
                                    style={{
                                        top: '25%', left: '25%', width: '20%', height: '20%',
                                        borderRadius: '50%',
                                        background: 'radial-gradient(circle, rgba(241,196,15,0.3) 0%, transparent 70%)',
                                    }}
                                    animate={{ opacity: [0.1, 0.25, 0.1] }}
                                    transition={{ duration: 3, repeat: Infinity, ease: 'easeInOut' }}
                                />
                                <motion.div
                                    className="absolute pointer-events-none"
                                    style={{
                                        top: '25%', right: '25%', width: '20%', height: '20%',
                                        borderRadius: '50%',
                                        background: 'radial-gradient(circle, rgba(243,156,18,0.3) 0%, transparent 70%)',
                                    }}
                                    animate={{ opacity: [0.1, 0.25, 0.1] }}
                                    transition={{ duration: 3, repeat: Infinity, delay: 1.5, ease: 'easeInOut' }}
                                />
                            </>
                        )}

                        {/* Color tint shockwave on reveal */}
                        <motion.div
                            className="absolute inset-0 pointer-events-none z-[5]"
                            style={{
                                background: `radial-gradient(circle, ${role.color}30 0%, transparent 70%)`,
                            }}
                            initial={{ scale: 0, opacity: 1 }}
                            animate={{ scale: 3, opacity: 0 }}
                            transition={{ duration: 0.8, ease: 'easeOut' }}
                        />

                        {/* Content layer */}
                        <div className="relative z-10 flex-1 flex flex-col items-center justify-end pb-8 px-6 w-full"
                            style={{
                                background: `linear-gradient(0deg, ${bgColor} 30%, transparent 100%)`,
                            }}
                        >
                            {/* Role name — with role-specific entrance variants */}
                            <motion.h1
                                className="font-display text-center uppercase"
                                style={{
                                    fontSize: 'clamp(3rem, 10vw, 6rem)',
                                    color: role.color,
                                    lineHeight: 1,
                                    textShadow: `0 0 48px ${role.color}40`,
                                }}
                                initial={isBoomerang
                                    ? { letterSpacing: '0.3em', opacity: 0, x: -40, rotate: -10 }
                                    : { letterSpacing: '0.3em', opacity: 0 }}
                                animate={isJoyFool
                                    ? { letterSpacing: '0em', opacity: 1, rotate: [-1, 1, -1] }
                                    : { letterSpacing: '0em', opacity: 1, x: 0, rotate: 0 }}
                                transition={isGhost
                                    ? { duration: 1.5, ease: [0.16, 1, 0.3, 1] }
                                    : isJoyFool
                                        ? { letterSpacing: { duration: 0.4, ease: [0.16, 1, 0.3, 1] }, rotate: { duration: 2, repeat: Infinity, ease: 'easeInOut' } }
                                        : isBoomerang
                                            ? { duration: 0.4, ease: [0.16, 1, 0.3, 1], x: { type: 'spring', stiffness: 200 }, rotate: { type: 'spring', stiffness: 200 } }
                                            : { duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                            >
                                {role.name}
                            </motion.h1>

                            {/* Word */}
                            <motion.div
                                className="mt-4 text-center"
                                initial={{ y: 20, opacity: 0 }}
                                animate={{ y: 0, opacity: 1 }}
                                transition={{ delay: (currentAssignment.role === 'undercover' && !isBlindMasked) ? 1 : 1 }}
                            >
                                {currentAssignment.role === 'whitehat' ? (
                                    <div>
                                        <p className="font-heading text-2xl font-bold" style={{ color: '#FFFFFF' }}>
                                            YOU HAVE NO WORD.
                                        </p>
                                        <p className="font-body text-lg mt-2" style={{ color: '#F39C12' }}>
                                            Listen. Guess. Win alone.
                                        </p>
                                    </div>
                                ) : (
                                    <p className="font-heading text-4xl font-bold" style={{
                                        color: (currentAssignment.role === 'undercover' && !isBlindMasked)
                                            ? '#E74C3C'
                                            : 'var(--text-primary)',
                                        fontFamily: (currentAssignment.role === 'undercover' && !isBlindMasked)
                                            ? 'var(--font-mono)'
                                            : 'var(--font-heading)',
                                    }}>
                                        {currentAssignment.word}
                                    </p>
                                )}
                            </motion.div>

                            {/* Win condition */}
                            <motion.p
                                className="font-body text-xs mt-3 text-center max-w-xs"
                                style={{ color: 'var(--text-secondary)' }}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 1.4 }}
                            >
                                {role.winDesc}
                            </motion.p>

                            {/* Ghost special message */}
                            {currentAssignment.role === 'ghost' && (
                                <motion.p
                                    className="font-heading text-lg mt-4 text-center"
                                    style={{
                                        color: '#BDC3C7',
                                        animation: 'pulse 2s infinite',
                                    }}
                                    initial={{ opacity: 0 }}
                                    animate={{ opacity: 1 }}
                                    transition={{ delay: 1.8 }}
                                >
                                    YOU&apos;RE NEXT
                                </motion.p>
                            )}

                            {/* I've Seen It button */}
                            <motion.button
                                className="mt-8 w-full max-w-sm py-4 rounded-lg font-heading text-lg cursor-pointer transition-all duration-200 hover:brightness-110"
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: '2px solid var(--border-strong)',
                                    color: 'var(--text-primary)',
                                    boxShadow: 'var(--shadow-brutal-md)',
                                }}
                                onClick={handleSeenIt}
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{ delay: 2 }}
                                whileTap={{ scale: 0.97 }}
                            >
                                <CheckCircle className="inline-block w-5 h-5 mr-2 -mt-0.5" />
                                I&apos;VE SEEN IT
                            </motion.button>
                        </div>
                    </motion.div>
                    );
                })()}
            </AnimatePresence>
        </motion.div>
    );
}
