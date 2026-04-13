const express = require('express');
const cors = require('cors');
const admin = require('firebase-admin');

// Initialize Firebase Admin SDK
// In production (Render.com), set FIREBASE_SERVICE_ACCOUNT env var with the JSON key
let serviceAccount = null;
try {
    serviceAccount = process.env.FIREBASE_SERVICE_ACCOUNT
        ? JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT)
        : null;
} catch (e) {
    console.error('Invalid FIREBASE_SERVICE_ACCOUNT JSON:', e.message);
    process.exit(1);
}

if (serviceAccount) {
    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount),
        databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://undercover-game-198dc-default-rtdb.asia-southeast1.firebasedatabase.app',
    });
} else {
    // Local dev: uses default credentials or emulator
    admin.initializeApp({
        databaseURL: process.env.FIREBASE_DATABASE_URL || 'https://undercover-game-198dc-default-rtdb.asia-southeast1.firebasedatabase.app',
    });
}

// Engine modules
const { assignRoles } = require('./engine/roleAssigner.js');
const { selectWordPair } = require('./engine/wordSelector.js');
const { buildSpeakingOrder } = require('./engine/speakingOrderManager.js');
const { rollFalafelEffect } = require('./engine/powerResolver.js');
const { shuffle, parseId } = require('./engine/utils.js');
const { tallyVotes } = require('./engine/voteCounter.js');
const { checkWinConditions } = require('./engine/winCondition.js');
const { ghostContributedToKill } = require('./engine/ghostResolver.js');
const wordPairs = require('./data/wordPairs.json');

const app = express();
app.use(cors());
app.use(express.json());

// ─── Auth helper ───
async function verifyHost(roomCode, uid) {
    const snap = await admin.database().ref(`rooms/${roomCode}/meta/hostUid`).once('value');
    if (!snap.exists() || snap.val() !== uid) {
        const err = new Error('Only the host can perform this action');
        err.status = 403;
        throw err;
    }
}

// ─── Auth middleware: extract Firebase UID from Authorization header ───
async function authMiddleware(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({ error: 'Missing or invalid Authorization header' });
    }
    const idToken = authHeader.split('Bearer ')[1];
    try {
        const decoded = await admin.auth().verifyIdToken(idToken);
        req.uid = decoded.uid;
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid token' });
    }
}

// ─── Health check + pre-warm (triggers cleanup on wake) ───
let lastCleanupTime = 0;
app.get('/', (req, res) => {
    // Run cleanup at most once per hour on pre-warm pings
    const now = Date.now();
    if (now - lastCleanupTime > 60 * 60 * 1000) {
        lastCleanupTime = now;
        cleanupStaleRooms();
    }
    res.json({ status: 'ok', service: 'undercover-game-server' });
});

// ═══════════════════════════════════════════════════
// 1. INITIALIZE GAME
// ═══════════════════════════════════════════════════
app.post('/api/initializeGame', authMiddleware, async (req, res) => {
    try {
        const uid = req.uid;
        const {
            roomCode, localPlayers, enabledRoles, undercoverCount,
            whitehatCount, wordDifficulty, timerEnabled, timerDuration,
            amnesicMode, blindMode, falafelAutoMode,
        } = req.body;

        if (!roomCode || !localPlayers || !enabledRoles) {
            return res.status(400).json({ error: 'Missing required fields' });
        }

        await verifyHost(roomCode, uid);

        const db = admin.database();

        // Get remote players
        const playersSnap = await db.ref(`rooms/${roomCode}/players`).once('value');
        const remotePlayers = [];
        if (playersSnap.exists()) {
            playersSnap.forEach(child => {
                remotePlayers.push({ id: child.key, name: child.val().name, type: 'remote' });
            });
        }

        const allPlayers = [...localPlayers, ...remotePlayers];
        if (allPlayers.length < 4) {
            return res.status(400).json({ error: 'Need at least 4 players' });
        }

        const sessionId = `s_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const wordPair = selectWordPair(wordPairs, sessionId, {}, wordDifficulty || 'mixed');
        const { assignments } = assignRoles(allPlayers, enabledRoles, undercoverCount || 1, { whitehatCount: whitehatCount || 1 });

        const swap = Math.random() < 0.5;
        const civilianWord = swap ? wordPair.undercover : wordPair.civilian;
        const undercoverWord = swap ? wordPair.civilian : wordPair.undercover;

        const fullAssignments = assignments.map(a => {
            let word = null;
            if (a.role === 'whitehat') word = null;
            else if (a.role === 'undercover' || a.role === 'duelists_b') word = undercoverWord;
            else word = civilianWord;
            return {
                playerId: a.playerId, role: a.role, word, hasSeenRole: false,
                partnerId: a.partnerId || null, duelistRivalId: a.duelistRivalId || null,
                loversPartnerId: a.loversPartnerId || null,
            };
        });

        // Build special state
        const specialState = {
            joyFoolPlayerId: null, goddessPlayerId: null, ghostPlayerId: null,
            ghostPlayers: [], loversAId: null, loversBId: null,
            falafelVendorId: null, falafelVendorAlive: false,
            revengerPlayerId: null, revengerPowerAvailable: false, revengerPowerUsed: false,
            duelist_a_id: null, duelist_b_id: null,
            boomerangPlayerId: null, boomerangAlive: false, boomerangPowerUsed: false,
        };
        for (const a of fullAssignments) {
            switch (a.role) {
                case 'joyfool': specialState.joyFoolPlayerId = a.playerId; break;
                case 'goddess': specialState.goddessPlayerId = a.playerId; break;
                case 'ghost': specialState.ghostPlayerId = a.playerId; break;
                case 'lovers':
                    if (!specialState.loversAId) specialState.loversAId = a.playerId;
                    else specialState.loversBId = a.playerId; break;
                case 'falafelvendor':
                    specialState.falafelVendorId = a.playerId;
                    specialState.falafelVendorAlive = true; break;
                case 'revenger':
                    specialState.revengerPlayerId = a.playerId;
                    specialState.revengerPowerAvailable = true; break;
                case 'duelists_a': specialState.duelist_a_id = a.playerId; break;
                case 'duelists_b': specialState.duelist_b_id = a.playerId; break;
                case 'boomerang':
                    specialState.boomerangPlayerId = a.playerId;
                    specialState.boomerangAlive = true; break;
            }
        }

        const speakingOrder = buildSpeakingOrder(allPlayers.map(p => ({ id: p.id })), null);
        const playerPoints = {};
        allPlayers.forEach(p => { playerPoints[p.id] = 0; });

        let roundMemePlayerId = null;
        if (enabledRoles.includes('mrmeme') && allPlayers.length > 0) {
            roundMemePlayerId = shuffle(allPlayers.map(p => p.id))[0];
        }

        let falafelTarget = null, falafelEffect = null;
        if (falafelAutoMode && specialState.falafelVendorAlive) {
            const eligible = allPlayers.filter(p => p.id !== specialState.falafelVendorId);
            if (eligible.length > 0) {
                falafelTarget = shuffle(eligible.map(p => p.id))[0];
                falafelEffect = rollFalafelEffect();
            }
        }

        const publicAssignments = fullAssignments.map(a => ({ playerId: a.playerId, hasSeenRole: false }));

        const gameState = {
            phase: 'role_reveal', currentRound: 1, activePlayerIndex: 0, speakingOrder,
            clueHistory: [], currentVoterIndex: 0, votes: [], tieBreakVote: false,
            votingReveal: false, pendingEliminationId: null, pendingEliminationRole: null,
            eliminated: [], gameOver: false, winner: null, winnerPlayerIds: [],
            falafelTarget, falafelEffect, roundMemePlayerId, playerPoints, pointsLog: [],
            stats: {}, config: {
                players: allPlayers, enabledRoles: [...enabledRoles], totalPlayers: allPlayers.length,
                timerEnabled: timerEnabled ?? true, timerDuration: timerDuration ?? 20,
                wordDifficulty: wordDifficulty || 'mixed', amnesicMode: amnesicMode ?? true,
                blindMode: blindMode ?? true, falafelAutoMode: falafelAutoMode ?? false,
            },
            publicAssignments,
            specialState: {
                ghostPlayers: specialState.ghostPlayers, falafelVendorAlive: specialState.falafelVendorAlive,
                boomerangPowerUsed: specialState.boomerangPowerUsed, revengerPowerUsed: specialState.revengerPowerUsed,
                goddessPlayerId: specialState.goddessPlayerId, falafelVendorId: specialState.falafelVendorId,
                boomerangPlayerId: specialState.boomerangPlayerId,
            },
            sessionId, basePointsAwarded: false, firstEliminatedPlayerId: null,
        };

        const updates = {};
        updates[`rooms/${roomCode}/gameState`] = gameState;
        updates[`rooms/${roomCode}/serverState/assignments`] = fullAssignments;
        updates[`rooms/${roomCode}/serverState/wordPair`] = { id: wordPair.id, civilian: civilianWord, undercover: undercoverWord, category: wordPair.category };
        updates[`rooms/${roomCode}/serverState/specialState`] = specialState;
        updates[`rooms/${roomCode}/meta/status`] = 'playing';

        for (const rp of remotePlayers) {
            const assignment = fullAssignments.find(a => String(a.playerId) === String(rp.id));
            if (assignment) {
                updates[`rooms/${roomCode}/private/${rp.id}`] = {
                    role: assignment.role, word: assignment.word,
                    partnerId: assignment.partnerId, duelistRivalId: assignment.duelistRivalId,
                    loversPartnerId: assignment.loversPartnerId,
                };
            }
        }

        await db.ref().update(updates);

        const hostAssignments = fullAssignments.filter(a => localPlayers.some(lp => lp.id === a.playerId));

        res.json({
            success: true, sessionId, hostAssignments,
            wordPair: { id: wordPair.id, civilian: civilianWord, undercover: undercoverWord, category: wordPair.category },
            specialState, gameState,
        });
    } catch (err) {
        console.error('initializeGame error:', err);
        res.status(err.status || 500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════════
// 2. TALLY AND PROCEED
// ═══════════════════════════════════════════════════
app.post('/api/tallyAndProceed', authMiddleware, async (req, res) => {
    try {
        const uid = req.uid;
        const { roomCode, tieBreakVote } = req.body;
        if (!roomCode) return res.status(400).json({ error: 'Missing roomCode' });

        await verifyHost(roomCode, uid);

        const db = admin.database();
        const [gsSnap, ssSnap] = await Promise.all([
            db.ref(`rooms/${roomCode}/gameState`).once('value'),
            db.ref(`rooms/${roomCode}/serverState`).once('value'),
        ]);

        if (!gsSnap.exists()) return res.status(404).json({ error: 'Game state not found' });

        const gs = gsSnap.val();
        const ss = ssSnap.val() || {};

        const tallyResult = tallyVotes(gs.votes || [], gs.currentRound, {
            falafelTarget: gs.falafelTarget, falafelEffect: gs.falafelEffect,
            boomerangPlayerId: gs.specialState?.boomerangPlayerId,
            boomerangPowerUsed: gs.specialState?.boomerangPowerUsed,
        });

        const updates = {};
        const bp = `rooms/${roomCode}/gameState`;

        if (tallyResult.result === 'PROTECTED') {
            updates[`${bp}/votingReveal`] = false;
            updates[`${bp}/phase`] = 'description';
        } else if (tallyResult.result === 'TIE') {
            const goddessActive = !!(ss.specialState?.goddessPlayerId);
            if (goddessActive) {
                updates[`${bp}/votingReveal`] = false;
                updates[`${bp}/phase`] = 'tie_resolution';
            } else if (!tieBreakVote) {
                updates[`${bp}/votingReveal`] = false;
                updates[`${bp}/tieBreakVote`] = true;
            } else {
                updates[`${bp}/votingReveal`] = false;
                updates[`${bp}/tieBreakVote`] = false;
                updates[`${bp}/phase`] = 'win_check';
            }
        } else {
            const elimRole = (ss.assignments || []).find(a => a.playerId === tallyResult.eliminated)?.role || null;
            updates[`${bp}/votingReveal`] = false;
            updates[`${bp}/pendingEliminationId`] = tallyResult.eliminated;
            updates[`${bp}/pendingEliminationRole`] = elimRole;
            updates[`${bp}/phase`] = 'elimination';
        }

        if (tallyResult.boomerangTriggered) {
            updates[`${bp}/specialState/boomerangPowerUsed`] = true;
            updates[`rooms/${roomCode}/serverState/specialState/boomerangPowerUsed`] = true;
        }

        await admin.database().ref().update(updates);

        const elimRole = (ss.assignments || []).find(a => a.playerId === tallyResult.eliminated)?.role || null;
        res.json({ result: tallyResult.result, eliminated: tallyResult.eliminated, elimRole, tally: tallyResult.tally, boomerangTriggered: tallyResult.boomerangTriggered });
    } catch (err) {
        console.error('tallyAndProceed error:', err);
        res.status(err.status || 500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════════
// 3. CHECK WIN AND ADVANCE
// ═══════════════════════════════════════════════════
app.post('/api/checkWinAndAdvance', authMiddleware, async (req, res) => {
    try {
        const uid = req.uid;
        const { roomCode } = req.body;
        if (!roomCode) return res.status(400).json({ error: 'Missing roomCode' });

        await verifyHost(roomCode, uid);

        const db = admin.database();
        const [gsSnap, ssSnap] = await Promise.all([
            db.ref(`rooms/${roomCode}/gameState`).once('value'),
            db.ref(`rooms/${roomCode}/serverState`).once('value'),
        ]);

        if (!gsSnap.exists()) return res.status(404).json({ error: 'Game state not found' });

        const gs = gsSnap.val();
        const ss = ssSnap.val() || {};
        const assignments = ss.assignments || [];
        const fullSpecialState = ss.specialState || {};

        const state = { assignments, eliminated: gs.eliminated || [] };
        const result = checkWinConditions(state);

        const updates = {};
        const bp = `rooms/${roomCode}/gameState`;

        if (result.winner) {
            const statsUpdate = {};
            if (result.winner === 'civilians' && fullSpecialState.ghostPlayerId) {
                const ucElims = (gs.eliminated || []).filter(e => e.role === 'undercover');
                for (const uc of ucElims) {
                    if (ghostContributedToKill(gs.votes || [], uc.playerId, fullSpecialState.ghostPlayerId, uc.round)) {
                        statsUpdate.ghostSealedTheWin = true;
                        break;
                    }
                }
            }
            const finalWinner = statsUpdate.ghostSealedTheWin ? 'civilians_ghost' : result.winner;
            const revealedAssignments = assignments.map(a => ({ playerId: a.playerId, role: a.role, word: a.word }));

            updates[`${bp}/gameOver`] = true;
            updates[`${bp}/winner`] = finalWinner;
            updates[`${bp}/winnerPlayerIds`] = result.winnerPlayerIds;
            updates[`${bp}/phase`] = 'game_over';
            updates[`${bp}/revealedAssignments`] = revealedAssignments;
            updates[`${bp}/wordPair`] = ss.wordPair || null;
            if (Object.keys(statsUpdate).length > 0) {
                updates[`${bp}/stats`] = { ...(gs.stats || {}), ...statsUpdate };
            }

            await db.ref().update(updates);
            return res.json({ winner: finalWinner, winnerPlayerIds: result.winnerPlayerIds });
        }

        // No winner — new round
        const config = gs.config || {};
        const eliminatedIds = new Set((gs.eliminated || []).map(e => e.playerId));
        const activePlayers = (config.players || []).filter(p => !eliminatedIds.has(p.id)).map(p => ({ id: p.id }));

        const newOrder = buildSpeakingOrder(activePlayers, gs.speakingOrder || []);

        let roundMemePlayerId = null;
        if ((config.enabledRoles || []).includes('mrmeme') && activePlayers.length > 0) {
            roundMemePlayerId = shuffle(activePlayers.map(p => p.id))[0];
        }

        let falafelTarget = null, falafelEffect = null;
        if (fullSpecialState.falafelVendorAlive && config.falafelAutoMode) {
            const ghostIds = new Set((fullSpecialState.ghostPlayers || []).map(id => parseId(id)));
            const eligible = activePlayers.filter(p =>
                parseId(p.id) !== parseId(fullSpecialState.falafelVendorId) && !ghostIds.has(parseId(p.id))
            );
            if (eligible.length > 0) {
                falafelTarget = shuffle(eligible.map(p => p.id))[0];
                falafelEffect = rollFalafelEffect();
            }
        }

        const needsFalafelManual = fullSpecialState.falafelVendorAlive && !config.falafelAutoMode;
        const nextPhase = roundMemePlayerId ? 'mime_reveal' : needsFalafelManual ? 'falafel_token' : 'description';
        const newRound = (gs.currentRound || 1) + 1;

        updates[`${bp}/currentRound`] = newRound;
        updates[`${bp}/activePlayerIndex`] = 0;
        updates[`${bp}/speakingOrder`] = newOrder;
        updates[`${bp}/currentVoterIndex`] = 0;
        updates[`${bp}/votes`] = [];
        updates[`${bp}/tieBreakVote`] = false;
        updates[`${bp}/votingReveal`] = false;
        updates[`${bp}/pendingEliminationId`] = null;
        updates[`${bp}/pendingEliminationRole`] = null;
        updates[`${bp}/falafelTarget`] = falafelTarget;
        updates[`${bp}/falafelEffect`] = falafelEffect;
        updates[`${bp}/roundMemePlayerId`] = roundMemePlayerId;
        updates[`${bp}/phase`] = nextPhase;
        updates[`${bp}/stats/totalRounds`] = newRound - 1;

        await db.ref().update(updates);
        res.json({ winner: null, nextRound: newRound });
    } catch (err) {
        console.error('checkWinAndAdvance error:', err);
        res.status(err.status || 500).json({ error: err.message });
    }
});

// ═══════════════════════════════════════════════════
// ROOM CLEANUP — delete rooms older than 4 hours
// ═══════════════════════════════════════════════════
const ROOM_MAX_AGE_MS = 4 * 60 * 60 * 1000; // 4 hours

async function cleanupStaleRooms() {
    const db = admin.database();
    const cutoff = Date.now() - ROOM_MAX_AGE_MS;

    try {
        const snap = await db.ref('rooms').once('value');
        if (!snap.exists()) return { deleted: 0 };

        const rooms = snap.val();
        const staleKeys = [];

        for (const [code, room] of Object.entries(rooms)) {
            const createdAt = room.meta?.createdAt || 0;
            if (createdAt < cutoff) {
                staleKeys.push(code);
            }
        }

        if (staleKeys.length === 0) return { deleted: 0 };

        const updates = {};
        for (const code of staleKeys) {
            updates[`rooms/${code}`] = null;
        }
        await db.ref().update(updates);

        console.log(`Cleanup: deleted ${staleKeys.length} stale room(s): ${staleKeys.join(', ')}`);
        return { deleted: staleKeys.length, rooms: staleKeys };
    } catch (err) {
        console.error('Cleanup error:', err);
        return { deleted: 0, error: err.message };
    }
}

// API endpoint — can be called by external cron (e.g. cron-job.org)
app.get('/api/cleanup', async (req, res) => {
    const result = await cleanupStaleRooms();
    res.json({ status: 'ok', ...result });
});

// Auto-cleanup every hour while server is active
setInterval(cleanupStaleRooms, 60 * 60 * 1000);

// Start server — run cleanup on startup (clears rooms that expired while server slept)
const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
    console.log(`Undercover game server running on port ${PORT}`);
    cleanupStaleRooms();
});
