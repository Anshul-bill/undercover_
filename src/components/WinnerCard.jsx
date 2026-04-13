import React from 'react';
import { motion } from 'framer-motion';
import { getRoleById } from '../data/roles.js';
import RoleArtwork from './RoleArtwork.jsx';

const BG_COLORS = {
    undercover: '#0D0D0D',
    whitehat: '#000000',
    boomerang: '#0A0F0E',
    goddess: '#0A0800',
    ghost: '#050508',
    duelists_a: '#0A0000',
    duelists_b: '#000005',
    revenger: '#1A0F08',
    civilian: '#0D0B08',
    joyfool: '#0A0510',
    lovers: '#0E1208',
    mrmeme: '#140D0A',
    falafelvendor: '#2A1F0F',
};

export default function WinnerCard({
    roleId,
    playerName,
    word,
    label,
    labelColor,
    size = 'normal',
    greyscale = false,
    glowColor = null,
    pointsDelta = null,
    index = 0,
}) {
    const role = getRoleById(roleId);
    const bgColor = BG_COLORS[roleId] || '#0D0E14';
    const color = role?.color || 'var(--text-primary)';
    const isLarge = size === 'large';

    return (
        <motion.div
            className="relative rounded-2xl overflow-hidden flex-shrink-0"
            style={{
                width: isLarge ? 176 : 160,
                height: isLarge ? 264 : 240,
                background: bgColor,
                border: `2px solid ${greyscale ? 'var(--border-subtle)' : color}`,
                filter: greyscale ? 'grayscale(0.85) brightness(0.7)' : 'none',
                boxShadow: glowColor
                    ? `0 0 20px ${glowColor}40, 0 0 40px ${glowColor}20`
                    : `4px 4px 0px ${color}20`,
            }}
            initial={{ opacity: 0, y: 40 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
                type: 'spring',
                stiffness: 300,
                damping: 25,
                delay: index * 0.12,
            }}
        >
            {/* Glow pulse animation */}
            {glowColor && (
                <motion.div
                    className="absolute inset-0 pointer-events-none z-30 rounded-2xl"
                    style={{
                        boxShadow: `inset 0 0 30px ${glowColor}30`,
                    }}
                    animate={{
                        boxShadow: [
                            `inset 0 0 20px ${glowColor}20`,
                            `inset 0 0 40px ${glowColor}40`,
                            `inset 0 0 20px ${glowColor}20`,
                        ],
                    }}
                    transition={{ duration: 2, repeat: Infinity }}
                />
            )}

            {/* Label badge (top-right) */}
            {label && (
                <div
                    className="absolute top-2 right-2 z-20 px-2 py-0.5 rounded-full font-heading text-[10px] uppercase"
                    style={{
                        background: labelColor || color,
                        color: '#fff',
                    }}
                >
                    {label}
                </div>
            )}

            {/* Points delta badge (top-left) */}
            {pointsDelta != null && (
                <div
                    className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded-full font-heading text-[10px]"
                    style={{
                        background: pointsDelta > 0 ? 'rgba(39,174,96,0.9)' : 'rgba(231,76,60,0.9)',
                        color: '#fff',
                    }}
                >
                    {pointsDelta > 0 ? `+${pointsDelta}` : pointsDelta} PTS
                </div>
            )}

            {/* Artwork */}
            <div className="absolute inset-0 z-0 opacity-70">
                <RoleArtwork roleId={roleId} />
            </div>

            {/* Bottom gradient overlay */}
            <div
                className="absolute inset-0 z-10"
                style={{
                    background: 'linear-gradient(to top, rgba(0,0,0,0.9) 40%, transparent 100%)',
                }}
            />

            {/* Text content */}
            <div className="absolute inset-0 z-20 flex flex-col justify-end p-3">
                <p className="font-display text-base uppercase leading-tight" style={{ color }}>
                    {role?.name || roleId}
                </p>
                {playerName && (
                    <p className="font-heading text-sm mt-1" style={{ color: '#fff' }}>
                        {playerName}
                    </p>
                )}
                {word && (
                    <p className="font-body text-xs mt-0.5" style={{ color: 'rgba(255,255,255,0.6)' }}>
                        {word}
                    </p>
                )}
            </div>
        </motion.div>
    );
}
