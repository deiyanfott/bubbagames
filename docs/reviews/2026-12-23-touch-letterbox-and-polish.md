# Review: `fix/touch-letterbox-and-polish` (PR #49)

Reviewed on 2026-12-23 at cdb3d88 against `main` (cdc8e14). Overall verdict: **CONCERNS**.
`pen-tester` was not run, because the user didn't ask for it.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | CONCERNS | 0        | 0    | 1      | 3   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 5   |
| Test quality | CONCERNS | 0        | 0    | 2      | 5   |
| Privacy      | PASS     | 0        | 0    | 0      | 1   |

Test data given to the reviewers: 1367 unit tests passed with 100% coverage. The full journey suite
in the container had 235 passed, 8 skipped and 0 failed, on the same game and test code. The runs
were made just before the review and not repeated for it.

The reports are unchanged, apart from file paths made relative to the repo and heading levels.

## Code quality

### Verdict: CONCERNS

No crash, lost save, softlock or unfinishable level found. One medium issue is in the joystick itself. The rest are low. This was a code read only: I ran no tests.

### Findings

| #   | Severity | File:line                                                                     | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Suggested direction                                                                                                                                                                                                                                                                                                                                               |
| --- | -------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `src/ui/TouchControls.ts:225-238`, `:283-297` (areas from `src/touch.ts:195`) | **Two fingers can own the joystick, and lifting either one stops the hero.** `claim()` gives `joy` to a second finger and moves the knob to it. `up()` then sets the knob to 0,0 for any `joy` owner, even when another finger still has `joy`. Example: the thumb holds right and a palm lands in the left bar (y over 280). The hero turns left. When the palm lifts, `joyHeld` stays true with the knob centred, so the hero stands still until the thumb next moves. The logic is older than this branch, but the bars now add the area where a holding hand rests. It also breaks the ADR 0016 rule "A finger on the joystick steers from anywhere ... until it lifts". The ADR's device note covers a resting hand walking left, but not this. No unit test or journey I found has two fingers on the joystick. | Let one finger own the joystick at a time. For a bar touch at least, ignore a new `joy` claim while another finger has it. In `steer()`, don't give `joy` to an unowned finger while it is taken. Otherwise, recentre in `up()` only when no `joy` owner is left. Add a unit test: thumb steering, second finger down and up in the left bar, `right` stays held. |
| 2   | low      | `docs/spec/controls.md:78-79`, `src/scenes/GameScene.ts:1616`, `:1672`        | The spec says the level's name is hidden under "Pause or another overlay" and "returns for the rest of its time". That is true for Pause only. The gold prompt and the puzzle also call `banner.setAlpha(0)` first, and `puzzleSolved` and `finishGoldSwitch` then show a new banner. The old text never returns there.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Say in the spec that it returns after Pause. The two `setAlpha(0)` calls are now redundant for hiding, since `pauseUnder` hides the banner. Remove them, or comment why they stay.                                                                                                                                                                                |
| 3   | low      | `src/controls.ts:163-168`, `docs/spec/controls.md:26-28`                      | "Only an edited save can hold one twice" is not quite true. The check runs after defaults are filled in. The comment at `:207` says a browser can report key code 0 and that a load drops it, and the refusal of 0 came with the held-key fixes (`docs/reviews/2026-12-23-held-keys-and-pause-fixes.md`). An older save whose only key for an action is 0 gets that action's defaults. If the player had moved one of those keys to another action, it now counts as repeated, and **all** their bindings load as defaults. This is rare, and Controls can rebind them.                                                                                                                                                                                                                                               | Correct the comment and the spec sentence. Or, for an action that fell back to defaults, drop only the default keys already used elsewhere.                                                                                                                                                                                                                       |
| 4   | low      | `src/touch.ts:161-172`                                                        | `ATTACK`, `SPECIAL`, `MENU_BUTTON`, `ATTACK_REACH`, `SPECIAL_REACH` and `JOY_REACH` are now exported, but only the first constant of each group has a doc comment. `.claude/rules/comments.md` asks for TSDoc on every exported constant outside scenes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Add one line to each, or export one documented object per group.                                                                                                                                                                                                                                                                                                  |

**Checked against Phaser's code, no problem found**

- **Pointer slots and `identifier`:** `touchend` and `touchcancel` set `active` to false but leave the old `identifier`. The `!p.active` check stops a lifted finger's slot from matching a reused identifier. The loop picks the first active match, as Phaser does.
- **Event order:** Phaser's `touchmove` handler is on the canvas, so it runs before the window listener. A finger that started on the canvas and is still over the game is left to Phaser. If both handle a move, they use the same position and the result is the same.
- **`transformXY`:** it takes page coordinates, handles the CSS rotation, and does not clamp to the canvas.
- **Pause and resume:** `scene.pause()` takes effect at once, and `canInput()` is false while paused, so `isActive()` blocks the listener. Fingers are released on both sides.
- **Scene change and restart:** SHUTDOWN removes the window listener and clears the owners. A held finger can take the joystick only by moving in its area.
- **Cancelled touches:** they arrive through `processUpEvents` as an up.
- **Banner and pads:** `onResume` shows both again after Pause, the puzzle and the gold prompt. King Karrot's second banner uses the scene clock, so it waits during a pause. Return to title stops Game, and the next `create()` builds a new banner and new pads.
- **Diagnostics panel:** it has `pointer-events: none`, so it can't cause a false `outside on canvas` warning.
- **Orientation:** one frame is pending at a time, and it reads the orientation again when it runs.
- **Rename and shards:** no `touchOnly` is left in `src/` or `tests/`. The weights 48:50:73:72 add up to 243, which matches 230 plus the 13 new journeys.

### Notes for architect

Fix 1 before the merge, or at least before the real-device check (N10), because a hand resting on a phone's left bar will hit it.
Items 2 to 4 are small wording and comment fixes that can go in the same pass.

## Security

### Verdict: PASS

Read code only: the src, workflow, spec, ADR and e2e parts of the diff, the current files, and Phaser's input source. I skimmed past the unit test diffs for `touch` and `TouchControls`. Nothing was run.

### Findings

| #   | Severity | File:line | Issue       | Why it matters |
| --- | -------- | --------- | ----------- | -------------- |
| -   | -        | -         | No findings | -              |

What I checked:

- **Tampered storage:** `src/controls.ts:145-169` looks up fixed action ids only, so `__proto__` or `toString` keys are never used as data. Each code must be an integer from 1 to 511 and not reserved. A repeated key returns a clone of the defaults and doesn't write to storage.
- **Dev-only code:** `__game` and `__log` (`src/main.ts:59`), the `touch` parameter (`src/touch.ts:9`), the `log` parameter (`src/log.ts:117`) and the level shortcuts (`src/scenes/MenuScenes.ts:144`) are still behind `import.meta.env.DEV`. Production reads only `diag`, with `=== '1'` (`src/diag.ts:43`). The new e2e code uses `__game` in tests only.
- **CSP and network:** `public/_headers`, `wrangler.jsonc` and `package.json` are not in the diff. `src` has no `fetch`, XHR, beacon, WebSocket, `innerHTML` or `eval`.
- **Listener clean-up:** the `touchmove` listener is added and removed with the same stable function and matching capture (`src/ui/TouchControls.ts:154`, `:398`). It is passive, and it returns early when the scene's input is inactive, which covers pause. `POINTER_DOWN_OUTSIDE` is removed too.
- **Log contents:** the new entries hold the slot id, control name, owner count, the `bar` flag and fixed reasons. They hold no coordinates, touch identifier or key code.
- **Misplaced taps:**
  - A bar touch can claim only joystick, ATTACK, SPECIAL or menu, and never jump.
  - `tapZone` needs both the down and the up on the target, so a finger sliding from a bar onto a Pause or puzzle button does nothing.
  - Slot 0 is ignored in the bars, which covers Safari's made-up click there.
  - The "outside on canvas" fallback (`:213-217`) would act on touches to any page element laid over the canvas. The only one today is the diagnostics panel, which has `pointer-events: none` (`src/style.css:64`), so it can't be reached that way.
- **Workflow:** only a comment and the literal `PWTEST_SHARD_WEIGHTS` value changed. Permissions, pinned actions and `run:` inputs are the same. The weights add up to the documented 243 tests. I did not run `check:shards`.

### Notes for architect

Nothing to prioritise. For later: a tappable HTML element placed over the canvas would also trigger game controls through the "outside on canvas" fallback, so keep overlays at `pointer-events: none` or revisit that branch.
The Safari made-up click is covered by unit tests only, as ADR 0016 says, so tap the bars on a real iPad in N10.

## Performance

### Verdict: PASS

No stutter, leak or download problem found. All five findings are low and none blocks the merge. No frame times were measured, by the PR or by me. I read the code and Phaser's source but ran nothing.

### Findings

| #   | Severity | File:line                                                                  | Issue                                                                                                                                                                                           | Estimated impact                                                                                                                                                                                                                                                                         | Suggested fix                                                                                                                                                     |
| --- | -------- | -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | src/ui/TouchControls.ts:259                                                | `touchMove` calls `transformXY` for every moving finger, including canvas fingers that Phaser has already handled. Our result is then thrown away.                                              | Reasoned: a few arithmetic operations per finger per event. When the page is CSS-rotated, it also reads `clientWidth` and `clientHeight`. Phaser's own handler has just run `elementFromPoint` for the same canvas move, so layout should already be clean. A forced layout is unlikely. | Optional: before the transform, skip fingers whose owner is set and isn't `'joy'`. `steer` ignores them anyway. This helps only ATTACK, SPECIAL and jump fingers. |
| 2   | low      | src/ui/TouchControls.ts:105                                                | The comment says "a move allocates nothing". A move that steers still allocates the results of `clampKnob` and `joystickActions`, plus loop iterators.                                          | Reasoned: a few small short-lived objects per move event, not per frame. The first two were there before this PR.                                                                                                                                                                        | Reword it to "so the position allocates nothing". No code change needed.                                                                                          |
| 3   | low      | .github/workflows/ci.yml:184                                               | The weights 48:50:73:72 add up to 243, which matches 235 passed plus 8 skipped. The 8.8 to 8.9 minutes a shard is an estimate. The 13 new journeys use container time times 1.74, not CI times. | Shard 4 measured 13.0 min on a slow runner against a median of 9.8, about 1.33 times. The same slowdown on 8.9 gives about 11.8 min, just under the 12 min trigger. The 20 min limit is not at risk.                                                                                     | Record the four shard times from this PR's CI run in ADR 0011. Change the weights only after several runs.                                                        |
| 4   | low      | src/scenes/MenuScenes.ts:1090 (diff line, the touch hints in `TitleScene`) | The two hint lines go from 13 to 18 px, so their text canvases are larger.                                                                                                                      | Reasoned: roughly 30 KB more pixel data a line at 4 bytes a pixel. Drawn once per Title scene and freed with it.                                                                                                                                                                         | None.                                                                                                                                                             |
| 5   | low      | Bundle                                                                     | Game code grew with no new dependency.                                                                                                                                                          | Measured (your figures): all JavaScript 471.55 to 472.15 kB gzip (+0.60, budget 519). Game code 65.07 to 65.68 kB (+0.61, budget 72, so 6.32 kB left).                                                                                                                                   | None.                                                                                                                                                             |

**Checked and clean (all from reading the code)**

- **Moves handled twice:** normally each move steers once. Phaser listens for `touchmove` on the canvas only, so a finger that started in a bar never reaches it. A canvas finger that slides into a bar gets no Phaser move. At the exact canvas edge both could run, with the same result.
- **Listener cost:** the listener is passive, so it can't block scrolling or delay the browser. It redraws nothing, because drawing stays in `draw()` once a frame. It returns early while the scene is paused.
- **`sync()`:** one pass over the owners replaces four and allocates no more than before.
- **Clean-up:** `destroy` removes the `touchmove` listener and `POINTER_DOWN_OUTSIDE` with the same stable handlers on `SHUTDOWN`, so restarts don't stack listeners. Phaser also hears touch end and cancel on the window, so a finger in a bar gives back its pointer slot.
- **Hiding the pads and banner:** the small array in `setVisible` is built only when an overlay opens or closes. Hidden graphics are skipped while the paused scene still renders, a slight saving.
- **`src/orientation.ts`:** an improvement. A burst of resize and rotation events now gives one `scale.refresh()` and one log entry from this code, not one per event. Its listeners are added once per page.
- **Cloudflare build minutes:** nothing in the diff changes the Cloudflare build. The journeys run on GitHub runners, which ADR 0011 says are free for this public repo.

### Notes for architect

Nothing needs fixing before the merge. Prioritise recording the real shard times (#3). Finding 2 is a one-line comment fix, and 1 is optional.

## Test quality

### Verdict: CONCERNS

No FAIL condition is met. The new key binding rule has tests for behaviour, storage and the log. No threshold was lowered: `vitest.config.ts` is not in the diff, and all its thresholds are 100.

I read the tests and code and ran nothing. The test results are the ones you gave me.

**Coverage:** 1367 passed, 100% reported against thresholds of 100 for lines, functions, statements and branches, overall and for `src/controls.ts`. That figure covers `src/touch.ts` (`barControl`, `isBesideGame`) and `src/controls.ts`. It does not cover `src/ui/**`, `src/orientation.ts` or `src/scenes/**`, which `coverage.exclude` lists. Most of this change is there, so the unit tests, journeys and hand mutations are the only evidence for it.

### Findings

| #   | Severity | File:line                                                                                 | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                | Test that should exist                                                                                                                                                                                                                              |
| --- | -------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `src/ui/TouchControls.test.ts:252` (`browserMove`), code at `src/ui/TouchControls.ts:253` | Every stand-in `touchmove` carries exactly one changed touch. The journeys never move two fingers in one event either. If the code read only `changedTouches[0]`, or the inner `break` became `return`, every test would pass. On a device the joystick would freeze when another finger moved in the same event.                                                                                                                                  | One event with two changed touches: first an ATTACK finger (or an unknown identifier), then the joystick finger in a bar. Assert that the joystick steers. Repeat with the order swapped.                                                           |
| 2   | medium   | `tests/e2e/touch-letterbox.spec.ts:216`                                                   | This journey covers Pause, sliding onto RESUME, rejoining, a puzzle, and rejoining again. You report the slowest `touch-letterbox` test at 29.4 s of 60 s at 66 ms a frame, without saying which test it was. ADR 0011 puts CI at 1.74 times container time. If that applied on top of slow frames, 29.4 s would become about 51 s. That is a worst-case estimate, not a measurement. A failure also wouldn't say which of the two overlays broke. | Split it into a Pause journey and a puzzle journey, each with its own held finger. Recheck the shard counts afterwards.                                                                                                                             |
| 3   | low      | `src/ui/TouchControls.test.ts:350`                                                        | "is listened for without blocking the page" checks only the event name. The stand-in `addEventListener` drops its third argument, so removing `{ passive: true }` passes. The name claims something the test doesn't check.                                                                                                                                                                                                                        | Record the options and assert `passive: true`, or rename the test.                                                                                                                                                                                  |
| 4   | low      | `src/scenes/MenuScenes.ts:250` to `267`                                                   | Nothing tests the Title hint change (13 to 18 px, moved to y 500 and 522). controls.md promises 18 px and STATUS N4 says "clear of the last row". A longer line running off the 960 px canvas, or a hint overlapping the RESET PROGRESS row, would pass.                                                                                                                                                                                           | In `touch-menus.spec.ts`, seed a save so all the rows show. Assert that both hints are 18 px, have bounds within 0 to 960 by 0 to 540, and don't overlap each other or the last row's text. Compare bounds, not fixed widths, because fonts differ. |
| 5   | low      | `tests/e2e/touch.spec.ts:362` and `403`                                                   | controls.md says the pads also hide under the gold power-up prompt. Only Pause and the puzzle are checked. All three share `pauseUnder` today, so this would catch only a later split.                                                                                                                                                                                                                                                             | Add `padsShown` checks to the existing gold prompt journey, while Select is open and after the return.                                                                                                                                              |
| 6   | low      | `tests/e2e/menus.spec.ts:118`, `tests/e2e/touch.spec.ts:429`                              | After resume, only `visible` is checked. Code that set the banner's alpha to 0 on resume would pass, although the spec says the name returns for the rest of its time. The tests also need Pause to open within about 2.4 s of game time (2000 ms plus a 400 ms fade). The reported 66 ms run covered only `touch-letterbox`, so slow frames are unproven for these two.                                                                           | Record banner alpha changes from the resume event, or read the alpha in the first frame after it, and compare with the paused value. Run both tests once with `E2E_FRAME_MS=66`.                                                                    |
| 7   | low      | `tests/e2e/touch-letterbox.spec.ts:33` (`PHONE`)                                          | No journey presses the menu button from a phone's right bar. The unit tests cover the area (`barControl(1000, 81.9)`) and the handler (`BAR.menu`), so only the real page mapping there is untested.                                                                                                                                                                                                                                               | Add a tap at about x 1010, y 40 to the end of the phone journey and wait for Pause.                                                                                                                                                                 |

What I checked and found sound:

- **Expected values:** the `barControl` cases are written-out numbers that match the ADR table, with both sides of each main edge. They don't import the code's constants.
- **Stand-in scene:** Phaser's source confirms that touch pointers match on `active` and `identifier`, that slot 0 is always active, and that `isActive()` depends on the scene being able to take input. The stand-in models all three. Its page offset and scale would expose a skipped `transformXY`. The journeys cover the real rotated mapping and a real cancel.
- **"Nothing happens" checks:** the phone journey first proves that Phaser has both fingers, then waits by frames.
- **Waits:** the new specs add no fixed waits. The 120 ms waits in `Fingers.tap` and 150 ms in `waitForScene` were already there.
- **Slot 0 in the bars:** covered by unit tests only, as the ADR states.

### Notes for architect

Do #1 first: it is a small unit test for a likely two-thumb case that nothing covers. Then decide on #2 before the CI run, because splitting the journey changes the test count and the shard weights. The rest can be batched or deferred.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                               | Data involved                                                                   | Issue                                                                                                                                                                                                                                                                                                                                                                                    | Fix direction                                                                                                                                        |
| --- | ----------------------------------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | src/ui/TouchControls.ts:106, 258-259 (spec: docs/spec/privacy.md:95-97) | Last finger position from the `touchmove` listener, in game pixels, memory only | The scratch object `point` keeps the last position after release, pause, resume and shutdown. `up`, `releaseAll` and `destroy` clear `owners` and the knob but not `point`. The spec says finger positions are "cleared on release, pause, resume and scene shutdown", and its new text extends that to the bars, so it is not strictly true. The value is never logged, stored or sent. | Zero `point` in `up`, `releaseAll` and `destroy`, or reword the spec to say the last position may stay in memory until the next move or page reload. |

### Notes for architect

Checked and clean:

- **Storage:** no new key or write. The repeated-key check only reads `bubbagames.controls.v1` and returns the defaults. The stored copy stays until a key change or reset, as the spec says.
- **Network and hosting:** no request, SDK, external URL or import added. `public/_headers`, `wrangler.jsonc` and `package.json` are not in the diff.
- **Touch listener:** it reads `identifier`, `pageX` and `pageY` only. The identifier is compared with Phaser's pointer and never copied or logged. The listener exists only with the touch controls, does nothing while the scene is paused, and is removed at shutdown.
- **Log entries:** `down` holds the Phaser slot number, control name, owner count and `bar: true`. `outside on canvas` and `rejoin` hold the slot number only. `bindings reset` holds the fixed reason `repeated key`, with no key code or name. All fit the allowed list in privacy.md and ADR 0010.
- **Panel:** `src/diag.ts` changes only a comment. `bar` shows through the existing entry list.
- **Unit tests:** they assert that no position, touch identifier or key code reaches the log. I read them but did not run them.

Apart from finding 1, the new text in privacy.md matches the code.

Not read line by line: `src/orientation.test.ts` and the `tests/e2e` changes. I only searched their diffs for storage, network, URL and import lines, and found nothing of concern.
