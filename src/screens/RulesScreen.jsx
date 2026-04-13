import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ROLES } from '../data/roles.js';
import { ChevronRight, X, Lightbulb, Users, Eye, Vote, Skull, Trophy } from 'lucide-react';

const ROLE_DETAILS = {
    civilian: {
        desc: 'The backbone of the game. You receive the real word and must describe it carefully — give enough info to prove you know it, but not so much that the Undercover catches on.',
        power: null,
        tip: 'Watch for vague or off-topic clues. That could be the Undercover struggling.',
    },
    undercover: {
        desc: 'You receive a similar but different word. Your job is to blend in, mimic the Civilians, and avoid getting caught. Survive until only 2 players remain to win.',
        power: null,
        tip: 'Listen carefully to others before you speak. Mirror their energy and vagueness level.',
    },
    whitehat: {
        desc: 'You start with NO word at all. You must listen to everyone\'s clues and figure out the Civilian word. If you get eliminated, you get one final chance to guess the word — guess correctly and you win alone.',
        power: 'Final Guess — When eliminated, type the Civilian word. Correct = instant solo win.',
        tip: 'Stay under the radar. If people suspect you have no word, you\'re done.',
    },
    joyfool: {
        desc: 'If the Joy Fool is the very first player eliminated, they gain 4 bonus points — turning an early exit into a surprising advantage. Chaos has its rewards.',
        power: 'First Blood Bonus — +4 points if you are the first player eliminated.',
        tip: 'Play boldly. Getting eliminated first can actually benefit you.',
    },
    boomerang: {
        desc: 'The first time the Boomerang receives a majority vote, all votes against them bounce back and count against the players who cast them instead. The Boomerang survives. The player now with the most votes against them is eliminated. This power can only be used once.',
        power: 'Vote Redirect — All votes against you bounce back to the voters who cast them.',
        tip: 'You\'re a risky target. Make sure everyone knows it.',
    },
    goddess: {
        desc: 'Justice must be served. Whenever there is a tie in votes, the Goddess of Justice decides which player will be eliminated. Even after being eliminated, she still holds the power to break ties.',
        power: 'Persistent Tiebreaker — In any tied vote, you decide who goes. Even after death.',
        tip: 'Being known is a double-edged sword. The Undercover may try to eliminate you early.',
    },
    ghost: {
        desc: 'Even after being eliminated, the Ghost continues to vote. They cast real votes alongside surviving players every round, but can no longer speak during discussions. Eliminated but never truly gone.',
        power: 'Open Voting — After elimination, vote openly alongside living players every round.',
        tip: 'Use your continued influence wisely. You can swing votes while being unkillable.',
    },
    lovers: {
        desc: 'Love knows no reason, boundaries, or distance. Two players secretly become Lovers. If one is eliminated, the other is automatically eliminated with them. Their connection is only revealed in that moment. Requires 5 or more players.',
        power: 'Auto-Eliminate — If one Lover dies, the other dies immediately. No choice.',
        tip: 'Protect each other, but not too obviously. Drawing attention is dangerous.',
    },
    mrmeme: {
        desc: 'Each round, a random player must describe their word using only gestures — no speaking allowed. The selected player is announced at the start of each round. Only use this role when all players can see each other.',
        power: 'Round Modifier — A random player is chosen each round to gesture instead of speak.',
        tip: 'Being the Mime player is challenging. Use gestures creatively.',
    },
    falafelvendor: {
        desc: 'Each round the Falafel Vendor secretly gives a falafel to one player. The falafel randomly either protects them from elimination this round or adds a hidden vote against them. Even the Vendor does not know which it will be.',
        power: 'Falafel Token — Give a token each round. Randomly protects or sabotages the target.',
        tip: 'Your token is a gamble. Use it strategically even though you can\'t control the outcome.',
    },
    revenger: {
        desc: 'When the Revenger is eliminated, they immediately take another player down with them — no vote required. They simply choose someone. The Revenger can belong to any team, making them dangerous no matter which side they are on. Requires 5 or more players.',
        power: 'Revenge — When eliminated, immediately choose one other player to take down with you.',
        tip: 'If you suspect the Undercover, your elimination could actually help the Civilians.',
    },
    duelists: {
        desc: 'Two players are secretly Duelists. They do not know who the other is. The first Duelist eliminated loses 2 points. The other gains 2 points. A little competition within the chaos. Requires 5 or more players.',
        power: 'Points Duel — First eliminated Duelist: -2 pts. Other Duelist: +2 pts.',
        tip: 'You don\'t know who your rival is. Just play to survive.',
    },
};

const HOW_TO_PLAY_STEPS = [
    { icon: Users, title: 'Add Players', text: 'Add 4–12 players and choose which special roles to include.' },
    { icon: Eye, title: 'See Your Word', text: 'Each player privately views their role and secret word. The Undercover gets a similar but different word.' },
    { icon: 'speak', title: 'Give Clues', text: 'Players take turns giving one-word or short clues about their word. Don\'t be too obvious — or too vague.' },
    { icon: Vote, title: 'Vote', text: 'After all clues, everyone votes on who they think is the Undercover. The player with the most votes is eliminated.' },
    { icon: Skull, title: 'Elimination', text: 'The eliminated player\'s role is revealed. Some roles trigger special powers upon elimination.' },
    { icon: Trophy, title: 'Win', text: 'Civilians win by eliminating all Undercovers. Undercover wins by surviving to the final 2. Special roles may have unique win conditions.' },
];

const ROLE_ORDER = [
    'civilian', 'undercover', 'whitehat', 'joyfool', 'ghost',
    'boomerang', 'goddess', 'revenger', 'falafelvendor', 'mrmeme',
    'lovers', 'duelists',
];

function RoleCard({ roleId }) {
    const [expanded, setExpanded] = useState(false);
    const role = ROLES[roleId];
    const detail = ROLE_DETAILS[roleId];
    if (!role || !detail) return null;

    const teamLabel = role.team === 'civilian' ? 'CIVILIAN TEAM'
        : role.team === 'undercover' ? 'UNDERCOVER TEAM'
        : role.team === 'solo' ? 'SOLO'
        : 'SPLIT TEAMS';

    const teamColor = role.team === 'civilian' ? '#4A90D9'
        : role.team === 'undercover' ? '#E74C3C'
        : role.team === 'solo' ? '#F39C12'
        : '#9B59B6';

    return (
        <motion.div
            className="rounded-lg overflow-hidden mb-3"
            style={{
                background: 'var(--bg-elevated)',
                border: `2px solid ${expanded ? role.color : 'var(--border-subtle)'}`,
                transition: 'border-color 0.2s',
            }}
        >
            <button
                onClick={() => setExpanded(!expanded)}
                className="w-full flex items-center justify-between p-4 cursor-pointer"
                style={{ background: 'transparent' }}
            >
                <div className="flex items-center gap-3">
                    <div
                        className="w-10 h-10 rounded-lg flex items-center justify-center font-display text-lg"
                        style={{ background: `${role.color}20`, color: role.color }}
                    >
                        {role.name[0]}
                    </div>
                    <div className="text-left">
                        <p className="font-heading text-base" style={{ color: 'var(--text-primary)' }}>
                            {role.name}
                        </p>
                        <p className="font-mono text-xs" style={{ color: teamColor }}>
                            {teamLabel}
                        </p>
                    </div>
                </div>
                <motion.div
                    animate={{ rotate: expanded ? 90 : 0 }}
                    transition={{ duration: 0.2 }}
                >
                    <ChevronRight className="w-5 h-5 flex-shrink-0" style={{ color: 'var(--text-secondary)' }} />
                </motion.div>
            </button>

            <AnimatePresence>
                {expanded && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        className="overflow-hidden"
                    >
                        <div className="px-4 pb-4 pt-0">
                            <div className="h-px mb-3" style={{ background: 'var(--border-subtle)' }} />

                            <p className="font-body text-sm mb-3" style={{ color: 'var(--text-secondary)' }}>
                                {detail.desc}
                            </p>

                            {detail.power && (
                                <div className="p-3 rounded-md mb-3" style={{ background: `${role.color}10`, border: `1px solid ${role.color}30` }}>
                                    <p className="font-heading text-xs mb-1" style={{ color: role.color }}>
                                        POWER
                                    </p>
                                    <p className="font-body text-sm" style={{ color: 'var(--text-primary)' }}>
                                        {detail.power}
                                    </p>
                                </div>
                            )}

                            <div className="flex items-start gap-2 p-3 rounded-md" style={{ background: 'var(--bg-surface)' }}>
                                <Lightbulb className="w-4 h-4 mt-0.5 flex-shrink-0" style={{ color: 'var(--warning)' }} />
                                <p className="font-body text-xs" style={{ color: 'var(--text-secondary)' }}>
                                    {detail.tip}
                                </p>
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}

export default function RulesScreen({ isModal = false, onClose }) {
    const [tab, setTab] = useState('howto');

    const content = (
        <div className="flex flex-col h-full min-h-0">
            <div className="flex items-center justify-between p-4 pb-2">
                <h1 className="font-display text-2xl" style={{ color: 'var(--text-primary)' }}>
                    {isModal ? 'RULES' : 'RULES & ROLES'}
                </h1>
                {onClose && (
                    <button
                        onClick={onClose}
                        className="p-2 rounded-lg cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                    >
                        <X className="w-5 h-5" />
                    </button>
                )}
            </div>

            <div className="mx-4 mb-4 rounded-lg" style={{ background: 'var(--bg-surface)' }}>
                <div className="flex gap-1 p-1 relative">
                    <button
                        onClick={() => setTab('howto')}
                        className="flex-1 py-2.5 rounded-md font-heading text-sm cursor-pointer transition-all"
                        style={{
                            background: tab === 'howto' ? 'var(--bg-elevated)' : 'transparent',
                            color: tab === 'howto' ? 'var(--text-primary)' : 'var(--text-disabled)',
                            border: tab === 'howto' ? '1px solid var(--border-strong)' : '1px solid transparent',
                        }}
                    >
                        HOW TO PLAY
                    </button>
                    <button
                        onClick={() => setTab('roles')}
                        className="flex-1 py-2.5 rounded-md font-heading text-sm cursor-pointer transition-all"
                        style={{
                            background: tab === 'roles' ? 'var(--bg-elevated)' : 'transparent',
                            color: tab === 'roles' ? 'var(--text-primary)' : 'var(--text-disabled)',
                            border: tab === 'roles' ? '1px solid var(--border-strong)' : '1px solid transparent',
                        }}
                    >
                        ALL ROLES
                    </button>
                </div>
                <motion.div
                    style={{
                        width: '50%',
                        height: '3px',
                        background: 'var(--danger)',
                        borderRadius: '0 0 4px 4px',
                    }}
                    animate={{ x: tab === 'howto' ? 0 : '100%' }}
                    transition={{ type: 'spring', stiffness: 300, damping: 25 }}
                />
            </div>

            <div className="flex-1 overflow-y-auto px-4 pb-6 min-h-0">
                <AnimatePresence mode="wait">
                    {tab === 'howto' ? (
                        <motion.div
                            key="howto"
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: 10 }}
                            transition={{ duration: 0.15 }}
                        >
                            {HOW_TO_PLAY_STEPS.map((step, i) => {
                                const Icon = step.icon === 'speak' ? null : step.icon;
                                return (
                                    <div key={i} className="flex gap-4 mb-5">
                                        <div className="flex flex-col items-center">
                                            <div
                                                className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0"
                                                style={{
                                                    background: 'var(--bg-elevated)',
                                                    border: '2px solid var(--border-strong)',
                                                }}
                                            >
                                                {Icon ? (
                                                    <Icon className="w-5 h-5" style={{ color: 'var(--text-primary)' }} />
                                                ) : (
                                                    <span className="font-display text-base" style={{ color: 'var(--text-primary)' }}>
                                                        💬
                                                    </span>
                                                )}
                                            </div>
                                            {i < HOW_TO_PLAY_STEPS.length - 1 && (
                                                <div className="w-px flex-1 mt-1" style={{ background: 'var(--border-subtle)' }} />
                                            )}
                                        </div>
                                        <div className="pb-2">
                                            <p className="font-heading text-base mb-1" style={{ color: 'var(--text-primary)' }}>
                                                {step.title}
                                            </p>
                                            <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                                                {step.text}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}

                            <div className="p-4 rounded-lg mt-2" style={{ background: 'rgba(243,156,18,0.08)', border: '1px solid rgba(243,156,18,0.2)' }}>
                                <div className="flex items-center gap-2 mb-2">
                                    <Lightbulb className="w-4 h-4" style={{ color: 'var(--warning)' }} />
                                    <p className="font-heading text-sm" style={{ color: 'var(--warning)' }}>TIPS</p>
                                </div>
                                <ul className="font-body text-sm space-y-1.5" style={{ color: 'var(--text-secondary)' }}>
                                    <li>Be vague enough to not reveal your word, but specific enough to prove you have one.</li>
                                    <li>Watch reactions when others give clues — hesitation and confusion are tells.</li>
                                    <li>The Undercover&apos;s word is always similar. Look for subtle differences in descriptions.</li>
                                    <li>Special roles add twists — enable them for experienced groups.</li>
                                </ul>
                            </div>

                            <div className="mt-4 space-y-3">
                                <p className="font-heading text-sm" style={{ color: 'var(--text-primary)' }}>SCORING</p>
                                {[
                                    { label: 'Base Points', items: [
                                        'Civilians win: +2 pts (surviving members)',
                                        'Undercover wins: +10 pts (surviving members)',
                                        'White Hat solo win: +6 pts',
                                    ]},
                                    { label: 'Bonuses', items: [
                                        'Joy Fool: +4 pts if eliminated first',
                                        'Duelists: first eliminated -2 pts, other +2 pts',
                                        'Falafel Golden Seed: +2 pts',
                                        'Falafel Burnt Bill: -2 pts',
                                    ]},
                                ].map(section => (
                                    <div key={section.label} className="px-4 py-3 rounded-lg"
                                        style={{ background: 'var(--bg-elevated)', border: '1px solid var(--border-subtle)' }}>
                                        <p className="font-heading text-sm mb-2" style={{ color: 'var(--text-primary)' }}>
                                            {section.label}
                                        </p>
                                        {section.items.map((item, i) => (
                                            <p key={i} className="font-body text-sm ml-2 mb-1" style={{ color: 'var(--text-secondary)' }}>
                                                {item}
                                            </p>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    ) : (
                        <motion.div
                            key="roles"
                            initial={{ opacity: 0, x: 10 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -10 }}
                            transition={{ duration: 0.15 }}
                        >
                            <p className="font-body text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                                Tap a role to learn more about it.
                            </p>
                            {ROLE_ORDER.map(id => (
                                <RoleCard key={id} roleId={id} />
                            ))}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {!isModal && onClose && (
                <div className="p-4 pt-2">
                    <button
                        onClick={onClose}
                        className="w-full py-3 rounded-lg font-heading text-base cursor-pointer"
                        style={{
                            background: 'var(--bg-elevated)',
                            border: '2px solid var(--border-strong)',
                            color: 'var(--text-primary)',
                        }}
                    >
                        BACK
                    </button>
                </div>
            )}
        </div>
    );

    if (isModal) {
        return (
            <div className="fixed inset-0 z-50 flex items-end justify-center">
                <motion.div
                    className="absolute inset-0"
                    style={{ background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(4px)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.2 }}
                    onClick={() => onClose?.()}
                />
                <motion.div
                    className="relative w-full max-w-lg rounded-t-2xl overflow-hidden flex flex-col"
                    style={{
                        background: 'var(--bg-base)',
                        border: '1px solid var(--border-subtle)',
                        borderBottom: 'none',
                        height: '85vh',
                    }}
                    initial={{ y: '100%' }}
                    animate={{ y: 0 }}
                    exit={{ y: '100%' }}
                    transition={{ type: 'spring', damping: 25, stiffness: 300, delay: 0.1 }}
                >
                    {content}
                </motion.div>
            </div>
        );
    }

    return (
        <motion.div
            className="fixed inset-0"
            style={{ background: 'var(--bg-base)' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
        >
            {content}
        </motion.div>
    );
}
