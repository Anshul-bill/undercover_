import React, { useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { resolvePower } from '../engine/powerResolver.js';
import { getRoleById } from '../data/roles.js';
import { Sword, Crown, Shield, Gavel, Wifi } from 'lucide-react';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { sendAction } from '../firebase/roomManager.js';
import { parseId } from '../engine/utils.js';

const POWER_CONFIGS = {
    [PHASES.WHITEHAT_GUESS]: {
        title: "MR. WHITE HAT'S LAST CHANCE",
        color: '#F39C12',
        icon: Crown,
    },
    [PHASES.REVENGER_POWER]: {
        title: "THE REVENGER'S LAST STAND",
        color: '#8E44AD',
        icon: Sword,
    },
    [PHASES.TIE_RESOLUTION]: {
        title: 'GODDESS OF JUSTICE INTERVENES',
        color: '#F1C40F',
        icon: Gavel,
    },
};

export default function PowerScreen() {
    const store = useGameStore();
    const {
        phase, config, assignments, specialState, advancePhase,
        setPendingElimination, markRevengerPowerUsed, eliminated,
    } = store;

    const { roomCode, isHost, myUid } = useMultiplayerStore();
    const isOnline = roomCode !== null;
    const isRemote = isOnline && !isHost;

    const [guess, setGuess] = useState('');
    const [result, setResult] = useState(null);
    const [selectedTarget, setSelectedTarget] = useState(null);

    const powerConfig = POWER_CONFIGS[phase] || { title: 'POWER', color: 'var(--warning)', icon: Shield };
    const IconComponent = powerConfig.icon;

    const eliminatedIds = new Set(eliminated.map(e => e.playerId));
    const activePlayers = config.players.filter(p => !eliminatedIds.has(p.id));

    // Determine if this remote player is the power holder
    const isMyPower = isRemote && myUid && (
        (phase === PHASES.WHITEHAT_GUESS && assignments.find(a => a.playerId === myUid)?.role === 'whitehat') ||
        (phase === PHASES.REVENGER_POWER && assignments.find(a => a.playerId === myUid)?.role === 'revenger') ||
        (phase === PHASES.TIE_RESOLUTION && parseId(specialState.goddessPlayerId) === parseId(myUid))
    );

    // Remote players who are NOT the power holder just wait
    if (isRemote && !isMyPower) {
        const roleName = phase === PHASES.WHITEHAT_GUESS ? 'Mr. White Hat'
            : phase === PHASES.REVENGER_POWER ? 'The Revenger'
            : phase === PHASES.TIE_RESOLUTION ? 'The Goddess'
            : 'a player';
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <IconComponent className="w-12 h-12 mb-4" style={{ color: powerConfig.color }} />
                <h2 className="font-heading text-xl mb-2" style={{ color: powerConfig.color }}>
                    {powerConfig.title}
                </h2>
                <div className="flex items-center gap-2 mt-4">
                    <Wifi className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                    <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                        Waiting for {roleName} to decide...
                    </p>
                </div>
            </motion.div>
        );
    }

    // ===== WHITEHAT GUESS =====
    const handleWhiteHatGuess = useCallback(() => {
        if (isRemote) {
            // Remote whitehat sends guess to host
            sendAction(roomCode, myUid, { type: 'WHITEHAT_GUESS', guess });
            setResult({ pending: true });
            return;
        }
        const r = resolvePower('WHITEHAT_GUESS', store, { guess });
        setResult(r);
        if (r.correct) {
            const whitehatId = store.assignments.find(a => a.role === 'whitehat')?.playerId;
            setTimeout(() => store.setWinner('whitehat', whitehatId ? [whitehatId] : []), 2000);
        } else {
            setTimeout(() => advancePhase(PHASES.WIN_CHECK), 2000);
        }
    }, [guess, store, advancePhase, isRemote, roomCode, myUid]);

    // ===== REVENGER — eliminates target =====
    const handleRevengerTarget = useCallback((targetId) => {
        if (isRemote) {
            // Remote revenger sends target to host
            sendAction(roomCode, myUid, { type: 'REVENGER_PICK', targetId });
            setSelectedTarget(targetId);
            return;
        }
        setSelectedTarget(targetId);
        markRevengerPowerUsed();
        setPendingElimination(targetId);
    }, [markRevengerPowerUsed, setPendingElimination, isRemote, roomCode, myUid]);

    // ===== GODDESS TIE RESOLUTION (persistent — works even after elimination) =====
    const handleGoddessPick = useCallback((playerId) => {
        if (isRemote) {
            // Remote goddess sends pick to host
            sendAction(roomCode, myUid, { type: 'GODDESS_PICK', targetId: playerId });
            setSelectedTarget(playerId);
            return;
        }
        if (isOnline) {
            const elimRole = useGameStore.getState().assignments.find(a => a.playerId === playerId)?.role || null;
            useGameStore.setState({
                pendingEliminationId: playerId,
                pendingEliminationRole: elimRole,
                phase: PHASES.ELIMINATION,
            });
        } else {
            setPendingElimination(playerId);
            advancePhase(PHASES.ELIMINATION);
        }
    }, [setPendingElimination, advancePhase, isRemote, isOnline, roomCode, myUid]);

    // ===== DEFAULT POWER SCREEN LAYOUT =====
    return (
        <motion.div
            className="fixed inset-0 flex flex-col items-center justify-center px-6"
            style={{
                background: 'var(--bg-overlay)',
                backdropFilter: 'blur(4px)',
            }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            <motion.div
                className="w-full max-w-md rounded-xl p-6 text-center"
                style={{
                    background: 'var(--bg-elevated)',
                    border: `3px solid ${powerConfig.color}`,
                    boxShadow: `12px 12px 0px ${powerConfig.color}30`,
                }}
                initial={{ y: -100 }}
                animate={{ y: 0 }}
                transition={{ type: 'spring', stiffness: 300 }}
            >
                <motion.div
                    className="mb-4"
                    animate={{ boxShadow: [`0 0 24px ${powerConfig.color}50`, `0 0 48px ${powerConfig.color}30`, `0 0 24px ${powerConfig.color}50`] }}
                    transition={{ duration: 0.6, repeat: 1 }}
                >
                    <IconComponent className="w-12 h-12 mx-auto mb-3" style={{ color: powerConfig.color }} />
                </motion.div>

                <motion.h2
                    className="font-display text-2xl mb-4"
                    style={{ color: powerConfig.color }}
                    initial={phase === PHASES.TIE_RESOLUTION ? { scale: 1.3, opacity: 0 } : undefined}
                    animate={phase === PHASES.TIE_RESOLUTION ? { scale: 1, opacity: 1 } : undefined}
                    transition={phase === PHASES.TIE_RESOLUTION ? { type: 'spring', stiffness: 300 } : undefined}
                >
                    {powerConfig.title}
                </motion.h2>

                {/* WHITEHAT GUESS */}
                {phase === PHASES.WHITEHAT_GUESS && (
                    <AnimatePresence mode="wait">
                    {!result ? (
                        <motion.div key="whitehat-form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            <p className="font-body text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                                What is the Civilian word?
                            </p>
                            <input
                                type="text"
                                value={guess}
                                onChange={(e) => setGuess(e.target.value)}
                                className="w-full px-4 py-3 rounded-lg mb-4 font-heading text-lg text-center"
                                style={{
                                    background: 'var(--bg-surface)',
                                    border: '2px solid var(--border-strong)',
                                    color: 'var(--text-primary)',
                                    outline: 'none',
                                }}
                                placeholder="Type your guess..."
                                onKeyDown={(e) => e.key === 'Enter' && handleWhiteHatGuess()}
                                autoFocus
                            />
                            <button
                                onClick={handleWhiteHatGuess}
                                className="w-full py-3 rounded-lg font-heading text-lg cursor-pointer"
                                style={{ background: powerConfig.color, color: 'var(--text-inverted)' }}
                            >
                                SUBMIT GUESS
                            </button>
                        </motion.div>
                    ) : result.pending ? (
                        <motion.div key="whitehat-pending" className="mt-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
                            <div className="flex items-center justify-center gap-2">
                                <Wifi className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                                <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                                    Guess submitted. Waiting for result...
                                </p>
                            </div>
                        </motion.div>
                    ) : (
                        <motion.div key="whitehat-result" className="mt-4" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                            {result.correct ? (
                                <div className="p-4 rounded-lg relative" style={{ background: `${powerConfig.color}20` }}>
                                    <motion.div
                                        className="fixed inset-0 z-0"
                                        style={{ background: powerConfig.color }}
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 0.3 }}
                                    />
                                    <motion.p
                                        className="font-display text-2xl relative z-10"
                                        style={{ color: powerConfig.color }}
                                        initial={{ scale: 1.5, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        transition={{ type: 'spring', stiffness: 300 }}
                                    >
                                        CORRECT!
                                    </motion.p>
                                </div>
                            ) : (
                                <div className="p-4 rounded-lg relative overflow-hidden" style={{ background: 'rgba(231,76,60,0.1)' }}>
                                    <motion.div
                                        className="absolute inset-0"
                                        style={{ background: 'red' }}
                                        initial={{ opacity: 0.4 }}
                                        animate={{ opacity: 0 }}
                                        transition={{ duration: 0.3 }}
                                    />
                                    <motion.p
                                        className="font-display text-2xl relative"
                                        style={{ color: 'var(--danger)' }}
                                        animate={{ x: [0, -5, 5, -5, 5, 0] }}
                                        transition={{ duration: 0.3 }}
                                    >
                                        WRONG.
                                    </motion.p>
                                    <p className="font-body text-sm mt-2 relative" style={{ color: 'var(--text-secondary)' }}>
                                        Game continues.
                                    </p>
                                </div>
                            )}
                        </motion.div>
                    )}
                    </AnimatePresence>
                )}

                {/* REVENGER — choose target */}
                {phase === PHASES.REVENGER_POWER && (
                    <AnimatePresence mode="wait">
                    {!selectedTarget ? (
                        <motion.div key="revenger-grid" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                            <p className="font-body text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                                Choose who you take down with you.
                            </p>
                            <div className="grid grid-cols-2 gap-3">
                                {activePlayers.filter(p => parseId(p.id) !== parseId(store.pendingEliminationId)).map((p, index) => (
                                    <motion.button
                                        key={p.id}
                                        onClick={() => handleRevengerTarget(p.id)}
                                        className="p-3 rounded-lg border-2 cursor-pointer font-heading text-sm transition-all hover:scale-[1.02]"
                                        style={{
                                            background: 'var(--bg-surface)',
                                            borderColor: 'var(--border-strong)',
                                            color: 'var(--text-primary)',
                                        }}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: index * 0.06 }}
                                        whileTap={{ scale: 0.95 }}
                                    >
                                        {p.name}
                                    </motion.button>
                                ))}
                            </div>
                        </motion.div>
                    ) : (
                        <motion.div key="revenger-result" className="text-center" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                            <p className="font-display text-xl mb-6" style={{ color: powerConfig.color }}>
                                {config.players.find(p => parseId(p.id) === parseId(selectedTarget))?.name} is going down with you.
                            </p>
                            {!isRemote && (
                                <button
                                    onClick={() => advancePhase(PHASES.ELIMINATION)}
                                    className="w-full py-3 rounded-lg font-heading text-lg cursor-pointer"
                                    style={{ background: powerConfig.color, color: 'white' }}
                                >
                                    CONTINUE
                                </button>
                            )}
                            {isRemote && (
                                <div className="flex items-center justify-center gap-2 mt-4">
                                    <Wifi className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                                    <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                                        Waiting for host...
                                    </p>
                                </div>
                            )}
                        </motion.div>
                    )}
                    </AnimatePresence>
                )}

                {/* GODDESS TIE — persistent tiebreaker (works even after elimination) */}
                {phase === PHASES.TIE_RESOLUTION && !selectedTarget && (
                    <div>
                        <p className="font-body text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                            Choose who is eliminated. Your word is final.
                        </p>
                        <div className="grid grid-cols-2 gap-3">
                            {activePlayers.map((p, index) => (
                                    <motion.button
                                        key={p.id}
                                        onClick={() => handleGoddessPick(p.id)}
                                        className="p-3 rounded-lg border-2 cursor-pointer font-heading text-sm"
                                        style={{
                                            background: 'var(--bg-surface)',
                                            borderColor: 'var(--border-strong)',
                                            color: 'var(--text-primary)',
                                        }}
                                        initial={{ opacity: 0, y: 10 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: index * 0.06 }}
                                        whileTap={{ scale: 0.95 }}
                                    >
                                        {p.name}
                                    </motion.button>
                                ))}
                        </div>
                    </div>
                )}
                {phase === PHASES.TIE_RESOLUTION && selectedTarget && isRemote && (
                    <div className="flex items-center justify-center gap-2 mt-4">
                        <Wifi className="w-4 h-4" style={{ color: 'var(--text-secondary)' }} />
                        <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                            Choice submitted. Waiting for host...
                        </p>
                    </div>
                )}

                {/* BOOMERANG — fallback: advance past unknown power phase */}
                {phase === PHASES.BOOMERANG_POWER && (
                    <div className="text-center">
                        <motion.p
                            className="font-body text-sm mb-4"
                            style={{ color: 'var(--text-secondary)' }}
                            initial={{ scale: 1.2, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ type: 'spring', stiffness: 300 }}
                        >
                            Boomerang power activated.
                        </motion.p>
                        {!isRemote && (
                            <button
                                onClick={() => advancePhase(PHASES.ELIMINATION)}
                                className="w-full py-3 rounded-lg font-heading text-lg cursor-pointer"
                                style={{ background: powerConfig.color, color: 'white' }}
                            >
                                CONTINUE
                            </button>
                        )}
                    </div>
                )}
            </motion.div>
        </motion.div>
    );
}
