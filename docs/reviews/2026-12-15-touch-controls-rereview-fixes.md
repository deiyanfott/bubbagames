# Fix list: PR #8 touch controls, re-review (2026-12-15)

Triage of `docs/reviews/2026-12-15-touch-controls-rereview.md`. Branch `touch-controls`, head
6a3c95c. First fix list: `docs/reviews/2026-12-15-touch-controls-fixes.md`.

9 FIX NOW (N9 added by the user's decision on pen #1), 6 FIX LATER, 7 REJECT. Overall verdict CONCERNS with no
critical, high or blocking findings. No privacy or security FAIL was raised (both lenses PASS).

Finding ids refer to the re-review: code #n (code quality), perf Rn, test #n (test quality),
pen #n, QA Fn. Fix ids are N1 to N8 so they don't clash with F1 to F13 in the first list.

This PR has had a full fix round. FIX NOW holds what a player would see, test gaps that make a
guard meaningless, and cheap correctness or rule items in files already open. Polish is deferred.

## FIX NOW, in order

Game code (N1 to N3) comes before the unit tests (N4) and journeys (N5 to N8). N5 comes first
among the journeys because N6 to N8 use its `waitFrames` helper.

### N1. Keyboard keys shown on the touch hero select (QA F1)

- Owner: game-dev
- Files: `src/scenes/MenuScenes.ts` (`showDetail`, around lines 657 and 658)
- Fix: on touch, show `ATTACK:  <name>` and `SPECIAL:  <name>` without the `[key]` part. Keyboard
  keeps the current text. This applies to new-game and gold-switch mode, which share the panel.
- Check: N8 journey. Keyboard hero select still shows `ATTACK [Q]` (existing journeys pass).

### N2. A cancelled touch fires a tap (code #1)

- Owner: game-dev
- Files: `src/touch.ts` (`TapTracker`), `src/ui/tap.ts`
- Fix: when the pointer's browser event is a cancel (`touchcancel`, or `pointercancel` if Phaser
  delivers pointer events), drop the pointer id without firing. Put the decision in `TapTracker`
  (for example a `cancel(id)` method or a cancelled flag on `end`) so it can be unit tested, and
  have `tap.ts` call it from both the zone and the scene-level up handlers. Update the "down and
  up" comment in `tap.ts` to mention cancel. The spec is already updated (`docs/spec/controls.md`,
  "never counts as a tap").
- Check: N4 unit test and N8 journey.

### N3. Small clean-ups in files already open (code #3, #4, #5, code #2 in src)

- Owner: game-dev
- Files: `src/ui/tap.ts`, `src/touch.ts`, `src/scenes/MenuScenes.ts`
- Fix:
  - code #3: delete `onTap` and call `tapZone` directly from its one caller (MenuScenes.ts:576),
    with the padding as a named constant.
  - code #4: one-sentence TSDoc on `TapFeedback`.
  - code #5: move the `openResetPrompt` layout numbers into a `RESET_PROMPT` constant block like
    `TITLE_TOUCH`.
  - code #2: change the `endFrame` TSDoc example from aim to "jump pressed while the hero is dying
    or the level is done, when `updatePlayer` is skipped".
- Check: `pnpm lint` and `pnpm typecheck` pass. Existing Title RESET journeys on keyboard and
  touch pass with the prompt unchanged on screen.

### N4. Unit tests for cancel and a dropped release (code #1, code #2 in tests, test #9)

- Owner: test-writer
- Files: `src/touch.test.ts`, `src/controls.test.ts`
- Tests: `TapTracker` down then cancel then up does not tap, and a later clean down and up does.
  `released()` is false after `endFrame()` when the release was not read. Change the comment at
  controls.test.ts:349 to the jump-while-dying example from N3. Keep the thresholds test (see
  REJECT).
- Check: the cancel test fails with the N2 change taken out. Coverage thresholds stay where they
  are or go up.

### N5. Frame-based waits and confirmed state (test #3, test #4)

- Owner: qa-tester
- Files: `tests/e2e/helpers.ts`, `tests/e2e/touch-menus.spec.ts`, `tests/e2e/touch.spec.ts`,
  `tests/e2e/menus.spec.ts`
- Fix:
  - test #3: add `waitFrames(page, n)` that waits until `game.loop.frame` has advanced by `n`.
    Replace the 300 ms "nothing happened" waits at touch-menus.spec.ts:165, 174, 189, 208, 233 and
    252 and touch.spec.ts:50 with it (at least 10 frames, enough for a scene change to land).
    After each negative check, make the correct tap (right answer, right letter, real YES or NO)
    and assert it takes effect, so the overlay is shown to still take input.
  - test #4: in the keyboard RESET journey (menus.spec.ts:150 to 156), wait for the prompt text
    to appear before the second Enter, and for it to disappear before reading `hasSave`.
- Check: no `waitForTimeout` remains in the negative checks. Each negative journey ends with a
  positive tap that passes. Both touch projects and the desktop project pass.

### N6. Zoom test that can fail (test #1)

- Owner: qa-tester
- Files: `tests/e2e/menus.spec.ts`
- Fix: drive the input through Playwright: `page.keyboard.press('Control+Equal')` and
  `page.mouse.wheel` with Control held over the canvas. Read `defaultPrevented` from a window
  listener added after boot (capture phase off, so it runs after Phaser's). Run the check on
  Title and again in Game, where `ActionKeys` adds key captures.
- Check: mutation-check both halves and record the result in the PR description. Wheel: set
  `preventDefaultWheel: true` in `src/main.ts` locally and the test fails. Keyboard: add a key
  capture for Equal (`addCapture('PLUS')` or keyCode 187) in GameScene locally and the Game half
  fails. Revert both.

### N7. Positions read from the scene and small missing asserts (test #2, #6, #7, #8)

- Owner: qa-tester
- Files: `tests/e2e/touch-menus.spec.ts`, `tests/e2e/touch.spec.ts`, `tests/e2e/menus.spec.ts`,
  `tests/e2e/helpers.ts`
- Fix:
  - test #2: replace the fixed gold YES position (touch-menus:187) with `textAt(page, 'Select',
'YES')`, and the fixed hero card positions (touch-menus:220 and 232, touch.spec.ts:49, 52 and
    317 to 319) with positions read from the Select scene through a helper.
  - test #8: after the first hero tap (touch.spec.ts:49 to 51), assert the Select `index` changed.
  - test #6: `expect.poll(() => actionHeld(page, 'aim')).toBe(true)` at touch.spec.ts:214 to 216.
  - test #7: add `g.lives` (3) to the TRY AGAIN expected tuple at touch-menus.spec.ts:258 and
    menus.spec.ts:183.
- Check: no literal game coordinates for Select targets remain. Mutation check for the held-finger
  gold case: move YES 40 px locally and the journey still lifts over it (it follows the button).

### N8. A tap-target guard that can fail, and journeys for N1 and N2 (test #5, QA F1, code #1)

- Owner: qa-tester
- Files: `tests/e2e/helpers.ts`, `tests/e2e/touch-helpers.ts`, `tests/e2e/touch-menus.spec.ts`,
  `tests/e2e/touch.spec.ts`
- Fix:
  - test #5: replace `smallTapTargets` with a check that every enabled, visible tap zone in the
    scene lies inside 960 by 540 and that no two overlap. Full-screen blocking layers (the reset
    prompt's dim layer) are excluded. Keep the `TAP_MIN` size check inside it.
  - QA F1: on touch, the hero select detail text (new game and gold switch) contains no `[`.
  - code #1: add `Fingers.cancel(id)` (CDP `Input.dispatchTouchEvent` with type `touchCancel`).
    Journey: put a finger down on a wrong riddle answer, cancel it, wait frames, and assert hp and
    the open puzzle are unchanged. Then tap the right answer and the gate opens.
- Check: the new guard fails when two zones are made to overlap locally. The F1 journey fails
  before N1, and the cancel journey fails before N2. Both touch projects pass.

### N9. YES on the reset prompt ignored while another finger is down (pen #1, user decision)

- Owner: game-dev, then qa-tester
- Files: `src/touch.ts`, `src/ui/tap.ts`, `src/scenes/MenuScenes.ts`, `src/touch.test.ts`,
  `tests/e2e/touch-menus.spec.ts`
- Fix: a pure check in `src/touch.ts` says whether any finger is still down. The YES zone of the
  RESET PROGRESS prompt does nothing when it says yes. Keyboard is unchanged. Spec updated.
- Check: unit test for the check. Journey: a finger rests on NO (or the dim layer) while YES is
  tapped, and the save survives. Then YES alone erases it. The journey fails with the check taken
  out.

## FIX LATER (added to docs/STATUS.md)

| Id       | Finding                                                                         | Reason to wait                                                  |
| -------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| code #7  | `GameScene` overlay `data?: object` is loosely typed                            | Type tidy-up in a file not otherwise open. No runtime effect    |
| perf R2  | `sync()` allocates a few small objects per touch event                          | Per event, not per frame. Do it when TouchControls is next open |
| QA F2    | Joystick knob stays off centre while paused after fingers lift                  | Cosmetic. Recentres on resume and nothing is held               |
| QA F3    | PAUSED overlaps the fading level banner                                         | Cosmetic, only in the first second or so of a level             |
| QA notes | Touch pads show through the hangman panel. Small Title footer hint on landscape | Cosmetic. Check both on the real-device pass                    |
| test #10 | No journey reaches GAME OVER through real damage                                | Set-up shortcuts are documented and followed by real taps       |

perf R4 and R5 are the existing PF5 and PF6 items, already in STATUS. Unchanged.

## REJECT

| Id      | Finding                                                   | Reason                                                                                      |
| ------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| code #6 | Joystick re-engage also takes a finger that slides in     | Same as a fresh touch landing there and harmless. Spec wording widened instead              |
| perf R1 | `under` and `over` redrawn every frame                    | Reviewer judged it the minimum, the ring changes every frame                                |
| perf R3 | One POINTER_UP listener per tap zone                      | Negligible cost and cleanup is correct. Per-zone listeners keep `tap.ts` simple             |
| test #9 | Drop the "uses the thresholds" unit test                  | Kept as a guard that the spec's 30% and 55% values are the ones in code (cancel test in N4) |
| QA F4   | Hero waits for the held joystick finger to move on resume | As designed (Q4)                                                                            |
| QA F5   | Portrait puzzle run stayed on Puzzle under load           | Not reproducible alone (5 of 5). Frame-based waits in N5 address slow runners               |
| QA note | GAME OVER buttons 6 px apart                              | Both meet `TAP_MIN`, don't overlap and tap correctly                                        |

## Done in this triage (architect)

- `docs/spec/controls.md`: joystick re-engage wording widened (code #6), cancelled touches never
  tap (code #1), each tap target judges only its own finger including YES on the RESET prompt
  (pen #1), the RESET PROGRESS prompt described for both inputs, and the hero select shows no
  keyboard keys on touch (QA F1).
- `docs/STATUS.md`: FIX LATER items added, and the answered Q1 to Q4 open question removed.

## Questions for the user

None at triage. pen #1 was recorded as a design choice, and the user then chose to block it
(2026-12-15). It is now N9 above.

## Done (builder, 2026-12-15)

All FIX NOW items, N1 to N9, are done. Mutation checks: each fix was taken out for one run, and
its journey failed.

| Fix         | Broken locally by                                  | Journey that failed                                             |
| ----------- | -------------------------------------------------- | --------------------------------------------------------------- |
| N1          | `[Q]` put back in the touch detail text            | the hero select shows no keyboard keys on touch                 |
| N2          | `TapTracker.release` ignoring the event type       | a touch the system cancels does not answer a riddle             |
| N6 wheel    | `preventDefaultWheel: true`                        | desktop browser zoom is left alone on the title and in play     |
| N6 keyboard | a window listener in Game cancelling every keydown | the same zoom journey (Game half)                               |
| N8          | touch Title rows 50 px apart (zones overlap)       | Title rows are finger sized and tap anywhere along the row      |
| N9          | the other-finger check given no pointers           | YES on RESET PROGRESS does nothing while another finger is down |

Notes:

- N6: the fix list's suggested keyboard mutation (capturing Equal in GameScene) cannot fail.
  Phaser never cancels a key pressed with Ctrl, Alt, Shift or Meta held
  (`KeyboardManager.js` line 202). So the keyboard half guards against other code cancelling
  keys, which is how it was broken for the check.
- N8: Chrome's DevTools protocol can only cancel all touches at once, so the helper is
  `Fingers.cancelAll()`. A system cancel also ends every touch.
- N7: Select targets are read from the scene (`heroCard`, `textAt`), so the gold held-finger
  journey follows YES wherever it is drawn.
- N5: no fixed wait is left in a "nothing happened" check. `waitFrames` waits 10 game frames, and
  every negative check is followed by a real tap that must work.
- CI follow-up: the riddle journeys first waited for the gate to open after the right answer.
  That runs on a 1.1 s game timer, and Phaser counts a slow frame as at most 200 ms of game
  time, so on a loaded CI runner it took longer than the 5 s poll. The journeys now check the
  CORRECT feedback, which shows at once. Hangman keys are also read from the keyboard itself,
  because searching texts by first letter matched the help line for some words. Both journeys
  passed 20 of 20 runs on the headless Chromium shell that CI uses.

## Follow-up code review of 8b87a31 (2026-12-15)

The user asked for a code review of the N1 to N4 and N9 commit only. Verdict CONCERNS, nothing
blocking. It confirmed against Phaser 4's source that the cancel path is reached, that YES can't
be blocked for good, and that NO stays reachable. All four findings are fixed in c9b7293:

| #   | Severity | Finding                                                                                         | Fix                                                                                |
| --- | -------- | ----------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| 1   | medium   | The gold YES/NO tap areas shrank from 276 by 80 to 260 by 64                                    | Back to the frame plus `TAP_PAD` (16 px)                                           |
| 2   | low      | The `pointercancel` case can't happen, because Phaser 4 only listens for mouse and touch events | Uses Phaser's `pointer.wasCanceled` instead. Cancel journey re-checked by mutation |
| 3   | low      | "N9 below" should say "above"                                                                   | Corrected                                                                          |
| 4   | low      | A finger on the page margin also blocks YES, which the spec didn't say                          | Added to `docs/spec/controls.md`                                                   |

Removing the cancel event function dropped branch coverage by 0.01%. A new test for resuming
audio the browser started suspended covers an untested branch in `src/sfx.ts`, so coverage went
up instead (97.97% branches).
