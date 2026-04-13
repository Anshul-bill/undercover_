import React from 'react';
import { motion } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import RoleArtwork from '../components/RoleArtwork.jsx';
import { Scale } from 'lucide-react';

export default function GoddessRevealScreen() {
    const { specialState, config, advancePhase, roundMemePlayerId } = useGameStore();

    const goddessPlayer = config.players.find(p => p.id === specialState.goddessPlayerId);

    const getNextPhase = () => {
        if (roundMemePlayerId) return PHASES.MIME_REVEAL;
        if (specialState.falafelVendorAlive) return PHASES.FALAFEL_TOKEN;
        return PHASES.DESCRIPTION;
    };

    if (!goddessPlayer) {
        return (
            <motion.div className="fixed inset-0 flex items-center justify-center" style={{ background: 'var(--bg-base)' }}>
                <motion.button
                    className="px-8 py-4 rounded-lg font-heading text-lg cursor-pointer"
                    style={{ background: 'var(--bg-elevated)', border: '2px solid var(--border-strong)', color: 'var(--text-primary)' }}
                    onClick={() => advancePhase(getNextPhase())}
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
            style={{ background: '#0A0800' }}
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
                <RoleArtwork roleId="goddess" />
            </motion.div>

            {/* Content layer */}
            <div
                className="relative z-10 flex-1 flex flex-col items-center justify-end pb-8 px-6 w-full"
                style={{
                    background: 'linear-gradient(0deg, #0A0800 30%, transparent 100%)',
                }}
            >
                <motion.div
                    className="flex items-center gap-2 mb-4"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.3 }}
                >
                    <Scale className="w-5 h-5" style={{ color: '#F1C40F' }} />
                    <span className="font-heading text-sm uppercase tracking-widest" style={{ color: '#F1C40F' }}>
                        Public Announcement
                    </span>
                    <Scale className="w-5 h-5" style={{ color: '#F1C40F' }} />
                </motion.div>

                <motion.h1
                    className="font-display text-center uppercase"
                    style={{
                        fontSize: 'clamp(2.5rem, 8vw, 5rem)',
                        color: '#F1C40F',
                        lineHeight: 1,
                        textShadow: '0 0 48px rgba(241, 196, 15, 0.25)',
                    }}
                    initial={{ letterSpacing: '0.3em', opacity: 0 }}
                    animate={{ letterSpacing: '0em', opacity: 1 }}
                    transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
                >
                    Goddess of Justice
                </motion.h1>

                <motion.p
                    className="font-heading text-3xl mt-6 text-center"
                    style={{ color: 'var(--text-primary)' }}
                    initial={{ y: 20, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.4 }}
                >
                    {goddessPlayer.name}
                </motion.p>

                <motion.p
                    className="font-body text-sm mt-3 text-center max-w-xs"
                    style={{ color: 'var(--text-secondary)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.6 }}
                >
                    Tied votes? She decides who gets eliminated — even after death.
                </motion.p>

                <motion.button
                    className="mt-8 w-full max-w-sm py-4 rounded-lg font-heading text-lg cursor-pointer transition-all duration-200 hover:brightness-110"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '2px solid var(--border-strong)',
                        color: 'var(--text-primary)',
                        boxShadow: 'var(--shadow-brutal-md)',
                    }}
                    onClick={() => advancePhase(getNextPhase())}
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
