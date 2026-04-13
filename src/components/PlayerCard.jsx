import React from 'react';
import { motion } from 'framer-motion';
import { Ghost, X } from 'lucide-react';

/**
 * Multi-state player card component.
 * @param {{player: {id, name}, status: string, isActive: boolean, roleColor: string, onClick: Function}} props
 */
export default function PlayerCard({ player, status = 'active', isActive = false, roleColor, onClick }) {
    const getStyles = () => {
        const base = {
            background: 'var(--bg-surface)',
            border: '2px solid var(--border-strong)',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-brutal-sm)',
            color: 'var(--text-primary)',
            opacity: 1,
            filter: 'none',
        };

        switch (status) {
            case 'eliminated':
                return {
                    ...base,
                    opacity: 0.35,
                    filter: 'grayscale(100%)',
                    textDecoration: 'line-through',
                };
            case 'ghost':
                return {
                    ...base,
                    opacity: 0.6,
                };
            case 'suspected':
                return {
                    ...base,
                    borderColor: 'var(--warning)',
                    animation: 'pulse 2s infinite',
                };
            case 'voting-for':
                return {
                    ...base,
                    borderColor: 'var(--danger)',
                    transform: 'scale(1.02)',
                };
            default:
                return base;
        }
    };

    const styles = getStyles();

    if (isActive) {
        styles.borderColor = roleColor || 'var(--role-civilian)';
        styles.boxShadow = `6px 6px 0px ${roleColor || 'var(--role-civilian)'}`;
        styles.transform = 'scale(1.05)';
    }

    return (
        <motion.button
            className="flex items-center gap-2 px-4 py-3 cursor-pointer transition-all duration-150 hover:translate-x-[-2px] hover:translate-y-[-2px] select-none"
            style={styles}
            onClick={onClick}
            whileTap={{ scale: 0.97 }}
            layout
        >
            {status === 'ghost' && <Ghost className="w-4 h-4" style={{ color: 'var(--role-ghost)' }} />}
            {status === 'eliminated' && <X className="w-4 h-4" style={{ color: 'var(--danger)' }} />}
            <span className="font-heading text-base whitespace-nowrap" style={{
                textDecoration: status === 'eliminated' ? 'line-through' : 'none',
            }}>
                {player.name}
            </span>
        </motion.button>
    );
}
