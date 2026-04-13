# Deep Project Analysis: Undercover Game

Comprehensive audit of the Undercover multiplayer social deduction game — reviewing architecture, code quality, security, multiplayer sync, performance, and edge cases.

---

## 1. Security Issues

### 1.1 CRITICAL: Firebase Credentials Exposure
**File:** `.env.local`
- Firebase API key, auth domain, database URL, and project ID are stored in `.env.local`
- `.gitignore` only lists `.env` but NOT `.env.local` — credentials may be committed to git history in the original repo
- **Fix:** Add `.env.local` to `.gitignore`, rotate the Firebase API key in Firebase Console, restrict key to your domain via HTTP referrer restrictions

### 1.2 No Firebase Security Rules
- The app uses `signInAnonymously()` — anyone can connect
- No security rules file in the codebase (rules are configured in Firebase Console, but should be documented/version-controlled)
- Without rules, any authenticated user could read ALL rooms' private data (words/roles) or write to other rooms
- **Fix:** Create and deploy Firebase security rules:
  ```json
  {
    "rules": {
      "rooms": {
        "$roomCode": {
          "private": {
            "$uid": {
              ".read": "auth.uid === $uid",
              ".write": "auth.uid === $uid || data.parent().parent().child('meta/hostUid').val() === auth.uid"
            }
          }
        }
      }
    }
  }
  ```

### 1.3 No Input Validation
- **File:** `src/screens/LobbyScreen.jsx` — Player names have no length limit, no XSS sanitization
- **File:** `src/firebase/roomManager.js` — Room codes aren't format-validated before Firebase query
- **Fix:** Limit names to 20 chars, strip HTML, validate room code format (5-6 uppercase alphanumeric)

---

## 2. Multiplayer Sync Issues

### 2.1 No Debouncing on Firebase Writes
**File:** `src/hooks/useMultiplayer.js:141-162`
- Every Zustand `setState` triggers `syncToFirebase` immediately via `useGameStore.subscribe()`
- Rapid state mutations (e.g., multiple eliminations, point updates) send multiple Firebase writes
- **Risk:** Race conditions, Firebase quota exhaustion, remote player receiving intermediate states
- **Fix:** Debounce sync calls (e.g., 50-100ms) or batch mutations with Zustand's `setState` merge

### 2.2 No State Versioning
**File:** `src/firebase/gameSync.js:111-161`
- `mergeServerState` applies server state unconditionally — no version/sequence number check
- A delayed network packet could roll back a remote player's state to an older version
- **Fix:** Add an incrementing `stateVersion` field; only apply server state if version > local version

### 2.3 Action Processing Not Atomic
**File:** `src/firebase/gameSync.js:101-105`
```js
export async function processAction(roomCode, uid, action) {
    await clearAction(roomCode, uid); // cleared BEFORE processing
    return action;
}
```
- If host crashes between clearing and processing, the action is permanently lost
- **Fix:** Process the action first, then clear it on success

### 2.4 Disconnected Players Break Voting
**File:** `src/hooks/useMultiplayer.js:199-241`
- When a remote player disconnects mid-VOTING phase, they're removed from the player list but their vote slot may remain empty
- Vote tallying in `voteCounter.js` doesn't account for missing voters
- **Fix:** When a player disconnects during voting, either auto-skip their vote or cast a no-vote

### 2.5 Silent Firebase Failures
**File:** `src/hooks/useMultiplayer.js:137,158`
```js
syncToFirebase(roomCode, state, remotePlayers).catch(console.error);
```
- Sync errors are logged to console but never shown to the user
- Game state silently diverges between host and remote
- **Fix:** Track sync failure count; show a "connection issue" toast after 3+ failures; attempt re-sync

---

## 3. Game Logic Issues

### 3.1 No Guard Against Double initGame
**File:** `src/store/gameStore.js:161-298`
- `initGame()` doesn't check if a game is already in progress
- In multiplayer, rapid button clicks could initialize the game twice, creating duplicate assignments
- **Fix:** Add `if (get().phase !== PHASES.IDLE && get().phase !== PHASES.SETUP) return;` guard

### 3.2 Lover Elimination Chain Edge Case
**File:** `src/store/gameStore.js:352-442`
- When a lover is eliminated, their partner auto-eliminates
- No guard against both lovers being in pending elimination simultaneously
- Could theoretically cause double-elimination processing
- **Fix:** Check if partner is already eliminated/pending before triggering auto-elimination

### 3.3 Empty Voter List Not Handled
**File:** `src/screens/VotingScreen.jsx:42-48`
- If all non-eliminated players somehow become empty (edge case with cascading lover eliminations), `allVoters` is empty and voting hangs indefinitely
- **Fix:** Add win-condition check before entering voting phase; if < 2 active players, skip to WIN_CHECK

---

## 4. Component Quality Issues

### 4.1 Oversized Components
| File | Approx Lines | Recommendation |
|------|-------------|----------------|
| `src/screens/DescriptionScreen.jsx` | 700+ | Split into SpeakerView, WatcherView, AmnesicOverlay subcomponents |
| `src/screens/VotingScreen.jsx` | 600+ | Split into VoteCollection, VoteReveal, VoteResult subcomponents |
| `src/screens/RoleRevealScreen.jsx` | 500+ | Split into RoleCard, RevealAnimation subcomponents |
| `src/store/gameStore.js` | 780+ | Split into gameSlice, votingSlice, pointsSlice |

### 4.2 Interval Leak in RoleRevealScreen
**File:** `src/screens/RoleRevealScreen.jsx:145-160`
- Auto-lock countdown uses `setInterval` stored in a ref
- If the effect re-runs while `screenState === 'revealed'` (e.g., `handleSeenIt` changes), the old interval isn't cleared before starting a new one
- **Fix:** Clear previous interval at the START of the effect, not just in cleanup

### 4.3 ESLint Suppression in VotingScreen
**File:** `src/screens/VotingScreen.jsx:139`
```js
}, [votingReveal, isRemote]); // eslint-disable-line react-hooks/exhaustive-deps
```
- Missing dependencies: `votingPhase`, `remoteVoteSubmitted`, and the setter functions
- Could cause stale closure bugs
- **Fix:** Add missing deps or restructure to avoid the suppression

### 4.4 Null Returns Cause Blank Screens
**File:** `src/screens/DescriptionScreen.jsx:304`
```js
if (!currentSpeaker) return null;
```
- Returns nothing — user sees a blank screen with no indication of what's wrong
- **Fix:** Return a loading spinner or "Waiting for next speaker..." fallback UI

---

## 5. Performance Concerns

### 5.1 Bundle Size (1,070 KB uncompressed)
- Single chunk output — no code splitting
- Framer Motion alone is ~150KB
- **Fix:** Use dynamic `import()` for screen components; lazy-load Framer Motion animations; configure `build.rollupOptions.output.manualChunks`

### 5.2 No Memoization on Derived State
- Several components compute filtered/mapped arrays on every render without `useMemo`
- Example: active players, voter lists, eliminated player lookups
- **Fix:** Wrap derived computations in `useMemo` with appropriate dependency arrays

### 5.3 Large localStorage Payload
- `gameStore` persists ~150KB+ to localStorage on every state change
- Includes full clue history, point logs, stats, and all assignments
- **Fix:** Use Zustand's `partialize` option to only persist essential fields; exclude derived/temporary state

---

## 6. Architecture & Maintainability

### 6.1 No Linting or Formatting
- No ESLint configuration
- No Prettier configuration
- No pre-commit hooks
- **Fix:** Add ESLint with React plugin + Prettier; add husky + lint-staged for pre-commit checks

### 6.2 No Error Boundaries
- No React Error Boundary components anywhere in the app
- A crash in any screen component takes down the entire app
- **Fix:** Add an ErrorBoundary wrapper around each screen in App.jsx; show a "Something went wrong" UI with a "Return to Home" button

### 6.3 No Host Migration
- If the host disconnects, all remote players are kicked to IDLE
- Game state is lost entirely
- **Fix (long-term):** Implement host migration — elect a new host from connected players, transfer game state

### 6.4 DuelScreen is a Stub
**File:** `src/screens/DuelScreen.jsx`
- Contains only `<div>Duel</div>` — completely unimplemented
- Duelist role exists in the game logic but the screen does nothing
- **Fix:** Either implement it or remove DuelScreen and handle duelist resolution in the existing flow

### 6.5 Utility Scripts in Root
- `convertPairsMd.js`, `reclassify_words.mjs`, `add_new_pairs.mjs` — data processing scripts sitting in the project root
- **Fix:** Move to a `scripts/` directory; add them to `.gitignore` or document their purpose

---

## 7. Missing Features

| Feature | Impact | Effort |
|---------|--------|--------|
| Firebase security rules | Critical security gap | Low |
| Error boundaries | App crashes take everything down | Low |
| Reconnection handling | Remote players can't rejoin after disconnect | Medium |
| State versioning | Stale state can overwrite newer state | Medium |
| Code splitting | 1MB bundle on first load | Medium |
| Host migration | Game dies when host leaves | High |
| Rate limiting | Abuse prevention for room creation | Medium |

---

## 8. Summary of Critical Priorities

| # | Issue | Severity | File(s) |
|---|-------|----------|---------|
| 1 | Firebase credentials exposed | **Critical** | `.env.local`, `.gitignore` |
| 2 | No Firebase security rules | **Critical** | Firebase Console |
| 3 | No sync debouncing — race conditions | **High** | `src/hooks/useMultiplayer.js` |
| 4 | Action processing not atomic | **High** | `src/firebase/gameSync.js` |
| 5 | No state versioning | **High** | `src/firebase/gameSync.js` |
| 6 | Disconnected players break voting | **High** | `src/hooks/useMultiplayer.js` |
| 7 | No error boundaries | **Medium** | `src/App.jsx` |
| 8 | Silent Firebase failures | **Medium** | `src/hooks/useMultiplayer.js` |
| 9 | Double initGame possible | **Medium** | `src/store/gameStore.js` |
| 10 | 1MB bundle, no code splitting | **Medium** | `vite.config.js` |
| 11 | No input validation | **Medium** | `src/screens/LobbyScreen.jsx` |
| 12 | Oversized components | **Low** | Multiple screens |
| 13 | No linting/formatting | **Low** | Project root |
| 14 | DuelScreen stub | **Low** | `src/screens/DuelScreen.jsx` |
