import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { RotateCcw, X } from 'lucide-react';

export default function RestartModal({ open, onClose }) {
    const { resetGame } = useGameStore();

    const handleRestart = () => {
        onClose();
        resetGame();
    };

    return (
        <AnimatePresence>
            {open && (
                <motion.div
                    className="fixed inset-0 z-[100] flex items-center justify-center px-6"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                >
                    {/* Backdrop */}
                    <motion.div
                        className="absolute inset-0"
                        style={{ background: 'rgba(0,0,0,0.7)' }}
                        onClick={onClose}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.15 }}
                    />

                    {/* Modal */}
                    <motion.div
                        className="relative w-full max-w-sm rounded-xl p-6 text-center"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--border-strong)',
                            boxShadow: '8px 8px 0px rgba(0,0,0,0.3)',
                        }}
                        initial={{ scale: 0.85, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ scale: 0.85, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 400, damping: 25 }}
                    >
                        <RotateCcw className="w-10 h-10 mx-auto mb-3" style={{ color: 'var(--warning)' }} />
                        <h3 className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                            Restart game?
                        </h3>
                        <p className="font-body text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
                            All progress will be lost.
                        </p>

                        <div className="flex gap-3">
                            <button
                                onClick={onClose}
                                className="flex-1 py-3 rounded-lg font-heading text-sm cursor-pointer transition-all"
                                style={{
                                    background: 'var(--bg-surface)',
                                    border: '2px solid var(--border-strong)',
                                    color: 'var(--text-primary)',
                                }}
                            >
                                CANCEL
                            </button>
                            <button
                                onClick={handleRestart}
                                className="flex-1 py-3 rounded-lg font-heading text-sm cursor-pointer transition-all"
                                style={{
                                    background: 'var(--danger)',
                                    color: 'white',
                                    boxShadow: '3px 3px 0px rgba(231,76,60,0.3)',
                                }}
                            >
                                RESTART
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
