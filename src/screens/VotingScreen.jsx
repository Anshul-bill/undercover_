import React, { useState, useCallback, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useGameStore, PHASES } from '../store/gameStore.js';
import { tallyVotes } from '../engine/voteCounter.js';
import { ShieldCheck, Vote, Eye, RotateCcw, HelpCircle, Ghost, Wifi } from 'lucide-react';
import RestartModal from '../components/RestartModal.jsx';
import RulesScreen from './RulesScreen.jsx';
import { playSound } from '../engine/soundManager.js';
import { useMultiplayerStore } from '../store/multiplayerStore.js';
import { sendAction } from '../firebase/roomManager.js';
import { parseId } from '../engine/utils.js';
import { callTallyAndProceed } from '../firebase/cloudFunctions.js';
import { setServerSyncInProgress } from '../firebase/gameSync.js';


export default function VotingScreen() {
    const {
        config, speakingOrder, eliminated, votes, currentRound,
        castVote, advancePhase, specialState,
        phase, assignments, setPendingElimination, tieBreakVote,
        setTieBreakVote, falafelTarget, falafelEffect, markBoomerangPowerUsed,
        votingReveal,
    } = useGameStore();

    // Multiplayer state
    const { roomCode, isHost, myUid } = useMultiplayerStore();
    const isOnline = roomCode !== null;
    const isRemote = isOnline && !isHost;

    // ===== ALL HOOKS MUST BE CALLED UNCONDITIONALLY (React Rules of Hooks) =====

    const [remoteVoteSubmitted, setRemoteVoteSubmitted] = useState(false);
    const [voterIndex, setVoterIndex] = useState(0);
    const [votingPhase, setVotingPhase] = useState('collection'); // collection | reveal
    const [justVoted, setJustVoted] = useState(false);
    const [revealStarted, setRevealStarted] = useState(false);
    const [revealStep, setRevealStep] = useState(0); // 0=face-up names, 0.5=face-down collapse, 1=flipping, 2=shown
    const [foodPoisonShown, setFoodPoisonShown] = useState(false);
    const [showNoElimination, setShowNoElimination] = useState(false);
    const [showRestartModal, setShowRestartModal] = useState(false);
    const [showRules, setShowRules] = useState(false);
    const [showProtected, setShowProtected] = useState(false);
    const [showBoomerang, setShowBoomerang] = useState(false);
    const [waitingForRemote, setWaitingForRemote] = useState(false);

    const eliminatedIds = new Set(eliminated.map(e => e.playerId));
    const activePlayers = config.players.filter(p => !eliminatedIds.has(p.id));

    // Ghost players vote inline alongside living players
    const ghostPlayers = (specialState.ghostPlayers ?? [])
        .map(gId => config.players.find(p => parseId(p.id) === parseId(gId)))
        .filter(Boolean);

    // Build the full voter list: active players + ghost players
    // FOOD_POISON: skip the poisoned player from voting
    const allVoters = useMemo(() => {
        const voters = [...activePlayers];
        for (const ghost of ghostPlayers) {
            // Avoid duplicates (ghost should already be eliminated, but guard)
            if (!voters.find(v => parseId(v.id) === parseId(ghost.id))) {
                voters.push(ghost);
            }
        }
        if (falafelEffect === 'FOOD_POISON' && falafelTarget) {
            const ghostIdsParsed = new Set((specialState.ghostPlayers || []).map(id => parseId(id)));
            return voters.filter(v => parseId(v.id) !== parseId(falafelTarget) || ghostIdsParsed.has(parseId(v.id)));
        }
        return voters;
    }, [activePlayers, ghostPlayers, falafelEffect, falafelTarget]);

    // Candidates exclude ghost players (can't be voted out again)
    const ghostPlayerIds = new Set((specialState.ghostPlayers ?? []).map(id => parseId(id)));
    const candidates = activePlayers; // only living players can be voted for

    // For host in online mode: filter allVoters to only local players for sequential voting
    // Remote players vote simultaneously on their own devices
    const localVoters = useMemo(() => {
        if (!isOnline || !isHost) return allVoters;
        return allVoters.filter(v => typeof v.id !== 'string'); // local players have integer IDs
    }, [allVoters, isOnline, isHost]);

    // Remote voters: players with string UIDs (Firebase UIDs)
    const remoteVoters = useMemo(() => {
        if (!isOnline || !isHost) return [];
        return allVoters.filter(v => typeof v.id === 'string');
    }, [allVoters, isOnline, isHost]);

    // Bug 22 fix: safe voter index bounds check
    // In online mode, host only iterates through local voters
    const voterList = isOnline && isHost ? localVoters : allVoters;
    const safeVoterIndex = Math.min(voterIndex, voterList.length - 1);
    const currentVoterId = voterList[safeVoterIndex]?.id;
    const currentVoter = config.players.find(p => p.id === currentVoterId);
    const isCurrentVoterGhost = ghostPlayerIds.has(parseId(currentVoterId));

    // Bug 14 fix: tally wrapped in useMemo
    const tallyResult = useMemo(
        () => tallyVotes(votes, currentRound, {
            falafelTarget,
            falafelEffect,
            boomerangPlayerId: specialState.boomerangPlayerId,
            boomerangPowerUsed: specialState.boomerangPowerUsed,
        }),
        [votes, currentRound, falafelTarget, falafelEffect, specialState.boomerangPlayerId, specialState.boomerangPowerUsed]
    );

    // Goddess breaks ties — she always has this power (alive or dead)
    const goddessActive = !!specialState.goddessPlayerId;

    // FOOD_POISON interstitial — compute before useEffect that depends on it
    const poisonedPlayer = falafelEffect === 'FOOD_POISON' && falafelTarget
        ? config.players.find(p => p.id === falafelTarget)
        : null;

    // Bug 22 fix: if all voters voted but UI is stuck, transition to reveal
    useEffect(() => {
        if (!currentVoter && votingPhase === 'collection') {
            setVotingPhase('reveal');
            if (isHost && isOnline) useGameStore.setState({ votingReveal: true });
        }
    }, [currentVoter, votingPhase, isHost, isOnline]);

    // Auto-advance food poison message after 2 seconds
    useEffect(() => {
        if (poisonedPlayer && !foodPoisonShown && voterIndex === 0 && votingPhase === 'collection') {
            const timer = setTimeout(() => setFoodPoisonShown(true), 2000);
            return () => clearTimeout(timer);
        }
    }, [poisonedPlayer, foodPoisonShown, voterIndex, votingPhase]);

    // Remote: watch votingReveal to auto-trigger reveal animation and handle revote reset
    useEffect(() => {
        if (!isRemote) return;
        if (votingReveal && votingPhase === 'collection') {
            setVotingPhase('reveal');
            setRevealStarted(true);
            setRevealStep(0.5);
            setTimeout(() => {
                setRevealStep(1);
                setTimeout(() => setRevealStep(2), 400);
            }, 200);
        }
        if (!votingReveal && remoteVoteSubmitted) {
            setRemoteVoteSubmitted(false);
            setVotingPhase('collection');
            setRevealStarted(false);
            setRevealStep(0);
        }
    }, [votingReveal, isRemote]); // eslint-disable-line react-hooks/exhaustive-deps

    // Watch for remote votes arriving while host is waiting
    useEffect(() => {
        if (!waitingForRemote || !isHost) return;
        const roundVotes = votes.filter(v => v.round === currentRound);
        const allRemoteVoted = remoteVoters.every(rv =>
            roundVotes.some(v => String(v.voterId) === String(rv.id))
        );
        if (allRemoteVoted) {
            setWaitingForRemote(false);
            // Small delay to let votes sync to Firebase before triggering reveal
            setTimeout(() => {
                setVotingPhase('reveal');
                useGameStore.setState({ votingReveal: true });
            }, 300);
        }
    }, [votes, waitingForRemote, remoteVoters, isHost, currentRound]);

    // Handle vote cast (local player on host device)
    const handleVote = useCallback((targetId) => {
        playSound('vote');
        const isGhost = ghostPlayerIds.has(parseId(currentVoterId));
        castVote(currentVoterId, targetId, isGhost);
        setJustVoted(true);

        const capturedVoterIndex = voterIndex;
        const capturedVoterCount = voterList.length;

        setTimeout(() => {
            setJustVoted(false);
            const nextIndex = capturedVoterIndex + 1;

            if (nextIndex >= capturedVoterCount) {
                // All local voters done — check if remote voters have also voted
                if (isOnline && remoteVoters.length > 0) {
                    const state = useGameStore.getState();
                    const roundVotes = state.votes.filter(v => v.round === state.currentRound);
                    const allRemoteVoted = remoteVoters.every(rv =>
                        roundVotes.some(v => String(v.voterId) === String(rv.id))
                    );
                    if (allRemoteVoted) {
                        setVotingPhase('reveal');
                        useGameStore.setState({ votingReveal: true });
                    } else {
                        setWaitingForRemote(true);
                    }
                } else {
                    setVotingPhase('reveal');
                    if (isOnline) useGameStore.setState({ votingReveal: true });
                }
            } else {
                setVoterIndex(nextIndex);
            }
        }, 500);
    }, [currentVoterId, voterIndex, voterList.length, castVote, ghostPlayerIds, isOnline, remoteVoters]);

    // Handle reveal animation: 0 → 0.5 (scaleX collapse) → 1 (staggered flip) → 2 (shown)
    const handleReveal = useCallback(() => {
        setRevealStarted(true);
        setRevealStep(0.5);
        setTimeout(() => {
            setRevealStep(1);
            setTimeout(() => setRevealStep(2), 400);
        }, 200);
    }, []);

    // Bug 19 fix: context-aware proceed button label
    const proceedButtonLabel = useMemo(() => {
        if (!tallyResult) return 'PROCEED';
        if (tallyResult.result === 'PROTECTED') return 'NEXT ROUND \u2192';
        if (tallyResult.result === 'TIE') {
            if (goddessActive) return 'GODDESS DECIDES \u2192';
            if (tieBreakVote) return 'NO ELIMINATION \u2014 NEXT ROUND';
            return 'REVOTE \u2192';
        }
        return 'PROCEED TO ELIMINATION \u2192';
    }, [tallyResult, goddessActive, tieBreakVote]);

    // Bug 7 fix: Handle proceeding after reveal with proper tie handling
    const [proceedLocked, setProceedLocked] = useState(false);
    const handleProceed = useCallback(async () => {
        if (!tallyResult || proceedLocked) return;
        setProceedLocked(true);

        // Show boomerang announcement first if triggered (one-time power)
        if (tallyResult.boomerangTriggered && !showBoomerang) {
            setShowBoomerang(true);
            return;
        }

        // Online mode: use server for authoritative tally + phase decision
        if (isOnline && isHost) {
            try {
                setServerSyncInProgress(true);
                const serverResult = await callTallyAndProceed({ roomCode, tieBreakVote });
                // Server wrote to Firebase — remote players get it via subscription.
                // Host must also apply the result locally since host doesn't subscribe to own gameState:
                if (serverResult.result === 'PROTECTED') {
                    setShowProtected(true);
                    setTimeout(() => useGameStore.setState({ votingReveal: false, phase: PHASES.DESCRIPTION }), 2500);
                } else if (serverResult.result === 'TIE') {
                    if (goddessActive) {
                        useGameStore.setState({ votingReveal: false, phase: PHASES.TIE_RESOLUTION });
                    } else if (!tieBreakVote) {
                        useGameStore.setState({ votingReveal: false, tieBreakVote: true });
                        setShowNoElimination(true);
                        setTimeout(() => {
                            setShowNoElimination(false);
                            setVoterIndex(0);
                            setVotingPhase('collection');
                            setJustVoted(false);
                            setRevealStarted(false);
                            setRevealStep(0);
                            setWaitingForRemote(false);
                        }, 2000);
                    } else {
                        setShowNoElimination(true);
                        setTimeout(() => useGameStore.setState({ votingReveal: false, tieBreakVote: false, phase: PHASES.WIN_CHECK }), 2000);
                    }
                } else {
                    // MAJORITY
                    useGameStore.setState({
                        votingReveal: false,
                        pendingEliminationId: serverResult.eliminated,
                        pendingEliminationRole: serverResult.elimRole || null,
                        phase: PHASES.ELIMINATION,
                    });
                }
                setServerSyncInProgress(false);
                return;
            } catch (err) {
                setServerSyncInProgress(false);
                console.error('Server tallyAndProceed failed, falling back to local:', err);
                // Fall through to local logic below
            }
        }

        // Offline mode (or fallback): local logic
        if (tallyResult.result === 'PROTECTED') {
            setShowProtected(true);
            if (isOnline) {
                setTimeout(() => useGameStore.setState({ votingReveal: false, phase: PHASES.DESCRIPTION }), 2500);
            } else {
                setTimeout(() => advancePhase(PHASES.DESCRIPTION), 2500);
            }
            return;
        }

        if (tallyResult.result === 'TIE') {
            if (goddessActive) {
                if (isOnline) {
                    useGameStore.setState({ votingReveal: false, phase: PHASES.TIE_RESOLUTION });
                } else {
                    advancePhase(PHASES.TIE_RESOLUTION);
                }
            } else if (!tieBreakVote) {
                if (isOnline) useGameStore.setState({ votingReveal: false });
                setTieBreakVote(true);
                setShowNoElimination(true);
                setTimeout(() => {
                    setShowNoElimination(false);
                    setVoterIndex(0);
                    setVotingPhase('collection');
                    setJustVoted(false);
                    setRevealStarted(false);
                    setRevealStep(0);
                    setWaitingForRemote(false);
                }, 2000);
            } else {
                setTieBreakVote(false);
                setShowNoElimination(true);
                if (isOnline) {
                    setTimeout(() => useGameStore.setState({ votingReveal: false, phase: PHASES.WIN_CHECK }), 2000);
                } else {
                    setTimeout(() => advancePhase(PHASES.WIN_CHECK), 2000);
                }
            }
        } else {
            if (isOnline) {
                const elimRole = useGameStore.getState().assignments.find(a => a.playerId === tallyResult.eliminated)?.role || null;
                useGameStore.setState({
                    votingReveal: false,
                    pendingEliminationId: tallyResult.eliminated,
                    pendingEliminationRole: elimRole,
                    phase: PHASES.ELIMINATION,
                });
            } else {
                setPendingElimination(tallyResult.eliminated);
                advancePhase(PHASES.ELIMINATION);
            }
        }
    }, [tallyResult, advancePhase, goddessActive, tieBreakVote, setTieBreakVote, setPendingElimination, showBoomerang, markBoomerangPowerUsed, isOnline, isHost, roomCode]);

    // Remote player: handle voting on their own device
    const handleRemoteVote = useCallback((targetId) => {
        if (!roomCode || !myUid) return;
        playSound('vote');
        const isGhost = ghostPlayerIds.has(parseId(myUid));
        sendAction(roomCode, myUid, { type: 'VOTE', targetId, isGhost });
        setRemoteVoteSubmitted(true);
    }, [roomCode, myUid, ghostPlayerIds]);

    // ===== PHASE GUARD — after all hooks =====
    if (phase !== PHASES.VOTING && phase !== PHASES.VOTE_REVEAL) {
        return null;
    }

    // ===== REMOTE PLAYER: VOTING UI =====
    if (isRemote && votingPhase === 'collection') {
        // Eliminated remote players spectate (unless they're a ghost voter)
        // When votingReveal is true, skip this block so they fall through to the reveal animation
        const amIEliminated = eliminated.some(e => e.playerId === myUid);
        const amIGhost = ghostPlayerIds.has(parseId(myUid));
        if (amIEliminated && !amIGhost) {
            if (!votingReveal) {
                return (
                    <motion.div
                        className="fixed inset-0 flex flex-col items-center justify-center px-6"
                        style={{ background: 'var(--bg-base)' }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                    >
                        <Eye className="w-12 h-12 mb-4" style={{ color: 'var(--text-secondary)' }} />
                        <h2 className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                            You are eliminated
                        </h2>
                        <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                            Watching the vote...
                        </p>
                    </motion.div>
                );
            }
            // votingReveal is true — fall through to reveal UI below
        } else {
            // Non-eliminated remote player collection UI
            if (remoteVoteSubmitted) {
                return (
                    <motion.div
                        className="fixed inset-0 flex flex-col items-center justify-center px-6"
                        style={{ background: 'var(--bg-base)' }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                    >
                        <ShieldCheck className="w-16 h-16 mb-4" style={{ color: 'var(--success)' }} />
                        <h2 className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                            Vote submitted!
                        </h2>
                        <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                            Waiting for other players to vote...
                        </p>
                    </motion.div>
                );
            }

            // Check if this remote player is poisoned
            const amIPoisoned = falafelEffect === 'FOOD_POISON' && parseId(falafelTarget) === parseId(myUid);
            if (amIPoisoned) {
            return (
                <motion.div
                    className="fixed inset-0 flex flex-col items-center justify-center px-6"
                    style={{ background: 'var(--bg-base)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    <h2 className="font-heading text-2xl mb-4" style={{ color: '#9B59B6' }}>
                        Food Poisoned!
                    </h2>
                    <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                        You cannot vote this round. Waiting for others...
                    </p>
                </motion.div>
            );
        }

        // Show vote UI for remote player
        const isGhostVoter = ghostPlayerIds.has(parseId(myUid));
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
            >
                {isGhostVoter ? (
                    <Ghost className="w-8 h-8 mb-3" style={{ color: '#BDC3C7' }} />
                ) : (
                    <Vote className="w-8 h-8 mb-3" style={{ color: 'var(--text-secondary)' }} />
                )}
                <h2 className="font-heading text-2xl mb-1 text-center" style={{ color: 'var(--text-primary)' }}>
                    {isGhostVoter ? 'Ghost Vote' : 'Your Vote'}
                </h2>
                <p className="font-body text-sm mb-6 text-center" style={{ color: 'var(--text-secondary)' }}>
                    Vote for who you suspect
                </p>
                <div className="grid grid-cols-2 gap-3 w-full max-w-md">
                    {candidates
                        .filter(p => p.id !== myUid)
                        .map((player, i) => (
                            <motion.button
                                key={player.id}
                                initial={{ opacity: 0, y: 15 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.04 }}
                                className="p-4 rounded-lg border-2 cursor-pointer font-heading text-base transition-all duration-200 hover:translate-x-[-2px] hover:translate-y-[-2px]"
                                style={{
                                    background: 'var(--bg-surface)',
                                    borderColor: 'var(--border-strong)',
                                    boxShadow: 'var(--shadow-brutal-sm)',
                                    color: 'var(--text-primary)',
                                }}
                                onClick={() => handleRemoteVote(player.id)}
                                whileTap={{ scale: 0.97 }}
                            >
                                {player.name}
                            </motion.button>
                        ))}
                </div>
            </motion.div>
            );
        }
    }

    // Remote players see the same reveal UI as host (handled below), just without control buttons

    // ===== FALAFEL SHIELD / PROTECTION MESSAGE =====
    if (showProtected) {
        const shieldedPlayer = config.players.find(p => p.id === falafelTarget);
        const isShield = falafelEffect === 'SHIELD';
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <motion.h2
                    className="font-display text-4xl mb-4"
                    style={{ color: isShield ? '#27AE60' : 'var(--accent)' }}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300 }}
                >
                    {isShield ? 'FALAFEL SHIELD' : 'FALAFEL PROTECTION'}
                </motion.h2>
                <p className="font-body text-lg text-center" style={{ color: 'var(--text-secondary)' }}>
                    {isShield
                        ? `${shieldedPlayer?.name ?? 'A player'} was shielded! No one else could be targeted \u2014 no elimination this round.`
                        : `${shieldedPlayer?.name ?? 'A player'} was protected and cannot be eliminated this round.`
                    }
                </p>
            </motion.div>
        );
    }

    // ===== BOOMERANG ANNOUNCEMENT =====
    if (showBoomerang) {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <motion.h2
                    className="font-display text-4xl mb-4"
                    style={{ color: 'var(--warning)' }}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300 }}
                >
                    BOOMERANG!
                </motion.h2>
                <p className="font-body text-lg mb-6" style={{ color: 'var(--text-secondary)' }}>
                    Votes were redirected by the Boomerang power!
                </p>
                {!isRemote && (
                    <motion.button
                        className="px-8 py-4 rounded-lg font-heading text-lg cursor-pointer"
                        style={{
                            background: 'var(--warning)',
                            color: 'white',
                            boxShadow: '5px 5px 0px rgba(243,156,18,0.3)',
                        }}
                        onClick={() => {
                            markBoomerangPowerUsed();
                            setPendingElimination(tallyResult.eliminated);
                            advancePhase(PHASES.ELIMINATION);
                        }}
                        whileTap={{ scale: 0.97 }}
                    >
                        CONTINUE
                    </motion.button>
                )}
            </motion.div>
        );
    }

    // ===== NO ELIMINATION MESSAGE =====
    if (showNoElimination) {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <motion.h2
                    className="font-display text-4xl mb-4"
                    style={{ color: 'var(--warning)' }}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    transition={{ type: 'spring', stiffness: 300 }}
                >
                    {tieBreakVote ? 'TIE \u2014 REVOTE NEXT ROUND' : 'SECOND TIE'}
                </motion.h2>
                <p className="font-body text-lg" style={{ color: 'var(--text-secondary)' }}>
                    {tieBreakVote ? 'No one eliminated. Revote coming...' : 'No one eliminated this round.'}
                </p>
            </motion.div>
        );
    }

    // ===== WAITING FOR REMOTE VOTES =====
    if (waitingForRemote && isHost) {
        const roundVotes = votes.filter(v => v.round === currentRound);
        const votedRemoteIds = new Set(
            roundVotes.filter(v => typeof v.voterId === 'string').map(v => String(v.voterId))
        );
        const pendingRemote = remoteVoters.filter(rv => !votedRemoteIds.has(String(rv.id)));

        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <Wifi className="w-8 h-8 mb-4" style={{ color: 'var(--accent)' }} />
                <h2 className="font-heading text-xl mb-2" style={{ color: 'var(--text-primary)' }}>
                    Waiting for remote votes...
                </h2>
                <p className="font-body text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {pendingRemote.map(p => p.name).join(', ')} {pendingRemote.length === 1 ? "hasn't" : "haven't"} voted yet
                </p>
            </motion.div>
        );
    }

    // ===== REVEAL PHASE =====
    if (votingPhase === 'reveal' || (isRemote && votingReveal)) {
        // Guard against incomplete vote data (race condition: votingReveal syncs before votes)
        if (!tallyResult || !tallyResult.tally || Object.keys(tallyResult.tally).length === 0) {
            return (
                <motion.div
                    className="fixed inset-0 flex flex-col items-center justify-center px-6"
                    style={{ background: 'var(--bg-base)' }}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                >
                    <h2 className="font-heading text-xl" style={{ color: 'var(--text-primary)' }}>
                        Tallying votes...
                    </h2>
                </motion.div>
            );
        }

        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center px-4 pt-4 pb-4 overflow-y-auto"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
            >
                <h2 className="font-heading text-2xl mb-4 mt-2" style={{ color: 'var(--text-primary)' }}>
                    VOTE REVEAL
                </h2>

                {/* Vote cards grid */}
                <div
                    className="grid grid-cols-2 sm:grid-cols-3 gap-3 w-full max-w-lg mb-4"
                    style={{ perspective: 800 }}
                >
                    {(() => {
                        const maxVotes = Math.max(...activePlayers.map(p => tallyResult.tally[p.id] || 0));
                        const winnerIds = activePlayers
                            .filter(p => (tallyResult.tally[p.id] || 0) === maxVotes && maxVotes > 0)
                            .map(p => p.id);
                        return activePlayers.map((player, index) => {
                        const voteCount = tallyResult.tally[player.id] || 0;
                        const isEliminated = tallyResult.result === 'MAJORITY' && tallyResult.eliminated === player.id;
                        const isTied = tallyResult.result === 'TIE' && tallyResult.tied?.includes(player.id);
                        const isFalafelTarget = falafelTarget === player.id && falafelEffect;
                        const isWinner = revealStep >= 2 && tallyResult.result === 'MAJORITY' && winnerIds.includes(player.id);
                        const isLoser = revealStep >= 2 && !isWinner && tallyResult.result === 'MAJORITY';

                        // Determine animate prop based on revealStep
                        const getCardAnimate = () => {
                            if (revealStep === 0.5) {
                                // Collapse all cards simultaneously
                                return { rotateY: 0, opacity: 1, scaleX: 0 };
                            }
                            if (revealStarted && revealStep >= 1) {
                                // Staggered flip + winner/loser effects
                                return {
                                    rotateY: 0,
                                    opacity: isLoser ? 0.5 : 1,
                                    scaleX: 1,
                                    ...(isWinner ? { scale: [1, 1.05, 1] } : {}),
                                };
                            }
                            if (revealStarted) {
                                return { rotateY: 0, opacity: 1, scaleX: 1 };
                            }
                            return { rotateY: 90, opacity: 0, scaleX: 1 };
                        };

                        return (
                            <div key={player.id} className="w-full" style={{ minHeight: '72px' }}>
                            <motion.div
                                className="relative p-4 rounded-lg text-center h-full"
                                style={{
                                    background: revealStep >= 2
                                        ? (isEliminated ? 'rgba(231,76,60,0.15)' : 'var(--bg-surface)')
                                        : 'var(--bg-elevated)',
                                    border: `2px solid ${revealStep >= 2
                                        ? (isEliminated ? 'var(--danger)' : isTied ? 'var(--warning)' : 'var(--border-strong)')
                                        : 'var(--border-strong)'
                                        }`,
                                    boxShadow: isEliminated ? '5px 5px 0px rgba(231,76,60,0.3)' : 'var(--shadow-brutal-sm)',
                                }}
                                initial={{ rotateY: 90, opacity: 0, scaleX: 1 }}
                                animate={getCardAnimate()}
                                transition={revealStep === 0.5
                                    ? { duration: 0.15, ease: 'easeIn' }
                                    : isWinner
                                    ? { duration: 0.3, delay: 1, ease: 'easeOut' }
                                    : {
                                        duration: 0.25,
                                        delay: revealStep >= 1 ? index * 0.08 : 0,
                                        ease: 'easeOut',
                                    }
                                }
                            >
                                <p className="font-heading text-base mb-1" style={{ color: 'var(--text-primary)' }}>
                                    {revealStep >= 2 ? player.name : '???'}
                                </p>
                                <motion.div
                                    className="font-mono text-2xl font-bold"
                                    style={{
                                        display: 'inline-block',
                                        fontVariantNumeric: 'tabular-nums',
                                        color: isEliminated ? 'var(--danger)' : isTied ? 'var(--warning)' : 'var(--text-secondary)',
                                    }}
                                    initial={false}
                                    animate={{
                                        opacity: revealStep >= 2 ? 1 : 0,
                                    }}
                                    transition={{ delay: revealStep >= 2 ? 0.3 + index * 0.08 : 0 }}
                                >
                                    {revealStep >= 2 ? voteCount : '\u00A0'}
                                </motion.div>

                                {/* Falafel effect badge — 6 effects */}
                                {revealStep >= 2 && isFalafelTarget && (() => {
                                    const BADGE_MAP = {
                                        SHIELD: { label: 'SHIELDED', bg: '#27AE60' },
                                        GOLDEN_SEED: { label: '+2 GOLDEN', bg: '#F1C40F' },
                                        DOUBLE_VOTE: { label: '2X VOTE', bg: '#3498DB' },
                                        FOOD_POISON: { label: 'POISONED', bg: '#9B59B6' },
                                        BURNT_BILL: { label: '-2 BURNT', bg: '#E74C3C' },
                                        THE_TARGET: { label: 'TARGETED 2X', bg: '#E67E22' },
                                    };
                                    const badge = BADGE_MAP[falafelEffect];
                                    if (!badge) return null;
                                    return (
                                        <motion.span
                                            className="absolute top-1 right-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                                            style={{ background: badge.bg, color: 'white' }}
                                            initial={{ scale: 0 }}
                                            animate={{ scale: 1 }}
                                            transition={{ delay: 0.5 + index * 0.08 }}
                                        >
                                            {badge.label}
                                        </motion.span>
                                    );
                                })()}
                            </motion.div>
                            </div>
                        );
                    });
                    })()}
                </div>

                {/* Tie / Protected indicator */}
                <div style={{ minHeight: '32px' }} className="flex items-center justify-center">
                {revealStep >= 2 && tallyResult.result === 'TIE' && (
                    <motion.p
                        className="font-display text-4xl"
                        style={{ color: 'var(--warning)' }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.3 }}
                    >
                        TIE
                    </motion.p>
                )}

                {revealStep >= 2 && tallyResult.result === 'PROTECTED' && (
                    <motion.p
                        className="font-display text-3xl"
                        style={{ color: falafelEffect === 'SHIELD' ? '#27AE60' : 'var(--accent)' }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.3 }}
                    >
                        {falafelEffect === 'SHIELD' ? 'FALAFEL SHIELD' : 'FALAFEL PROTECTION'}
                    </motion.p>
                )}
                </div>

                {/* Reveal / Proceed buttons — always rendered, visibility-controlled to prevent layout shift */}
                {!isRemote && (
                    <div style={{ minHeight: '52px' }} className="flex items-center justify-center pb-4">
                        {!revealStarted ? (
                            <motion.button
                                className="px-6 py-3 rounded-lg font-heading text-base cursor-pointer flex items-center gap-2"
                                style={{
                                    background: 'var(--bg-elevated)',
                                    border: '2px solid var(--border-strong)',
                                    color: 'var(--text-primary)',
                                    boxShadow: 'var(--shadow-brutal-md)',
                                }}
                                onClick={handleReveal}
                                whileTap={{ scale: 0.97 }}
                                whileHover={{ translate: '-2px -2px' }}
                            >
                                <Eye className="w-5 h-5" />
                                REVEAL
                            </motion.button>
                        ) : (
                            <motion.button
                                className="px-6 py-3 rounded-lg font-heading text-base cursor-pointer"
                                style={{
                                    background: tallyResult.result === 'TIE' ? 'var(--warning)'
                                        : tallyResult.result === 'PROTECTED' ? 'var(--accent)'
                                        : 'var(--danger)',
                                    color: 'white',
                                    boxShadow: tallyResult.result === 'TIE'
                                        ? '5px 5px 0px rgba(243,156,18,0.3)'
                                        : '5px 5px 0px rgba(231,76,60,0.3)',
                                    visibility: revealStep >= 2 ? 'visible' : 'hidden',
                                    pointerEvents: revealStep >= 2 ? 'auto' : 'none',
                                }}
                                onClick={handleProceed}
                                initial={false}
                                animate={{ opacity: revealStep >= 2 ? 1 : 0 }}
                                transition={{ delay: revealStep >= 2 ? 1.5 : 0 }}
                                whileTap={{ scale: 0.97 }}
                            >
                                <AnimatePresence mode="wait">
                                    <motion.span
                                        key={proceedButtonLabel}
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        exit={{ opacity: 0 }}
                                        transition={{ duration: 0.2 }}
                                    >
                                        {proceedButtonLabel}
                                    </motion.span>
                                </AnimatePresence>
                            </motion.button>
                        )}
                    </div>
                )}
            </motion.div>
        );
    }

    if (!currentVoter && votingPhase === 'collection') {
        return (
            <div className="fixed inset-0 flex items-center justify-center"
                style={{ background: 'var(--bg-base)' }}>
                <motion.div
                    className="w-8 h-8 rounded-full border-4 border-t-transparent"
                    style={{ borderColor: 'var(--border-strong)', borderTopColor: 'transparent' }}
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                />
            </div>
        );
    }

    // ===== FOOD_POISON INTERSTITIAL =====
    if (poisonedPlayer && !foodPoisonShown && voterIndex === 0 && votingPhase === 'collection') {
        return (
            <motion.div
                className="fixed inset-0 flex flex-col items-center justify-center px-6"
                style={{ background: 'var(--bg-base)' }}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.4 }}
            >
                <motion.div
                    className="text-center font-heading text-2xl"
                    style={{ color: '#9B59B6' }}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                >
                    {poisonedPlayer.name} cannot vote this round 🤢
                </motion.div>
            </motion.div>
        );
    }

    // ===== COLLECTION PHASE =====
    return (
        <motion.div
            className="fixed inset-0 flex flex-col items-center justify-center px-6"
            style={{ background: 'var(--bg-base)' }}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
        >
            {/* Top buttons */}
            <div className="absolute top-4 right-4 flex items-center gap-1 z-10">
                <button
                    onClick={() => setShowRules(true)}
                    className="p-1.5 rounded-md cursor-pointer transition-all hover:bg-bg-surface"
                    style={{ color: 'var(--text-disabled)' }}
                    title="Rules"
                >
                    <HelpCircle className="w-4 h-4" />
                </button>
                <button
                    onClick={() => setShowRestartModal(true)}
                    className="p-1.5 rounded-md cursor-pointer transition-all hover:bg-bg-surface"
                    style={{ color: 'var(--text-disabled)' }}
                    title="Restart game"
                >
                    <RotateCcw className="w-4 h-4" />
                </button>
            </div>
            <RestartModal open={showRestartModal} onClose={() => setShowRestartModal(false)} />
            <AnimatePresence>
                {showRules && <RulesScreen isModal onClose={() => setShowRules(false)} />}
            </AnimatePresence>
            <AnimatePresence mode="wait">
                {justVoted ? (
                    <motion.div
                        key="confirm"
                        className="flex flex-col items-center"
                        initial={{ scale: 0.8, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <ShieldCheck className="w-16 h-16 mb-4" style={{ color: 'var(--success)' }} />
                        <p className="font-heading text-xl" style={{ color: 'var(--text-primary)' }}>
                            Vote recorded
                        </p>
                    </motion.div>
                ) : isCurrentVoterGhost ? (
                    <motion.div
                        key="ghost-vote"
                        className="fixed inset-0 flex flex-col items-center justify-center px-6"
                        style={{
                            background: 'var(--bg-overlay)',
                            backdropFilter: 'blur(4px)',
                        }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="w-full max-w-md rounded-xl p-6 text-center"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '3px solid #BDC3C7',
                                boxShadow: '12px 12px 0px rgba(189,195,199,0.19)',
                            }}
                            initial={{ y: -100 }}
                            animate={{ y: 0 }}
                            transition={{ type: 'spring', stiffness: 300 }}
                        >
                            <motion.div
                                className="mb-4"
                                animate={{ boxShadow: ['0 0 24px rgba(189,195,199,0.3)', '0 0 48px rgba(189,195,199,0.18)', '0 0 24px rgba(189,195,199,0.3)'] }}
                                transition={{ duration: 0.6, repeat: 1 }}
                            >
                                <Ghost className="w-12 h-12 mx-auto mb-3" style={{ color: '#BDC3C7' }} />
                            </motion.div>

                            <h2 className="font-display text-2xl mb-4" style={{ color: '#BDC3C7' }}>
                                GHOST VOTE
                            </h2>

                            <p className="font-body text-sm mb-4" style={{ color: 'var(--text-secondary)' }}>
                                Vote for who you suspect
                            </p>

                            <div className="grid grid-cols-1 gap-3">
                                {candidates
                                    .filter(p => p.id !== currentVoterId)
                                    .map(player => (
                                        <button
                                            key={player.id}
                                            onClick={() => handleVote(player.id)}
                                            className="p-3 rounded-lg border-2 cursor-pointer font-heading text-sm transition-all hover:scale-[1.02]"
                                            style={{
                                                background: 'var(--bg-surface)',
                                                borderColor: 'var(--border-strong)',
                                                color: 'var(--text-primary)',
                                            }}
                                        >
                                            {player.name}
                                        </button>
                                    ))}
                            </div>
                        </motion.div>
                    </motion.div>
                ) : (
                    <motion.div
                        key="vote"
                        className="flex flex-col items-center w-full max-w-md"
                        initial={{ opacity: 0, x: 20 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20 }}
                    >
                        <Vote className="w-8 h-8 mb-3" style={{ color: 'var(--text-secondary)' }} />
                        <h2 className="font-heading text-2xl mb-1 text-center" style={{ color: 'var(--text-primary)' }}>
                            {currentVoter?.name}&apos;s Vote
                        </h2>
                        <p className="font-body text-sm mb-6 text-center" style={{ color: 'var(--text-secondary)' }}>
                            Vote for who you suspect
                        </p>

                        <div className="grid grid-cols-2 gap-3 w-full">
                            {candidates
                                .filter(p => p.id !== currentVoterId)
                                .map((player, i) => (
                                    <motion.button
                                        key={player.id}
                                        initial={{ opacity: 0, y: 15 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: i * 0.04 }}
                                        className="p-4 rounded-lg border-2 cursor-pointer font-heading text-base transition-all duration-200 hover:translate-x-[-2px] hover:translate-y-[-2px]"
                                        style={{
                                            background: 'var(--bg-surface)',
                                            borderColor: 'var(--border-strong)',
                                            boxShadow: 'var(--shadow-brutal-sm)',
                                            color: 'var(--text-primary)',
                                        }}
                                        onClick={() => handleVote(player.id)}
                                        whileTap={{ scale: 0.97 }}
                                    >
                                        {player.name}
                                    </motion.button>
                                ))}
                        </div>

                        <p className="font-mono text-xs mt-6" style={{ color: 'var(--text-disabled)' }}>
                            Voter {safeVoterIndex + 1} of {voterList.length}
                        </p>
                    </motion.div>
                )}
            </AnimatePresence>
        </motion.div>
    );
}
