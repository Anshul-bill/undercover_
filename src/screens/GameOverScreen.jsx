import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { getRoleById } from '../data/roles.js';
import { isCivilianTeam, isUndercoverTeam } from '../engine/winCondition.js';
import WinnerCard from '../components/WinnerCard.jsx';
import { Trophy, RotateCcw, Home, ChevronDown, ChevronUp, LogOut } from 'lucide-react';
import { playSound } from '../engine/soundManager.js';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { leaveRoom, updateRoomStatus, cleanupRoom } from '../firebase/roomManager.js';
import { parseId } from '../engine/utils.js';
import { setServerSyncInProgress } from '../firebase/gameSync.js';

// Simple CSS confetti particles
function Confetti({ color }) {
    const [particles] = useState(() => Array.from({ length: 30 }, (_, i) => ({
        id: i,
        x: Math.random() * 100,
        delay: Math.random() * 2,
        duration: 2 + Math.random() * 3,
        size: 4 + Math.random() * 8,
        rotation: Math.random() * 360,
    })));

    return (
        <div className="fixed inset-0 pointer-events-none overflow-hidden z-50">
            {particles.map(p => (
                <motion.div
                    key={p.id}
                    className="absolute"
                    style={{
                        left: `${p.x}%`,
                        top: -20,
                        width: p.size,
                        height: p.size,
                        borderRadius: Math.random() > 0.5 ? '50%' : '2px',
                        background: Math.random() > 0.5 ? color : 'var(--text-primary)',
                        opacity: 0.8,
                    }}
                    animate={{
                        y: [0, window.innerHeight + 100],
                        rotate: [0, p.rotation + 720],
                        opacity: [1, 0],
                    }}
                    transition={{
                        duration: p.duration,
                        delay: p.delay,
                        ease: 'linear',
                        repeat: Infinity,
                    }}
                />
            ))}
        </div>
    );
}

const WINNER_CONFIGS = {
    civilians: { text: 'CIVILIANS WIN', color: '#4A90D9', bg: 'rgba(74,144,217,0.1)' },
    civilians_ghost: { text: 'GHOST SAVES THE DAY', color: '#BDC3C7', bg: 'rgba(189,195,199,0.1)' },
    undercover: { text: 'THE UNDERCOVER WINS', color: '#E74C3C', bg: 'rgba(231,76,60,0.1)' },
    whitehat: { text: 'MR. WHITE HAT WINS ALONE', color: '#F39C12', bg: 'rgba(243,156,18,0.1)' },
};

export default function GameOverScreen() {
    const {
        winner, winnerPlayerIds, config, assignments, eliminated,
        stats, resetGame, advancePhase, wordPair, votes,
        specialState, playerPoints, pointsLog, basePointsAwarded,
        awardPoints, awardPointsToMany,
    } = useGameStore();
    // Multiplayer state
    const { roomCode, isHost, myUid } = useMultiplayerStore();
    const isOnline = roomCode !== null;
    const isRemote = isOnline && !isHost;

    const [showRoles, setShowRoles] = useState(false);
    const [showStats, setShowStats] = useState(false);
    const [showBreakdown, setShowBreakdown] = useState(false);
    const hasAwardedBaseRef = useRef(false);

    // Play victory sounds on mount
    useEffect(() => {
        playSound('victory');
        const confettiTimer = setTimeout(() => playSound('confetti'), 300);
        return () => clearTimeout(confettiTimer);
    }, []);

    const winConfig = WINNER_CONFIGS[winner] || WINNER_CONFIGS.civilians;

    const eliminatedIds = new Set(eliminated.map(e => e.playerId));

    // Stats computation
    const mostAccused = stats.mostAccused || (() => {
        const tally = {};
        votes.forEach(v => { tally[v.targetId] = (tally[v.targetId] || 0) + 1; });
        let maxId = null, maxCount = 0;
        Object.entries(tally).forEach(([id, count]) => {
            if (count > maxCount) { maxCount = count; maxId = parseId(id); }
        });
        return maxId;
    })();

    const firstEliminatedPlayer = eliminated[0]
        ? config.players.find(p => p.id === eliminated[0].playerId)
        : null;
    const mostAccusedPlayer = config.players.find(p => p.id === mostAccused);

    useEffect(() => {
        const t = setTimeout(() => setShowStats(true), 2000);
        return () => clearTimeout(t);
    }, []);

    // Award base team points once
    useEffect(() => {
        if (hasAwardedBaseRef.current || basePointsAwarded || !winner) return;
        hasAwardedBaseRef.current = true;

        // Set flag FIRST to prevent double-execution on re-render
        useGameStore.setState({ basePointsAwarded: true });

        const eliminatedIds_set = new Set(eliminated.map(e => e.playerId));

        if (winner === 'civilians' || winner === 'civilians_ghost') {
            const survivingCivilian = assignments
                .filter(a => isCivilianTeam(a.role) && !eliminatedIds_set.has(a.playerId))
                .map(a => a.playerId);
            if (survivingCivilian.length > 0) {
                awardPointsToMany(survivingCivilian, 2, 'Civilians Win');
            }
        } else if (winner === 'undercover') {
            const survivingUC = assignments
                .filter(a => isUndercoverTeam(a.role) && !eliminatedIds_set.has(a.playerId))
                .map(a => a.playerId);
            if (survivingUC.length > 0) {
                awardPointsToMany(survivingUC, 10, 'Undercover Wins');
            }
        } else if (winner === 'whitehat') {
            const whId = assignments.find(a => a.role === 'whitehat')?.playerId;
            if (whId) {
                awardPoints(whId, 6, 'White Hat Solo Win');
            }
        }
    }, [winner, basePointsAwarded, assignments, eliminated, awardPoints, awardPointsToMany]);

    const handlePlayAgain = async () => {
        if (isOnline && roomCode) {
            // Return to lobby for online mode
            // Prevent host from syncing the reset state to Firebase (joinee handles via meta)
            setServerSyncInProgress(true);
            await updateRoomStatus(roomCode, 'lobby');
            resetGame();
            setTimeout(() => {
                advancePhase(PHASES.LOBBY);
                setServerSyncInProgress(false);
            }, 0);
        } else {
            resetGame();
            setTimeout(() => advancePhase(PHASES.SETUP), 0);
        }
    };

    const handleHome = async () => {
        if (isOnline && roomCode && myUid) {
            if (isHost) {
                await cleanupRoom(roomCode);
            } else {
                await leaveRoom(roomCode, myUid, false);
            }
            useMultiplayerStore.getState().reset();
        }
        resetGame();
    };

    const handleLeaveRoom = async () => {
        if (roomCode && myUid) {
            await leaveRoom(roomCode, myUid, false);
            useMultiplayerStore.getState().reset();
        }
        resetGame();
    };

    // ===== BUILD WINNER CARDS =====
    const winnerCards = [];
    const specialCards = [];
    let extraWinnerCount = 0;

    const getPlayerName = (id) => config.players.find(p => p.id === id)?.name || 'Unknown';
    const getAssignment = (id) => assignments.find(a => a.playerId === id);

    if (winner === 'civilians' || winner === 'civilians_ghost') {
        if (winner === 'civilians_ghost') {
            // Only show the ghost card (no player name)
            winnerCards.push({
                roleId: 'ghost',
                playerName: '',
                word: wordPair?.civilian,
                label: 'GHOST',
                labelColor: '#BDC3C7',
                glowColor: '#BDC3C7',
            });
        } else {
            // Single generic civilian card
            winnerCards.push({
                roleId: 'civilian',
                playerName: '',
                word: wordPair?.civilian,
            });
        }
    } else if (winner === 'undercover') {
        const ucAssignments = assignments.filter(a => a.role === 'undercover' || a.role === 'duelists_b');
        ucAssignments.forEach(a => {
            winnerCards.push({
                roleId: a.role,
                playerName: getPlayerName(a.playerId),
                word: a.word,
            });
        });
    } else if (winner === 'whitehat') {
        const whId = assignments.find(a => a.role === 'whitehat')?.playerId;
        winnerCards.push({
            roleId: 'whitehat',
            playerName: getPlayerName(whId),
            word: null,
            size: 'large',
        });
    }

    // Joy Fool bonus section
    const joyFoolAssignment = assignments.find(a => a.role === 'joyfool');
    const joyFoolBonusEarned = joyFoolAssignment &&
        stats.firstEliminated === joyFoolAssignment.playerId;
    if (joyFoolBonusEarned) {
        specialCards.push({
            roleId: 'joyfool',
            playerName: getPlayerName(joyFoolAssignment.playerId),
            word: joyFoolAssignment.word,
            pointsDelta: 4,
            label: 'FIRST BLOOD',
            labelColor: '#9B59B6',
            sectionTitle: 'BONUS',
        });
    }

    // Duelists section
    const duelistA = assignments.find(a => a.role === 'duelists_a');
    const duelistB = assignments.find(a => a.role === 'duelists_b');
    if (duelistA && duelistB) {
        const ptsA = playerPoints?.[duelistA.playerId] || 0;
        const ptsB = playerPoints?.[duelistB.playerId] || 0;
        specialCards.push({
            roleId: 'duelists_a',
            playerName: getPlayerName(duelistA.playerId),
            word: duelistA.word,
            pointsDelta: ptsA !== 0 ? ptsA : null,
            sectionTitle: 'THE DUEL',
        });
        specialCards.push({
            roleId: 'duelists_b',
            playerName: getPlayerName(duelistB.playerId),
            word: duelistB.word,
            pointsDelta: ptsB !== 0 ? ptsB : null,
        });
    }

    // Falafel Vendor reveal
    const falafelAssignment = assignments.find(a => a.role === 'falafelvendor');
    if (falafelAssignment) {
        specialCards.push({
            roleId: 'falafelvendor',
            playerName: getPlayerName(falafelAssignment.playerId),
            word: falafelAssignment.word,
            sectionTitle: 'THE FALAFEL VENDOR WAS AMONG YOU',
            label: 'REVEALED',
            labelColor: '#D4A574',
        });
    }

    // Group special cards by section
    const specialSections = [];
    let currentSection = null;
    for (const card of specialCards) {
        if (card.sectionTitle) {
            currentSection = { title: card.sectionTitle, cards: [card] };
            specialSections.push(currentSection);
        } else if (currentSection) {
            currentSection.cards.push(card);
        } else {
            currentSection = { title: '', cards: [card] };
            specialSections.push(currentSection);
        }
    }

    return (
        <motion.div
            className="fixed inset-0 flex flex-col items-center overflow-y-auto"
            style={{
                background: `radial-gradient(circle at 50% 30%, ${winConfig.bg} 0%, var(--bg-base) 70%)`,
            }}
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            transition={{ type: 'spring', stiffness: 200, damping: 25 }}
        >
            <Confetti color={winConfig.color} />

            <div className="w-full max-w-lg px-6 py-8 text-center">
                {/* Winner text */}
                <motion.div
                    initial={{ scale: 1.3, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 300 }}
                >
                    <Trophy className="w-12 h-12 mx-auto mb-4" style={{ color: winConfig.color }} />
                    <h1
                        className="font-display leading-none mb-2"
                        style={{
                            fontSize: 'clamp(2rem, 8vw, 4.5rem)',
                            color: winConfig.color,
                            textShadow: `0 0 60px ${winConfig.color}30`,
                        }}
                    >
                        {winConfig.text}
                    </h1>
                    {winConfig.subtitle && (
                        <p className="font-heading text-xl" style={{ color: winConfig.color }}>
                            {winConfig.subtitle}
                        </p>
                    )}
                </motion.div>

                {/* Word reveal for WhiteHat */}
                {winner === 'whitehat' && wordPair?.civilian && (
                    <motion.p
                        className="font-body text-lg mt-4"
                        style={{ color: 'var(--text-secondary)' }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 1 }}
                    >
                        The word was: <strong style={{ color: 'var(--text-primary)' }}>{wordPair.civilian}</strong>
                    </motion.p>
                )}

                {/* Winner cards row */}
                {winnerCards.length > 0 && (
                    <div className="mt-8">
                        <div className="flex flex-wrap justify-center gap-4">
                            {winnerCards.map((card, i) => (
                                <WinnerCard
                                    key={`winner-${i}`}
                                    roleId={card.roleId}
                                    playerName={card.playerName}
                                    word={card.word}
                                    label={card.label}
                                    labelColor={card.labelColor}
                                    size={card.size}
                                    greyscale={card.greyscale}
                                    glowColor={card.glowColor}
                                    pointsDelta={card.pointsDelta}
                                    index={i}
                                />
                            ))}
                        </div>
                        {extraWinnerCount > 0 && (
                            <p className="font-heading text-sm mt-2" style={{ color: 'var(--text-secondary)' }}>
                                +{extraWinnerCount} more
                            </p>
                        )}
                    </div>
                )}

                {/* Special card sections */}
                {specialSections.map((section, si) => (
                    <motion.div
                        key={`section-${si}`}
                        className="mt-8"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 1 + si * 0.3 }}
                    >
                        {section.title && (
                            <p className="font-heading text-sm mb-3 uppercase tracking-wider"
                                style={{ color: 'var(--text-secondary)' }}>
                                {section.title}
                            </p>
                        )}
                        <div className="flex flex-wrap justify-center gap-4">
                            {section.cards.map((card, ci) => (
                                <WinnerCard
                                    key={`special-${si}-${ci}`}
                                    roleId={card.roleId}
                                    playerName={card.playerName}
                                    word={card.word}
                                    label={card.label}
                                    labelColor={card.labelColor}
                                    size={card.size}
                                    greyscale={card.greyscale}
                                    glowColor={card.glowColor}
                                    pointsDelta={card.pointsDelta}
                                    index={ci}
                                />
                            ))}
                        </div>
                    </motion.div>
                ))}

                {/* Stats */}
                <AnimatePresence>
                {showStats && (
                    <motion.div
                        className="grid grid-cols-3 gap-3 mt-8 mb-6"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        {[
                            { label: 'ROUNDS', value: stats.totalRounds || eliminated.length || 1 },
                            { label: 'FIRST OUT', value: firstEliminatedPlayer?.name || '—' },
                            { label: 'MOST ACCUSED', value: mostAccusedPlayer?.name || '—' },
                        ].map((stat, i) => (
                            <motion.div
                                key={stat.label}
                                className="p-3 rounded-lg"
                                style={{
                                    background: 'var(--bg-surface)',
                                    border: '1px solid var(--border-subtle)',
                                }}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: 2 + i * 0.2 }}
                            >
                                <p className="font-mono text-xs mb-1" style={{ color: 'var(--text-disabled)' }}>
                                    {stat.label}
                                </p>
                                <p className="font-heading text-base" style={{ color: 'var(--text-primary)' }}>
                                    {stat.value}
                                </p>
                            </motion.div>
                        ))}
                    </motion.div>
                )}
                </AnimatePresence>

                {/* ===== LEADERBOARD ===== */}
                <motion.div
                    className="mt-8 mb-4"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 2.5 }}
                >
                    <h3 className="font-heading text-sm uppercase tracking-wider mb-3"
                        style={{ color: 'var(--text-secondary)' }}>
                        LEADERBOARD
                    </h3>
                    <div className="space-y-1.5">
                        {[...assignments]
                            .sort((a, b) => (playerPoints?.[b.playerId] || 0) - (playerPoints?.[a.playerId] || 0))
                            .map((a, rank) => {
                                const player = config.players.find(p => p.id === a.playerId);
                                const role = getRoleById(a.role);
                                const pts = playerPoints?.[a.playerId] || 0;
                                const isFirst = rank === 0 && pts > 0;
                                return (
                                    <motion.div
                                        key={a.playerId}
                                        className="flex items-center gap-3 px-3 py-2 rounded-md"
                                        style={{
                                            background: isFirst ? `${winConfig.color}10` : 'var(--bg-surface)',
                                            border: isFirst ? `1px solid ${winConfig.color}40` : '1px solid var(--border-subtle)',
                                        }}
                                        initial={{ opacity: 0, x: -20 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        transition={{ delay: 2.5 + rank * 0.08 }}
                                    >
                                        <span className="font-mono text-xs w-6 text-right"
                                            style={{ color: isFirst ? winConfig.color : 'var(--text-disabled)' }}>
                                            {isFirst ? <motion.span initial={{ scale: 0 }} animate={{ scale: [0, 1.2, 1] }} transition={{ delay: 2.6, duration: 0.3, ease: 'easeOut' }} style={{ display: 'inline-block' }}>{'\u{1F3C6}'}</motion.span> : `#${rank + 1}`}
                                        </span>
                                        <span className="font-body text-sm flex-1 text-left"
                                            style={{
                                                color: eliminatedIds.has(a.playerId) ? 'var(--text-disabled)' : 'var(--text-primary)',
                                                textDecoration: eliminatedIds.has(a.playerId) ? 'line-through' : 'none',
                                                textDecorationStyle: eliminatedIds.has(a.playerId) ? 'dashed' : undefined,
                                            }}>
                                            {player?.name}
                                        </span>
                                        <span
                                            className="w-2 h-2 rounded-full flex-shrink-0"
                                            style={{ background: role?.color || 'var(--text-disabled)' }}
                                        />
                                        <span className="font-mono text-sm font-bold w-12 text-right"
                                            style={{
                                                color: pts > 0 ? '#27AE60' : pts < 0 ? '#E74C3C' : 'var(--text-disabled)',
                                            }}>
                                            {pts > 0 ? `+${pts}` : pts}
                                        </span>
                                    </motion.div>
                                );
                            })}
                    </div>

                    {/* SEE BREAKDOWN collapsible */}
                    {pointsLog && pointsLog.length > 0 && (
                        <div className="mt-3">
                            <button
                                onClick={() => setShowBreakdown(!showBreakdown)}
                                className="flex items-center gap-2 mx-auto px-3 py-1.5 rounded-lg cursor-pointer font-heading text-xs transition-all"
                                style={{
                                    background: 'var(--bg-surface)',
                                    border: '1px solid var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                }}
                            >
                                {showBreakdown ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                SEE BREAKDOWN
                            </button>

                            <AnimatePresence>
                            {showBreakdown && (
                                <motion.div
                                    className="mt-2 space-y-3 overflow-hidden"
                                    initial={{ height: 0, opacity: 0 }}
                                    animate={{ height: 'auto', opacity: 1 }}
                                    exit={{ height: 0, opacity: 0 }}
                                    transition={{ duration: 0.3, ease: 'easeInOut' }}
                                >
                                    {(() => {
                                        // Group pointsLog by player
                                        const grouped = {};
                                        for (const entry of pointsLog) {
                                            if (!grouped[entry.playerId]) grouped[entry.playerId] = [];
                                            grouped[entry.playerId].push(entry);
                                        }
                                        return Object.entries(grouped).map(([pid, entries]) => {
                                            const player = config.players.find(p => p.id === Number(pid));
                                            return (
                                                <div key={pid} className="px-3 py-2 rounded-md"
                                                    style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-subtle)' }}>
                                                    <p className="font-heading text-sm mb-1"
                                                        style={{ color: 'var(--text-primary)' }}>
                                                        {player?.name}
                                                    </p>
                                                    {entries.map((e, i) => (
                                                        <div key={i} className="flex items-center gap-2 ml-2">
                                                            <span className="font-mono text-xs font-bold w-8 text-right"
                                                                style={{ color: e.delta > 0 ? '#27AE60' : '#E74C3C' }}>
                                                                {e.delta > 0 ? `+${e.delta}` : e.delta}
                                                            </span>
                                                            <span className="font-body text-xs"
                                                                style={{ color: 'var(--text-secondary)' }}>
                                                                {e.reason}
                                                            </span>
                                                        </div>
                                                    ))}
                                                </div>
                                            );
                                        });
                                    })()}
                                </motion.div>
                            )}
                            </AnimatePresence>
                        </div>
                    )}
                </motion.div>

                {/* Words & Roles popup trigger */}
                <motion.div layout className="mt-4 mb-6">
                    <button
                        onClick={() => setShowRoles(true)}
                        className="flex items-center gap-2 mx-auto px-4 py-2 rounded-lg cursor-pointer font-heading text-sm transition-all"
                        style={{
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border-strong)',
                            color: 'var(--text-primary)',
                        }}
                    >
                        <ChevronDown className="w-4 h-4" />
                        WORDS & ROLES
                    </button>
                </motion.div>

                {/* Words & Roles popup modal */}
                <AnimatePresence>
                {showRoles && (
                    <motion.div
                        className="fixed inset-0 z-50 flex items-center justify-center p-4"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                    >
                        {/* Backdrop */}
                        <motion.div
                            className="absolute inset-0"
                            style={{
                                background: 'rgba(10, 10, 15, 0.85)',
                                backdropFilter: 'blur(12px)',
                                WebkitBackdropFilter: 'blur(12px)',
                            }}
                            onClick={() => setShowRoles(false)}
                        />

                        {/* Modal card */}
                        <motion.div
                            className="relative w-full max-w-sm max-h-[70vh] flex flex-col rounded-xl overflow-hidden"
                            style={{
                                background: 'rgba(30, 30, 35, 0.95)',
                                border: '1px solid rgba(255,255,255,0.08)',
                                boxShadow: '0 24px 48px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.05)',
                            }}
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.95, opacity: 0 }}
                            transition={{ type: 'spring', stiffness: 400, damping: 30 }}
                        >
                            {/* Header */}
                            <div className="flex items-center justify-between px-4 py-3"
                                style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
                                <h3 className="font-heading text-sm uppercase tracking-wider"
                                    style={{ color: 'var(--text-primary)' }}>
                                    WORDS & ROLES
                                </h3>
                                <button
                                    onClick={() => setShowRoles(false)}
                                    className="cursor-pointer"
                                    style={{
                                        width: 14, height: 14, borderRadius: '50%',
                                        background: 'var(--danger)', border: 'none',
                                        boxShadow: '0 0 6px rgba(231,76,60,0.4)',
                                    }}
                                />
                            </div>

                            {/* Scrollable player list */}
                            <div className="flex-1 overflow-y-auto px-3 py-3 space-y-2">
                                {assignments.map(a => {
                                    const player = config.players.find(p => p.id === a.playerId);
                                    const role = getRoleById(a.role);
                                    const isEliminated = eliminatedIds.has(a.playerId);
                                    return (
                                        <div
                                            key={a.playerId}
                                            className="flex items-center gap-3 px-3 py-2.5 rounded-md"
                                            style={{
                                                background: 'var(--bg-surface)',
                                                borderLeft: `3px solid ${role?.color || 'var(--border-strong)'}`,
                                                opacity: isEliminated ? 0.6 : 1,
                                            }}
                                        >
                                            <div className="flex-1 min-w-0">
                                                <span className="font-body text-sm"
                                                    style={{
                                                        color: isEliminated ? 'var(--text-disabled)' : 'var(--text-primary)',
                                                        textDecoration: isEliminated ? 'line-through' : 'none',
                                                        textDecorationStyle: isEliminated ? 'dashed' : undefined,
                                                    }}>
                                                    {player?.name}
                                                </span>
                                                <span className="font-heading text-xs ml-2"
                                                    style={{ color: role?.color }}>
                                                    {role?.name}
                                                </span>
                                            </div>
                                            {a.word && (
                                                <span className="font-mono text-xs px-2 py-0.5 rounded flex-shrink-0"
                                                    style={{ background: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                                                    {a.word}
                                                </span>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </motion.div>
                    </motion.div>
                )}
                </AnimatePresence>

                {/* Buttons */}
                <motion.div
                    layout
                    className="flex flex-col gap-3 w-full max-w-xs mx-auto"
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 3.5 }}
                >
                    {/* Remote players can't start a new game — only host */}
                    {!isRemote && (
                        <motion.button
                            className="w-full py-4 rounded-lg font-heading text-lg cursor-pointer flex items-center justify-center gap-2"
                            style={{
                                background: 'var(--danger)',
                                color: 'white',
                                boxShadow: '5px 5px 0px rgba(231,76,60,0.3)',
                            }}
                            onClick={handlePlayAgain}
                            whileTap={{ scale: 0.97 }}
                        >
                            <RotateCcw className="w-5 h-5" />
                            {isOnline ? 'BACK TO LOBBY' : 'PLAY AGAIN'}
                        </motion.button>
                    )}
                    {isRemote ? (
                        <motion.button
                            className="w-full py-3 rounded-lg font-heading text-base cursor-pointer flex items-center justify-center gap-2"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '2px solid var(--danger)',
                                color: 'var(--danger)',
                            }}
                            onClick={handleLeaveRoom}
                            whileTap={{ scale: 0.97 }}
                        >
                            <LogOut className="w-5 h-5" />
                            LEAVE ROOM
                        </motion.button>
                    ) : (
                        <motion.button
                            className="w-full py-3 rounded-lg font-heading text-base cursor-pointer flex items-center justify-center gap-2"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '2px solid var(--border-strong)',
                                color: 'var(--text-primary)',
                            }}
                            onClick={handleHome}
                            whileTap={{ scale: 0.97 }}
                        >
                            <Home className="w-5 h-5" />
                            HOME
                        </motion.button>
                    )}
                </motion.div>
            </div>
        </motion.div>
    );
}
