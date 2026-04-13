# UNDERCOVER — COMPLETE TEST CASE SPECIFICATION
## All Roles · All Mechanics · All Edge Cases
## Feed to AI agent or use as manual QA checklist

---

## HOW TO USE THIS FILE

Each section covers one role or system.
Every test case has:
- **ID** — unique reference code
- **Setup** — preconditions before the test
- **Action** — what happens
- **Expected** — what the correct outcome is
- **Edge/Risk** — why this case is worth testing

Severity labels:
- `[CRITICAL]` — game-breaking if wrong
- `[MAJOR]` — wrong outcome, gameplay impacted
- `[MINOR]` — cosmetic or UX issue

---

---
# SECTION 1 — CIVILIAN
---

**CIV-01** `[CRITICAL]`
Setup: 6 players, 1 Undercover, no optional roles.
Action: All non-Civilian players are eliminated. Only Civilians remain.
Expected: Civilians win. Game over screen shows winner === 'civilians'.
Edge: Win condition fires correctly when Undercover is the last eliminated.

**CIV-02** `[CRITICAL]`
Setup: 6 players, 1 Undercover, 1 Mr. White Hat, no other roles.
Action: Undercover is eliminated. Mr. White Hat is still active.
Expected: Game does NOT end. Civilians must also eliminate Mr. White Hat.
Edge: Win condition requires both Undercover AND White Hat gone.

**CIV-03** `[MAJOR]`
Setup: 4 players, 1 Undercover. 2 Civilians remain after eliminations.
Action: Win check runs.
Expected: activeUndercoverCount > 0 so game continues. No winner yet.
Edge: Undercover win requires exactly 2 or fewer active players remaining.

**CIV-04** `[MAJOR]`
Setup: 6 players. A Civilian is eliminated in round 1.
Action: EliminationScreen shows eliminated player's role card.
Expected: Card shows 'CIVILIAN', civilian blue color, civilian word.
Edge: Role card renders correctly for the most common elimination scenario.

**CIV-05** `[MINOR]`
Setup: Civilians win. 3 Civilians survived.
Action: GameOverScreen renders.
Expected: Each surviving Civilian receives +2 base points. Eliminated Civilians receive 0.
Edge: Base points only go to survivors, not everyone on Civilian team.

**CIV-06** `[MAJOR]`
Setup: 4 players minimum (game minimum).
Action: Host tries to start game with 3 players.
Expected: START GAME button is disabled. Cannot start below 4 players.
Edge: Player count minimum enforced at settings level.

---

---
# SECTION 2 — UNDERCOVER
---

**UND-01** `[CRITICAL]`
Setup: 6 players, 1 Undercover. 2 active players remain — 1 Undercover, 1 Civilian.
Action: Win check runs.
Expected: Undercover wins. winner === 'undercover'. Game over immediately.
Edge: Core win condition — Undercover survives to final 2.

**UND-02** `[CRITICAL]`
Setup: 6 players, 2 Undercoverers (undercoverCount = 2). Both survive to final 3.
Action: Win check runs with 3 active players (2 Undercover, 1 Civilian).
Expected: Undercover wins — they outnumber or match Civilians. winner === 'undercover'.
Edge: Multi-Undercover win condition.

**UND-03** `[CRITICAL]`
Setup: 6 players, 2 Undercoverers. One Undercover is eliminated.
Action: Win check runs. 1 Undercover + 3 Civilians remain.
Expected: Game continues. One Undercover alive is enough — they just need to reach final 2.
Edge: Partial Undercover team elimination does not end the game.

**UND-04** `[MAJOR]`
Setup: 2 Undercoverers in the game.
Action: Role reveal for both Undercover players.
Expected: Both see 'UNDERCOVER' role and the same undercover word.
Neither player is told the other Undercover's identity.
Edge: Multiple Undercoverers do not know each other — verify no partner ID shown.

**UND-05** `[MAJOR]`
Setup: Undercover wins. 2 active players remain.
Action: GameOverScreen renders.
Expected: Surviving Undercover players receive +10 base points each.
Edge: Multi-Undercover: only surviving (non-eliminated) Undercoverers get points.

**UND-06** `[MINOR]`
Setup: Undercover is eliminated in round 2.
Action: EliminationScreen shows Undercover's role card.
Expected: Card shows 'UNDERCOVER', Mr_Black.png artwork, danger red color, undercover word revealed.
Edge: The table finally sees the undercover word — verify it is shown clearly.

**UND-07** `[MAJOR]`
Setup: 6 players, undercoverCount set to 3 (borderline illegal).
Action: balanceChecker runs with 6 players, undercoverCount 3.
Expected: status === 'illegal'. undercoverCount > floor(6/2)-1 = 2.
Edge: Maximum Undercover count enforced.

---

---
# SECTION 3 — MR. WHITE HAT
---

**MWH-01** `[CRITICAL]`
Setup: Mr. White Hat is enabled. Role is assigned.
Action: White Hat sees their role reveal screen.
Expected: Role name shown. Word display shows "???" or "NO WORD". No civilian word is shown.
Edge: White Hat has NO word — must not receive one accidentally.

**MWH-02** `[CRITICAL]`
Setup: White Hat is voted out. Guess screen appears.
Action: White Hat types the exact civilian word (case-insensitive match).
Expected: White Hat wins alone. winner === 'whitehat'. Game ends immediately. All other players lose.
Edge: Solo win condition — must override Civilian win.

**MWH-03** `[CRITICAL]`
Setup: White Hat is voted out. Guess screen appears.
Action: White Hat types a wrong word.
Expected: "WRONG" flash shown. White Hat is eliminated normally. Game continues without White Hat.
Edge: Incorrect guess — White Hat does not get another attempt.

**MWH-04** `[MAJOR]`
Setup: White Hat is voted out. Guess screen appears.
Action: White Hat types the correct word with different casing e.g. "BIRYANI" when answer is "Biryani".
Expected: Correct. Case-insensitive comparison must pass.
Edge: Casing edge case.

**MWH-05** `[MAJOR]`
Setup: White Hat is voted out. Guess screen appears.
Action: White Hat types correct word with leading/trailing spaces e.g. " Biryani ".
Expected: Correct. Trim applied before comparison.
Edge: Whitespace edge case.

**MWH-06** `[CRITICAL]`
Setup: White Hat survives to final 2 alongside Undercover.
Action: Win check runs.
Expected: Undercover wins — White Hat at final 2 does not trigger a solo win.
White Hat solo win ONLY happens via correct guess on elimination.
Edge: White Hat survival to final 2 is NOT a win condition in this implementation.

**MWH-07** `[MAJOR]`
Setup: White Hat + Duelists both enabled. 6 players.
Action: balanceChecker runs.
Expected: status === 'warning'. Message about White Hat + Duelists difficulty shown.
Edge: Known difficult combination flagged.

**MWH-08** `[MAJOR]`
Setup: White Hat wins with correct guess.
Action: GameOverScreen renders.
Expected: White Hat receives +6 points. No other player receives base team points.
Edge: Solo win — only White Hat is rewarded.

**MWH-09** `[MINOR]`
Setup: White Hat is eliminated. Guess screen shown.
Action: Host accidentally reloads the page before guess is submitted.
Expected: On reload, phase === 'WHITEHAT_GUESS' and pendingEliminationId is set.
Guess screen resumes correctly.
Edge: Persistence during power phase.

---

---
# SECTION 4 — JOY FOOL
---

**JOY-01** `[CRITICAL]`
Setup: Joy Fool enabled. Joy Fool is the very first player eliminated in round 1.
Action: eliminatePlayer fires. firstEliminatedPlayerId is null before this call.
Expected: firstEliminatedPlayerId set to Joy Fool's ID. +4 points awarded immediately.
EliminationScreen shows "+4 FIRST BLOOD" badge for 2 seconds.
Edge: Core bonus condition.

**JOY-02** `[CRITICAL]`
Setup: Another player is eliminated first in round 1. Joy Fool is eliminated in round 2.
Action: Joy Fool eliminated. firstEliminatedPlayerId is already set to someone else.
Expected: Joy Fool receives 0 bonus points. No badge shown. Normal elimination.
Edge: Bonus is only for FIRST elimination in the entire game — not just their own death.

**JOY-03** `[MAJOR]`
Setup: Joy Fool is first eliminated. Civilians eventually win.
Action: GameOverScreen renders.
Expected: Joy Fool has 4 points from First Blood bonus.
Civilians who survived get +2 base points.
Joy Fool (eliminated) gets 0 base points but keeps the +4.
Final Joy Fool score = 4.
Edge: Bonus points persist even though Joy Fool is not a survivor.

**JOY-04** `[MAJOR]`
Setup: Joy Fool role reveal.
Action: Player views their role screen.
Expected: Role shown, civilian word shown. NO prediction screen appears.
Prediction mechanic has been removed — verify it is gone entirely.
Edge: Old mechanic must not exist in any form.

**JOY-05** `[MINOR]`
Setup: Two players with Joy Fool somehow (should be impossible — only 1 assigned).
Action: roleAssigner runs.
Expected: Exactly 1 Joy Fool assigned. Cannot have 2.
Edge: Role uniqueness constraint.

**JOY-06** `[MAJOR]`
Setup: Joy Fool is first eliminated. Undercover wins the game.
Action: GameOverScreen renders.
Expected: Joy Fool still has +4 from First Blood. Undercover players get +10.
Joy Fool earned their bonus — it is not tied to their team's win.
Edge: Bonus is unconditional — does not depend on who wins.

---

---
# SECTION 5 — THE BOOMERANG
---

**BOM-01** `[CRITICAL]`
Setup: Boomerang is active. Round 1 voting. 3 players vote for Boomerang, 2 vote for Player X.
Action: Votes tallied. Boomerang has majority.
Expected: All 3 votes against Boomerang are redirected to the 3 voters.
New tally: 3 voters each have 1 vote against them.
Player with most redirected votes is eliminated. Boomerang survives.
Edge: Core redirect mechanic.

**BOM-02** `[CRITICAL]`
Setup: Boomerang redirect results in 3 voters all getting 1 vote each (tie among redirected).
Action: Retally after redirect. Three-way tie.
Expected: Normal tie resolution activates — Goddess decides if alive, else revote.
Boomerang still survives regardless of tie outcome.
Edge: Redirect creating a tie — must not skip to Boomerang elimination.

**BOM-03** `[CRITICAL]`
Setup: Boomerang's power was used in round 1 and they survived. Round 2 voting. Boomerang gets majority again.
Action: Votes tallied.
Expected: Power is spent — Boomerang is eliminated normally. No redirect.
Edge: One-time use — second majority is fatal.

**BOM-04** `[MAJOR]`
Setup: Boomerang is voted out. PowerScreen shows.
Action: Announcement screen displays.
Expected: Shows "THE BOOMERANG — [N] votes bounce back" then redirected tally.
Shows who is actually being eliminated (the voter with most redirected votes).
Edge: UI must make the redirect clear to the whole table.

**BOM-05** `[MAJOR]`
Setup: Only 2 votes cast against Boomerang (minimum majority in a small game).
Action: Redirect fires. 2 voters each get 1 vote redirected back.
Expected: Tie between the 2 voters. Tie resolution activates.
Edge: Minimum redirect case — 2 voters, each gets 1 redirected vote.

**BOM-06** `[MAJOR]`
Setup: Boomerang + Revenger both enabled.
Action: balanceChecker runs.
Expected: status === 'warning'. Message about back-to-back elimination powers.
Edge: Known chaotic combination flagged.

**BOM-07** `[MINOR]`
Setup: Boomerang's redirect causes a player to be eliminated.
Action: That eliminated player was a Duelist.
Expected: Duelist point logic runs normally for the redirected elimination.
The redirect victim is treated as a normal elimination — all elimination powers still fire.
Edge: Redirect does not bypass elimination power triggers.

---

---
# SECTION 6 — GODDESS OF JUSTICE
---

**GOD-01** `[CRITICAL]`
Setup: Goddess is alive. Voting ends in a tie between Player A and Player B.
Action: Tie detected.
Expected: Goddess resolution screen appears. Device passed to Goddess.
Goddess taps one player. That player is eliminated. No revote.
Edge: Core tiebreaker mechanic while Goddess is active.

**GOD-02** `[CRITICAL]`
Setup: Goddess has been eliminated in round 2. Round 3 voting ends in a tie.
Action: Tie detected. goddessAlive check runs.
Expected: Goddess resolution screen STILL appears. Device passed to eliminated Goddess player.
She still chooses who is eliminated. Power persists after death.
Edge: Persistent power — the critical behavior difference from old implementation.

**GOD-03** `[MAJOR]`
Setup: Round 1 starts. Goddess of Justice is in the game.
Action: Game transitions from ROLE_REVEAL to DESCRIPTION.
Expected: A public announcement screen shows before discussion:
"[Goddess Player Name] is the GODDESS OF JUSTICE."
Everyone at the table now knows her identity.
Edge: Public identity reveal — must fire exactly once at game start.

**GOD-04** `[MAJOR]`
Setup: Goddess is alive. Three-way tie in voting.
Action: Goddess resolution screen appears.
Expected: All three tied players shown as options. Goddess taps one. Only that player eliminated.
Edge: Three-way tie — all tied options shown, not just two.

**GOD-05** `[CRITICAL]`
Setup: Goddess herself is one of the tied players.
Action: Tie resolution screen appears. Goddess must decide.
Expected: The screen shows all tied players including Goddess herself as an option.
Goddess can choose to eliminate herself if she wants.
Edge: Goddess can break a tie that includes her own name.

**GOD-06** `[MAJOR]`
Setup: Goddess is eliminated. Tie occurs. Device passed to Goddess.
Action: Goddess player is shown the tie resolution screen (they are eliminated).
Expected: Screen clearly labels "GODDESS DECIDES — even from beyond." 
The eliminated player's screen must not look like an active player screen.
Edge: UX clarity — eliminated player receiving device needs context.

**GOD-07** `[MINOR]`
Setup: Goddess + multiple Undercoverers (undercoverCount >= ceil(players/3)).
Action: balanceChecker runs.
Expected: status === 'illegal'. Cannot start.
Edge: Illegal combination blocked at settings level.

**GOD-08** `[MAJOR]`
Setup: Goddess + undercoverCount = 2 (below illegal threshold).
Action: balanceChecker runs.
Expected: status === 'warning'. Message about tie advantage for Undercover team.
Edge: Sub-illegal warning still shown.

---

---
# SECTION 7 — THE GHOST
---

**GHO-01** `[CRITICAL]`
Setup: Ghost player is eliminated in round 2.
Action: Round 3 voting begins.
Expected: Ghost player appears in the voter list with 👻 indicator.
Ghost casts their vote openly alongside active players.
Ghost vote counts equally.
Edge: Core Ghost mechanic — continues voting after death.

**GHO-02** `[CRITICAL]`
Setup: Ghost is eliminated. Round 3 voting candidate list shown.
Action: Players see who they can vote for.
Expected: Ghost player does NOT appear as a voting candidate.
Can vote but cannot be voted out again.
Edge: Ghost is voter not candidate — must be in voter list, not candidate list.

**GHO-03** `[MAJOR]`
Setup: Ghost is eliminated. Their ghost vote contributes to eliminating the Undercover.
Action: Undercover is eliminated. Win check runs. Civilians win.
Expected: ghostSealedTheWin === true in game stats.
GameOverScreen shows Ghost winner card with "THE GHOST SEALED IT" label.
Edge: Ghost contribution tracked for special GameOver display.

**GHO-04** `[MAJOR]`
Setup: Ghost vote phase used to exist as PHASES.GHOST_VOTE.
Action: Search codebase for PHASES.GHOST_VOTE.
Expected: Phase does not exist. No component renders for this phase.
advancePhase never transitions to GHOST_VOTE.
Edge: Old mechanic fully removed — verify no dead phase references.

**GHO-05** `[MAJOR]`
Setup: Ghost is eliminated. Multiple subsequent rounds occur.
Action: Ghost votes in rounds 3, 4, and 5.
Expected: Ghost appears in voter list every round until game ends.
Ghost votes are recorded and tallied each round.
Edge: Ghost persists across multiple rounds — not just one.

**GHO-06** `[MINOR]`
Setup: Ghost + Falafel Vendor both enabled.
Action: balanceChecker runs.
Expected: status === 'warning'. Message about complex vote interactions.
Edge: Known complex combination flagged.

**GHO-07** `[MAJOR]`
Setup: Falafel effect THE_TARGET applied to a player. Ghost also votes against that player.
Action: Votes tallied.
Expected: Ghost's vote is also doubled by THE_TARGET effect (each vote against target counts as 2).
Edge: Ghost votes are subject to Falafel vote modifiers same as any vote.

---

---
# SECTION 8 — THE LOVERS
---

**LOV-01** `[CRITICAL]`
Setup: Lovers enabled. 6 players. Lover A is voted out in round 2.
Action: eliminatePlayer(loverA.id) fires.
Expected: Lover A eliminated. Immediately and automatically, Lover B is also eliminated.
No choice screen. No confirmation. Both gone in same round.
Edge: Auto-elimination — the defining mechanic change.

**LOV-02** `[CRITICAL]`
Setup: Lovers role reveal. Lover A sees their screen.
Action: After role + word, second private screen shown.
Expected: Hold-to-reveal (800ms). Screen shows:
"YOUR PARTNER IS: [Lover B Name]
If either of you is eliminated, you both fall instantly."
Auto-locks after 10 seconds.
Edge: Partners know each other — verify partner name shown correctly.

**LOV-03** `[MAJOR]`
Setup: Lover B sees their role reveal second screen.
Action: Screen shows partner name.
Expected: Shows Lover A's name as partner. Symmetric — each knows the other.
Edge: Cross-reference correct — A knows B, B knows A.

**LOV-04** `[CRITICAL]`
Setup: Both Lovers are active. Lover A is eliminated by Boomerang redirect (not direct vote).
Action: Boomerang redirect eliminates Lover A.
Expected: Auto-elimination of Lover B still fires.
The auto-elimination must trigger regardless of HOW Lover A was eliminated.
Edge: Auto-elimination fires for any elimination cause — vote, redirect, Revenger pick, etc.

**LOV-05** `[CRITICAL]`
Setup: Lovers enabled with 4 players.
Action: Host tries to enable Lovers toggle in SettingsScreen.
Expected: Toggle is disabled. Tooltip shows "Requires 5+ players."
balanceChecker returns status === 'illegal'.
Edge: Player count gate enforced in UI.

**LOV-06** `[MAJOR]`
Setup: Lover A is eliminated. Lover B is auto-eliminated immediately after.
Action: EliminationScreen flow.
Expected: First shows Lover A's elimination card normally.
Then automatically shows Lover B's card with subtitle "THEIR LOVER FALLS WITH THEM."
Both cards shown before advancing to win check.
Edge: Two sequential elimination cards — verify second one auto-shows without user input.

**LOV-07** `[MAJOR]`
Setup: Lover B is auto-eliminated after Lover A. Lover B was the Revenger.
Action: Lover B auto-elimination fires.
Expected: Revenger power does NOT fire for auto-eliminated Lover.
Auto-elimination is not a "vote-triggered" elimination — no revenge pick.
Edge: Auto-elimination bypasses elimination power triggers for Revenger.

**LOV-08** `[MAJOR]`
Setup: Lovers are the last 2 active players. Win check runs.
Action: checkWinConditions called.
Expected: If one Lover is Undercover team (Duelist B or Undercover), Undercover wins.
If both are Civilian team, Civilians win.
Edge: Lovers' team assignment determines who wins at final 2.

**LOV-09** `[MINOR]`
Setup: FIGHT_ON button anywhere in codebase.
Action: Search for 'FIGHT_ON', 'FALL_TOGETHER', 'sacrifice'.
Expected: None found in any active code path. Old mechanic fully removed.
Edge: Old sacrifice screen must not exist.

---

---
# SECTION 9 — MR. MEME (ROUND MODIFIER)
---

**MEM-01** `[CRITICAL]`
Setup: Mr. Meme enabled. Round 2 starts.
Action: startNewRound() fires.
Expected: roundMemePlayerId is randomly set to one of the active players.
Announcement banner shown at start of round: "[Name] must describe using gestures only."
Edge: Core round modifier — fires every round.

**MEM-02** `[CRITICAL]`
Setup: Mr. Meme selected player's turn comes in DescriptionScreen.
Action: Their turn begins.
Expected: Clue input field is HIDDEN. Timer is HIDDEN.
Large text shows "USE GESTURES ONLY."
DONE button ends their turn normally.
Edge: No speaking/typing for the Meme player — verify inputs are removed.

**MEM-03** `[MAJOR]`
Setup: Mr. Meme enabled. Round 1.
Action: roleAssigner runs.
Expected: NO player has role === 'mrmeme' in assignments.
Mr. Meme is not a role — it is a round modifier stored in roundMemePlayerId.
Edge: Mr. Meme must not appear as a role in assignments array.

**MEM-04** `[MAJOR]`
Setup: Mr. Meme round modifier active. Meme player is eliminated mid-game.
Action: Next round starts. startNewRound() picks new Meme player.
Expected: The eliminated player is excluded from the pool.
Only active (non-eliminated) players can be picked.
Edge: Eliminated players excluded from Meme selection.

**MEM-05** `[MAJOR]`
Setup: THAT'S NOT A MEME button anywhere in codebase.
Action: Search for challenge button, meme format challenge, 50% agreement mechanic.
Expected: Not found. Old challenge mechanic fully removed.
Edge: Old Mr. Meme mechanic must not exist.

**MEM-06** `[MINOR]`
Setup: Mr. Meme enabled in settings.
Action: Settings card shown.
Expected: Card shows note: "Only activate if all players can physically see each other."
Edge: Physical presence requirement communicated to host.

**MEM-07** `[MAJOR]`
Setup: Mr. Meme enabled. Only 1 active player remains (edge case near game end).
Action: startNewRound() tries to pick Meme player.
Expected: If only 1 active player exists, they are the Meme player.
Game should not crash with a single-player pool.
Edge: Minimum pool size — 1 active player.

---

---
# SECTION 10 — FALAFEL VENDOR
---

**FAL-01** `[CRITICAL]`
Setup: Falafel Vendor is active and alive. Round 3 starts.
Action: Before discussion, Vendor player picker shown.
Expected: Vendor selects a target. rollFalafelEffect() called.
Effect stored in falafelEffect. Table sees "[Vendor] gave a falafel to [Target]."
Effect type NOT revealed yet (unless GOLDEN_SEED or BURNT_BILL).
Edge: Core falafel flow — pick, roll, hide.

**FAL-02** `[CRITICAL]`
Setup: rollFalafelEffect() called 1000 times.
Action: Collect all returned values.
Expected: Only these 6 values appear: 'SHIELD', 'GOLDEN_SEED', 'DOUBLE_VOTE', 'FOOD_POISON', 'BURNT_BILL', 'THE_TARGET'.
Approximately 50% protective, 50% sabotage.
Each of the 3 options within each bucket appears roughly equally.
Edge: Roll distribution — valid values only, no undefined.

**FAL-03** `[CRITICAL]`
Setup: falafelEffect === 'SHIELD'. Target receives majority votes this round.
Action: Votes tallied.
Expected: Target's elimination nullified. Second-highest voted player eliminated instead.
Reveal banner: "🛡️ [Target] is PROTECTED — [Second Name] eliminated instead."
Edge: Shield nullifies majority — the eliminated player changes.

**FAL-04** `[MAJOR]`
Setup: falafelEffect === 'SHIELD'. Target has majority. Second place is a tie between two players.
Action: Shield triggers. Second place tied.
Expected: Normal tie resolution activates for the two second-place players.
Shield still protects the target — only second-place players are in the tie.
Edge: Shield + second-place tie — tie resolution must NOT include the shielded player.

**FAL-05** `[CRITICAL]`
Setup: falafelEffect === 'GOLDEN_SEED'. Vendor picks target.
Action: Effect stored and effect fires immediately.
Expected: Target receives +2 points instantly, before discussion begins.
Banner shown: "🥙 [Name] received a Golden Falafel +2 pts."
pointsLog entry created.
Edge: Immediate effect — points fire at pick time, not vote time.

**FAL-06** `[CRITICAL]`
Setup: falafelEffect === 'BURNT_BILL'. Vendor picks target.
Action: Effect fires immediately.
Expected: Target loses -2 points instantly, before discussion begins.
Banner shown: "🥙 [Name] received a Burnt Falafel −2 pts."
Target's points can go negative.
Edge: Immediate deduction — verify negative points allowed.

**FAL-07** `[CRITICAL]`
Setup: falafelEffect === 'DOUBLE_VOTE'. Target casts their vote.
Action: Target votes for Player X.
Expected: Two vote entries recorded: both targeting Player X, both with source: 'falafel_double'.
Vote reveal shows "[Target]'s vote counted DOUBLE."
Edge: Double vote creates 2 entries — tally must count both.

**FAL-08** `[CRITICAL]`
Setup: falafelEffect === 'FOOD_POISON'. Voting round begins.
Action: Voter order reaches target player's turn.
Expected: Target's turn is skipped entirely. No vote button shown.
Display: "[Name] cannot vote this round 🤢."
Zero vote entries recorded for this player.
Edge: Skipped voter — no entry in votes array.

**FAL-09** `[CRITICAL]`
Setup: falafelEffect === 'THE_TARGET'. Voting ends. 3 players voted against target, 1 against someone else.
Action: tallyVotes called with THE_TARGET flag.
Expected: Target's 3 votes become 6 (each doubled). Other player keeps 1 vote.
Target is eliminated.
Edge: Vote doubling in tally — verify multiplication applied before comparison.

**FAL-10** `[MAJOR]`
Setup: Falafel Vendor is eliminated.
Action: eliminatePlayer fires. Subsequent rounds run.
Expected: No falafel picker appears in subsequent rounds. Vendor is gone.
No falafelTarget or falafelEffect set in those rounds.
Edge: Vendor elimination stops the falafel mechanic.

**FAL-11** `[MAJOR]`
Setup: Falafel Vendor is active. Round starts. Effect is THE_TARGET on Player A.
THE_TARGET doubles votes. Player A also has Ghost voting for them (Ghost casts 1 vote against A).
Action: Tally runs.
Expected: Ghost's 1 vote against A is also doubled to 2 by THE_TARGET effect.
All votes against the target are doubled, including Ghost votes.
Edge: THE_TARGET applies to all vote sources.

**FAL-12** `[MAJOR]`
Setup: Falafel Vendor and their role. roles.js check.
Action: Read falafelvendor.team in roles.js.
Expected: team === 'civilian'. Not 'undercover'.
Edge: Team was changed in previous rewrite — verify correct value persists.

**FAL-13** `[MINOR]`
Setup: Falafel Vendor enabled with 3 players.
Action: balanceChecker runs.
Expected: No falafel-specific block. Vendor requires 4+ players — verify gate exists.
Edge: Minimum player count for Vendor.

---

---
# SECTION 11 — THE REVENGER
---

**REV-01** `[CRITICAL]`
Setup: Revenger is voted out. PowerScreen shows.
Action: Device passed to Revenger. They see active player list.
Expected: Revenger taps one player (their target).
Target is immediately eliminated — no vote, no confirmation.
Both Revenger and target appear on EliminationScreen sequentially.
Edge: Core revenge mechanic — immediate, no vote.

**REV-02** `[CRITICAL]`
Setup: Revenger is voted out. EliminationScreen starts to render.
Action: Check state at this point.
Expected: Revenger is in pendingEliminationId, NOT yet in eliminated array.
eliminatePlayer(revengerId) has NOT been called yet.
Edge: Revenger must still be active during power resolution so they can see the player list.

**REV-03** `[CRITICAL]`
Setup: Revenger picks their target. PowerScreen resolves.
Action: eliminatePlayer calls fire.
Expected: Order is:
1. eliminatePlayer(targetId)
2. eliminatePlayer(revengerId)
3. clearPendingElimination()
4. advancePhase(ELIMINATION)
Target eliminated first, then Revenger.
Edge: Elimination order matters for Duelist points and other triggers.

**REV-04** `[MAJOR]`
Setup: Revenger is eliminated. Player list shown. Revenger has 5 options.
Action: Check the player list.
Expected: Revenger's own name does NOT appear. Cannot pick themselves.
Edge: Self-selection guard.

**REV-05** `[MAJOR]`
Setup: Revenger picks the Lover as their target.
Action: Target Lover is eliminated via Revenger power.
Expected: Auto-elimination of Lover's partner fires immediately after.
Revenger's revenge triggers the Lovers chain.
Edge: Revenge pick triggers other elimination powers.

**REV-06** `[MAJOR]`
Setup: Revenger picks the Duelist as their target.
Action: Target Duelist is eliminated.
Expected: Duelist points fire — picked Duelist gets -2, rival gets +2.
Edge: Revenge elimination counts as a normal elimination for all scoring purposes.

**REV-07** `[CRITICAL]`
Setup: Revenger enabled with 4 players.
Action: Host tries to enable Revenger in settings.
Expected: Toggle disabled. Tooltip "Requires 5+ players." Illegal combination blocked.
Edge: Minimum player count gate.

**REV-08** `[MAJOR]`
Setup: Revenger + Boomerang both enabled.
Action: balanceChecker runs.
Expected: status === 'warning'. Message about back-to-back elimination events.
Edge: Known warning combination flagged.

**REV-09** `[MAJOR]`
Setup: Revenger is eliminated. They are also the Joy Fool.
Action: Both elimination power triggers fire.
Expected: Revenger power fires (they pick a target). 
Joy Fool bonus check runs — were they the first eliminated? If yes, +4 awarded.
Both powers fire correctly. Not mutually exclusive.
Edge: Multiple role properties on one player — both must resolve.

---

---
# SECTION 12 — THE DUELISTS
---

**DUE-01** `[CRITICAL]`
Setup: Duelists enabled. Role reveal for Duelist A.
Action: Second private screen shown after role reveal.
Expected: Hold-to-reveal (800ms). Shows:
"YOUR RIVAL IS: [Duelist B Name]
The first of you eliminated loses 2 points.
The other gains 2 points."
Auto-locks after 10 seconds.
Edge: Duelists know each other — verify rival name shown.

**DUE-02** `[CRITICAL]`
Setup: Duelist A is eliminated in round 3. Duelist B is still active.
Action: eliminatePlayer(duelistA.id) fires.
Expected: awardPoints(duelistA.id, -2, 'Duelists — Eliminated First') called.
awardPoints(duelistB.id, +2, 'Duelists — Rival Eliminated') called.
EliminationScreen shows "⚔️ DUELIST RESULT" notification for 2 seconds.
Edge: Core points mechanic fires on first Duelist elimination.

**DUE-03** `[CRITICAL]`
Setup: Duelist A eliminated (points awarded). Duelist B eliminated in round 4.
Action: eliminatePlayer(duelistB.id) fires.
Expected: rivalAlreadyEliminated === true. NO points awarded again.
The +2/-2 fires exactly once — for the first-eliminated Duelist only.
Edge: Double-fire guard — second Duelist elimination does not re-trigger.

**DUE-04** `[MAJOR]`
Setup: Both Duelists survive to game end without either being eliminated.
Action: Game ends (Civilians win or Undercover wins).
Expected: Neither Duelist receives Duelist-specific points. No -2 or +2.
They still receive base team points if they are on the winning team.
Edge: No elimination = no Duelist points awarded.

**DUE-05** `[MAJOR]`
Setup: Duelist B (Undercover team) is eliminated first.
Action: Points fire.
Expected: Duelist B gets -2. Duelist A gets +2.
Independently, if Civilians won, Duelist A (Civilian team survivor) also gets +2 base.
Duelist A total = +4.
Edge: Duelist points stack with base team points.

**DUE-06** `[CRITICAL]`
Setup: Duelists enabled with 4 players.
Action: Host tries to enable Duelists toggle.
Expected: Toggle disabled. "Requires 5+ players." Illegal block.
Edge: Minimum player count gate.

**DUE-07** `[MAJOR]`
Setup: DuelScreen.jsx exists in the codebase.
Action: Read its content.
Expected: Old duel challenge flow is gone. File contains only a Duelists reveal card for GameOverScreen.
No CHALLENGE button, no DUEL_CHALLENGE phase transitions, no duelPending state.
Edge: Old mechanic fully removed.

**DUE-08** `[MAJOR]`
Setup: Duelist A is eliminated by Revenger (not direct vote).
Action: eliminatePlayer(duelistA.id) fires via Revenger chain.
Expected: Duelist points fire normally. Cause of elimination does not matter.
Edge: Duelist points fire for any elimination source.

**DUE-09** `[MINOR]`
Setup: roleAssigner.js assigns Duelists.
Action: Check assignment objects for both Duelists.
Expected:
duelistA.duelistRivalId === duelistB.playerId
duelistB.duelistRivalId === duelistA.playerId
Cross-references are symmetric and correct.
Edge: Assignment cross-reference integrity.

---

---
# SECTION 13 — VOTING SYSTEM
---

**VOT-01** `[CRITICAL]`
Setup: 6 active players. All cast votes.
Action: Last vote submitted.
Expected: REVEAL button appears. Votes NOT automatically revealed — host taps reveal.
No vote information visible to any player before reveal.
Edge: Anti-peek — votes hidden until deliberate reveal.

**VOT-02** `[CRITICAL]`
Setup: VotingScreen is active. Phase is PHASES.VOTING.
Action: One player tries to vote for themselves.
Expected: Own name does not appear in candidate list. Self-vote impossible.
Edge: Self-vote guard.

**VOT-03** `[CRITICAL]`
Setup: Votes revealed. Player A has 3 votes, Player B has 2 votes.
Action: Tally runs.
Expected: Player A is the pendingEliminationId. Majority is clear.
advancePhase(ELIMINATION) called. pendingEliminationId set before phase change.
Edge: Standard majority — most common path.

**VOT-04** `[CRITICAL]`
Setup: Votes revealed. Player A has 2, Player B has 2. Tie. No Goddess.
Action: Tie handling.
Expected: First tie this round — revote initiated between A and B only.
tieBreakVote set to true. Message shown to table.
Edge: First-tie revote path.

**VOT-05** `[CRITICAL]`
Setup: Second tie in same round (after revote also ties). No Goddess.
Action: Tie handling.
Expected: No elimination. tieBreakVote reset. "NO ELIMINATION THIS ROUND" message.
Advance to next description round.
Edge: Second-tie no-elimination path.

**VOT-06** `[MAJOR]`
Setup: Page is reloaded mid-vote collection. All votes for current round already in store.
Action: Page reloads. Phase rehydrates as PHASES.VOTING.
Expected: allVotesCast === true. Skip straight to VOTE_REVEAL.
Do not restart vote collection.
Edge: Reload recovery during voting.

**VOT-07** `[MAJOR]`
Setup: VotingScreen renders when phase === PHASES.ELIMINATION (wrong phase somehow).
Action: Phase guard check.
Expected: VotingScreen renders nothing. advancePhase called to correct state.
Edge: Phase guard prevents mounting in wrong state.

**VOT-08** `[MAJOR]`
Setup: PHASES.GHOST_VOTE anywhere in codebase.
Action: Search for GHOST_VOTE phase.
Expected: Phase does not exist. Ghost players are in regular voter list with 👻.
Edge: Old ghost vote phase fully removed.

**VOT-09** `[CRITICAL]`
Setup: Vote reveal animation starts.
Action: All cards flip.
Expected: Framer Motion variants used. Cards flip with rotateY 90→0.
perspective: 800 set on container. 80ms stagger between cards.
No CSS transition conflicts with Framer Motion.
Edge: Smooth animation — no jank from conflicting animation systems.

**VOT-10** `[MAJOR]`
Setup: Ghost player exists. Voting round.
Action: Voter list rendered.
Expected: Ghost appears in voter list as "[Name] 👻".
Ghost does NOT appear in candidate list.
Edge: Ghost in voter list, not candidate list — two different arrays.

---

---
# SECTION 14 — ELIMINATION FLOW
---

**ELI-01** `[CRITICAL]`
Setup: EliminationScreen mounts. pendingEliminationId is set.
Action: Read elimination target.
Expected: Screen reads from pendingEliminationId in store.
Does NOT re-tally votes. Does NOT call tallyVotes() during render.
Edge: Read from store, not recompute — prevents Goddess pick being overwritten.

**ELI-02** `[CRITICAL]`
Setup: EliminationScreen mounts. pendingEliminationId is null (bug scenario).
Action: Null check fires.
Expected: Error state shown. A "Continue" button lets host advance manually.
No blank white screen. No crash.
Edge: Null guard with visible error state.

**ELI-03** `[MAJOR]`
Setup: Elimination card flip animation completes.
Action: Card face-up state visible.
Expected: Role name legible. Dark gradient overlay applied behind text.
Artwork visible at reduced opacity under text. Player name + team badge shown.
Edge: Text visibility — no role name obscured by artwork.

**ELI-04** `[CRITICAL]`
Setup: Same player eliminated twice via React 18 StrictMode double-mount.
Action: eliminatePlayer called twice with same ID.
Expected: Second call is a no-op. eliminated array contains the player exactly once.
Idempotent guard in eliminatePlayer.
Edge: StrictMode double-invoke guard.

**ELI-05** `[CRITICAL]`
Setup: EliminationScreen processes. handleProceed called.
Action: Check what power screens are triggered.
Expected: Checks in this order:
1. Is eliminated player Mr. White Hat? → WHITEHAT_GUESS
2. Is eliminated player Revenger? → REVENGER_POWER
3. Is eliminated player a Lover? → auto-eliminate partner
4. Is eliminated player a Duelist? → show points notification
5. Otherwise → WIN_CHECK
Edge: Power trigger chain — all cases covered, no missing role.

**ELI-06** `[MAJOR]`
Setup: Falafel Vendor is eliminated.
Action: EliminationScreen shows.
Expected: Role card flips and shows 'FALAFEL VENDOR', falafel cat artwork, civilian team badge.
No special power triggers (Vendor has no on-elimination power).
Team shown as 'CIVILIAN TEAM' — not Undercover.
Edge: Vendor team label is civilian — verify after previous mechanic rewrite.

---

---
# SECTION 15 — BALANCE CHECKER
---

**BAL-01** `[CRITICAL]`
Setup: 6 players, undercoverCount = 3.
Action: checkRoleBalance(['undercover'], 6, 3) called.
Expected: status === 'illegal'. undercoverCount 3 > floor(6/2)-1 = 2.
Edge: Too many Undercoverers flagged as illegal.

**BAL-02** `[CRITICAL]`
Setup: 4 players, Lovers enabled.
Action: checkRoleBalance(['lovers'], 4, 1) called.
Expected: status === 'illegal'. Lovers requires 5+ players.
Edge: Lovers player gate.

**BAL-03** `[CRITICAL]`
Setup: 6 players, undercoverCount = 2, Goddess enabled.
undercoverCount (2) >= ceil(6/3) = 2.
Action: checkRoleBalance(['goddess'], 6, 2) called.
Expected: status === 'illegal'. Goddess + high Undercover count blocked.
Edge: Illegal Goddess combination threshold.

**BAL-04** `[MAJOR]`
Setup: 6 players, undercoverCount = 2, Goddess enabled.
undercoverCount (2) < ceil(6/3) threshold.
Wait — re-check: ceil(6/3) = 2, so this IS at the threshold.
Action: Verify exact threshold boundary.
Expected: At exactly the threshold → illegal. Below → warning.
Edge: Boundary condition for Goddess illegal rule.

**BAL-05** `[MAJOR]`
Setup: White Hat and Duelists both enabled.
Action: checkRoleBalance(['whitehat', 'duelists'], 6, 1) called.
Expected: status === 'warning'. WHITEHAT_DUELISTS violation returned.
Edge: Known difficult combination warned.

**BAL-06** `[MAJOR]`
Setup: White Hat and Mr. Meme (round modifier) enabled.
Action: checkRoleBalance(['whitehat', 'mrmeme'], 6, 1) called.
Expected: goodMatches includes WHITE_MEME combo. status === 'balanced'.
"The Silent Spy" label shown in settings.
Edge: Good combination detected and surfaced.

**BAL-07** `[CRITICAL]`
Setup: 6 players, undercoverCount = 1, Lovers + Duelists + Goddess + Ghost + Revenger + Boomerang all enabled.
Action: checkRoleBalance with all roles enabled.
Expected: Civilian count = 6 - 1 (Undercover) - 2 (Lovers) - 2 (Duelists) - 4 (singles) = -3.
status === 'illegal'. "No Civilian slots remain" violation.
Edge: Overcrowded role selection flagged.

**BAL-08** `[CRITICAL]`
Setup: balanceChecker returns status === 'illegal'.
Action: Host taps START GAME button in SettingsScreen.
Expected: Button disabled. Tap triggers shake animation + first violation message shown below button.
Game does NOT start.
Edge: Illegal block enforced at UI level.

**BAL-09** `[MAJOR]`
Setup: balanceChecker returns status === 'warning'.
Action: Host views SettingsScreen.
Expected: Amber banner shown. Warning message visible. START GAME is NOT disabled — host can proceed.
Edge: Warnings allow start — they are advisory only.

**BAL-10** `[MINOR]`
Setup: All roles balanced. No violations.
Action: balanceChecker runs. Good combo active (e.g. Undercover + Revenger).
Expected: Green banner shown. "✨ Dangerous Enemy — Undercover + Revenger is active" shown.
Status badge on those role cards shows ✨.
Edge: Positive feedback for good combinations.

---

---
# SECTION 16 — SCORING SYSTEM
---

**SCO-01** `[CRITICAL]`
Setup: initGame called with 5 players.
Action: Check playerPoints in store.
Expected: playerPoints === { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } (all player IDs, all zero).
Edge: Initialization — all players start at 0.

**SCO-02** `[CRITICAL]`
Setup: awardPoints(playerId: 3, delta: 4, reason: 'Joy Fool — First Blood') called.
Action: State updates.
Expected:
playerPoints[3] === 4.
pointsLog contains { playerId: 3, delta: 4, reason: 'Joy Fool — First Blood', round: currentRound }.
Edge: Basic award — correct update and log entry.

**SCO-03** `[MAJOR]`
Setup: Player has 2 points. awardPoints called with delta = -5.
Action: State updates.
Expected: playerPoints[player] === -3. Negative total allowed.
Edge: Points can go negative — no floor at zero.

**SCO-04** `[CRITICAL]`
Setup: GameOverScreen renders. winner === 'civilians'. Civilian A survived. Civilian B was eliminated in round 1.
Action: Base points awarded before rendering.
Expected: Civilian A receives +2. Civilian B receives 0.
basePointsAwarded set to true.
Edge: Survivor-only base points.

**SCO-05** `[CRITICAL]`
Setup: GameOverScreen renders twice (React StrictMode double-invoke).
Action: Base points award logic runs twice.
Expected: Points awarded exactly once. Second run sees basePointsAwarded === true and skips.
Edge: Idempotent base point award — no double awarding.

**SCO-06** `[MAJOR]`
Setup: GameOverScreen shows leaderboard. Player scores: Rahul=12, Priya=4, Dev=0, Ananya=-2.
Action: Leaderboard renders.
Expected: Sorted descending: Rahul (12), Priya (4), Dev (0), Ananya (-2).
Colors: Rahul green, Priya green, Dev grey, Ananya red.
First place shows 🏆 prefix.
Edge: Sort order and color coding.

**SCO-07** `[MAJOR]`
Setup: "SEE BREAKDOWN" expanded in GameOverScreen.
Action: pointsLog shown grouped by player.
Expected: Each player's entries shown chronologically.
Delta shown with + or − prefix and color.
Reason string shown next to each entry.
Edge: Log readability — format and sort.

---

---
# SECTION 17 — PERSISTENCE & RELOAD
---

**PER-01** `[CRITICAL]`
Setup: Role reveal complete for 3 of 6 players. Page reloads.
Action: Game rehydrates from localStorage.
Expected: All player words intact — no '[HIDDEN]' values in assignments.
Phase resumes at role reveal, starting from player 4.
Edge: Words survive reload — partialize does not mask words.

**PER-02** `[CRITICAL]`
Setup: Game mid-vote. 4 of 6 votes cast. Page reloads.
Action: Game rehydrates.
Expected: Phase === PHASES.VOTING. votes array has 4 entries.
VotingScreen resumes from voter 5.
Edge: Mid-vote reload recovery.

**PER-03** `[MAJOR]`
Setup: pendingEliminationId set. Phase === ELIMINATION. Page reloads.
Action: Game rehydrates.
Expected: Phase === ELIMINATION. pendingEliminationId still set.
EliminationScreen renders correctly for the pending player.
Edge: Elimination phase reload recovery.

**PER-04** `[MAJOR]`
Setup: Player plays game A. Game ends. Clicks PLAY AGAIN. Game B starts.
Action: Check localStorage.
Expected: Game A's state fully cleared. Game B initializes fresh.
Player list carried over from settings. Word usage counts preserved in wordUsageMap.
Edge: Play again resets game but preserves settings and word history.

**PER-05** `[MINOR]`
Setup: Game is active. Player navigates away from game mid-round.
Action: They return to the site and tap CONTINUE on HomeScreen.
Expected: Game resumes exactly where it left off.
CONTINUE button only appears when a saved session exists.
Edge: Session resume via CONTINUE button.

---

---
# SECTION 18 — ROLE REVEAL SCREEN
---

**RVL-01** `[CRITICAL]`
Setup: Player 1's turn. Role reveal screen shown. Device handed to Player 1.
Action: Player 1 attempts to tap the reveal without holding.
Expected: Quick tap does not trigger reveal. Must hold for 800ms.
Progress ring shows fill during hold. Releases if finger lifts before 800ms.
Edge: Hold-to-reveal — quick tap guard.

**RVL-02** `[CRITICAL]`
Setup: Role revealed. Player does not tap "I've Seen It." 30 seconds pass.
Action: Auto-lock timer fires.
Expected: Screen locks automatically. Word is cleared from visible DOM.
Player 2's "Pass device" screen shown.
Edge: Auto-lock — prevent passive information leak.

**RVL-03** `[CRITICAL]`
Setup: Player taps "I've Seen It." Tries to navigate back.
Action: Back navigation attempted.
Expected: Not possible. Cannot re-view role after dismissal.
Edge: No re-view after dismissal.

**RVL-04** `[MAJOR]`
Setup: Amnesic mode enabled. Description round active.
Action: Player taps "👁 MY WORD" button.
Expected: Player selector appears. Player taps their own name. Word shown for 5 seconds. Auto-closes.
Timer does not pause. Game state unchanged.
Edge: Amnesic mode — word peek does not affect game state.

**RVL-05** `[MAJOR]`
Setup: Amnesic mode disabled.
Action: Check DescriptionScreen.
Expected: "👁 MY WORD" button not rendered.
Edge: Feature gate — button only appears when amnesic mode is on.

---

*End of test specification.*
*Total test cases: 118 across 18 sections.*
*All cases should pass before shipping.*
