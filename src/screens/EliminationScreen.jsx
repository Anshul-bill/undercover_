import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { getRoleById } from '../data/roles.js';
import RoleArtwork from '../components/RoleArtwork.jsx';
import { getAutoEliminatePartner } from '../engine/loversResolver.js';
import { Skull, Zap, Heart, Wifi } from 'lucide-react';
import { playSound } from '../engine/soundManager.js';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { parseId } from '../engine/utils.js';

export default function EliminationScreen() {
    const {
        eliminated, assignments, config, advancePhase, eliminatePlayer,
        specialState, pendingEliminationId, pendingEliminationRole, clearPendingElimination,
        stats,
    } = useGameStore();
    const store = useGameStore();

    // Multiplayer state
    const { roomCode, isHost } = useMultiplayerStore();
    const isOnline = roomCode !== null;
    const isRemote = isOnline && !isHost;

    const [step, setStep] = useState(0); // 0=text, 1=name, 2=flip, 3=reveal, 4=burst
    const [showProceed, setShowProceed] = useState(false);
    const [showLoverElimination, setShowLoverElimination] = useState(false);
    const [loverPartnerId, setLoverPartnerId] = useState(null);

    const eliminatedPlayerId = pendingEliminationId;
    const soundPlayedRef = useRef(null); // prevent double-play in StrictMode
    const player = config.players.find(p => p.id === eliminatedPlayerId);
    const assignment = assignments.find(a => a.playerId === eliminatedPlayerId);
    // Fallback: remote players don't have other players' roles in assignments,
    // but the eliminated array (synced from host) contains the role
    const eliminatedEntry = eliminated.find(e => e.playerId === eliminatedPlayerId);
    const resolvedRole = assignment?.role || pendingEliminationRole || eliminatedEntry?.role || null;
    const role = resolvedRole ? getRoleById(resolvedRole) : null;

    useEffect(() => {
        if (!player || !eliminatedPlayerId) return;

        // Idempotent elimination
        eliminatePlayer(eliminatedPlayerId);

        // Resolve role for sound + joyfool check
        const a0 = assignments.find(a => a.playerId === eliminatedPlayerId);
        const currentPendingRole = useGameStore.getState().pendingEliminationRole;
        const freshElimEntry = useGameStore.getState().eliminated.find(e => e.playerId === eliminatedPlayerId);
        const soundRole = a0?.role || currentPendingRole || freshElimEntry?.role || null;

        // Play sound only once per elimination (guard against StrictMode double-mount)
        if (soundPlayedRef.current !== eliminatedPlayerId) {
            soundPlayedRef.current = eliminatedPlayerId;
            const isWrong = !['undercover', 'duelists_b'].includes(soundRole);
            playSound(isWrong ? 'wrongElimination' : 'eliminate');
        }

        // Joy Fool first blood: extra 2s delay so the badge is visible before PROCEED
        const joyFoolFirst = soundRole === 'joyfool' && parseId(stats.firstEliminated) === parseId(eliminatedPlayerId);
        const proceedDelay = joyFoolFirst ? 5000 : 3000;

        const timers = [
            setTimeout(() => setStep(1), 400),
            setTimeout(() => setStep(2), 1000),
            setTimeout(() => setStep(3), 1600),
            setTimeout(() => setStep(4), 2200),
            setTimeout(() => setShowProceed(true), proceedDelay),
        ];
        return () => timers.forEach(clearTimeout);
    }, [eliminatedPlayerId, eliminatePlayer]);

    // Check for Lovers auto-eliminate after elimination is recorded
    useEffect(() => {
        if (!assignment || step < 4) return;
        if (resolvedRole === 'lovers') {
            // Check fresh state for partner
            const freshState = useGameStore.getState();
            const partnerId = getAutoEliminatePartner(eliminatedPlayerId, freshState);
            if (partnerId) {
                setLoverPartnerId(partnerId);
            }
        }
    }, [assignment, step, eliminatedPlayerId, resolvedRole]);

    const handleProceed = useCallback(() => {
        // If lover needs to be auto-eliminated, show that first
        if (resolvedRole === 'lovers' && loverPartnerId && !showLoverElimination) {
            setShowLoverElimination(true);
            eliminatePlayer(loverPartnerId);
            return;
        }

        let nextPhase = PHASES.WIN_CHECK;
        if (resolvedRole === 'whitehat') {
            nextPhase = PHASES.WHITEHAT_GUESS;
        } else if (resolvedRole === 'revenger' && !specialState.revengerPowerUsed) {
            nextPhase = PHASES.REVENGER_POWER;
        }

        // Online: atomic setState to avoid race conditions (same fix as VotingScreen)
        if (isOnline) {
            useGameStore.setState({
                pendingEliminationId: null,
                phase: nextPhase,
            });
        } else {
            clearPendingElimination();
            advancePhase(nextPhase);
        }
    }, [resolvedRole, advancePhase, specialState, eliminatedPlayerId, clearPendingElimination, loverPartnerId, showLoverElimination, eliminatePlayer, isOnline]);

    // Error state
    if (!eliminatedPlayerId) {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center"
                style={{ background: 'var(--bg-base)' }}
            >
                <p className="font-heading text-xl mb-4" style={{ color: 'var(--text-secondary)' }}>
                    No elimination pending.
                </p>
                {!isRemote ? (
                    <motion.button
                        className="px-6 py-3 rounded-lg font-heading text-base cursor-pointer"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--border-strong)',
                            color: 'var(--text-primary)',
                        }}
                        onClick={() => advancePhase(PHASES.WIN_CHECK)}
                        whileTap={{ scale: 0.97 }}
                    >
                        CONTINUE
                    </motion.button>
                ) : (
                    <div className="flex items-center gap-2">
                        <Wifi className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                        <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                            Waiting for host...
                        </p>
                    </div>
                )}
            </motion.div>
        );
    }

    if (!player) return null;
    // If role is unknown (e.g., host doesn't have remote player's role yet), show a placeholder
    const displayRole = role || { id: 'unknown', name: '???', color: 'var(--text-secondary)', artworkFile: null };

    // Lover auto-eliminate display
    if (showLoverElimination && loverPartnerId) {
        const loverPartner = config.players.find(p => p.id === loverPartnerId);
        const loverRole = getRoleById('lovers');
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <Heart className="w-12 h-12 mb-4" style={{ color: '#E91E63' }} />
                <motion.h1
                    className="font-display text-3xl mb-2 text-center"
                    style={{ color: '#E91E63' }}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300 }}
                >
                    THEIR LOVER FALLS WITH THEM
                </motion.h1>
                <motion.h2
                    className="font-heading text-2xl mb-8"
                    style={{ color: 'var(--text-primary)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.5 }}
                >
                    {loverPartner?.name}
                </motion.h2>
                <motion.div
                    className="w-[140px] h-[200px] rounded-2xl overflow-hidden mb-6"
                    style={{
                        background: `linear-gradient(180deg, ${loverRole.color}20 0%, var(--bg-elevated) 100%)`,
                        border: `3px solid ${loverRole.color}`,
                    }}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ delay: 0.8, type: 'spring' }}
                >
                    <RoleArtwork roleId="lovers" />
                </motion.div>
                <motion.button
                    className="px-8 py-4 rounded-lg font-heading text-lg cursor-pointer"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '2px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-brutal-md)',
                    }}
                    onClick={() => {
                        setShowLoverElimination(false);
                        if (isOnline) {
                            useGameStore.setState({ pendingEliminationId: null, phase: PHASES.WIN_CHECK });
                        } else {
                            clearPendingElimination();
                            advancePhase(PHASES.WIN_CHECK);
                        }
                    }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.5 }}
                    whileTap={{ scale: 0.97 }}
                >
                    CONTINUE
                </motion.button>
            </motion.div>
        );
    }

    const isUndercoverTeam = ['undercover', 'duelists_b'].includes(resolvedRole);

    // Joy Fool first elimination check
    const isJoyFoolFirstElim = resolvedRole === 'joyfool' && parseId(stats.firstEliminated) === parseId(eliminatedPlayerId);

    return (
        <motion.div
            className="fixed inset-0 flex flex-col items-center justify-center"
            style={{ background: 'var(--bg-base)' }}
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3 }}
        >
            {/* Flash on undercover team reveal */}
            {step >= 3 && isUndercoverTeam && (
                <motion.div
                    className="fixed inset-0 pointer-events-none z-50"
                    style={{ background: displayRole.color }}
                    initial={{ opacity: 0.6 }}
                    animate={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                />
            )}

            {/* Color burst */}
            {step >= 4 && (
                <motion.div
                    className="fixed inset-0 pointer-events-none z-10"
                    style={{
                        background: `radial-gradient(circle, ${displayRole.color}30 0%, transparent 70%)`,
                    }}
                    initial={{ scale: 0, opacity: 1 }}
                    animate={{ scale: 3, opacity: 0 }}
                    transition={{ duration: 0.8 }}
                />
            )}

            {/* ELIMINATED text */}
            <motion.h1
                className="font-display text-5xl mb-4 z-20"
                style={{ color: 'var(--danger)' }}
                initial={{ y: -80, opacity: 0 }}
                animate={step >= 0 ? { y: 0, opacity: 1 } : {}}
                transition={{ type: 'spring', stiffness: 200 }}
            >
                <Skull className="inline w-10 h-10 mr-3 -mt-2" />
                ELIMINATED
            </motion.h1>

            {/* Player name */}
            <motion.h2
                className="font-heading text-3xl mb-8 z-20"
                style={{ color: 'var(--text-primary)' }}
                initial={false}
                animate={{ opacity: step >= 1 ? 1 : 0 }}
                transition={{ duration: 0.3 }}
            >
                {player.name}
            </motion.h2>

            {/* Card with reveal */}
            <motion.div
                className="relative w-[200px] h-[300px] z-20"
                style={{ transformStyle: 'preserve-3d' }}
                animate={{ rotateY: step >= 2 ? 180 : 0 }}
                transition={{ duration: 1, ease: 'easeInOut' }}
            >
                {/* Front face (mystery) */}
                <div
                    className="absolute inset-0 flex items-center justify-center rounded-2xl"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '3px solid var(--border-strong)',
                        backfaceVisibility: 'hidden',
                    }}
                >
                    <span className="font-display text-6xl" style={{ color: 'var(--text-disabled)' }}>?</span>
                </div>
                {/* Back face (role revealed) */}
                <div
                    className="absolute inset-0 flex flex-col items-center justify-end rounded-2xl overflow-hidden"
                    style={{
                        background: `linear-gradient(180deg, ${displayRole.color}20 0%, var(--bg-elevated) 100%)`,
                        border: `3px solid ${displayRole.color}`,
                        backfaceVisibility: 'hidden',
                        transform: 'rotateY(180deg)',
                    }}
                >
                    {/* Artwork */}
                    <div className="absolute inset-0">
                        <RoleArtwork roleId={resolvedRole} className="rounded-lg" />
                    </div>
                    {/* Gradient overlay for text readability */}
                    <div className="absolute inset-0" style={{
                        background: 'linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 60%)',
                    }} />
                    {/* Text content */}
                    <div className="relative z-10 p-4 text-center">
                        <p className="font-display text-2xl" style={{ color: displayRole.color }}>
                            {displayRole.name}
                        </p>
                        {isUndercoverTeam && (
                            <p className="font-body text-xs mt-2 px-2 py-1 rounded"
                                style={{ background: 'rgba(231,76,60,0.2)', color: 'var(--danger)' }}>
                                UNDERCOVER TEAM
                            </p>
                        )}
                    </div>
                </div>
            </motion.div>

            {/* Badge zone — fixed height to prevent layout shift from staggered badge entries */}
            <div className="relative z-20 mt-4 flex flex-col items-center gap-3" style={{ minHeight: '48px' }}>
                <AnimatePresence>
                {step >= 3 && (resolvedRole === 'whitehat' || resolvedRole === 'revenger') && (
                    <motion.div
                        key="power-badge"
                        className="flex items-center gap-2 px-4 py-2 rounded-full"
                        style={{
                            background: `${displayRole.color}20`,
                            border: `1px solid ${displayRole.color}`,
                        }}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 300 }}
                    >
                        <Zap className="w-4 h-4" style={{ color: displayRole.color }} />
                        <span className="font-heading text-sm" style={{ color: displayRole.color }}>
                            POWER ACTIVATES
                        </span>
                    </motion.div>
                )}

                {step >= 3 && isJoyFoolFirstElim && (
                    <motion.div
                        key="joyfool-badge"
                        className="flex items-center gap-2 px-4 py-2 rounded-full"
                        style={{
                            background: 'rgba(155,89,182,0.2)',
                            border: '1px solid #9B59B6',
                        }}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 300, delay: 0.3 }}
                    >
                        <span className="font-heading text-sm" style={{ color: '#9B59B6' }}>
                            JOY FOOL +4 BONUS POINTS!
                        </span>
                    </motion.div>
                )}

                {step >= 3 && assignment && (assignment.role === 'duelists_a' || assignment.role === 'duelists_b') && assignment.duelistRivalId && (() => {
                    const rivalPlayer = config.players.find(p => p.id === assignment.duelistRivalId);
                    const rivalName = rivalPlayer?.name || '???';
                    return (
                        <motion.div
                            key="duelist-badge"
                            className="flex flex-col items-center gap-1 px-5 py-3 rounded-lg"
                            style={{
                                background: 'rgba(231,76,60,0.1)',
                                border: '1px solid #E74C3C',
                            }}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{ delay: 0.4, type: 'spring', stiffness: 300 }}
                        >
                            <span className="font-heading text-sm" style={{ color: '#E74C3C' }}>
                                DUEL RESULT
                            </span>
                            <span className="font-body text-xs" style={{ color: 'var(--text-secondary)' }}>
                                {player.name}: <span style={{ color: '#E74C3C' }}>-2 pts</span>
                                {' \u00B7 '}
                                {rivalName}: <span style={{ color: '#27AE60' }}>+2 pts</span>
                            </span>
                        </motion.div>
                    );
                })()}

                {step >= 3 && assignment?.role === 'lovers' && loverPartnerId && (
                    <motion.div
                        key="lover-badge"
                        className="flex items-center gap-2 px-4 py-2 rounded-full"
                        style={{
                            background: 'rgba(233,30,99,0.2)',
                            border: '1px solid #E91E63',
                        }}
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        exit={{ scale: 0, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 300, delay: 0.3 }}
                    >
                        <Heart className="w-4 h-4" style={{ color: '#E91E63' }} />
                        <span className="font-heading text-sm" style={{ color: '#E91E63' }}>
                            THEIR LOVER WILL FOLLOW
                        </span>
                    </motion.div>
                )}
                </AnimatePresence>
            </div>

            {/* Proceed button — host only; remote players see waiting */}
            <div className="mt-8 z-20" style={{ minHeight: '56px' }}>
            {isRemote ? (
                <motion.div
                    className="flex items-center gap-2"
                    initial={false}
                    animate={{ opacity: showProceed ? 1 : 0 }}
                >
                    <Wifi className="w-4 h-4" style={{ color: 'var(--text-disabled)' }} />
                    <span className="font-body text-sm" style={{ color: 'var(--text-disabled)' }}>
                        Waiting for host...
                    </span>
                </motion.div>
            ) : (
                <motion.button
                    className="px-8 py-4 rounded-lg font-heading text-lg cursor-pointer"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '2px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-brutal-md)',
                        visibility: showProceed ? 'visible' : 'hidden',
                    }}
                    onClick={handleProceed}
                    initial={false}
                    animate={{ opacity: showProceed ? 1 : 0 }}
                    whileTap={{ scale: 0.97 }}
                >
                    CONTINUE
                </motion.button>
            )}
            </div>
        </motion.div>
    );
}
