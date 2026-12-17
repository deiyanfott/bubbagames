# Fix list: PR #18 diagnostics log and `?diag=1` panel (2026-12-17)

Triage of `docs/reviews/2026-12-17-diagnostics-log.md`. Branch `feat/diagnostics-log`, head
b168a9d. Design: ADR 0010.

10 FIX NOW, 4 FIX LATER, 0 REJECT. Overall verdict FAIL on test quality (save behaviour changed
with no new tests), code quality CONCERNS. No privacy or security FAIL: security, performance,
privacy and the pen test all pass.

Finding ids refer to the review: code #n, sec #n, perf #n, test #n, priv #n, pen #n. Fix ids are
D1 to D10.

The panel exists for one job: telling which input layer loses the iPad touches. So FIX NOW holds
everything that would make the panel mislead that diagnosis, the three high test findings, and
cheap items in files the fixes already open.

## FIX NOW, in order

Game code (D1 to D3) comes before the unit tests (D4 to D6) and the journeys (D7, D8). D1 comes
first because D5 and D8 test its rules. D9 and D10 are done by the architect in this triage.

### D1. Watchdog rules that miss or invent the iPad case (code #1, pen #1, code #3)

- Owner: game-dev
- Files: `src/diag.ts` (`watchdogConditions`, the `touch` listeners around line 353, the Phaser
  `onDown` hook around line 534, `snapshot` around line 592), `src/ui/TouchControls.ts` (`down`)
- Fix: implement the three rule changes now in ADR 0010, Watchdogs.
  - code #1, ghost finger: fire when the browser reports `touches > 0`, no touch event has
    arrived for over 2 s, and fewer Phaser slots are both down and owned by `TouchControls` than
    the browser has touches. This covers a touch with no Phaser slot (the old rule) and a slot
    left down with no owner after `releaseAll` or `destroy` (the dropped `touchend` case). The
    detail text gives all three numbers, for example `2 touches, 2 slots down, 0 owned`. A slot
    owned by the controls with a finger really resting on it does not fire. Stuck slot keeps its
    rule (`touches === 0` and a touch slot down).
  - pen #1, Phaser missed touches: count browser `touchstart` events whose target is the canvas
    in a separate counter (`dom.touchstart.canvas`), and compare that with Phaser's
    `POINTER_DOWN` (not `POINTER_DOWN_OUTSIDE`). A tap on the letterbox no longer counts. A
    canvas touch that Phaser reports as outside still counts as missed, because that is one of
    the suspects. Detail text: `N canvas touches not seen by Phaser (outside M)`. The panel's
    `dom` line keeps the total and adds the canvas count.
  - code #3, controls missed touches: `TouchControls.down` records the `phaser.gameDown` counter
    at the moment it claims a finger (through `src/log.ts`, for example a counter set at claim),
    and `snapshot` reads that instead of taking it on the next tick. Add a comment on the order
    of the two `POINTER_DOWN` handlers: whichever runs first, the lag after a claim is at most 1,
    below the threshold of 2.
- Check: D5 unit tests and D8 journeys. `pnpm typecheck` and `pnpm lint` pass.

### D2. TouchControls and tap log points (code #2, code #4, priv note on `tapZone`)

- Owner: game-dev
- Files: `src/ui/TouchControls.ts` (`releaseAll` line 169, the destroyed entry lines 326 to 335),
  `src/ui/tap.ts`, callers of `releaseAll` in `src/scenes/GameScene.ts`
- Fix:
  - code #2: drop `listeners` from the destroyed entry. Phaser's InputPlugin removes all its
    listeners on SHUTDOWN before `destroy` runs, so the count is always 0 and reads as "clean"
    whatever happened. A one-line comment says why the field is not there. ADR updated.
  - code #4: make `releaseAll(cause)` take a required cause. Every caller passes one.
  - priv note: add the `tapZone` log point from ADR 0010 (layer 3): when a tap is dropped because
    the pointer `wasCanceled`, log `tap cancelled` at `info` with the button label. "No tap works"
    is the iPad symptom, so a silently dropped menu tap has to show.
- Check: `pnpm typecheck` (a call without a cause fails to compile). D6 unit test for the tap
  log. Existing cancel journey in `touch-menus.spec.ts` still passes.

### D3. Panel clean-ups in `src/diag.ts` (code #5 to #10, pen #2)

- Owner: game-dev
- Files: `src/diag.ts`
- Fix:
  - pen #2: the `scenes` line shows Game always, plus every other scene that is running or
    paused (Title, menus, overlays, GameOver), so it never reads `scenes -` on a menu. Stay
    within 64 characters: show key and status only, cut with `+n` if needed.
  - code #7: each watchdog logs under its own category: `stuckDying` as `life`, `orphanPause` as
    `scene`, the touch ones as `touchui` or `pointer`.
  - code #8: size `lastDownAt` and `upSince` from `game.input.pointers.length`, behind one bounds
    guard, instead of the literal `[0 x6]` and `[null x6]`.
  - code #9: add the mouse manager's enabled flag (null-safe) to the input flags, and use one key
    name (`key`) in every scene entry.
  - code #5: a why comment on the three `as Record<WatchdogName, ...>` casts in
    `createWatchdogState`, or a typed loop that needs none.
  - code #6: the `evaluateWatchdogs` TSDoc says it mutates `state`.
  - code #10: a comment that the bare `'blur'` and similar strings match `Phaser.Core.Events`,
    because Phaser is imported as a type only.
- Check: `pnpm lint`, `pnpm typecheck`. D5 panel test: on Title the `scenes` line names Title,
  and no line passes 64 characters.

### D4. Save and bindings log tests (test #1, test #9)

- Owner: test-writer
- Files: `src/save.test.ts`, `src/controls.test.ts`
- Tests:
  - test #1: one test per `loadProgress` rejection (`json`, `shape`, `map`, `level`,
    `character`), each blocked operation (read, write, remove, using a storage stub that throws a
    named error) with its operation and error name, and the `saved` and `cleared` entries with
    map and level. Store a progress string containing `secret` (as a map name and as broken JSON)
    and assert no log entry contains `secret` anywhere in `msg` or `data`.
  - test #9: the `json` and `reserved` key reasons in `loadBindings`, with no key code in any
    entry. Reset the log threshold in `afterEach` so later tests don't inherit `warn`.
- Check: mutation checks, recorded in the PR description. Remove the `level` rejection log call
  in `src/save.ts` and its test fails. Add the raw stored string to the JSON rejection entry and
  the `secret` test fails. Revert both.

### D5. Diagnostics unit tests (tests for D1 and D3, test #4, test #7, test #10)

- Owner: test-writer
- Files: `src/diag.test.ts`
- Tests:
  - D1 ghost finger: fires for touches 2, slots down 2, owned 0, quiet events 2.5 s. Quiet for the
    same with both slots owned. Fires for touches 1 and no slot down (old case kept). Quiet
    under 2 s.
  - D1 Phaser missed: letterbox touches (canvas count unchanged) never fire. Two canvas touches
    with no `POINTER_DOWN` fire, and the detail includes the outside count.
  - D1 controls missed: a Game down in the same tick as a claim, followed by one more unclaimed
    down, does not fire. Two unclaimed downs after a claim do.
  - D3: the scenes line on Title, the watchdog categories.
  - test #4: "installs nothing in production" also asserts no `document` listeners, no
    `game.events` handlers and no scene `start` hooks.
  - test #7: spy on `localStorage`, `sessionStorage`, `fetch`, `sendBeacon`, `XMLHttpRequest` and
    `WebSocket` around `startDiagnostics` with `?diag=1` and several timer ticks, and assert none
    is called.
  - test #10: change the stale "BUG ... Remove .fails" comment at line 907 to a regression note.
- Check: mutation checks, recorded in the PR description. Put back `downSlots.length === 0` as
  the ghost-finger slot condition and the dropped-touchend test fails. Compare all touchstarts
  instead of canvas ones and the letterbox test fails. Take the gameDown value on the tick again
  and the same-tick test fails. Coverage thresholds stay or go up.

### D6. No allocating log call on the touch move path, and the tap log (test #6, D2)

- Owner: test-writer
- Files: new `src/ui/TouchControls.test.ts` (no unit test builds a `TouchControls` today, so it
  needs a small fake scene with an input event emitter), and a test for `tapZone` in the same
  file or a new `src/ui/tap.test.ts`
- Tests: with the threshold at `info`, a burst of `move` events on a held joystick and several
  `endFrame` calls record no log entry and never call `log.debug` or `log.info` (spy on both).
  A cancelled tap logs `tap cancelled` with the label and does not fire the tap.
- Check: mutation check. Remove the `log.on('debug')` guard around the move log and the test
  fails. Revert.

### D7. Production checks with `?diag=1` (test #2, sec #2)

- Owner: qa-tester
- Files: `tests/e2e/production.spec.ts`
- Fix:
  - test #2: the `?diag=1` test (line 88) also applies the `console.info`, `console.log` and
    `console.debug` filter the plain test uses, after a few taps and a panel refresh, and
    asserts none was printed.
  - sec #2: a test that reads every `dist/assets/*.js` file and asserts none contains `__game`,
    `__log`, a read of the `log` parameter, or the level shortcut names (`?map=` and the
    `get('map')` style reads). Fail with a clear message if `dist/` is missing.
- Check: mutation checks. Add a `console.info` call behind the `diag` branch in `src/log.ts`
  locally and the console test fails. Remove the `import.meta.env.DEV` early return in
  `src/log.ts` locally, build, and the bundle test fails. Revert both.

### D8. Diagnostics journeys that reach the real paths (test #3, test #5, test #8, pen #1)

- Owner: qa-tester
- Files: `tests/e2e/diag.spec.ts`, `tests/e2e/touch-helpers.ts` if a helper is needed
- Fix:
  - test #3: with `?diag=1`, throw `new Error('<img src=x onerror=1>')` from a page task
    (`setTimeout` so it is uncaught) and an unhandled rejection with the same text. Wait one panel
    refresh. Assert the panel element has no child elements, `document.querySelector('img')` is
    null, and the panel text contains `<img`.
  - test #5: replace the `loseLife` evaluate with a real pit death on a pit level while the
    joystick and SPECIAL are held (two fingers). A pit hit costs 3 segments per damage step, so
    the hero falls until hp runs out (`hazardHit` in `GameScene.ts`). Assert the `loseLife` entry
    has cause `hazard`, an `up` entry for both fingers after they lift,
    and a `releaseAll` or `destroyed` entry. Then a last-life run that reaches GameOver and
    asserts the scene entry from Game to GameOver.
  - test #8: the panel-area tap asserts a `down` entry with control `jump`, or a change in the
    hero's y, not only Phaser's count.
  - pen #1: on the touch project at 844 by 390, four taps on the letterbox leave no
    `phaserMissed` warn and show the outside count on the panel. Four taps on the canvas raise
    the canvas count and still no warn.
- Check: mutation checks. Change the panel write from `textContent` to `innerHTML` locally and
  the markup journey fails. Revert D1's canvas filter locally and the letterbox journey fails.
  Revert both. Both touch projects and the desktop project pass.

### D9. ADR 0010 matches the code (architect, done in this triage)

- Watchdog table: ghost finger (D1), Phaser missed touches counts canvas touches only (D1),
  controls missed is taken at claim time (D1). The layer 1 ghost-finger row matches.
- Destroy log point: no listener count (code #2), with the reason.
- `tapZone` cancelled tap kept as a log point (D2).
- Panel scenes line shows any running or paused scene (pen #2).
- Ring buffer wording: fixed size, an entry object is built only when the log is on (perf #4).

### D10. Privacy spec (architect, done in this triage)

- `docs/spec/privacy.md`, Device information: points to the Diagnostics reads, says the
  fullscreen check also runs with `?diag=1` on any device, and names `pageshow` `persisted`
  (priv #1).
- `docs/spec/privacy.md`, Diagnostics: error text on the panel comes from the browser as is and
  may come from other scripts on the page, such as browser extensions, so it can show in a
  screenshot (sec #1, pen note). Parsing of stored values stays inside `try`, so a parse error
  that quotes stored text is never uncaught (priv #2).

## FIX LATER (added to docs/STATUS.md)

| Id      | Finding                                                                   | Reason to wait                                                        |
| ------- | ------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| perf #1 | `diagState()` runs on pause, resume, death and respawn with the log off   | Event paths, a few small objects. Guard with `log.on('info')` later   |
| perf #2 | Level built data filters `def.statics` every level start with the log off | Once per level. Same guard, when GameScene is next open               |
| perf #3 | The panel copies all 400 entries every 500 ms to show about 12            | Only with `?diag=1`. Add `log.tail(n)` when `src/log.ts` is next open |
| perf #5 | Boss move data object built unguarded on each move change                 | A few times a fight. Guard when `src/game/bosses.ts` is next open     |

## REJECT

None.

## Questions for the user

None. Every item is a correctness or test fix inside the design already approved in ADR 0010.

## Done (builders, 2026-12-17)

All FIX NOW items, D1 to D10, are done. Each test that guards a behaviour was checked by changing
the source line for one run: the test failed, and the line was restored.

- D1 to D3 (game-dev, 348ccb5): the new ghostFinger, phaserMissed and controlsMissed rules, a
  canvas touchstart counter, a counter set when the controls claim a finger (`log.setCounter`),
  `releaseAll` cause required, no `listeners` field on destroy, per-watchdog categories, the
  scenes line with menus, and the clean-ups.
- D4 to D6 (test-writer): save and bindings log tests with a "secret" check, the 12 diag tests
  updated to the new rules, the dropped-touchend and letterbox cases, stronger "installs nothing
  in production" checks, storage and network spies around `startDiagnostics`, and new
  `src/ui/TouchControls.test.ts` and `src/ui/tap.test.ts`. 412 unit tests, 98.4% branches.
- D7 and D8 (qa-tester): a quiet production console with `?diag=1`, a bundle check for dev-only
  strings, markup through a thrown error and a rejection shown as text only, a real pit death
  with two fingers held, a last-life run to GAME OVER, the panel tap making the hero jump, and no
  phaserMissed for letterbox taps on phone and iPad sizes. 86 journeys pass.
- Notes: a normal death logs neither `releaseAll` nor `destroyed`, so the journey asserts both
  are absent there and checks `destroyed` on the GAME OVER run. The pit journeys use the Ant,
  because the Penguin's slide carries it across the pit. One `?diag=1 shows the panel` run failed
  once and passed on every rerun, cause not found.

## FIX NOW: CI journey timeouts on 1cf7566 (added 2026-12-17)

CI e2e on 1cf7566: 2 failed, 2 flaky, 86 passed in 28.9 minutes (a fast runner takes about 15).
Every failure is a wait on a game timer that ran out on a slow runner. The branch did not cause
it: from `onBossDefeated` to Victory running took 10.2 s on `main` and 10.8 s on this branch at
12x CPU throttle, and game time kept pace with wall time, so the cost is scene start-up work. A
15 s wait leaves too little room on a runner slower than that. The fix is in the waits, not the
game.

### D11. One named budget for waits on game time (CI 1cf7566)

- Owner: test-writer
- Files: `tests/e2e/helpers.ts`, `tests/e2e/levels.spec.ts`, `tests/e2e/touch.spec.ts`,
  `tests/e2e/diag.spec.ts`. Read-only check of `tests/e2e/touch-menus.spec.ts` (it already goes
  through `waitForScene`).
- Fix:
  - Add two exported constants to `helpers.ts`, each with a TSDoc comment giving the reason
    (slow CI runners, the 12x throttle measurement above, and the 60 s Playwright test timeout
    they must stay well inside):
    - `SCENE_WAIT_MS = 30_000`: used by `waitForScene`. Covers scenes started after a game delay
      plus start-up work, such as Victory 3400 ms of game time after the boss falls.
    - `GAME_WAIT_MS = 20_000`: every other wait for something the game does on its own clock
      (a respawn, a hit landing, the hero moving or jumping, a shot appearing, a puzzle's
      feedback ending, a level change, a frame count).
  - Use `GAME_WAIT_MS` in place of the literal at: `helpers.ts` `holdUntil` default (line 86),
    `waitUntilStill` (130), `waitForMoveRight` (142), `waitFrames` (275). `levels.spec.ts` lines
    48 (the failing respawn poll), 92, 97, 121, 156, 213. `touch.spec.ts` lines 85, 97 (the
    failing jump wait), 117, 221, 238. `diag.spec.ts` line 147 (the respawn log entry).
  - Leave alone: the `30_000` pit-drop polls in `diag.spec.ts` (144, 203), which repeat drops
    and already have their own budget, the `60_000` invulnerability values (game data, not a
    wait), and the `5000` panel polls in `production.spec.ts` (a wall-clock 500 ms refresh on
    the production build).
  - No new bare timeouts, no `scene.start`, no change to `playwright.config.ts`, retries or CI.
    A longer budget costs time only when a wait would have failed anyway.
- Check:
  - `grep -nE 'timeout: ?[0-9]' tests/e2e` lists only the pit-drop polls and the production
    panel polls. `pnpm typecheck` and `pnpm lint` pass.
  - `pnpm test:e2e` passes locally on all projects.
  - CI e2e on the fix commit: 0 failed, and none of `VICTORY: BACK TO TITLE is tapped`,
    `a weak hero has 14 hp...` or the joystick and jump journey in `touch.spec.ts` is flaky. If
    any still fails at the new budget, stop and report to the architect with the run time. Do
    not raise the numbers again.
