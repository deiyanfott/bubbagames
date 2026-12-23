# Review: held keys, pause and unsaved bindings (`fix/held-keys-and-pause`, PR #45)

Date: 2026-12-23. Range: `main...fix/held-keys-and-pause` at bbe8f1d. **Overall verdict: CONCERNS**,
the worst of the five, for one medium finding. `pen-tester` was left out: nothing new is stored or
sent, and there is no new URL option or package. Headings are moved down one level. The reports are
otherwise unchanged.

| Lens                                   | Verdict  | Critical | High | Medium | Low |
| -------------------------------------- | -------- | -------- | ---- | ------ | --- |
| Code quality (`code-reviewer`)         | CONCERNS | 0        | 0    | 1      | 2   |
| Security (`security-reviewer`)         | PASS     | 0        | 0    | 0      | 1   |
| Performance (`perf-reviewer`)          | PASS     | 0        | 0    | 0      | 1   |
| Test quality (`test-quality-reviewer`) | PASS     | 0        | 0    | 0      | 5   |
| Privacy (`privacy-reviewer`)           | PASS     | 0        | 0    | 0      | 3   |

## Test results

- Unit tests, local on bbe8f1d: 1174 passed in 28 files. Coverage 100% on every measure.
- Journeys, local on bbe8f1d: 221 passed, 8 skipped (all portrait), 0 failed, no retries, 13.4 min.
- CI run 51236012851: passed, 221 journeys passed and 8 skipped, no retries. Shards 1 to 4 took 9.6,
  9.8, 6.5 and 9.5 min, all under the 12 min mark.

## Code quality

### Verdict: CONCERNS

No crash, lost save, softlock or unfinishable level found. By reading only: I ran no tests, typecheck or lint.

### Findings

| #   | Severity | File:line                                  | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Suggested direction                                                                                                                                                                                                                                                                                                         |
| --- | -------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `src/scenes/MenuScenes.ts:879`, `:905-908` | The quit key can also be a resume or sound key. `quitKey` falls back to Backspace when X is bound to Pause or Sound, but nothing checks whether Backspace is bound too. The Controls screen allows binding it (it is not in `RESERVED`, `src/controls.ts:36`). `addKey` returns the same Key for a repeated code, so both listeners fire. With Pause on X and Backspace, Backspace runs `resume` and then `quit`, so the player lands on the Title and loses the current level attempt. With Sound on Backspace and Pause on X, muting quits. The logic is older than this PR, but the PR extends it to touch mode, where no hint names the quit key. | Pick the first quit key that is bound to neither action, from a list of at least five candidates (Pause and Sound have four slots in total), and show its name in the hint. Or refuse Backspace as a binding, which must also cover bindings already saved. Update the "X quits" sentence in `docs/spec/controls.md:19-20`. |
| 2   | low      | `src/controls.ts:114-122`, `:156-159`      | If only reads fail, a successful write clears `visitBindings`, and the next `loadBindings` throws on `getItem` and returns the defaults. The changed key is lost within the visit. This is unlikely in a real browser, because blocked storage normally fails for writes as well.                                                                                                                                                                                                                                                                                                                                                                     | Accept it, and narrow the comment at line 104 ("while storage works") to say that only write and removal failures are covered. Or keep the copy when a read fails.                                                                                                                                                          |
| 3   | low      | `src/controls.ts:114`, `:156`, `:166`      | `loadBindings`, `saveBindings` and `resetBindings` are exported without TSDoc, which `.claude/rules/comments.md` requires. The gap is older, but this PR gives them behaviour a caller can't guess: the memory copy wins over storage, a failed save still takes effect for the visit, and each load returns a copy.                                                                                                                                                                                                                                                                                                                                  | One or two TSDoc sentences on each.                                                                                                                                                                                                                                                                                         |

Checked, with no finding:

- **`freshKey` lifetime:** Phaser's keyboard shutdown destroys every Key and its listeners, so nothing outlives the scene or stacks up on restart. `resetKeys` keeps the listener, so it still works after a pause, resume or window blur.
- **Fresh presses:** Phaser emits `down` only when the key was up, so a real press followed by repeats in the same frame still counts once. The key press that closes an overlay is not replayed to Game, because the paused plugin still moves past it in the queue.
- **`drawSound`:** it is assigned in both branches before `drawSound()` runs. `toggleSound` can only run later, from a tap or key event.
- **`visitBindings`:** it is copied in and out, and cleared only after a write or removal works. The memory copy winning over another tab while saving fails matches the plan.
- **Puzzles:** hangman and riddle input drop only events marked `repeat`. A key pressed during feedback and still held does nothing on the next puzzle, as the spec says.

### Notes for architect

Finding 1 is the one to prioritise: it is a small fix in lines this PR already changes, and it can end a run by mistake. Findings 2 and 3 can be handled together as comment changes in `src/controls.ts`.

## Security

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                                             | Issue                                                                                                                                                                                                                                                                                     | Why it matters                                                                                                                                                                                                                      |
| --- | ----------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | `src/controls.ts:115`, `src/controls.ts:161` (input from `src/scenes/ControlsScene.ts:92` and `:111`) | The memory copy skips the 1 to 511 range check that `loadBindings` applies to stored values (`src/controls.ts:147`). `assignKey` rejects only `RESERVED` keys, so with storage blocked, a key the browser reports as `keyCode` 0 would be kept in `visitBindings` and passed to `addKey`. | Not exploitable. The value is a number from the player's own key press, lasts until reload and is only drawn as canvas text ("KEY 0"). The two paths just disagree on what is valid. A range check in `assignKey` would cover both. |

Checked in the diff and the code around it, with no finding:

- **Stored bindings:** validation is unchanged. `loadBindings` reads only the fixed action names, so prototype keys are never used as data. The memory copy is never filled from raw storage. It holds bindings that were already validated and then edited through `assignKey` or `clearKey`, or the defaults. It is cloned on the way in and out.
- **Rendered text:** binding labels and messages go through Phaser text objects. A search of `src/` for `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` and `eval(` found nothing. Hangman still accepts only `^[A-Z]$`.
- **Logging:** the new code logs no key codes.
- **Dev-only code and URL parameters:** `window.__game` and `window.__log` (`src/main.ts:59`), the level shortcuts (`src/scenes/MenuScenes.ts:136`), `touch` (`src/touch.ts:8`) and `log` (`src/log.ts:117`) are all behind `import.meta.env.DEV`. The production build reads only `diag`, compared with `=== '1'` (`src/diag.ts:43`). The PR adds no parameter.
- **Headers, dependencies, workflows and Cloudflare config:** the PR touches none of these files. The CSP in `public/_headers` has no `unsafe-inline`, no `unsafe-eval` and no other origins.
- **Secrets and local paths:** I saw no secrets in the diff, and a search for home and temp directory paths found none.

This was a read of the code. I didn't run the tests or inspect a production bundle.

### Notes for architect

Nothing blocks the merge. Finding 1 is optional input hygiene and can wait for the next change to `src/controls.ts`.

## Performance

### Verdict: PASS

Method: I read the diff, the scene code around it and Phaser's `KeyboardPlugin.js` and `Key.js`. I ran nothing. The bundle and CI times are the ones you gave me.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                    | Issue                                                                                                                                                                                                                                                                                                                                                       | Estimated impact                                                                                                                               |
| --- | ----------------------------------- | ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | .github/workflows/ci.yml:129 | Shard 1 has little room under the 12 min mark. The last three full runs took 14.2, 9.4 and 11.4 min, and this PR adds about 6 s of journeys. ADR 0014 (line 328) says to look again when a shard passes 12 min on two runs in a row, which these runs don't meet. The workflow comment still gives 6.6 min as the slowest shard since the repo went public. | At most 0.1 min if all the new journeys land in shard 1. The 14.2 min run is still 5.8 min under the 20 min timeout. No fix needed in this PR. |

Checked, no finding:

- **Listeners across levels and restarts:** `freshKey` adds one `down` listener per key. Phaser's keyboard plugin runs `removeAllKeys(true)` on scene shutdown, which destroys each key and its listeners. A new level or restart starts clean.
- **Listeners across pause and resume:** pausing Game only resets its keys, and `onResume` calls `resetKeys()`. Neither one adds or removes listeners, so repeated pausing doesn't stack them. PauseScene is stopped on resume and on quit, which releases its keys, including the ones now added in touch mode.
- **Work per frame:** the change adds nothing to `update()`. `ActionKeys.pressed` builds small arrays on each call, as it did before this PR. The repeat check runs only when a Phaser `down` event fires, and Phaser doesn't emit further `down` events for a key it already has as down.
- **`loadBindings`:** it runs when a scene is created or a screen opens, never per frame. PauseScene now also calls it in touch mode, once per pause. Each call clones one small object of 8 actions with 2 slots.
- **Growth over a session:** `visitBindings` holds at most one copy and is replaced, not appended to. Phaser's key capture list skips duplicates.
- **PauseScene drawing:** the sound label is redrawn once on open and once per toggle. Held keys don't redraw it.
- **PuzzleScene:** repeats now return before any other work, so a held key costs slightly less than before.
- **Download:** game code grows by 0.06 kB gzip to 65.30 of 72 kB. All JavaScript is 472.26 of 519 kB. There are no new dependencies, textures or startup drawing.
- **Cloudflare Workers Builds:** the source diff changes no build step, and the journeys run in GitHub Actions, so build minutes are unaffected.

### Notes for architect

Nothing to fix before merging. Watch shard 1 on the next full runs, and revisit the shard count if it passes 12 min twice in a row.

## Test quality

### Verdict: PASS

The new behaviour in key bindings and puzzles is tested. All findings are low, and none blocks the merge. I read the diffs, the code and Phaser's `Key.js` and `KeyboardPlugin.js`. I ran nothing, and the full local run and CI had not finished.

Coverage (your figures, not rerun): 1174 unit tests pass at 100% on every measure. That meets the 100% thresholds in `vitest.config.ts`, both overall and for `src/controls.ts` and `src/puzzles.ts`. It also clears the tiers in `.claude/rules/testing.md` (85/80 overall, 95/90 for bindings and puzzles). `vitest.config.ts` is not in the diffs I was given, and its thresholds are already at the 100% maximum. The changes in `src/scenes/` are not gated and rely on the journeys.

### Findings

| #   | Severity | File:line                                                                                                                                                                                                                                                        | Gap                                                                                                                                                                                                                                                                                                             | Test that should exist                                                                                                                                                                                     |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `tests/e2e/menus.spec.ts:166`                                                                                                                                                                                                                                    | Known gap: N held to answer NO at the gold prompt is covered only by a unit test on a fake key. No journey checks that the sound stays on after the real resume and `resetKeys()`.                                                                                                                              | Extend the "NO keeps the current hero" journey. Hold N until Game is active, send repeats with `waitFrames`, and check the sound is still on. Then release N, press it again and check the sound goes off. |
| 2   | low      | `src/controls.test.ts:379`                                                                                                                                                                                                                                       | `FakeKey` has no key-up or reset. No unit test shows that a key still works after its repeat was thrown away. The pause journey proves this for P and Esc, but nothing does for the sound key.                                                                                                                  | Add `up()` to `FakeKey`, matching Phaser's `onUp`. For pause and mute: a repeat is not a press, then release and press again counts once.                                                                  |
| 3   | low      | `tests/e2e/map-select.spec.ts:28`, `reef.spec.ts:69`, `diag.spec.ts:79`, `touch-forest.spec.ts:20`, `touch-map-select.spec.ts:27`, `touch-menus.spec.ts:31`, `touch-reef.spec.ts:31`, `touch-world-art.spec.ts:16`, `world-art.spec.ts:46` (all in `tests/e2e/`) | These specs still ignore `E2E_FRAME_MS`. `world-art.spec.ts` applies it in one test only (line 234). A slow-frame run of them passes at full speed and proves nothing. This was already so before the PR.                                                                                                       | Call `throttleCpuFromEnv(page)` in each `beforeEach`, or move it to a shared fixture so a new spec cannot miss it. `production.spec.ts` can stay out, because the hook needs `window.__game`.              |
| 4   | low      | `tests/e2e/levels.spec.ts:43`                                                                                                                                                                                                                                    | `repeatKeys` never confirms that the page received events with `repeat` true. The riddle and hangman checks assert that nothing happened, so they would also pass if the repeats stopped arriving. The manual break shows they arrive today. The gold journey already counts its repeats (`menus.spec.ts:204`). | Count `keydown` events with `repeat` true while Puzzle is active, and expect more than 0 before checking that nothing changed.                                                                             |
| 5   | low      | `src/scenes/PuzzleScene.ts:212`                                                                                                                                                                                                                                  | No journey checks held keys on a brain teaser. The risk is small: the `repeat` check runs before `onKey` looks at the kind, and teasers share the riddle path.                                                                                                                                                  | Optional: a level 2 journey with D and Space held into the teaser, expecting `choice` 0, `busy` false and `mistakes` 0.                                                                                    |

Checked, with no finding:

- **Fake keys:** `FakeKey` matches Phaser where the code depends on it. `originalEvent` is set first, `isDown` and the just-down flag are set before the listener runs, and `down` fires once per press. A new `FakeKey` is in the same state as a real key after `resetKeys()`.
- **State between unit tests:** `resetBindings()` runs on new working storage before every test, so the memory copy is cleared. `restoreMocks` undoes the storage spies.
- **Do repeats reach the scene:** repeats are sent after `waitForScene`, and each round waits two frames. The Game checks in the pause journey run after the real resume.
- **Fixed waits:** the new test code adds none of its own. `press` and `waitForScene` keep their short existing ones, and `press` also waits for two frames with the key down.
- **Touch:** the new touch journey covers pause, sound, resume, Esc and Backspace with a paired keyboard. The tap journeys for the pause screen are unchanged.

### Notes for architect

Nothing has to be fixed before merging. If you take any, do 1 and 2 together, since they close the only gap on the sound key. Finding 3 suits a separate test-only PR.

## Privacy

### Verdict: PASS

No new storage key, network call, SDK, device read, URL parameter or log entry. The three findings are low severity and none of them blocks the merge.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                       | Data involved                            | Issue                                                                                                                                                                                                                                                                                                                                      | Fix direction                                                                                                                                                                                       |
| --- | ----------------------------------- | --------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | src/scenes/ControlsScene.ts:150-152, docs/spec/privacy.md:18-19 | Key bindings in `bubbagames.controls.v1` | If `removeItem` throws, `resetBindings` keeps the defaults in memory, but the old key codes stay in storage. The screen still says "Controls reset to the defaults". If storage can be read after a reload, the old keys come back. The false message is older than this PR, and neither privacy.md nor controls.md covers a failed reset. | Add one sentence to privacy.md: a reset the browser blocks lasts for the current visit, and the stored bindings stay until a later save or reset works. Changing the on-screen message is optional. |
| 2   | low                                 | docs/spec/privacy.md:15                                         | Key bindings                             | Known older gap, still open: resetting controls removes the key, and "Written when" says only "A key is changed". Line 63 mentions "Controls reset" but not the removal.                                                                                                                                                                   | Write "A key is changed or cleared. Removed when controls are reset." This can share an edit with #1.                                                                                               |
| 3   | low                                 | docs/spec/privacy.md:18-20                                      | Key bindings, in memory                  | The promise "keeps settings for the current visit only" is now true for bindings. The text doesn't say how, or that the memory copy wins over an older stored value when only writing fails (full storage, for example). It is incomplete, not wrong.                                                                                      | Optional: say that bindings the browser won't save are held in memory until the page is reloaded or a later save or reset works.                                                                    |

### Notes for architect

- **Current visit promise:** `visitBindings` (src/controls.ts:107) is module memory only. It is set when a write or removal fails, cleared when either works, and lost on reload. It holds the same key codes as the inventory entry. Unit tests cover blocked storage, write-only failure, removal-only failure and recovery. The menus journey covers a failed write.
- **Logging:** the diff adds no log calls. The two in the changed catch blocks still log only the operation and error name, so no key codes are logged. `freshKey` and the puzzle check read `repeat` and keep nothing.
- **Puzzle input:** a repeat is now dropped before its key is read, and the diff stores no typed letters.
- **Touch pause:** it now reads the saved bindings, which fits "Any scene with input" in the inventory.
- **Wording in this PR:** docs/spec/controls.md:6-7 is correct for a changed key, but it doesn't mention a failed reset either (#1). The docs/STATUS.md claim that nothing new is stored or logged is correct.
- **Personal details:** a search of the diff for home folder paths, email addresses and the local account name found nothing, and I saw none when reading it. The test storage values are made-up key codes.
- **Hosting:** `public/_headers` and `wrangler.jsonc` are not in the diff.
- **Not checked:** I read the code and tests but ran nothing.
