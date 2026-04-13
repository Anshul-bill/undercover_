# Deep Codebase Stability Analysis & Refactoring Plan

## Context
Fixing one bug frequently introduces new bugs elsewhere, and sometimes resurrects previously fixed bugs. This happens because the codebase has **shared mutable state with invisible dependencies** — touching one field silently affects downstream consumers that aren't obvious from the code. This analysis identifies the **root cause patterns** driving this instability and proposes structural fixes to isolate changes so they can't cascade.

### Why bugs come back after being fixed
The primary reason is **the Firebase sync pipeline**. A fix that adds a new `setState` call or changes field values triggers a sync → remote receives partial state → components re-render with inconsistent data → old bug resurfaces. The fix was correct locally but broke the sync contract. This is Root Cause #1 below and should be fixed first — it will prevent ~60% of bug regressions.

---

## ROOT CAUSE 1: Asymmetric Firebase Sync (extractPublicState ≠ mergeServerState)

The #1 source of multiplayer bugs. Fields extracted to Firebase don't match fields merged back.

### Missing from mergeServerState:
- `roundMemePlayerId` — extracted (line 33) but never merged → Mr. Mime state lost on remote
- Most `specialState` fields — only 4 of 12+ are synced (ghostPlayers, falafelVendorAlive, boomerangPowerUsed, revengerPowerUsed). Missing: goddessPlayerId, joyFoolPlayerId, loversAId, loversBId, duelist IDs
- `specialState` is fully overwritten on merge (line 138) — wipes any locally cached data

### Missing from sync triggers (`useMultiplayer.js:145-161`):
The subscriber whitelist misses: `roundMemePlayerId`, `specialState` changes, `firstEliminatedPlayerId`, `pointsLog`, `stats`, `basePointsAwarded`

### Fix:
**File:** `src/firebase/gameSync.js`
1. Make `mergeServerState` mirror `extractPublicState` exactly — every field extracted must be merged
2. Add `roundMemePlayerId` to merge
3. Deep-merge `specialState` instead of full replacement

**File:** `src/hooks/useMultiplayer.js`
4. Replace hand-written whitelist with a hash-based change detection:
```js
const newHash = JSON.stringify(extractPublicState(state));
if (newHash !== lastSyncHashRef.current) {
    lastSyncHashRef.current = newHash;
    syncToFirebase(roomCode, state, remotePlayers);
}
```
This eliminates the entire class of "forgot to add field to sync trigger" bugs.

---

## ROOT CAUSE 2: Two Parallel State Mutation Paths

Screens use `advancePhase()` / `setPendingElimination()` for offline, but `useGameStore.setState({...})` for online. This creates two codepaths that can diverge.

### Where it happens:
- `VotingScreen.jsx:188-249` — handleProceed has `if (isOnline) { setState } else { advancePhase }`
- `EliminationScreen.jsx:94-103` — same pattern
- `DescriptionScreen.jsx` — same pattern in various places

### Why it's fragile:
- Store actions (`advancePhase`) may have side effects, logging, or validation that `setState` bypasses
- If a new feature adds logic to `advancePhase`, the online path silently skips it
- Each screen independently decides how to branch — no central authority

### Fix:
**File:** `src/store/gameStore.js`
Add an `atomicTransition` action that accepts a partial state object and applies it in one `set()` call:
```js
atomicTransition: (updates) => set(updates),
```
Then screens call `atomicTransition({ phase: PHASES.ELIMINATION, pendingEliminationId: id, votingReveal: false })` for BOTH online and offline. No branching needed — same codepath, one `set()` call, one sync trigger.

**Files:** `VotingScreen.jsx`, `EliminationScreen.jsx`
Replace all `if (isOnline) { setState } else { action1(); action2() }` with single `atomicTransition({...})` calls.

---

## ROOT CAUSE 3: WIN_CHECK Race Condition

**File:** `src/App.jsx:89-145`

Remote players have a 5-second fallback that locally evaluates win conditions. But:
- Remote's `assignments` array is incomplete (no roles for other players)
- `winCondition.js` assumes complete assignments → wrong winner computed
- If host's GAME_OVER sync arrives after fallback fires, state conflicts

### Fix:
1. Remote fallback should NOT evaluate win conditions locally — it doesn't have the data
2. Instead, increase timeout to 8s and if still stuck, show "Waiting for host..." UI rather than computing locally
3. Add a phase guard inside the timeout: `if (useGameStore.getState().phase !== PHASES.WIN_CHECK) return;`

---

## ROOT CAUSE 4: Duplicate/Shadow State

### `firstEliminatedPlayerId` vs `stats.firstEliminated`
**File:** `src/store/gameStore.js:94,405`
Same concept stored twice. Code checks one but sets the other.

### `basePointsAwarded` — dead code
**File:** `src/store/gameStore.js:95`
Initialized, reset, persisted, but never set to `true` by any store action. Only set in `GameOverScreen.jsx` via direct `setState`. This means:
- It's not synced to Firebase (not in sync trigger)
- Remote players' `GameOverScreen` tries to award points locally

### Fix:
1. Remove `firstEliminatedPlayerId` from top-level state; use `stats.firstEliminated` everywhere
2. Move `basePointsAwarded` logic INTO the store's `setWinner` action — award base points there, not in the component. This ensures it runs once, on host only, and syncs via the normal pipeline

---

## ROOT CAUSE 5: Unsafe Type Coercion (parseId)

Player IDs are sometimes numbers (local players from settingsStore), sometimes strings (Firebase UIDs for remote players). `parseId()` converts strings to numbers when possible, but this creates inconsistencies.

### Where it breaks:
- `ghostResolver.js:17` — `[1,2,3].includes("1")` = FALSE
- `voteCounter.js:52-54` — tally keys are strings, leaders mapped through parseId
- `duelistResolver.js:50` — comparing parsed IDs of different source types
- `loversResolver.js:15` — hard-coded `===` comparison without parseId

### Fix:
**File:** `src/engine/utils.js`
Normalize ALL IDs to strings at the boundary (when entering the system). Add:
```js
export function normalizeId(id) { return String(id); }
```
Apply in `roleAssigner.js` (when creating assignments), `roomManager.js` (when receiving Firebase data), and `settingsStore.js` (when creating players).

---

## ROOT CAUSE 6: Critical Engine Bugs

### A. Whitehat guess: `undefined === undefined` = TRUE
**File:** `src/engine/powerResolver.js:19`
If `state.wordPair` is undefined, the guess is accidentally marked correct.
**Fix:** Add guard: `if (!state.wordPair?.civilian) return { correct: false };`

### B. Zero-vote tally returns TIE with empty `tied: []`
**File:** `src/engine/voteCounter.js:47`
Triggers Goddess tie-breaking when no votes were cast.
**Fix:** Return `{ result: 'NO_VOTES' }` and handle in VotingScreen.

### C. roleAssigner silent partner failure
**File:** `src/engine/roleAssigner.js:62-78`
If only 1 Lover assigned, partnerId is never set — no warning.
**Fix:** Add warning when pair roles have odd count.

### D. rollFalafelEffect non-deterministic
**File:** `src/engine/powerResolver.js:41`
Host rolls locally, result not synced. Remote diverges.
**Fix:** Roll on host, store result in state, sync to remote.

---

## ROOT CAUSE 7: Action Loss on Error

**File:** `src/hooks/useMultiplayer.js:62-67`
`processAction` clears the action from Firebase BEFORE handling it. If `handleRemoteAction` throws, the action is permanently lost.

### Fix:
Reverse the order — handle first, clear on success:
```js
try {
    handleRemoteAction(action);
    await clearAction(roomCode, uid);
} catch (err) {
    console.error('Action processing failed, will retry:', err);
    // Don't clear — action stays in Firebase for retry
}
```

---

## ROOT CAUSE 8: Overlapping Sync Effects

**File:** `src/hooks/useMultiplayer.js:130-165`
Two separate effects both call `syncToFirebase`:
- Effect 1 (line 130): syncs on phase change
- Effect 2 (line 142): syncs on store subscription

Every phase change triggers BOTH, causing duplicate writes.

### Fix:
Remove Effect 1 entirely. Effect 2's subscription already catches phase changes (line 148: `state.phase !== prevState.phase`). The hash-based approach from Root Cause 1 also deduplicates automatically.

---

## ROOT CAUSE 9: Component-Level Game Logic

Point awarding, win checking, and some phase transitions live in screen components instead of the store. This means:
- Logic runs on both host AND remote (no gate)
- Logic depends on React render timing
- Logic is duplicated or fragmented across files

### Where:
- `GameOverScreen.jsx:113-142` — awards base points
- `App.jsx:89-145` — evaluates win conditions
- `VotingScreen.jsx:188-249` — decides phase transitions

### Fix (incremental):
1. Move base point awarding into `setWinner()` in `gameStore.js`
2. Keep WIN_CHECK evaluation in App.jsx but add `isHost` gate — remote should NEVER evaluate locally
3. Keep phase transitions in VotingScreen but unify the codepath (Root Cause 2 fix)

---

## ROOT CAUSE 10: Layout Instability (CLS)

Components shift during rendering, state updates, and transitions. Previously applied min-height fixes and whitespace-nowrap help, but the underlying architectural pattern is still fragile.

### Remaining CLS sources after prior fixes:

**A. Conditional rendering adds/removes DOM elements**
Screens use `{condition && <div>}` which inserts/removes elements, pushing siblings. Industry practice: always render the element but control visibility with `opacity: 0` + `pointer-events: none` or `visibility: hidden`.

**B. AnimatePresence children with different heights**
VotingScreen's justVoted/ghostVote/normalVote views have different DOM sizes. When swapping, the container height jumps.
**Fix:** Wrap in a fixed min-height container. Already applied to some — verify ALL AnimatePresence blocks across screens.

**C. Staggered animations without pre-reserved space**
Player lists, winner cards, and vote buttons animate in sequentially. Each entry grows the container.
**Fix:** Already applied fade-only to LobbyScreen. Apply same pattern to remaining staggered lists (vote candidate buttons in VotingScreen line 846-867).

**D. No CSS containment**
No screen uses `contain: layout` or `contain: content` to isolate reflow boundaries.
**Fix:** Add to each screen's root container:
```css
.screen-container { contain: layout style; }
```
This prevents layout changes inside a screen from affecting anything outside it.

**E. Vote reveal cards — scaleX collapse**
Already fixed with wrapper divs (minHeight: 90px). Verify fix is working in production.

**F. Global strategy: `position: fixed; inset: 0` on ALL screens**
Every screen already uses `className="fixed inset-0"` which takes it out of document flow. This is the correct approach — screens can't affect each other. The remaining shifts are WITHIN screens (conditional children, staggered lists). Focus fixes inside each screen's content area.

### Implementation checklist:
1. Audit every `<AnimatePresence>` block — ensure parent has `min-height`
2. Audit every `{condition && <Component>}` — switch to visibility-based hiding for layout-affecting elements
3. Add `contain: layout style` to all screen root containers in `index.css`
4. Verify VotingScreen vote reveal cards have stable grid (wrapper div fix)
5. Add `font-variant-numeric: tabular-nums` to ALL numeric displays (timer already done; check points, vote counts)

---

## PRIORITY ORDER

| Priority | Root Cause | Impact | Effort |
|----------|-----------|--------|--------|
| **P0** | #1 Asymmetric sync | All multiplayer bugs | Medium |
| **P0** | #3 WIN_CHECK race | Wrong winner on remote | Low |
| **P0** | #6A Whitehat undefined bug | Accidental wins | Low |
| **P0** | #10 Layout instability | Visual jank on all screens | Medium |
| **P1** | #2 Dual mutation paths | Cascading bugs on changes | Medium |
| **P1** | #7 Action loss | Lost votes/clues | Low |
| **P1** | #8 Overlapping sync effects | Duplicate writes, races | Low |
| **P1** | #4 Shadow state | Points miscalculation | Low |
| **P2** | #5 Type coercion | Subtle comparison bugs | Medium |
| **P2** | #6B-D Engine bugs | Edge case failures | Low |
| **P2** | #9 Component game logic | Double execution | Medium |

---

## Files Modified (for P0 + P1 fixes)

| File | Changes |
|------|---------|
| `src/firebase/gameSync.js` | Mirror extract/merge; add roundMemePlayerId to merge; deep-merge specialState |
| `src/hooks/useMultiplayer.js` | Hash-based sync trigger; remove duplicate effect; fix action processing order |
| `src/App.jsx` | Add isHost gate to WIN_CHECK; add phase guard in timeout; remove local eval for remote |
| `src/store/gameStore.js` | Add `atomicTransition` action; move point awarding into `setWinner`; remove shadow state |
| `src/screens/VotingScreen.jsx` | Use `atomicTransition`; verify CLS fixes on vote reveal + candidate buttons |
| `src/screens/EliminationScreen.jsx` | Use `atomicTransition`; verify badge zone CLS fix |
| `src/engine/powerResolver.js` | Guard whitehat guess against undefined wordPair |
| `src/index.css` | Add `contain: layout style` to screen containers |
| All screen files | Audit AnimatePresence min-heights; audit conditional rendering for CLS |

## Verification
1. `npx vite build` passes
2. Multiplayer test: host + joinee play full game → no desync, elimination works, game over shows correctly on both
3. Test special roles: Whitehat guess, Goddess tie-break, Lovers elimination chain
4. Test disconnect/reconnect: game recovers without stuck screens
