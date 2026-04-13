import React from 'react';
import { motion } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import RoleArtwork from '../components/RoleArtwork.jsx';

export default function MimeRevealScreen() {
    const { roundMemePlayerId, config, currentRound, advancePhase, specialState } = useGameStore();

    const mimePlayer = config.players.find(p => p.id === roundMemePlayerId);
    if (!mimePlayer) {
        return (
            <motion.div className="fixed inset-0 flex items-center justify-center" style={{ background: 'var(--bg-base)' }}>
                <motion.button
                    className="px-8 py-4 rounded-lg font-heading text-lg cursor-pointer"
                    style={{ background: 'var(--bg-elevated)', border: '2px solid var(--border-strong)', color: 'var(--text-primary)' }}
                    onClick={() => advancePhase(specialState.falafelVendorAlive ? PHASES.FALAFEL_TOKEN : PHASES.DESCRIPTION)}
                    whileTap={{ scale: 0.97 }}
                >
                    CONTINUE
                </motion.button>
            </motion.div>
        );
    }

    return (
        <motion.div
            className="fixed inset-0 flex flex-col"
            style={{ background: '#140D0A' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.3 }}
        >
            {/* Artwork layer */}
            <motion.div
                className="absolute inset-0"
                initial={{ y: 100, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            >
                <RoleArtwork roleId="mrmeme" />
            </motion.div>

            {/* Content layer */}
            <div
                className="relative z-10 flex-1 flex flex-col items-center justify-end pb-8 px-6 w-full"
                style={{
                    background: 'linear-gradient(0deg, #140D0A 30%, transparent 100%)',
                }}
            >
                <motion.div
                    className="flex items-center gap-2 mb-4"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.3 }}
                >
                    <motion.span
                        className="text-2xl"
                        style={{ display: 'inline-block' }}
                        animate={{ scale: [1, 1.2, 1], rotate: [0, 10, -10, 0] }}
                        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                    >
                        🤌
                    </motion.span>
                    <span className="font-heading text-sm uppercase tracking-widest" style={{ color: '#FF6B35' }}>
                        Round {currentRound}
                    </span>
                    <motion.span
                        className="text-2xl"
                        style={{ display: 'inline-block' }}
                        animate={{ scale: [1, 1.2, 1], rotate: [0, -10, 10, 0] }}
                        transition={{ duration: 1.5, repeat: Infinity, ease: 'easeInOut' }}
                    >
                        🤌
                    </motion.span>
                </motion.div>

                <motion.h1
                    className="font-display text-center uppercase"
                    style={{
                        fontSize: 'clamp(2.5rem, 8vw, 5rem)',
                        color: '#FF6B35',
                        lineHeight: 1,
                        textShadow: '0 0 48px rgba(255, 107, 53, 0.25)',
                    }}
                    initial={{ letterSpacing: '0.3em', opacity: 0 }}
                    animate={{ letterSpacing: '0em', opacity: 1 }}
                    transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                >
                    Mr. Mime
                </motion.h1>

                <motion.p
                    className="font-heading text-3xl mt-6 text-center"
                    style={{ color: 'var(--text-primary)' }}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.4 }}
                >
                    {mimePlayer.name}
                </motion.p>

                <motion.p
                    className="font-body text-sm mt-3 text-center max-w-xs"
                    style={{ color: 'var(--text-secondary)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.6 }}
                >
                    This player must describe using gestures only — no speaking allowed.
                </motion.p>

                <motion.button
                    className="mt-8 w-full max-w-sm py-4 rounded-lg font-heading text-lg cursor-pointer transition-all duration-200 hover:brightness-110"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '2px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-brutal-md)',
                    }}
                    onClick={() => advancePhase(specialState.falafelVendorAlive ? PHASES.FALAFEL_TOKEN : PHASES.DESCRIPTION)}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.8 }}
                    whileTap={{ scale: 0.97 }}
                >
                    CONTINUE
                </motion.button>
            </div>
        </motion.div>
    );
}
