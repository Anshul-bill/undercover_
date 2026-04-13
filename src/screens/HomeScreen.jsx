import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { Crosshair, PlayCircle, BookOpen, Wifi } from 'lucide-react';
import { playSound } from '../engine/soundManager.js';
import RulesScreen from './RulesScreen.jsx';

const TAGLINE = 'Trust no one. Suspect everyone.';

export default function HomeScreen() {
    const { advancePhase, sessionId, phase } = useGameStore();
    const [typedText, setTypedText] = useState('');
    const [showButtons, setShowButtons] = useState(false);
    const [showRules, setShowRules] = useState(false);
    const [typingDone, setTypingDone] = useState(false);

    const hasSavedSession = sessionId && phase !== PHASES.IDLE && phase !== PHASES.GAME_OVER;

    // Typewriter effect for tagline
    useEffect(() => {
        let i = 0;
        const interval = setInterval(() => {
            if (i < TAGLINE.length) {
                setTypedText(TAGLINE.slice(0, i + 1));
                i++;
            } else {
                clearInterval(interval);
                setTypingDone(true);
                setTimeout(() => setShowButtons(true), 200);
            }
        }, 40);
        return () => clearInterval(interval);
    }, []);

    return (
        <motion.div
            className="fixed inset-0 flex flex-col items-center justify-center px-6"
            style={{
                background: 'var(--bg-base)',
                backgroundImage: `
          radial-gradient(circle at 50% 30%, rgba(231,76,60,0.03) 0%, transparent 50%),
          radial-gradient(circle at 80% 70%, rgba(243,156,18,0.02) 0%, transparent 40%)
        `,
            }}
            initial={{ opacity: 1 }}
            animate={{ opacity: 1 }}
        >
            {/* Fade from black overlay */}
            <motion.div
                className="fixed inset-0 z-50 pointer-events-none"
                style={{ background: '#000' }}
                initial={{ opacity: 1 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
            />

            {/* Logo */}
            <motion.div
                className="text-center mb-4"
                initial={{ y: -30, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 200, delay: 0.1 }}
            >
                <Crosshair className="w-12 h-12 mx-auto mb-4" style={{ color: 'var(--danger)' }} />
                <h1
                    className="font-display leading-none tracking-wider"
                    style={{
                        fontSize: 'clamp(3.5rem, 12vw, 6rem)',
                        color: 'var(--text-primary)',
                        textShadow: '0 0 60px rgba(231, 76, 60, 0.15)',
                    }}
                >
                    UNDERCOVER
                </h1>
            </motion.div>

            {/* Tagline — invisible placeholder reserves full width to prevent layout shift */}
            <motion.div
                className="relative mb-12 h-7"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.6 }}
            >
                <p className="font-body text-lg invisible whitespace-nowrap" aria-hidden="true"
                    style={{ color: 'var(--text-secondary)' }}>{TAGLINE}</p>
                <p className="font-body text-lg absolute inset-0 whitespace-nowrap"
                    style={{ color: 'var(--text-secondary)' }}>
                    {typedText}
                    {!typingDone && <span className="animate-pulse">|</span>}
                </p>
            </motion.div>

            {/* CTAs */}
                <motion.div
                    className="flex flex-col gap-4 w-full max-w-xs"
                    initial={false}
                    animate={{ opacity: showButtons ? 1 : 0 }}
                    transition={{ duration: 0.3 }}
                    style={{ pointerEvents: showButtons ? 'auto' : 'none', minHeight: '280px' }}
                >
                    <motion.button
                        className="w-full py-4 rounded-lg font-heading text-xl cursor-pointer flex items-center justify-center gap-3 transition-all duration-200 hover:translate-x-[-2px] hover:translate-y-[-2px]"
                        style={{
                            background: 'var(--danger)',
                            color: 'white',
                            boxShadow: '6px 6px 0px rgba(231,76,60,0.3)',
                        }}
                        onClick={() => { playSound('tap'); advancePhase(PHASES.SETUP); }}
                        whileTap={{ scale: 0.97 }}
                        initial={{ opacity: 0, y: 10 }}
                        animate={showButtons ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                    >
                        <PlayCircle className="w-6 h-6" />
                        NEW GAME
                    </motion.button>

                    {hasSavedSession && (
                        <motion.button
                            className="w-full py-4 rounded-lg font-heading text-xl cursor-pointer transition-all duration-200 hover:translate-x-[-2px] hover:translate-y-[-2px]"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '2px solid var(--border-strong)',
                                color: 'var(--text-primary)',
                                boxShadow: 'var(--shadow-brutal-md)',
                            }}
                            onClick={() => { playSound('tap'); advancePhase(phase); }}
                            whileTap={{ scale: 0.97 }}
                            initial={{ opacity: 0, y: 10 }}
                            animate={showButtons ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                            transition={{ delay: 0.2 }}
                        >
                            CONTINUE
                        </motion.button>
                    )}

                    <motion.button
                        className="w-full py-4 rounded-lg font-heading text-lg cursor-pointer flex items-center justify-center gap-3 transition-all duration-200 hover:translate-x-[-2px] hover:translate-y-[-2px]"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--accent)',
                            color: 'var(--accent)',
                            boxShadow: '6px 6px 0px rgba(52,152,219,0.2)',
                        }}
                        onClick={() => { playSound('tap'); advancePhase(PHASES.LOBBY); }}
                        whileTap={{ scale: 0.97 }}
                        initial={{ opacity: 0, y: 10 }}
                        animate={showButtons ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                        transition={{ delay: 0.3 }}
                    >
                        <Wifi className="w-5 h-5" />
                        PLAY ONLINE
                    </motion.button>

                    <motion.button
                        className="w-full py-3 rounded-lg font-heading text-base cursor-pointer flex items-center justify-center gap-2"
                        style={{
                            background: 'transparent',
                            border: '1px solid var(--border-strong)',
                            color: 'var(--text-secondary)',
                        }}
                        onClick={() => setShowRules(true)}
                        whileTap={{ scale: 0.97 }}
                        initial={{ opacity: 0, y: 10 }}
                        animate={showButtons ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                        transition={{ delay: 0.5 }}
                    >
                        <BookOpen className="w-4 h-4" />
                        HOW TO PLAY
                    </motion.button>
                </motion.div>

            {/* Footer */}
            <motion.p
                className="absolute bottom-4 font-mono text-xs"
                style={{ color: 'var(--text-disabled)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 1.5 }}
            >
                v1.0
            </motion.p>

            <AnimatePresence>
                {showRules && (
                    <RulesScreen isModal onClose={() => setShowRules(false)} />
                )}
            </AnimatePresence>
        </motion.div>
    );
}
