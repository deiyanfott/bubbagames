# Fix list: PR #8 touch controls (2026-12-15)

Triage of `docs/reviews/2026-12-15-touch-controls.md`. Branch `touch-controls`, head 6223a73.

27 FIX NOW, 5 FIX LATER, 4 REJECT, 1 left to the user (pinch zoom). Duplicates are merged and
counted once. No privacy or security FAIL was raised. The FAIL comes from code review (#1 and #3
confirmed at runtime, #2 save loss).

Finding ids: CR = code-reviewer, PF = perf-reviewer, TQ = test-quality-reviewer, PV =
privacy-reviewer, PT = pen-tester, QA = qa-tester, SR = security-reviewer.

Scale used below: a 390 px tall landscape phone shows the 540 px game at 0.72, so 44 CSS px is
about 61 game px.

## FIX NOW, in order

Do them top to bottom. F1 comes first because every multi-finger journey after it depends on the
helper. Game code (F2 to F8) comes before the tests that check it (F9 to F13). Items marked
"waits on Qn" can be built as soon as the user answers. Until then, build the rest.

### F1. Touch helper releases the wrong fingers (QA1, TQ4)

- Owner: qa-tester
- Files: `tests/e2e/touch-helpers.ts`, `tests/e2e/touch.spec.ts`
- Fix: `Fingers.up(id)` sends `touchEnd` with only the lifted point, not the fingers that stay
  down. In the existing multi-finger journey, assert after `fingers.up(2)` that the player keeps
  moving right, and after `fingers.up(1)` wait (`waitForFunction`, not a sleep) until x stops
  changing and `touch.isDown('right')` is false.
- Check: the new assertions pass on both touch projects. With the old `up()` restored locally, the
  "keeps moving right" assertion fails.

### F2. Title tap areas and taps that started elsewhere (CR1, CR3)

- Owner: game-dev
- Files: `src/scenes/MenuScenes.ts`, `src/scenes/PuzzleScene.ts`, optionally one new helper
  module under `src/ui/` (for example `src/ui/tap.ts`)
- Fix, CR1: give every Title row a fixed full-width hit rectangle (as `tapButton` does), not the
  text bounds at creation time. Text changes in `refresh()` (labels, `> X <`, scale 1.08) must not
  move or shrink it.
- Fix, CR3: a tap fires only when the same pointer id went down and up on that object. A pointer
  that was already down when the overlay opened never fires it. Apply this to `onTap`,
  `tapButton`, hangman keys and riddle or teaser answers, so Puzzle, Select (gold YES/NO, BACK,
  KEEP), Pause, GameOver and Victory are all covered by one helper.
- Check: F12 journeys. Also re-run the two runtime repros from the review (tap the DIFFICULTY
  label changes it, and a finger held from the game and lifted over a wrong riddle answer does
  nothing).

### F3. RESET PROGRESS can wipe the save by a stray tap (CR2)

- Owner: game-dev
- Waits on Q2 (confirmation style) and Q1 (row height).
- Files: `src/scenes/MenuScenes.ts`, `docs/spec/controls.md` is updated by the architect once Q2
  is answered
- Fix: add the confirmation chosen in Q2. Space Title rows on touch so each is at least the Q1
  target (61 game px for 44 CSS px). Five rows at 61 px do not fit from y 268, so the menu block
  moves up or the title art shrinks.
- Check: F12 journey (tap RESET once: the save is still there. Confirm: it is gone). Desktop
  keyboard journey in `tests/e2e/menus.spec.ts` still passes, with a confirm step added if Q2
  applies it to the keyboard too.

### F4. Touch targets below the size rule (CR5)

- Owner: game-dev
- Waits on Q1.
- Files: `src/scenes/PuzzleScene.ts`, `src/scenes/MenuScenes.ts` (`tapButton` default height,
  YES/NO, BACK/KEEP, Pause buttons)
- Fix: make hangman keys, YES/NO, BACK/KEEP and Pause buttons meet the size chosen in Q1. If the
  hangman keyboard can't fit at that size, report back rather than shrinking it below the rule.
- Check: a unit or journey check that reads each button's hit area from the scene and asserts it
  is at least the target in game px at scale 0.72 (qa-tester adds it to F12).

### F5. Release fingers on pause, and the joystick after resume (CR4, QA2)

- Owner: game-dev
- Joystick part waits on Q4.
- Files: `src/scenes/GameScene.ts`, `src/ui/TouchControls.ts`
- Fix: call `releaseAll()` before every `scene.pause()` (Pause, Puzzle, gold Select) as well as on
  resume, so the code matches `docs/spec/controls.md`. Then, if Q4 says so, let a pointer still
  inside the joystick zone take the joystick again on its next move.
- Check: F11 journey.

### F6. TouchControls per-frame work, magic numbers and pure input mapping (PF1, PF2, PF3, CR9, TQ3, TQ5)

- Owner: game-dev
- Files: `src/ui/TouchControls.ts`, `src/touch.ts`, `src/scenes/GameScene.ts`
- Fix: draw the static parts (joystick base, arrows, ATTACK and sword, menu button, ring
  background) once into their own Graphics. Redraw the dynamic Graphics only when the knob, the
  held set or the special state changes, and during the ready pulse. Precompute arrow triangles
  and menu offsets as module constants like `STAR`. Replace the per-frame and per-move `Set` with
  held flags set in `sync()`. Name the paddings, joystick box, 0.3 and 0.55 thresholds and the
  450 ms flash as constants and cite `docs/spec/controls.md` for the thresholds. Move the joystick
  mapping (offset to left, right, aim, with clamp) and the special status (progress and ready
  from `specialReadyAt`) into pure functions in `src/touch.ts`.
- Check: `draw()` and `sync()` contain no `new`, array literal, closure or `.map`. Existing touch
  journeys pass. F10 tests the pure functions.

### F7. Stale touch edges fire later (CR12)

- Owner: game-dev
- Files: `src/touch.ts`, `src/touch.test.ts`, `src/scenes/GameScene.ts`
- Fix: clear `justDown` and `justUp` once per frame after GameScene has read input, so a tap made
  while dying or paused does not fire after respawn or resume.
- Check: a unit test in `src/touch.test.ts`: press, end the frame without reading, and the next
  read of `pressed` is false.

### F8. Small clean-ups in files already open (CR6, CR7, CR8, CR10, CR11, PF5 part)

- Owner: game-dev
- Files: `src/scenes/MenuScenes.ts`, `src/scenes/PuzzleScene.ts`, `src/ui/TouchControls.ts`,
  `src/orientation.ts`, `src/controls.ts`
- Fix: drop `onTap` from the GameOver and Victory desktop branches (CR6). Give touch hangman a
  short help line with the "6 wrong guesses gives a new word" rule (CR7). Add TSDoc to
  `SpecialStatus`, `TouchControls` and `setupLandscape`, make `MENU_BUTTON` file-private and move
  the `progress` note onto its field (CR8). Split the two semicolon-joined comments (CR10). Move
  the "every source is checked" explanation from `isDown` back to `pressed` and `released` (CR11).
  Clear `letterKeys` in PuzzleScene `init()` (PF5, matches the `init()` rule in
  `.claude/rules/phaser.md`).
- Check: `pnpm lint` and `pnpm typecheck` pass. The hangman journey asserts the help line is not
  empty on touch.

### F9. Unit tests for merged keyboard and touch input (TQ1)

- Owner: test-writer
- Files: `src/controls.test.ts`
- Tests: `isDown` is true with only touch held. `pressed` returns true once when a key and touch
  fire in the same frame, and the key is not reported again on the next call. `released` works
  for touch alone.
- Check: the tests fail if the `JustDown` read is moved after the `||` in `pressed`.

### F10. Unit tests for joystick mapping and special status (TQ3, TQ5)

- Owner: test-writer
- Files: `src/touch.test.ts`
- Tests: dead zone at 0.29 and 0.31, aim at -0.54 and -0.56, left and right, a diagonal, clamping
  beyond the radius. Special status 0 right after use, 0.5 halfway, 1 and `ready` at
  `specialReadyAt`, clamped above and below.
- Check: changing either threshold or the progress formula fails a test. Coverage thresholds are
  raised, not lowered.

### F11. Pause and resume journey that proves the release (TQ2)

- Owner: qa-tester
- Waits on Q4 for its last assertion.
- Files: `tests/e2e/touch.spec.ts`
- Test: hold the joystick right with finger 1, tap the menu with finger 2, lift finger 1 while
  paused, resume. Wait with `waitForFunction` over frames (no 600 ms sleep) and assert `playerX`
  stops changing and `touch.isDown('right')` is false. Second case per Q4: a finger held through
  pause and resume either steers on its next move, or does not.
- Check: the test fails when `releaseAll()` is removed from GameScene.

### F12. Overlay and menu tap journeys (CR1, CR2, CR3, CR5, TQ8, TQ9, TQ10)

- Owner: qa-tester
- Files: `tests/e2e/touch.spec.ts`, `tests/e2e/touch-helpers.ts`, `tests/e2e/menus.spec.ts`,
  `tests/e2e/helpers.ts`
- Tests:
  - Held finger: a finger down in the game, held while a riddle opens and lifted over a wrong
    answer, changes nothing (hp, puzzle still open). Same for the hangman Z key over ATTACK, gold
    YES/NO, Pause RESUME and GameOver TRY AGAIN.
  - Title on touch: tap the DIFFICULTY label (value changes), SOUND (toggles), CONTINUE with a
    seeded save (saved map and level load), RESET per Q2, and CONTROLS is absent. Read row
    positions from the scene, not fixed coordinates.
  - GameOver: TRY AGAIN (level 1 of the same map, 3 lives) and BACK TO TITLE on touch, and a
    keyboard GameOver journey. Victory BACK TO TITLE on touch.
  - Select: NO on the gold prompt and KEEP in switch mode leave the hero unchanged. BACK in
    new-game mode returns to Title.
  - Target sizes per F4.
- Check: all pass on both touch projects. The held-finger case fails on head 6223a73.

### F13. Joystick, rotation and small journey fixes (TQ3, TQ6, TQ11, TQ12)

- Owner: qa-tester
- Files: `tests/e2e/touch.spec.ts`, `tests/e2e/touch-helpers.ts`
- Tests: a small push does not move the player, a push left lowers x, a push up while holding
  ATTACK aims up (TQ3). The canvas long side is within a few px of 844 at 16:9 in both projects,
  and a `setViewportSize` swap mid-game toggles `rotated` and resizes the canvas (TQ6). After the
  first hero tap, assert the scene is still Select and the index changed (TQ11). Add a comment
  that `openPuzzle()` and `dropPower()` are set-up shortcuts, not the player path (TQ12).
- Check: all pass on both touch projects.

### Done in this triage (architect)

- PV1: "Device information" section added to `docs/spec/privacy.md`.
- CR13 (record part): the stylus phone case is added to ADR 0007's consequences.

## FIX LATER (added to docs/STATUS.md)

| Id   | Finding                                                               | Reason to wait                                                           |
| ---- | --------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| CR13 | Stylus Android phones report a fine pointer and get no touch controls | Needs a real device to confirm. See Q5                                   |
| PF4  | Rotation queues several `scale.refresh()` calls                       | A short burst on rotation only, never per frame                          |
| PF5  | Hangman builds 26 keys per puzzle                                     | One-off cost of a few ms when a puzzle opens. The `init()` part is in F8 |
| PF6  | HUD special text updated while hidden on touch                        | Negligible cost                                                          |
| TQ7  | No journey for the fullscreen and orientation-lock fallback           | Errors are caught. Covered by the real-device check already in STATUS    |
| PT1  | Loaded key bindings skip the duplicate-key check                      | Only self-inflicted through storage edits, and Controls reset recovers   |

## REJECT

| Id   | Finding                                         | Reason                                                                       |
| ---- | ----------------------------------------------- | ---------------------------------------------------------------------------- |
| TQ13 | Fixed 120 ms waits in `tap`                     | Matches the keyboard helper and no state is read straight after              |
| TQ14 | Coverage summary                                | Information only. Thresholds went up, none lowered                           |
| PT2  | Edited save skips to the boss                   | Expected for a client-only save with no backend, nothing is locked by design |
| QA3  | Controls live for 600 ms before the gold prompt | Existing behaviour on both inputs, not added by this PR                      |

## Questions for the user

### Q1. Touch target size (CR5, affects F3 and F4)

`.claude/rules/phaser.md` asks for at least about 44 CSS px. `docs/spec/controls.md` records hangman
keys at about 39 CSS px, and YES/NO (37), BACK/KEEP (32), Pause buttons (42) and Title rows (27)
are below 44.

- A. 44 CSS px everywhere (61 game px). Matches Apple's 44 pt guidance and WCAG 2.2 target size
  (enhanced, 2.5.5). Hangman needs three rows of about nine keys.
- B. 44 CSS px everywhere except the hangman keyboard, which may go to 39. Change the rule to say
  so.
- C. Lower the rule to WCAG's 24 CSS px minimum (2.5.8) and keep current sizes, except the Title
  rows.

Recommendation: A. Players may be children on small phones. If game-dev finds hangman can't fit
at 61 px, fall back to B.

### Q2. RESET PROGRESS (CR2, affects F3)

It wipes the save in one tap or one Enter today, on both inputs.

- A. A YES/NO prompt with NO selected, on touch and keyboard.
- B. A YES/NO prompt on touch only. Keyboard unchanged.
- C. Tap again within a few seconds ("TAP AGAIN TO RESET") on touch only.
- D. No confirmation, only rows at least 44 CSS px apart.

Recommendation: A, plus the spacing from Q1. It reuses the existing YES/NO pattern and treats the
only destructive action the same on both inputs.

### Q3. Pinch zoom (SR note, PV note)

`index.html` sets `maximum-scale=1.0, user-scalable=no` for everyone. Both reviewers flagged it as
an accessibility question. My understanding (not checked at runtime) is that desktop browsers
ignore the viewport meta tag, so desktop zoom still works, and iOS Safari also ignores
`user-scalable=no`, which is why the `gesturestart` handler exists.

- A. Keep it as it is.
- B. Remove the two viewport values and block pinch only on touch-only devices (CSS
  `touch-action` and the gesture handlers already used there).
- C. Allow pinch zoom on touch devices too.

Recommendation: A, with a qa-tester check that browser zoom still works in the desktop gameplay
project. If it doesn't, B. Pinch during play breaks the multi-finger controls.

### Q4. A finger held through pause and resume (CR4, QA2, affects F5 and F11)

Today the joystick ignores a resting thumb after resume until it is lifted and put down again.

- A. Keep it. Nothing moves until a fresh touch.
- B. A finger still inside the joystick zone takes the joystick again on its next move.

Recommendation: B. It is what a player expects, and the release on pause still stops the hero
while paused. Jump and ATTACK stay "fresh touch only", so a held button never fires by itself.

### Q5. Stylus phones (CR13)

Phones with a built-in stylus may report `(any-pointer: fine)` and get no touch controls, so they
can't play. Confirming needs a real device. If it is confirmed, the options are a narrower
detection rule (no new data) or a "touch controls" toggle on the Title screen. A toggle that is
remembered would add a storage key, which needs your approval in `docs/spec/privacy.md`.
Recommendation: check on a device first, then try a narrower rule before any setting.

## Answers (user, 2026-12-15)

- Q1: A. 44 CSS px (61 game px) for every touch target, hangman included. Fall back to 39 for
  hangman keys only if they can't fit, and report it.
- Q2: A. RESET PROGRESS asks YES/NO with NO selected, on touch and keyboard.
- Q3: A. Keep the viewport settings. qa-tester checks that browser zoom still works on desktop.
- Q4: B. A finger still inside the joystick zone takes the joystick again on its next move.
- Q5: check on a real device first (stays in STATUS).

## Done (builder, 2026-12-15)

All FIX NOW items are done. Each new journey was checked against the bug it guards: with the fix
taken out for one run, the journey fails.

- F1: `Fingers.up` sends only the lifted point. The joystick journey checks that lifting the jump
  finger keeps the hero running and lifting the joystick finger stops it.
- F2: `src/ui/tap.ts` gives every target a fixed zone. `TapTracker` in `src/touch.ts` fires a tap
  only for a finger that went down and up on it.
- F3: RESET PROGRESS asks YES or NO with NO selected, on keyboard and touch. Title rows on touch
  are 61 px apart, with the title and heroes moved up.
- F4: every target is at least 61 game px. Hangman keys fit at full size (no 39 px fallback).
- F5: `pauseUnder` in GameScene lets go of every finger before Pause, Puzzle and the gold Select.
  A finger still on the joystick takes it back on its next move.
- F6: static and dynamic graphics are split, nothing allocates per frame, constants are named, and
  `clampKnob`, `joystickActions` and `specialProgress` are pure functions in `src/touch.ts`.
- F7: `touch.endFrame()` runs on the scene's post-update event.
- F8: all clean-ups done. `SpecialStatus` is gone: the controls take a recharge number instead.
- F9, F10: unit tests in `src/controls.test.ts` and `src/touch.test.ts`.
- F11, F12, F13: journeys in `tests/e2e/touch.spec.ts`, `tests/e2e/touch-menus.spec.ts` and
  `tests/e2e/menus.spec.ts`.
- Q3 check: desktop Ctrl+scroll zoom over the game was blocked by Phaser's default
  `preventDefaultWheel`. This was already on main. It is now off (the game doesn't use the wheel)
  and a journey checks both Ctrl+scroll and Ctrl+plus.
