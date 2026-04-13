# UNDERCOVER — ANIMATION & VISUAL QUALITY TESTING GUIDE
## How to Test Every Screen, Every Transition, Every Motion
## Manual QA Checklist | Flag Anything That Feels Instant or Abrupt

---

## BEFORE YOU START

Open the game in Chrome on a 1280×800 window (the primary target resolution).
Open Chrome DevTools → Performance tab → set CPU throttling to **4x slowdown**.
This makes subtle animation issues visible that you would miss at full speed.

Also test at **normal speed** after. Some animations that look fine slow feel
wrong at full speed and vice versa.

Keep this file open beside the game. Work through every section in order.
For each item, mark it:

```
✅  Smooth — looks intentional, feels good
⚠️  Slightly off — timing or easing feels wrong, needs tuning
🚫  Broken — instant pop, abrupt cut, or missing animation entirely
```

If something is marked ⚠️ or 🚫, note what it looks like and what it should
look like. Be specific. "Feels fast" is not useful. "Card appears in 50ms with
no easing — should spring in over 300ms" is useful.

---

## WHAT "SMOOTH" MEANS IN THIS GAME

The game's aesthetic is dark and theatrical. Every motion should feel
**intentional and weighted** — like a card being placed on a table, not
like a div toggling display:none.

**Instant = broken.** Any element that appears or disappears without a
transition is a bug, not a feature. There should be zero cases of:
- A div blinking into existence
- A screen cutting to another screen with no transition
- Text appearing without a fade, slide, or scale
- A card flipping with no 3D rotation
- A button appearing mid-animation out of nowhere

**Too fast = also broken.** An animation at 50ms with no easing looks
almost the same as no animation. The minimum perceivable animation for
humans is around 100ms. Anything important should be 200ms or longer.

**Easing matters.** A linear animation always feels mechanical and wrong.
Check that every motion uses a curve — `easeOut`, `easeInOut`, or spring
physics. If something moves at constant speed, flag it.

---

---
# SCREEN 1 — HOME SCREEN
---

Navigate to the home screen. This is the first thing players see.

### Background

```
□  Background color fades in on page load
   Expected: 300–500ms opacity fade from black to the dark base color
   Bad sign: Color is already there when page loads — no entrance
```

```
□  Film grain texture is visible
   Expected: Subtle noise overlay present over the entire background
   Bad sign: Flat solid color with no texture at all
```

### Title entrance

```
□  "UNDERCOVER" title drops in from above
   Expected: Starts at y: -30px, springs to y: 0 with spring physics
   Duration approx 600ms. Should slightly overshoot and settle.
   Bad sign: Title appears instantly at its final position
```

```
□  Title overshoot is present but subtle
   Expected: Slight bounce — overshoots by 3–5px then settles
   Bad sign: Either no overshoot (linear/ease) or massive bounce (too springy)
```

### Tagline typewriter

```
□  Tagline types out character by character after title settles
   Expected: Starts AFTER title animation completes (~600ms delay)
   40ms per character. Cursor blinks between characters.
   Bad sign: Full tagline appears at once, or starts before title lands
```

```
□  Typewriter cursor blinks
   Expected: Blinking cursor visible during typing, disappears after complete
   Bad sign: No cursor, or cursor stays forever
```

### CTA buttons

```
□  NEW GAME and CONTINUE buttons fade in after tagline
   Expected: Staggered — NEW GAME fades in first, CONTINUE 200ms later
   opacity: 0 → 1 with a slight upward slide (y: 10px → 0)
   Bad sign: Both buttons pop in at the same time, or appear before tagline
```

```
□  HOW TO PLAY link appears last
   Expected: Fades in 200ms after the main buttons
   Bad sign: Appears simultaneously with the main buttons
```

### Hover states

```
□  NEW GAME button hover
   Expected: Background color shifts within 150ms. Smooth color transition.
   Bad sign: Instant color swap with no transition
```

```
□  HOW TO PLAY link hover
   Expected: Underline appears or color shifts smoothly
   Bad sign: Instant state change
```

### CONTINUE button (only if save exists)

```
□  CONTINUE appears with same entrance as other buttons
   Expected: Not instantly — same fade + slide as NEW GAME
   Bad sign: Pops in after the other buttons have already settled
```

---

---
# SCREEN 2 — SETTINGS SCREEN
---

Tap NEW GAME from HomeScreen. Observe the screen transition first.

### Screen transition from Home

```
□  Home screen exits before Settings enters
   Expected: AnimatePresence mode="wait" — Home fades out, THEN Settings fades in
   Settings entrance: opacity 0 → 1, y: 20px → 0, 300ms
   Bad sign: Both screens visible at once (overlap), or hard cut with no transition
```

### Player input

```
□  ADD PLAYER button press — new player card appears
   Expected: New player card slides in from below or fades + scales in
   Not instant. Should feel like a card being added to a stack.
   Bad sign: Player name appears in list instantly with no entrance
```

```
□  REMOVE player — player card disappears
   Expected: Card slides out or fades out. Remaining cards close the gap smoothly.
   Bad sign: Card vanishes instantly and remaining items jump to fill the gap
```

```
□  Player reorder drag
   Expected: Dragged card lifts slightly (scale 1.02, shadow increases)
   Other cards shift out of the way smoothly as drag position changes
   Bad sign: Cards teleport to new positions during drag
```

### Role toggle cards

```
□  Role card toggle ON
   Expected: Left border accent fades in. Background tint transitions in.
   Color change should take ~200ms.
   Bad sign: Color appears instantly with no transition
```

```
□  Role card toggle OFF
   Expected: Same transition reversed. Colors fade out.
   Bad sign: Instant color removal
```

```
□  Balance badge appearance (✨ / ⚠️ / 🚫)
   Expected: Badge fades in when combination becomes active (opacity 0 → 1, ~200ms)
   Bad sign: Badge pops onto card instantly when another role is toggled
```

### Balance status banner

```
□  Banner changes from BALANCED to WARNING
   Expected: Banner background color transitions from green to amber smoothly
   Text content cross-fades or slides
   Bad sign: Instant color swap — banner flickers between states
```

```
□  Banner changes from WARNING to ILLEGAL
   Expected: Amber → red transition, smooth
   Bad sign: Same — instant swap
```

### Undercoverer count stepper

```
□  Tap + or − on undercoverer count
   Expected: Number animates (scale briefly up then down, or slide in from direction of change)
   Civilian count label updates smoothly
   Bad sign: Number jumps instantly to new value
```

### START GAME button — illegal state shake

```
□  Tap START GAME when setup is illegal
   Expected: Button shakes horizontally (translateX ±5px, 3 cycles, 100ms each)
   Violation message fades in below button
   Bad sign: Nothing happens, or button just stays disabled with no feedback
```

### START GAME button — valid state

```
□  Tap START GAME with valid setup
   Expected: Button scales down slightly (scale 0.97) on tap, then releases before navigation
   Bad sign: Instant navigation with no button press feedback
```

---

---
# SCREEN 3 — ROLE REVEAL SCREEN
---

This is the most cinematically important screen. Every animation here matters.

### Screen entrance

```
□  Role reveal screen fades in from black
   Expected: Full screen starts black, fades to dark base color over 400ms
   Bad sign: Screen is already at full brightness when it loads
```

### "Pass device to X" screen

```
□  Player name appears on pass screen
   Expected: Name fades in or slides up. Not instant.
   Bad sign: Name is already there when screen loads
```

### Hold-to-reveal ring

```
□  Ring begins filling when player holds the button
   Expected: SVG ring stroke-dashoffset animates from full to 0 over 800ms
   Ring fill is smooth and continuous — no jumps
   Bad sign: Ring jumps in increments, or fills instantly
```

```
□  Ring resets if player releases before 800ms
   Expected: Ring smoothly rewinds to empty (animate back, ~200ms)
   Bad sign: Ring snaps to empty instantly
```

```
□  Ring completion triggers reveal
   Expected: At exactly 800ms, screen begins role reveal transition
   No gap between ring completion and reveal start
   Bad sign: Visible pause between ring completing and anything happening
```

### Role reveal — artwork entrance

```
□  Artwork image appears with motion
   Expected: Image slides up from y: 40px to y: 0 with spring physics
   Spring: stiffness 120, damping 20 — smooth settle with slight overshoot
   Bad sign: Image pops in at final position
```

```
□  Artwork does not flash white before loading
   Expected: Artwork fades in smoothly (opacity 0 → 1) even on first load
   Bad sign: White rectangle briefly visible before image loads
```

### Role name entrance

```
□  Role name letter-spacing animation
   Expected: letter-spacing animates from 0.3em down to 0em over 400ms
   Text appears to pull together as it arrives
   Bad sign: Text appears with final letter-spacing already set
```

```
□  Role name color tint expands from card center
   Expected: Radial gradient overlay expands (scale 0 → 3) over 800ms
   Opacity fades out as it expands — like a shockwave
   Bad sign: Role color appears as a flat background change with no expansion
```

### Word entrance

```
□  Word slides up AFTER role name settles
   Expected: Word has a 1 second delay after role name appears
   Then slides: y: 20px → 0, opacity 0 → 1, 200ms
   Bad sign: Word appears at same time as role name, or appears instantly
```

### "I've Seen It" button

```
□  Button fades in last
   Expected: Button not visible during role name and word entrance
   Fades in 1 second after word appears
   This prevents accidental taps during the reveal moment
   Bad sign: Button is visible immediately when screen loads
```

### Role-specific animations (test each role)

**Undercover (Mr_Black.png):**
```
□  Eclipse panels pulse individually with staggered timing
   Expected: Each panel has its own pulse animation, staggered 150ms apart
   Bad sign: All panels pulse simultaneously
```

**Mr. White Hat (Mr_White.png):**
```
□  Earth glow radiates from the Earth position in artwork
   Expected: Subtle radial opacity pulse, 3s loop, centered on Earth
   Bad sign: No glow effect on artwork
```

**Boomerang (the_boomerrang.png):**
```
□  Role name entrance has a tilt
   Expected: Enters from x: -40px with rotate(-10deg), springs to 0
   Bad sign: Straight vertical entrance same as other roles
```

**Goddess of Justice (Goddess_of_justice.png):**
```
□  Wing shimmer is present
   Expected: Slow opacity oscillation on wing area, 4s loop, very subtle
   Bad sign: Static image with no shimmer
```

**The Ghost (the_ghost.png):**
```
□  Role name fades in slowly
   Expected: 1500ms opacity transition — noticeably slower than other roles
   Should feel like a ghost materializing
   Bad sign: Same speed entrance as other roles
```

**The Revenger (The_revenger.png):**
```
□  Sepia filter applied to image
   Expected: Image has warm sepia(20%) tone — classic oil painting feel
   Bad sign: Photo-accurate colors with no warm toning
```

**The Duelists (the_duelists.png):**
```
□  Two separate reveal screens shown (A then B)
   Expected: First reveal has red tint overlay. Second has blue-grey tint.
   Each tint fades in with opacity transition.
   Bad sign: Same screen shown twice with no tint differentiation
```

**Civilian (the_civilian.png):**
```
□  Paranoia sway animation
   Expected: Entire image shifts very slightly (translateY 0 → -3px → 0, 4s loop)
   Barely perceptible — creates subtle unease
   Bad sign: Completely static image
```

**Falafel Vendor (the_falal-vendor.png):**
```
□  Laptop screen brightness pulses
   Expected: Subtle brightness animation on the laptop screen area of image
   0.9 → 1.1 → 0.9, 3s loop
   Bad sign: No animation on the cat/laptop image
```

**Joy Fool (the_joy_fool.png):**
```
□  Role name has subtle wobble
   Expected: rotate(-1deg → 1deg → -1deg), 2s loop — very slight
   Bad sign: Role name is perfectly static
```

**Lovers (the_lovers.png):**
```
□  Sun/Moon glow pulsing
   Expected: Warm radial overlay on each celestial head pulses (opacity 0.1 → 0.25 → 0.1)
   Lover A: gold glow on left figure. Lover B: amber glow on right figure.
   Bad sign: No glow effect — painting looks static
```

### Second screen (Duelists rival / Lovers partner)

```
□  Second screen entrance after "I've Seen It"
   Expected: Smooth transition from role screen to second screen
   Not an instant switch — cross-fade or slide
   Bad sign: Hard cut to second screen
```

```
□  Hold-to-reveal on second screen
   Expected: Same ring mechanic — must hold 800ms before rival/partner name appears
   Bad sign: Name shows without holding
```

```
□  Auto-lock at 10 seconds
   Expected: Countdown visible (subtle timer). Screen locks and name clears at 10s.
   Bad sign: Name stays forever with no auto-lock
```

---

---
# SCREEN 4 — DESCRIPTION SCREEN
---

### Screen entrance (from Role Reveal)

```
□  Description screen slides in
   Expected: y: 20px → 0, opacity 0 → 1, 300ms easeOut
   Bad sign: Hard cut from role reveal to description
```

### Mime announcement banner

```
□  "[Name] must gesture" banner appears
   Expected: Banner slides down from top of screen over 300ms
   Stays visible for 3 seconds, then slides back up and away
   Bad sign: Banner pops in and out instantly
```

### Active speaker card

```
□  Speaker card transitions when speaking order advances
   Expected: Previous speaker card shrinks/fades to small. New speaker card expands to large.
   Transition: ~300ms, spring physics on scale change
   Bad sign: Speaker swap is an instant cut — one card disappears and another appears
```

### Timer

```
□  Timer ring drains smoothly
   Expected: SVG stroke animates continuously — no frame drops, no jumps
   Bad sign: Timer ring updates in visible increments (every 500ms instead of continuous)
```

```
□  Timer color transition green → yellow
   Expected: Color interpolates smoothly at the 10s mark
   Bad sign: Hard color swap from green to yellow
```

```
□  Timer color transition yellow → red
   Expected: Same smooth interpolation at 5s mark
   Bad sign: Hard swap
```

```
□  Timer text scale at under 5s
   Expected: Text slightly grows (scale 1 → 1.05) as urgency increases
   Bad sign: Text stays same size throughout
```

```
□  Timer expiry shake
   Expected: At 0s, timer shakes (translateX ±5px, 3 cycles, 100ms each)
   Bad sign: Timer just stops with no expiry animation
```

### Clue history panel

```
□  New clue entry appears in history
   Expected: New entry slides in from below with fade (y: 10px → 0, opacity 0 → 1)
   Panel auto-scrolls to new entry smoothly
   Bad sign: Clue appears instantly and panel jumps to bottom
```

### Falafel announcement banner

```
□  "[Vendor] gave a falafel to [Target]" banner
   Expected: Slides down from top, same as Mime banner. Stays 2–3s then exits.
   Bad sign: Pops in and out
```

```
□  GOLDEN_SEED or BURNT_BILL immediate effect banner
   Expected: Points change banner appears with a brief scale-in (scale 0.9 → 1)
   "+2 pts" or "-2 pts" with appropriate color
   Bad sign: Banner appears flat with no entrance
```

### MY WORD button (Amnesic Mode)

```
□  Word overlay appears on tap
   Expected: Dark overlay fades in (opacity 0 → 0.95, 200ms)
   Player selector fades in on top of overlay
   Bad sign: Overlay pops in instantly
```

```
□  Word appears after player selects their name
   Expected: Word fades in with scale (scale 0.9 → 1, opacity 0 → 1, 200ms)
   Bad sign: Word appears instantly
```

```
□  5-second countdown visible
   Expected: Countdown number visible. Changes each second with a brief scale animation.
   Bad sign: No countdown — word just disappears after unknown duration
```

```
□  Overlay closes at 5 seconds
   Expected: Overlay fades out (opacity 1 → 0, 200ms). Game visible underneath.
   Bad sign: Overlay vanishes instantly
```

### DONE button

```
□  DONE button press feedback
   Expected: Button scales down (scale 0.96) briefly on press then releases
   Bad sign: No visual feedback on press — button looks unresponsive
```

### Restart modal (↺ button)

```
□  Restart modal opens
   Expected: Dark backdrop fades in (opacity 0 → 0.7, 200ms)
   Modal card scales in from center (scale 0.9 → 1, 300ms, spring)
   Bad sign: Modal hard-cuts in with no entrance
```

```
□  Restart modal closes on CANCEL
   Expected: Modal scales out (scale 1 → 0.9, opacity 1 → 0, 200ms)
   Backdrop fades out
   Bad sign: Modal disappears instantly
```

---

---
# SCREEN 5 — VOTING SCREEN
---

### Screen entrance (from Description)

```
□  Voting screen enters
   Expected: opacity 0 → 1, y: 20px → 0, 300ms
   Bad sign: Hard cut from Description to Voting
```

### Vote collection (pass-and-play)

```
□  "It's [Name]'s vote" text changes between voters
   Expected: Previous name fades out, new name fades in (cross-fade, ~200ms)
   Bad sign: Text swaps instantly
```

```
□  Player taps a candidate — confirmation animation
   Expected: Tapped card briefly scales down (scale 0.97) then back up
   Checkmark appears on card with a scale-in
   Then "Pass to [next voter]" text slides in
   Bad sign: Tap has no visual response — looks like nothing happened
```

```
□  "Pass device to [Name]" screen transition
   Expected: Current voter UI fades out, pass screen fades in, ~200ms
   Bad sign: Hard cut to pass screen
```

### FOOD_POISON effect display

```
□  "[Name] cannot vote this round 🤢" message
   Expected: Message fades in and is displayed for the skipped voter's turn
   Duration matches other voter turn durations (~2 seconds) before advancing
   Bad sign: Voter is silently skipped with no explanation
```

### Vote reveal animation

```
□  REVEAL button press — all cards flip face-down simultaneously
   Expected: All cards do a quick scaleX 1 → 0 (150ms) at the same time
   Bad sign: Cards flip one by one going face-down, or stay face-up
```

```
□  Cards flip face-up with stagger
   Expected: Each card flips scaleX 0 → 1 with 80ms stagger between cards
   Cards reveal in sequence, not all at once
   perspective: 800 set on container — cards have 3D depth during flip
   Bad sign: All cards appear face-up simultaneously, or no 3D depth
```

```
□  Vote count badges appear on each card as it flips up
   Expected: Badge appears after card is fully face-up (not during flip)
   Badge scales in: scale 0 → 1, 150ms
   Bad sign: Badge is already visible before the flip completes
```

```
□  Majority winner pulse
   Expected: Winning player's card pulses (scale 1 → 1.05 → 1, 300ms) after reveal
   Bad sign: No distinction — all cards look the same after reveal
```

```
□  Losing cards dim
   Expected: Non-majority cards fade to opacity 0.5 and translate down slightly (y: 5px)
   Bad sign: All cards stay at full opacity — no visual winner
```

### DOUBLE_VOTE effect reveal

```
□  "⚡ [Name]'s vote counted DOUBLE" banner
   Expected: Banner appears as an overlay card during reveal sequence
   Fades in before the final tally is shown
   Bad sign: No indication that double vote occurred
```

### THE_TARGET effect reveal

```
□  "🎯 [Name] was THE TARGET" banner
   Expected: Same as above — reveals during vote reveal sequence
   Bad sign: Effect applied silently with no announcement
```

### Tie announcement

```
□  "TIE" text appears
   Expected: "TIE" slides in from top or scales in from center — dramatic
   Color: gold (#F1C40F), large type
   Bad sign: "TIE" appears as regular text with no emphasis
```

### Proceed button label transition

```
□  Button label changes based on outcome
   Expected: Label text cross-fades when outcome changes
   e.g. "PROCEED TO ELIMINATION →" vs "GODDESS DECIDES →"
   Bad sign: Text swaps instantly
```

---

---
# SCREEN 6 — ELIMINATION SCREEN
---

### Screen entrance

```
□  "ELIMINATED" text drops in
   Expected: y: -80px → 0, spring physics (stiffness 200), ~400ms
   Bad sign: Text is already at final position when screen loads
```

```
□  Player name appears after "ELIMINATED"
   Expected: Staggered — name appears 200ms after "ELIMINATED" settles
   Bad sign: Both appear simultaneously
```

### Card flip animation

```
□  Face-down card → role reveal flip
   Expected: Card rotateY 0 → 90° (150ms), content swaps, 90° → 0° (150ms)
   Total flip: 300ms. 3D depth visible during rotation.
   Bad sign: Card content changes without any 3D rotation, or 2D scale instead of rotateY
```

```
□  Face-up card content is visible at the right time
   Expected: Role content only becomes visible AFTER 90° midpoint (when content swaps)
   Bad sign: Role content briefly visible during the first half of the flip
```

### Role color burst

```
□  Color burst after card flips face-up
   Expected: Radial gradient from card center expands to full screen
   scale: 0 → 3, 800ms. opacity: 1 → 0 as it expands (shockwave effect)
   Bad sign: Screen just changes background color — no expanding burst
```

### Text legibility check

```
□  Role name is readable over artwork after flip
   Expected: Dark gradient overlay visible behind role name text
   linear-gradient(to top, rgba(0,0,0,0.85) 0%, transparent 60%)
   Bad sign: Role name text has no contrast — blends into artwork
```

### Joy Fool bonus notification

```
□  "+4 FIRST BLOOD" badge appears
   Expected: Badge scales in below the role card (scale 0.8 → 1, 200ms)
   Stays visible for 2 seconds, then fades out
   PROCEED button not visible during this 2 seconds
   Bad sign: Badge and button visible at same time, or badge pops in instantly
```

### Duelist result notification

```
□  "⚔️ DUELIST RESULT" notification appears
   Expected: Slides in from right edge (x: 60px → 0, 300ms)
   Shows for 2 seconds, then slides out
   Both point changes shown with color (green +2, red -2)
   Bad sign: Notification pops in and disappears instantly
```

### Lovers double elimination

```
□  Second Lover's card shows after first elimination card
   Expected: Automatic transition — after first card's power check, second card
   slides in from bottom over 400ms. "THEIR LOVER FALLS WITH THEM" subtitle
   slides in below the second card.
   Bad sign: Second card appears instantly without entrance, or subtitle has no animation
```

---

---
# SCREEN 7 — POWER SCREENS
---

### General power screen entrance

```
□  Power screen enters from top
   Expected: Card drops from y: -100px to y: 0 with spring physics
   Dark overlay dims the background (opacity 0 → 0.8, 200ms) before card drops
   Bad sign: Card is already in position, or no backdrop dimming
```

### Mr. White Hat — guess screen

```
□  Guess input appears
   Expected: Input field fades in with slight upward slide after heading settles
   Bad sign: Input field already visible when screen loads
```

```
□  Correct guess — celebration
   Expected: Full amber/gold screen animation:
   - Background color transitions to amber (not instant)
   - "CORRECT" text scales in dramatically (scale 1.5 → 1, spring)
   - Confetti or particle effect from top
   Bad sign: Just a color change and text swap with no motion
```

```
□  Incorrect guess — red flash
   Expected: Brief red overlay flash (opacity 0 → 0.4 → 0, 300ms total)
   "WRONG" text appears with a shake animation
   Bad sign: Just text changes color — no flash
```

### Revenger — target selection

```
□  Player list appears
   Expected: Players fade in one by one (staggered 60ms each)
   Bad sign: Entire grid appears at once
```

```
□  Player selection feedback
   Expected: Tapped player card briefly scales and flashes its selected state
   Bad sign: No feedback — hard to tell if tap registered
```

### Boomerang — announcement screen

```
□  "THE BOOMERANG — [N] votes bounce back" text
   Expected: Text appears with a bounce animation — same spring as the role
   "N votes" count animates up from 0 to N (number counter animation)
   Bad sign: Static text, no motion, number appears already at final value
```

```
□  Redirected tally reveal
   Expected: Each voter whose vote bounced shown as an animated card
   Cards flip to show the redirection (same card flip as vote reveal)
   Bad sign: Tally appears as a static list
```

### Goddess — tie resolution

```
□  "GODDESS OF JUSTICE INTERVENES" announcement
   Expected: Full-screen announcement with gold text
   Text scales in (scale 1.3 → 1, spring) with a wing shimmer effect
   Bad sign: Screen just loads with the player grid — no dramatic announcement
```

```
□  Tied player options appear
   Expected: Staggered fade-in for each tied player button (100ms stagger)
   Bad sign: All options appear simultaneously
```

### Lovers — sacrifice screen (now auto-elimination)

```
□  Partner elimination card
   Expected: Second card for partner slides in automatically
   Smooth entrance animation — this moment should feel emotional and weighty
   Bad sign: Partner card pops in with no animation
```

### Joy Fool — reveal screen

```
□  "First Blood" animation
   Expected: "+4 FIRST BLOOD" badge bounces in (scale 0.5 → 1.1 → 1, spring)
   Jester purple color fills screen subtly (radial gradient expands)
   Bad sign: Badge and color appear flatly
```

### Duelists — game over reveal

```
□  DuelScreen reveal card on GameOverScreen
   Expected: Both Duelist cards animate in with stagger
   Red-tinted card for A, slate-tinted card for B
   Points badges (+2 / -2) scale in after cards settle
   Bad sign: Cards and badges appear at full opacity immediately
```

---

---
# SCREEN 8 — GAME OVER SCREEN
---

### Screen entrance

```
□  Game over screen wipes in from bottom
   Expected: y: 100% → 0, spring physics, 600ms
   This is the most dramatic screen transition in the game
   Bad sign: Screen just loads normally like any other screen
```

### Winner text

```
□  "[TEAM] WINS" text slams in
   Expected: scale 1.3 → 1, spring physics. Should feel heavy and final.
   Bad sign: Text fades in gently — too soft for a win announcement
```

### Winner cards entrance

```
□  Winner role cards animate in from below with stagger
   Expected: Each card enters y: 40px → 0, opacity 0 → 1
   120ms stagger between each card
   Bad sign: All cards appear at once with no stagger
```

```
□  Defeated role cards (greyscale) enter with same stagger
   Expected: Same entrance animation but greyscale filter applied on entrance
   Bad sign: Cards appear differently — some have animation, some don't
```

### Ghost sealed it — special card

```
□  Ghost winner card glow animation
   Expected: Silver radial pulse on Ghost card (opacity 0.1 → 0.3 → 0.1, 2s loop)
   Card has slightly more prominent entrance than normal winner cards
   Bad sign: Ghost card looks the same as any other winner card
```

### Civilians win — confetti

```
□  Confetti falls from top
   Expected: Small colored squares/circles, CSS animation, falling with slight horizontal drift
   Starts immediately after "CIVILIANS WIN" text settles
   Bad sign: No confetti, or confetti appears before win text
```

### Stats section

```
□  Stats cards stagger in
   Expected: Each stat card enters with 200ms stagger after winner cards settle
   y: 20px → 0, opacity 0 → 1
   Bad sign: All stats visible simultaneously, or before winner cards settle
```

### Leaderboard

```
□  Leaderboard rows animate in with stagger
   Expected: Each row slides in from left (x: -20px → 0, opacity 0 → 1)
   Stagger: 80ms per row
   Bad sign: Full table appears at once
```

```
□  First place trophy icon
   Expected: Trophy scales in with a slight bounce after first row appears
   scale 0 → 1.2 → 1, 300ms after row enters
   Bad sign: Trophy is part of static text with no emphasis
```

```
□  Points badges on winner cards
   Expected: Badge fades in after card has settled (200ms delay after card entrance)
   Green for positive, red for negative — color applied with transition
   Bad sign: Badge visible before card animation completes
```

### SEE BREAKDOWN expand/collapse

```
□  Breakdown section expands
   Expected: Height animates from 0 to full height (not instant)
   Content fades in as section opens
   No content visible during collapse
   Bad sign: Section jumps to full height instantly — content flashes in
```

### PLAY AGAIN and HOME buttons

```
□  Buttons fade in after leaderboard settles
   Expected: Last elements to appear — fade in after all stats are visible
   Bad sign: Buttons visible immediately when screen loads
```

```
□  PLAY AGAIN button press
   Expected: Button scales (0.97) briefly on press, then screen wipes to Settings
   Bad sign: Instant navigation with no button feedback
```

---

---
# SCREEN 9 — RULES SCREEN (modal + standalone)
---

### Modal open (from Description or Voting screen)

```
□  Backdrop appears
   Expected: Dark semi-transparent backdrop fades in (opacity 0 → 0.7, 200ms)
   Game still visible underneath
   Bad sign: Backdrop snaps in opaque — underlying screen invisible
```

```
□  Modal card slides up
   Expected: Card enters y: 60px → 0, opacity 0 → 1, 300ms spring
   Bad sign: Modal is already at final position when backdrop appears
```

```
□  Backdrop and card animate together
   Expected: Backdrop starts slightly before card (~100ms head start)
   Bad sign: Both animate from the exact same start time
```

### Tab switching

```
□  HOW TO PLAY → ALL ROLES tab switch
   Expected: Active tab indicator slides across (translate, 200ms)
   Content cross-fades (outgoing fades out while incoming fades in)
   Bad sign: Content hard-cuts to new tab, indicator jumps
```

### Role card expand/collapse

```
□  Tap collapsed role card to expand
   Expected: Card height animates open (not instant). Content fades in as card opens.
   Chevron rotates (0° → 90°, 200ms) to indicate open state
   Bad sign: Card jumps to full height, content appears before card is open
```

```
□  Only one card open at a time — closing animation
   Expected: Previously open card animates closed as new one opens
   Both animations run simultaneously — one closing, one opening
   Bad sign: Previous card snaps shut before new one starts opening
```

### Modal close (X button)

```
□  Tap X to close modal
   Expected: Card slides back down (y: 0 → 60px, opacity 1 → 0, 250ms)
   Backdrop fades out simultaneously
   Bad sign: Modal disappears instantly, leaving backdrop briefly visible
```

---

---
# SCREEN 10 — ROLE TEST SCREEN (DEV MODE)
---

### Role card grid

```
□  Role cards load with stagger
   Expected: Cards fade in with 40ms stagger across the grid
   Bad sign: All 12 cards appear simultaneously
```

```
□  Role card selection
   Expected: Selected card gets a border color transition (150ms)
   Other cards de-emphasize (opacity 0.6, transition 150ms)
   Bad sign: Selection is an instant state change
```

### Test panel transition

```
□  Panel content changes when new role selected
   Expected: Old content fades out (150ms), new content fades in (150ms)
   Bad sign: Content swaps instantly — old buttons replaced with new ones
```

### Power flow completion — return to test screen

```
□  After a power flow completes, return animation
   Expected: Power flow UI fades out. Test panel fades back in.
   Not an instant cut — should feel like returning to a menu
   Bad sign: Hard cut from completed power flow back to test screen
```

---

---
# CROSS-SCREEN ANIMATION AUDIT
---

Test these in sequence to catch transition-level issues.

### Full game flow transitions

```
□  Home → Settings
□  Settings → Role Reveal
□  Role Reveal → Description (round 1)
□  Description → Voting
□  Voting → Elimination
□  Elimination → Power Screen (any)
□  Power Screen → Elimination (sequential)
□  Elimination → Win Check → Description (new round)
□  Description (round 2) → Voting
□  Voting → Elimination → Game Over
```

For each transition, verify:
- No hard cut (black frame or white flash between screens)
- Outgoing screen exits BEFORE incoming screen enters (mode="wait")
- Incoming screen's entrance animation runs fully — not interrupted
- No content visible from previous screen during new screen entrance

### AnimatePresence audit

```
□  Open browser console. Navigate through all screens.
   Expected: Zero warnings about "AnimatePresence children changing key" or
   "Cannot animate between X and Y"
   Bad sign: Console warnings during navigation
```

---

---
# PERFORMANCE AUDIT
---

Run these checks with DevTools open.

### Frame rate

```
□  Open Performance tab. Record while playing through a full round.
   Expected: Frame rate stays at or near 60fps during all animations
   Drops below 30fps are critical bugs
   Bad sign: Visible stutter during card flips, transitions, or timer
```

### Paint flashing

```
□  Enable "Paint Flashing" in DevTools Rendering tab.
   Navigate through the game.
   Expected: Large paint flashes only during intentional full-screen transitions
   No constant paint flashing during timer countdown
   Bad sign: Entire screen repaints every second for the timer — should be
   contained to just the SVG element
```

### Layout thrash

```
□  During vote reveal animation, watch for layout warnings in console.
   Expected: No "Forced reflow" warnings during card flip sequence
   Bad sign: Console shows forced reflow during staggered card flips
```

### Animation on low-end device simulation

```
□  In DevTools, throttle CPU to 6x slowdown.
   Run through a full vote reveal animation.
   Expected: Animations are slower but still smooth — no frame drops or jank
   The 3D card flip especially should not show "ghost frames" at low CPU speed
   Bad sign: Cards appear to teleport between keyframes at low CPU speed
```

---

---
# QUICK REFERENCE — COMMON ANIMATION BUGS
---

Use this table to quickly identify and describe issues when filing bugs.

| What You See | What It Means | Where to Fix |
|---|---|---|
| Element appears instantly with no transition | Missing `initial` prop on motion component, or `animate` not set | Add Framer Motion entrance variant |
| Screen hard-cuts between pages | AnimatePresence missing or mode not set to "wait" | Wrap screens in AnimatePresence with mode="wait" |
| Animation plays but feels mechanical/robotic | Using `ease: "linear"` — no curve | Change to `ease: "easeOut"` or spring |
| Card flip shows content on wrong side during flip | z-index issue during rotateY | Add `backfaceVisibility: "hidden"` to card faces |
| 3D flip looks flat / no depth | Missing perspective on container | Add `style={{ perspective: 800 }}` to parent |
| Stagger feels random / inconsistent | Using `staggerChildren` with variable delays | Use `delay: index * 0.08` per item instead |
| Animation only plays once then stops looping | Missing `repeat: Infinity` on loop animations | Add `transition={{ repeat: Infinity }}` |
| Hover state has no transition | CSS hover without transition property | Add `transition: all 150ms ease` or use Framer Motion `whileHover` |
| Modal appears but backdrop stays transparent | Backdrop and modal animating at same time | Stagger backdrop start before modal by 100ms |
| Page reload causes animation flash | State rehydrates before animation can start | Add `initial={false}` to AnimatePresence on hydration |
| Spring animation has too much bounce | Stiffness too high, damping too low | Lower stiffness (120→80) or raise damping (20→30) |
| Animation completes too fast to see | Duration under 100ms for important motion | Increase to minimum 200ms for user-perceivable motion |

---

*Complete this checklist before every release.*
*Any 🚫 is a blocking issue. Any ⚠️ should be fixed before shipping to new players.*
*The goal: zero instant appearances, zero hard cuts, every motion feels like it has weight.*
