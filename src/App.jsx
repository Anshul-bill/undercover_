import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { useGameStore, PHASES } from './store/gameStore.js';
import { useMultiplayerStore } from './store/multiplayerStore.js';
import { checkWinConditions } from './engine/winCondition.js';
import { ghostContributedToKill } from './engine/ghostResolver.js';
import { hostEndGame, cleanupRoom } from './firebase/roomManager.js';
import { callCheckWinAndAdvance } from './firebase/cloudFunctions.js';
import { setServerSyncInProgress } from './firebase/gameSync.js';

// Screen imports
import HomeScreen from './screens/HomeScreen.jsx';
import SettingsScreen from './screens/SettingsScreen.jsx';
import RoleRevealScreen from './screens/RoleRevealScreen.jsx';
import GoddessRevealScreen from './screens/GoddessRevealScreen.jsx';
import MimeRevealScreen from './screens/MimeRevealScreen.jsx';
import DescriptionScreen from './screens/DescriptionScreen.jsx';
import VotingScreen from './screens/VotingScreen.jsx';
import EliminationScreen from './screens/EliminationScreen.jsx';
import PowerScreen from './screens/PowerScreen.jsx';
import GameOverScreen from './screens/GameOverScreen.jsx';
import LobbyScreen from './screens/LobbyScreen.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { playSound } from './engine/soundManager.js';
import { useMultiplayer } from './hooks/useMultiplayer.js';
import { LogOut, X } from 'lucide-react';

const pageVariants = {
    initial: { opacity: 0, y: 20 },
    animate: {
        opacity: 1,
        y: 0,
        transition: { duration: 0.25, ease: 'easeOut' },
    },
    exit: {
        opacity: 0,
        y: -20,
        transition: { duration: 0.2, ease: 'easeIn' },
    },
};

// Phases where the host exit button should be visible
const ACTIVE_GAME_PHASES = new Set([
    'role_reveal', 'goddess_reveal', 'mime_reveal',
    'description', 'falafel_token', 'voting', 'vote_reveal',
    'tie_resolution', 'whitehat_guess', 'revenger_power', 'boomerang_power',
    'elimination', 'win_check',
]);

function App() {
    const phase = useGameStore(s => s.phase);
    const pendingId = useGameStore(s => s.pendingEliminationId);
    const roomCode = useMultiplayerStore(s => s.roomCode);
    const isHost = useMultiplayerStore(s => s.isHost);
    const hostDisconnected = useMultiplayerStore(s => s.hostDisconnected);

    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const [showHostLeftToast, setShowHostLeftToast] = useState(false);

    const isOnline = roomCode !== null;

    // Initialize multiplayer subscriptions
    useMultiplayer();

    // Show toast when host disconnects (for remote players)
    useEffect(() => {
        if (hostDisconnected) {
            setShowHostLeftToast(true);
            const timer = setTimeout(() => {
                setShowHostLeftToast(false);
                useMultiplayerStore.getState().setHostDisconnected(false);
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [hostDisconnected]);

    // Play swoosh only on visible screen transitions (skip internal phases)
    const SWOOSH_PHASES = new Set([
        'idle', 'lobby', 'setup', 'role_reveal', 'goddess_reveal', 'mime_reveal',
        'description', 'falafel_token', 'voting', 'elimination',
        'whitehat_guess', 'game_over',
    ]);
    const prevPhaseRef = React.useRef(phase);
    useEffect(() => {
        if (prevPhaseRef.current !== phase && SWOOSH_PHASES.has(phase)) {
            playSound('swoosh');
        }
        prevPhaseRef.current = phase;
    }, [phase]);

    // Win condition auto-checker
    useEffect(() => {
        if (phase !== PHASES.WIN_CHECK) return;

        // Remote players: wait for server/host sync
        const mp = useMultiplayerStore.getState();
        if (mp.roomCode && !mp.isHost) return;

        // Online mode: use Cloud Function for server-authoritative win check + round advance
        if (mp.roomCode && mp.isHost) {
            setServerSyncInProgress(true);
            callCheckWinAndAdvance({ roomCode: mp.roomCode })
                .then((serverResult) => {
                    setServerSyncInProgress(false);
                    // Server wrote to Firebase — remote players get it via subscription.
                    // Host must also apply locally since host doesn't subscribe to own gameState:
                    if (serverResult.winner) {
                        useGameStore.setState({
                            gameOver: true,
                            winner: serverResult.winner,
                            winnerPlayerIds: serverResult.winnerPlayerIds || [],
                            phase: PHASES.GAME_OVER,
                        });
                    } else if (serverResult.nextRound) {
                        // Server already wrote the new round state — host needs to refresh from Firebase
                        // For now, apply the phase transition; the rest syncs via the zustand subscriber
                        const freshState = useGameStore.getState();
                        freshState.setTieBreakVote(false);
                        freshState.startNewRound();
                    }
                })
                .catch((err) => {
                    setServerSyncInProgress(false);
                    console.error('Cloud Function checkWinAndAdvance failed, falling back to local:', err);
                    const s = useGameStore.getState();
                    const result = checkWinConditions(s);
                    if (result.winner) {
                        const mostAccused = s.computeMostAccused();
                        const statsUpdate = { mostAccused };
                        if (result.winner === 'civilians' && s.specialState.ghostPlayerId) {
                            const ucEliminations = s.eliminated.filter(e => e.role === 'undercover');
                            for (const uc of ucEliminations) {
                                if (ghostContributedToKill(s.votes, uc.playerId, s.specialState.ghostPlayerId, uc.round)) {
                                    statsUpdate.ghostSealedTheWin = true;
                                    break;
                                }
                            }
                        }
                        const finalWinner = statsUpdate.ghostSealedTheWin ? 'civilians_ghost' : result.winner;
                        useGameStore.setState({
                            stats: { ...s.stats, ...statsUpdate },
                            gameOver: true, winner: finalWinner,
                            winnerPlayerIds: result.winnerPlayerIds || [],
                            phase: PHASES.GAME_OVER,
                        });
                    } else {
                        s.setTieBreakVote(false);
                        s.startNewRound();
                    }
                });
            return;
        }

        // Offline mode: local logic (unchanged)
        const currentState = useGameStore.getState();
        const result = checkWinConditions(currentState);

        if (result.winner) {
            const mostAccused = currentState.computeMostAccused();
            const statsUpdate = { mostAccused };
            if (result.winner === 'civilians' && currentState.specialState.ghostPlayerId) {
                const ucEliminations = currentState.eliminated.filter(e => e.role === 'undercover');
                for (const uc of ucEliminations) {
                    if (ghostContributedToKill(currentState.votes, uc.playerId, currentState.specialState.ghostPlayerId, uc.round)) {
                        statsUpdate.ghostSealedTheWin = true;
                        break;
                    }
                }
            }
            const finalWinner = statsUpdate.ghostSealedTheWin ? 'civilians_ghost' : result.winner;
            useGameStore.setState({
                stats: { ...currentState.stats, ...statsUpdate },
                gameOver: true, winner: finalWinner,
                winnerPlayerIds: result.winnerPlayerIds || [],
                phase: PHASES.GAME_OVER,
            });
            return;
        }

        // No winner — start next round
        currentState.setTieBreakVote(false);
        currentState.startNewRound();
    }, [phase]);

    // Host exit handler
    const handleHostExit = async () => {
        if (!roomCode) return;
        const savedRoomCode = roomCode;
        try {
            await hostEndGame(savedRoomCode);
        } catch (err) {
            console.error('Failed to end game:', err);
        }
        useMultiplayerStore.getState().reset();
        useGameStore.getState().advancePhase(PHASES.IDLE);
        setShowExitConfirm(false);
        // Delayed cleanup: let remote players receive the "finished" signal first
        setTimeout(() => {
            cleanupRoom(savedRoomCode).catch(console.error);
        }, 3000);
    };

    const renderScreen = () => {
        switch (phase) {
            case PHASES.IDLE:
                return <HomeScreen key="home" />;
            case PHASES.LOBBY:
                return <LobbyScreen key="lobby" />;
            case PHASES.SETUP:
                return <SettingsScreen key="settings" />;
            case PHASES.ROLE_REVEAL:
                return <RoleRevealScreen key="role-reveal" />;
            case PHASES.GODDESS_REVEAL:
                return <GoddessRevealScreen key="goddess-reveal" />;
            case PHASES.MIME_REVEAL:
                return <MimeRevealScreen key="mime-reveal" />;
            case PHASES.DESCRIPTION:
            case PHASES.FALAFEL_TOKEN:
                return <DescriptionScreen key="description" />;
            case PHASES.VOTING:
                return <VotingScreen key="voting" />;
            case PHASES.VOTE_REVEAL:
                return <VotingScreen key="vote-reveal" />;
            case PHASES.TIE_RESOLUTION:
            case PHASES.WHITEHAT_GUESS:
            case PHASES.REVENGER_POWER:
            case PHASES.BOOMERANG_POWER:
                return <PowerScreen key="power" />;
            case PHASES.ELIMINATION:
                return <EliminationScreen key="elimination" />;
            case PHASES.GAME_OVER:
                return <GameOverScreen key="game-over" />;
            case PHASES.WIN_CHECK:
                return (
                    <motion.div
                        key="win-check"
                        className="fixed inset-0 flex items-center justify-center"
                        style={{ background: 'var(--bg-base)' }}
                    >
                        <motion.div
                            className="w-8 h-8 rounded-full border-4 border-t-transparent"
                            style={{ borderColor: 'var(--border-strong)', borderTopColor: 'transparent' }}
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                        />
                    </motion.div>
                );
            default:
                return <HomeScreen key="home" />;
        }
    };

    const showExitButton = isOnline && isHost && ACTIVE_GAME_PHASES.has(phase);

    return (
        <ErrorBoundary>
            <AnimatePresence>
                <motion.div
                    key={phase === PHASES.ELIMINATION ? `${phase}-${pendingId}` : phase}
                    variants={pageVariants}
                    initial="initial"
                    animate="animate"
                    exit="exit"
                    style={{ position: 'absolute', inset: 0 }}
                >
                    {renderScreen()}
                </motion.div>
            </AnimatePresence>

            {/* Host: floating exit button during active game phases */}
            {showExitButton && !showExitConfirm && (
                <motion.button
                    className="fixed top-3 right-3 z-50 p-2 rounded-lg cursor-pointer flex items-center gap-1"
                    style={{
                        background: 'var(--bg-elevated)',
                        border: '1px solid var(--border-strong)',
                        color: 'var(--text-secondary)',
                    }}
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setShowExitConfirm(true)}
                    title="End game and leave room"
                >
                    <LogOut className="w-4 h-4" />
                    <span className="font-body text-[10px]">EXIT</span>
                </motion.button>
            )}

            {/* Host: exit confirmation dialog */}
            <AnimatePresence>
                {showExitConfirm && (
                    <motion.div
                        className="fixed inset-0 z-50 flex items-center justify-center px-6"
                        style={{ background: 'rgba(0,0,0,0.6)' }}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                    >
                        <motion.div
                            className="w-full max-w-sm rounded-xl p-6"
                            style={{
                                background: 'var(--bg-elevated)',
                                border: '2px solid var(--border-strong)',
                                boxShadow: 'var(--shadow-brutal-lg)',
                            }}
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                        >
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-heading text-lg" style={{ color: 'var(--text-primary)' }}>
                                    End Game?
                                </h3>
                                <button
                                    onClick={() => setShowExitConfirm(false)}
                                    className="p-1 rounded cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <p className="font-body text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
                                This will end the game for all players and close the room. This cannot be undone.
                            </p>
                            <div className="flex gap-3">
                                <motion.button
                                    className="flex-1 py-3 rounded-lg font-heading cursor-pointer"
                                    style={{
                                        background: 'var(--bg-surface)',
                                        border: '1px solid var(--border-strong)',
                                        color: 'var(--text-primary)',
                                    }}
                                    onClick={() => setShowExitConfirm(false)}
                                    whileTap={{ scale: 0.97 }}
                                >
                                    CANCEL
                                </motion.button>
                                <motion.button
                                    className="flex-1 py-3 rounded-lg font-heading cursor-pointer"
                                    style={{
                                        background: 'var(--danger)',
                                        color: 'white',
                                    }}
                                    onClick={handleHostExit}
                                    whileTap={{ scale: 0.97 }}
                                >
                                    END GAME
                                </motion.button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Remote player: toast when host leaves */}
            <AnimatePresence>
                {showHostLeftToast && (
                    <motion.div
                        className="fixed top-4 left-1/2 z-50 px-6 py-3 rounded-lg"
                        style={{
                            background: 'var(--danger)',
                            color: 'white',
                            transform: 'translateX(-50%)',
                        }}
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                    >
                        <p className="font-heading text-sm">Host ended the game</p>
                    </motion.div>
                )}
            </AnimatePresence>
        </ErrorBoundary>
    );
}

export default App;
