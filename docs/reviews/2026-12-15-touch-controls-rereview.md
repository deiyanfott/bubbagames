# Re-review: touch controls (PR #8), after the fix list

Branch `touch-controls`, HEAD 6a3c95c, reviewed against `main`, with a focus on the fix commits
since the first review (d2fb010..6a3c95c). First review:
`docs/reviews/2026-12-15-touch-controls.md`. Fix list: `docs/reviews/2026-12-15-touch-controls-fixes.md`.

Test data given to the reviewers: 254 unit tests pass, coverage 99.19% statements and 97.4%
branches, 56 Playwright journeys pass locally and in CI, and three mutation checks show the new
journeys fail without their fixes.

## Summary

Overall verdict: **CONCERNS**. No critical, high or blocking findings. All 13 earlier code
findings and the earlier test, performance and privacy findings are fixed, recorded or deferred as
planned.

| Lens         | Verdict             | Critical | High | Medium | Low | Info |
| ------------ | ------------------- | -------- | ---- | ------ | --- | ---- |
| Code quality | CONCERNS (was FAIL) | 0        | 0    | 0      | 7   | 0    |
| Security     | PASS                | 0        | 0    | 0      | 0   | 0    |
| Performance  | PASS (was CONCERNS) | 0        | 0    | 0      | 5   | 0    |
| Test quality | CONCERNS            | 0        | 0    | 4      | 5   | 1    |
| Privacy      | PASS                | 0        | 0    | 0      | 0   | 0    |
| Pen test     | PASS                | 0        | 0    | 0      | 0   | 1    |
| QA           | PASS                | 0        | 0    | 0      | 3   | 2    |

## Code quality

### Verdict: CONCERNS

All 13 earlier findings are fixed or recorded. No crash, softlock, save-loss or unfinishable-level path was found, so nothing blocks the merge. What is left is minor: one Phaser edge case and some comment and tidy-up items.

### Findings

| #   | Severity | File:line                                                                     | Issue                                                                                                                                                                                                                                                                                                                                                                                  | Suggested direction                                                                                                                       |
| --- | -------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | src/ui/tap.ts:31-36 with node_modules/phaser/src/input/InputPlugin.js:906-910 | Phaser handles `TOUCH_CANCEL` like `TOUCH_END`, so it sends `GAMEOBJECT_POINTER_UP` and the tap fires. If the system cancels a touch that started on a button (iOS edge swipe, palm rejection, notification pull), the button activates. That includes YES, ERASE in the reset prompt, but only for a finger that went down on YES itself. The comment says a tap needs "down and up". | Ignore the up when the browser event was a cancel (`p.event.type === 'touchcancel'`), or record the limitation in the TSDoc and the spec. |
| 2   | low      | src/touch.ts:52-55                                                            | The `endFrame` TSDoc gives aim as its example, but aim is only read through `isDown` (GameScene.ts:1126). The real case is jump or special pressed while `updatePlayer` is skipped (dying or `levelDone`, GameScene.ts:1314). controls.test.ts:349 copies the same example.                                                                                                            | Use jump while dying as the example.                                                                                                      |
| 3   | low      | src/ui/tap.ts:50-63                                                           | `onTap` has a single caller (MenuScenes.ts:576, a fixed Rectangle). Nothing passes `w` and `h`, its doc mentions "a label filled in later", which no longer happens, and its `+ 16` padding is unnamed.                                                                                                                                                                                | Call `tapZone` directly and delete `onTap`, or drop the unused parameters and name the padding.                                           |
| 4   | low      | src/ui/tap.ts:4                                                               | Exported interface `TapFeedback` has no TSDoc of its own (comments rule).                                                                                                                                                                                                                                                                                                              | Add one sentence.                                                                                                                         |
| 5   | low      | src/scenes/MenuScenes.ts:353-380 (`openResetPrompt`)                          | Magic numbers: panel 560x240, text offsets -60, +40, +100, buttons 220 wide at ±130. The rest of the file names its layout constants.                                                                                                                                                                                                                                                  | A `RESET_PROMPT` constant block, like `TITLE_TOUCH`.                                                                                      |
| 6   | low      | src/ui/TouchControls.ts:163-171                                               | `move` gives the joystick to any ownerless finger moving inside the joystick zone, including a jump finger held through a pause that later slides into the bottom-left corner. Harmless, but goes slightly beyond Q4 and the spec wording.                                                                                                                                             | Accept and widen the spec wording, or remember which ids `releaseAll` dropped while on the joystick and only re-engage those.             |
| 7   | low      | src/scenes/GameScene.ts:295                                                   | `data?: object` is loose. Puzzle and Select each have a typed data shape.                                                                                                                                                                                                                                                                                                              | Overloads or a mapped type per overlay key.                                                                                               |

### Checks on the focus points

- **tapZone cleanup:** confirmed against Phaser 4's source. `DisplayList.shutdown` calls `destroy(true)` on every child (DisplayList.js:235-246), firing the zone's `DESTROY`, which removes its `POINTER_UP` listener. `InputPlugin.shutdown` also calls `removeAllListeners()` (InputPlugin.js:3349). `newPuzzle` destroys option and key zones by hand. Nothing builds up.
- **Event order comment** (tap.ts:42-43): correct. `GAMEOBJECT_POINTER_UP` is sent at InputPlugin.js:2213, before the scene `POINTER_UP` at :2241.
- **Title reset prompt and row zones:** the interactive dim layer sits above the rows, and with `topOnly` the rows can't be hit through it. The `if (this.resetPrompt) return` guard is a second safety. `init()` resets the prompt state before the restart after YES.
- **Hidden Select zones:** `InputManager` skips objects whose `willRender` is false (InputManager.js:843), so `showStep`'s `setVisible` calls switch card and YES/NO zones on and off correctly.
- **`endFrame` on POST_UPDATE:** runs after `scene.update`, so GameScene has read input first. Keyboard `JustDown` still waits until read, while touch presses last one frame. Intended (CR12).

### Status of CR1 to CR13

| CR  | Status                 | Evidence                                                                                                   |
| --- | ---------------------- | ---------------------------------------------------------------------------------------------------------- |
| 1   | Fixed                  | MenuScenes.ts:202-210, fixed 560 x `rowStep` zones.                                                        |
| 2   | Fixed                  | MenuScenes.ts:327-328 and 353 onward. YES/NO with NO selected on both inputs. Touch rows `TAP_MIN` apart.  |
| 3   | Fixed                  | tap.ts with `TapTracker`. Every overlay target goes through `tapZone`. Mutation-checked. Edge case in #1.  |
| 4   | Fixed                  | GameScene.ts:295-300 and 306. Re-engage in TouchControls.ts:163-171 (see #6).                              |
| 5   | Fixed                  | `BUTTON_H` 64, hangman keys `TAP_MIN`, riddle cells 62, Title rows 61, hero cards 136x150. Spec updated.   |
| 6   | Fixed                  | No `onTap` in desktop branches of GameOver and Victory.                                                    |
| 7   | Fixed                  | Touch hangman help line with the 6-guess rule.                                                             |
| 8   | Fixed                  | `MENU_BUTTON` private, `SpecialStatus` gone, TSDoc on `TouchControls` and `setupLandscape`. New gap in #4. |
| 9   | Fixed, small remainder | Reaches, corner, flash and pulse times named. Thresholds in touch.ts. #5 is the remainder.                 |
| 10  | Fixed                  | orientation.ts:6 and the TouchControls comment.                                                            |
| 11  | Fixed                  | controls.ts:199-213.                                                                                       |
| 12  | Fixed                  | `endFrame` on POST_UPDATE, removed on shutdown. Comment needs #2.                                          |
| 13  | Recorded               | ADR 0007 line 32 and STATUS.md line 32 (real-device check still open).                                     |

### Notes for architect

Fix #1 and #2 first. Neither blocks the merge. For perf-reviewer: `under` and `over` in `draw()` are still redrawn every frame (perf-reviewer judged this the minimum, R1). Not checked: real devices, the e2e files beyond the helpers.

## Security

### Verdict: PASS

None of the fix commits (head 6a3c95c) add a security problem, so nothing needs fixing.

### Findings

| #   | Severity | File:line | Finding     | Fix |
| --- | -------- | --------- | ----------- | --- |
|     |          |           | No findings |     |

### Checks behind the PASS

- **CSP, headers and Cloudflare:** `public/_headers`, `wrangler.jsonc`, `index.html`, `package.json`, the lockfile and the workflows are not in `files.txt` or `fixes.patch`. The CSP and headers are the same as at the earlier PASS. No new dependencies.
- **No network requests:** none of these appear anywhere in `src/`: `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval` or `new Function`. The only URLs in the fix patch are the `http://localhost:${DEV_PORT}` base URLs in `playwright.config.ts`.
- **`src/ui/tap.ts`:** it only uses Phaser zones and pointer events. Each zone adds a scene-level `POINTER_UP` listener and removes it when the zone is destroyed, so listeners don't pile up across restarts. No DOM access.
- **`TapTracker` and the joystick and special helpers (`src/touch.ts`):** pure in-memory logic. Only pointer ids are kept, in a Set, and they are never stored.
- **RESET PROGRESS (`src/scenes/MenuScenes.ts`):** `clearProgress()` now runs only from `answerReset(true)`. NO is selected first. The interactive dim layer and the `if (this.resetPrompt) return` guard on the row zones stop taps reaching the rows underneath. All prompt text is Phaser text. The finger that tapped RESET has already lifted before the YES zone exists, so it can't confirm the reset by accident. Storage use still goes only through `src/save.ts`.
- **`src/main.ts:32-36`:** `mouse: { preventDefaultWheel: false }` only lets wheel events reach the browser (for desktop zoom). The game has no wheel handlers and no scrolling page, so there is no security effect.
- **Dev-only code:** `window.__game` is set only at `src/main.ts:52`, behind `import.meta.env.DEV`. The `?touch=` override is still behind DEV at `src/touch.ts:11-12`. The URL level shortcuts are still behind DEV at `src/scenes/MenuScenes.ts:109` and `:115`.
- **Test-only code:** `src/` has no imports from `tests/e2e`. The new helpers in `tests/e2e/helpers.ts` and the `window.__still` global type only run inside Playwright `page.evaluate`, depend on `window.__game` (DEV only) and write the real save key only on the local dev server. The production spec is still excluded from the touch projects.
- **`playwright.config.ts`:** the regex `touch[\w-]*` now also matches `touch-menus.spec.ts`. Every project still points at localhost and the gameplay project still ignores the production spec.

### Status of earlier findings

The first security review was a PASS with no findings. Its notes still hold.

**Not checked:** the bundle was not rebuilt or grepped for `__game` or `URLSearchParams`. This review read the source and patches only. The pen-tester covers the built bundle.

## Performance

### Verdict: PASS

Nothing in the fixes makes a phone stutter, leaks across levels or restarts, or adds weight to the bundle. `draw()` and `GameScene.update` no longer allocate anything per frame on touch. The remaining findings are low and optional.

### Findings

| #   | Severity | File:line                               | Finding                                                                                                                                                                                                                                               | Fix                                                                                                 |
| --- | -------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| R1  | low      | src/ui/TouchControls.ts:230             | `under` and `over` are cleared and redrawn every frame with no dirty check, about 6 shapes. In practice this is the minimum: the arc changes every frame during cooldown and the glow pulses once ready. Only the knob could be skipped.              | None needed. PF1 resolved.                                                                          |
| R2  | low      | src/ui/TouchControls.ts:185, 190 to 200 | `sync()` still allocates per touch event (not per frame): the `clampKnob` and `joystickActions` results and 4 `owners.values()` iterators, about 6 short-lived objects per joystick move.                                                             | Optional: one loop over `owners` for all held flags, and write knob and action results into fields. |
| R3  | low      | src/ui/tap.ts:43                        | Every zone adds its own `scene.input` POINTER_UP listener. With 26 hangman zones each lift runs 26 `end` calls, and `tapButton` zones call `setStrokeStyle` on every lift. Negligible cost. Cleanup is correct: no growth across puzzles or restarts. | Optional: one shared listener per scene routing lifts by pointer id.                                |
| R4  | low      | src/scenes/PuzzleScene.ts:175           | Deferred PF5. Each hangman puzzle creates 78 objects. The 26 Text canvas renders are a one-off stall of a few ms.                                                                                                                                     | Keep in FIX LATER.                                                                                  |
| R5  | low      | src/scenes/GameScene.ts:604             | Deferred PF6 unchanged: `setVisible(!touchOnly)` and the special `setText` run every update.                                                                                                                                                          | Keep in FIX LATER.                                                                                  |

Checked and fine: the POST_UPDATE `endFrame` listener (stable handler, removed on SHUTDOWN, runs after update reads input), the TouchControls lifecycle (base drawn once per create, `ARROWS` and `STAR` are module constants), the reset prompt cleanup, no zones or listeners on desktop, no new dependencies (estimated under 2 KB gzip for the fixes, not measured), Cloudflare build unchanged.

### Status of PF1 to PF5

- PF1: resolved.
- PF2: resolved. `draw()` creates no Set, closure, array or status object per frame.
- PF3: mostly resolved. A few small objects per event remain (R2).
- PF4: deferred, unchanged.
- PF5: partly done. `letterKeys` cleared in `init()`. Building keys once is deferred (R4).

### Notes for architect

Nothing blocks the merge on performance. R2 when the file is next open. Not checked: real-device frame timings, bundle size from an actual build.

## Test quality

### Verdict: CONCERNS

None of the FAIL criteria apply. The new behaviour in saves (the RESET confirmation), key bindings (the ActionKeys touch merge) and puzzles (hangman and riddle taps) is tested on both inputs. No threshold was lowered. The three mutation checks show the held-finger, release and Fingers.up journeys fail when their fix is taken out. The gaps left are a zoom test that mostly can't fail, one negative journey that passes by itself if the layout moves, and negative checks timed by the wall clock.

**Coverage.** Overall 99.19 statements, 97.4 branches, 100 functions, 99.36 lines, all equal to the thresholds, which went up from 99.07, 96.89, 100 and 99.25. controls.ts 100, 96.15, 100, 100. level.ts 99.2, 97.43, 100, 99.02. save.ts, puzzles.ts and touch.ts 100. `src/ui/tap.ts` sits under the existing `src/ui/**` exclusion. Its decision logic is `TapTracker` in touch.ts, which has unit tests.

### Findings

| #   | Severity | File:line                                                          | Finding                                                                                                                                                                                                                                                                                                                                                                                                                  | Fix                                                                                                                                                                                                                                |
| --- | -------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | tests/e2e/menus.spec.ts:213-221                                    | The zoom test doesn't show that zoom works. Keyboard half: a synthetic `KeyboardEvent('keydown', {key:'='})` has keyCode 0, and Phaser decides what to cancel by keyCode, so it can never be cancelled. Wheel half: created without `bubbles: true`, so it only reaches a listener on the canvas itself, and no mutation check is recorded. It also runs only on Title, not in Game, where ActionKeys adds key captures. | Use `page.keyboard.press('Control+Equal')` and `page.mouse.wheel` with Control held. Read `defaultPrevented` from a window listener registered after boot. Run it in Game too. Mutation-check it with `preventDefaultWheel: true`. |
| 2   | medium   | tests/e2e/touch-menus.spec.ts:187                                  | The gold YES position in the held-finger check is a fixed number (`480-150, 270+80`). If YES moves, the finger lifts over nothing and the negative test passes without testing anything. Same fixed Select numbers at touch-menus:220 and 232, touch.spec.ts:49, 52 and 317-319.                                                                                                                                         | Use `textAt(page,'Select','YES')` and read hero card positions from the scene.                                                                                                                                                     |
| 3   | medium   | touch-menus.spec.ts:165, 174, 189, 208, 233, 252; touch.spec.ts:50 | The 300 ms waits that show nothing happened are wall-clock time. A CI runner at 5 to 10 fps gives 2 or 3 frames, and a scene change can take two. A failure would be a false pass. The riddle and hangman cases have no positive tap afterwards to show the overlay still takes input.                                                                                                                                   | Add a `waitFrames(page, n)` helper on `game.loop.frame` instead of 300 ms. After each negative check, tap the right answer or key and assert it takes effect.                                                                      |
| 4   | medium   | tests/e2e/menus.spec.ts:150-156                                    | Keyboard RESET checks the save straight after `press` (60 ms tail). Nothing confirms the prompt opened or closed before each check.                                                                                                                                                                                                                                                                                      | Wait for the prompt text to appear before the second Enter, and for it to disappear before reading `hasSave`.                                                                                                                      |
| 5   | low      | tests/e2e/helpers.ts:202-217                                       | `smallTapTargets` can't fail: `tapZone` already makes every zone at least `TAP_MIN`. It doesn't check what CR5 was about: overlapping targets or zones off screen.                                                                                                                                                                                                                                                       | Assert no two enabled zones in a scene overlap and every zone is inside 960 by 540.                                                                                                                                                |
| 6   | low      | tests/e2e/touch.spec.ts:214-216                                    | `actionHeld('aim')` read straight after `fingers.move` with no wait.                                                                                                                                                                                                                                                                                                                                                     | `expect.poll(() => actionHeld(page,'aim')).toBe(true)`.                                                                                                                                                                            |
| 7   | low      | touch-menus.spec.ts:258; menus.spec.ts:183                         | TRY AGAIN doesn't assert lives reset to 3, though F12 asked for it and the test sets `lives = 1`.                                                                                                                                                                                                                                                                                                                        | Add `g.lives` to the expected tuple.                                                                                                                                                                                               |
| 8   | low      | touch.spec.ts:49-51                                                | The first hero tap checks only that the scene is still Select, not that the selection moved (TQ11).                                                                                                                                                                                                                                                                                                                      | Assert the Select `index` after the first tap.                                                                                                                                                                                     |
| 9   | low      | src/touch.test.ts:191-194; src/controls.test.ts:347-353            | The "uses the thresholds" test only repeats the constants. `endFrame` is tested for a dropped press but not a dropped release.                                                                                                                                                                                                                                                                                           | Drop the constant test or keep it as documentation. Add `released()` is false after `endFrame()`.                                                                                                                                  |
| 10  | info     | touch-menus.spec.ts:4-5, 51-61, 270-277                            | `openPuzzle`, `dropPower`, `loseLife` and `onBossDefeated` are not `scene.start`, are documented as set-up and are followed by real taps. Acceptable. `g.lives = 1` writes state directly, so no journey reaches GAME OVER through damage.                                                                                                                                                                               | Accept, or add a later journey that dies on a pit level.                                                                                                                                                                           |

### Status of earlier findings

- TQ1 fixed. TQ2 fixed (two RESUME journeys, mutation-checked). TQ3 fixed. TQ4 fixed (mutation-checked).
- TQ5 partly fixed: `specialProgress` unit tested, nothing checks the ring reaches "ready" on screen. Acceptable.
- TQ6 fixed (693 by 390 fit and a mid-game orientation swap). TQ7 open, moved to FIX LATER.
- TQ8 fixed except lives (#7). TQ9 fixed. TQ10 mostly fixed, Select positions still fixed numbers (#2).
- TQ11 partly fixed (#8). TQ12 fixed. TQ13 rejected, still fine. TQ14 numbers updated above.

### Notes for architect

Fix #1 first: the Q3 zoom check is the only proof of the user's answer, and its keyboard half can't fail. Then #2. #3 and #4 are cheap hardening against slow CI runners.

Not run by the reviewer: the suites or the mutation checks (relied on tests.txt). Phaser 4's wheel and key handling was reasoned from Phaser 3.

**Builder note added to this report (not the reviewer's):** the wheel half of the zoom test did fail once at HEAD before `preventDefaultWheel: false` was added (it reported `wheel: true`), which is how the desktop zoom bug was found. So the wheel half has in effect been mutation-checked. The keyboard half has not.

## Privacy

### Verdict: PASS

The fix commits add no new storage, device reads, network use or tracking. Everything they do is covered by docs/spec/privacy.md.

### Findings

| #   | Severity | File:line | Data involved | Issue       | Fix direction |
| --- | -------- | --------- | ------------- | ----------- | ------------- |
|     |          |           |               | No findings |               |

### Status of the earlier finding

PV1 (low, device reads not documented) is **resolved**. privacy.md lines 28 to 35 ("Device information") list every read in src: `maxTouchPoints`, `ontouchstart`, `matchMedia('(any-pointer: fine)')`, the window size and `screen.orientation`. The section says these results and the finger and pointer data stay in memory only. A grep of src/ at HEAD finds no other `navigator.` or `matchMedia` use.

### What was checked

- **Storage.** src/ still writes only the two keys in the inventory: src/save.ts:24, 39, 47 and src/controls.ts:105, 130, 138. RESET PROGRESS now opens a YES/NO prompt (MenuScenes.ts `openResetPrompt` and `answerReset`). It calls the same `clearProgress()` as before, and only after YES. That matches the edited privacy.md line 20. The prompt is not stored anywhere.
- **Pointer ids.** `TapTracker` (src/touch.ts) keeps a Set of pointer ids for each tap zone. Ids are removed on up, on out, and on any pointer-up in the scene. The Set is thrown away when the zone is destroyed. No positions are kept and nothing is stored or sent. `TouchControls` still keeps `owners` and the knob offset in memory only. The new re-grab in `move` reads nothing new.
- **Wheel.** `mouse: { preventDefaultWheel: false }` (src/main.ts) only stops Phaser cancelling wheel events. The game reads no wheel data.
- **e2e helpers.** `seedSave` and `hasSave` in tests/e2e/helpers.ts use the existing `bubbagames.biomebound.v1` key, with data in the same shape src/save.ts writes. `window.__still` is scratch state set from `page.evaluate`, and nothing in src/ imports these test files. None of this ships in the build.
- **Network, SDKs and hosting.** The fixes add no fetch, XHR, WebSocket, beacon or external URL. No dependencies were added. `public/_headers` and `wrangler.jsonc` are unchanged.

### Notes for architect

- The privacy.md text on pointer ids ("cleared on release, pause, resume and scene shutdown") also covers `TapTracker`, because zones go when their scene shuts down. No edit is needed.
- Checked: all of fixes.patch, privacy.md at HEAD, and a grep of src/ for storage, network and device APIs. Not checked: the built bundle and runtime behaviour.

## Pen test

### Verdict: PASS

Nothing exploitable in the production build at HEAD 6a3c95c, served at http://localhost:4173 with `public/_headers`.

### Findings

| #   | Severity | What                                                                                                                                  | Evidence                                                                                                                                                                                                                              | Fix                                                                                                  |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 1   | Info     | On touch, YES on the reset prompt counts even when another finger is down elsewhere (YES and NO together, or YES plus the dim layer). | `reset_touch.py` cases `palm_yes_and_no_together` and `palm_yes_and_dim_together` both erased the save. Same as tapping YES on purpose: it needs a second deliberate input after the prompt opens, so it is not a single stray input. | Optional: ignore a prompt tap while more than one finger is down. A design call, not a security fix. |

What passed:

- **Headers:** all 8 served on `/`. `/assets/*` gets the immutable `Cache-Control`. `/_headers`, `.map`, `.env`, `.git/config`, path traversal and `/src/main.ts` return 404.
- **CSP:** blocked with violations logged: inline `<script>`, `onerror=`, `javascript:` URLs, `<style>`, `style=`, and `eval`, `new Function` and string `setTimeout` from a same-origin script. A second origin was blocked for script, CSS, image, fetch, WebSocket and `<base>`. Framing refused by `frame-ancestors 'none'`.
- **Dev code:** `window.__game` is undefined. No `__game`, `URLSearchParams`, `location.search`, `sourceMappingURL`, `localhost` or `.map` files in the bundle. The two `touch=` matches are inside Phaser. `?touch=1` and `?touch=0` change nothing. Dev level shortcuts, markup in the query or hash, and an 8 KB query land on the title with no errors.
- **Storage:** 47 tampered payloads (28 save, 19 bindings), including prototype keys, markup, out-of-range values, 4 MB strings and JSON nested 200k deep. No page error or dialog, the canvas kept animating, prototypes unchanged, bad progress treated as no save.
- **RESET PROGRESS, keyboard:** fresh page per case, prompt opened, then one input. The save survived Enter, Space, Left, A, Esc, Enter held with 25 auto-repeats, a mouse click on YES, wheel and Ctrl+wheel. LEFT then ENTER erases it (control case).
- **RESET PROGRESS, touch (844x390):** the save survived a double tap on the RESET row, a tap on the dim layer, sliding from NO onto YES, a finger down before the prompt opened and lifted over YES, and a tap on the title rows under the prompt.
- **Wheel change:** `preventDefaultWheel:!1` is in the bundle. Wheel and Ctrl+wheel caused no state change, scroll or errors. No wheel handler in the game.
- **`pnpm audit`:** no known vulnerabilities.

### Earlier findings

- PT1 (Low, FIX LATER): still open as planned. `loadBindings` (`src/controls.ts:103-126`) accepts duplicate keys from storage. No crash.
- PT2 (Info, REJECT): unchanged. A hand-edited save still loads the Tundra boss.

### Not tested

The live site, real touch hardware, Firefox and WebKit. HSTS and `upgrade-insecure-requests` checked as text only (local server is plain HTTP). The system Chrome tried to reach accounts.google.com in the background (its own sign-in service, not the game). The sandbox proxy refused all 12 attempts, and later runs used Playwright's bundled Chromium.

### Notes for architect

Scripts and screenshots in `/home/claude/review-pr8/r2/pentest/` (`reset_kb.py`, `reset_touch.py`, `storage.out`). Nothing changed in the repo.

## QA

### Verdict: PASS (for the game)

No functional bugs and no console errors in any run. Three cosmetic or minor items.

### Findings

| id  | sev            | device          | steps                                                                                | expected                                  | actual                                                                                                                                |
| --- | -------------- | --------------- | ------------------------------------------------------------------------------------ | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| F1  | Low            | landscape touch | Gold power-up, tap YES, SWITCH, look at the hero select.                             | No keyboard hints on a touch-only device. | The detail panel shows "ATTACK [Q]" and "SPECIAL [E]". Confirmed in shot `gold-land-choose.png`.                                      |
| F2  | Low (cosmetic) | landscape touch | Hold the joystick and a button, tap the menu button, lift both fingers while paused. | Controls reset visually.                  | The joystick knob stays displaced while paused. It recentres after resume and nothing is stuck. Shot `pause-land-fingers-lifted.png`. |
| F3  | Low (cosmetic) | landscape touch | Pause just after the level starts.                                                   | Clean layout.                             | "PAUSED" overlaps the fading "TUNDRA LEVEL 2" banner. Same shot.                                                                      |
| F4  | Info           | both phones     | Resume while the joystick finger is still down.                                      | Either is acceptable.                     | The hero stands still until that finger moves, then moves normally. Deliberate (Q4).                                                  |
| F5  | Info           | portrait touch  | Puzzle script run in parallel with other browsers.                                   | n/a                                       | Two portrait runs once stayed on Puzzle after the correct tap. Re-runs alone passed 5 of 5. Put down to timer slowness under load.    |

### Covered

- Title on touch, both orientations, with and without a save: rows tap along their full 560 px width, DIFFICULTY cycles, the RESET prompt opens on NO, taps outside and on rows beneath do nothing, NO keeps and YES erases the save.
- Play in both orientations: joystick, joystick plus attack, plus special (three fingers), plus a jump tap. Pause with three fingers down, lift while paused, resume: nothing held, no drift. Resume with the joystick finger down then move it: works both ways.
- Riddle, teaser and hangman in both orientations: a held finger lifted over a wrong answer or letter does nothing. A deliberate wrong tap costs one mistake. The right answer opens the gate.
- Gold power-up: lifting a held finger over NO does nothing. NO and KEEP keep the hero. YES and two taps on a card switch it.
- GAME OVER and VICTORY on touch: all buttons work (reached by starting the scenes directly).
- Desktop 1280x720: no tap zones or touch UI. RESET prompt on NO, LEFT and RIGHT toggle, ESC keeps, ENTER on YES erases. Mouse clicks do nothing. Ctrl+wheel on the canvas is not cancelled.
- Console: zero errors in every run.

Not covered: real death into GAME OVER, beating a boss into VICTORY, the Controls screen, keyboard GAME OVER and VICTORY (these are in the committed journeys).

### Other notes

- In landscape hangman the faint touch pads show through the 97% opaque puzzle panel.
- The landscape Title footer hint is small (13 px game size).
- The two GAME OVER buttons nearly touch (6 px gap). Both tap correctly.

Scripts in /home/claude/review-pr8/r2/qa/ (t1 to t6), screenshots in qa/shots/.
