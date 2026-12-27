# Review of PR #81, `fix/short-touch-taps`

Reviewed on 2026-12-27 at 18cbd11, against `main` at bcfb43e. Overall verdict: **CONCERNS**.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code         | PASS     | 0        | 0    | 0      | 3   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 1   |
| Test quality | CONCERNS | 0        | 0    | 2      | 2   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |

Skipped: `pen-tester` (the user's choice). Code #1 and test #1 are the same fault.

Test data: 1573 unit tests passed with 100% coverage. CI run 52120264667 passed on the same commit: 294 journeys, 281
passed, 13 skipped, no retries. The shards took 7:36, 10:49, 9:42, 8:16 and 5:23 min.

The reports are unchanged apart from paths, which are relative to the repo here, and heading levels.

## Code

### Verdict: PASS

Read-only review. I read the diff, the surrounding code and the Phaser scene and input sources, and ran no tests.

### Findings

| #   | Severity | File:line                                                                | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Suggested direction                                                                                                                                                                                                |
| --- | -------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low      | src/controls.ts:316, read at src/scenes/GameScene.ts:2352-2354           | Small regression on slow frames. If a thumb lands left of the joystick's centre and slides right within one frame, `left` is unread and `right` is held. `dir` is then 0 for that update, so the hero brakes and `facing` doesn't turn. A shot in that frame goes the old way. Before this PR the finger's final position won. `aim` has the same effect: a thumb that lands high and drops counts as aiming up for that update. It lasts one update and corrects itself. Reversing from a direction already held is not affected, because the old press was cleared at the end of the earlier frame. The keyboard has the same both-directions case since #79. | Either accept it and say so in the `isUnread` comment or ADR 0018, or let a held direction win over an unread opposite one. If fixed, add a unit test with left set, left cleared and right set before one update. |
| 2   | low      | docs/decisions/0018-very-slow-frames.md:220-224                          | The results mention PR 5 (lines 114 and 120), but "Build steps" goes from PR 4 to PR #75. A reader can't find what PR 5 is or its check.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Add a short `fix/short-touch-taps` step, or link to "The touch gap" in the PR #79 fix list.                                                                                                                        |
| 3   | low      | docs/decisions/0018-very-slow-frames.md:114, docs/spec/controls.md:80-81 | Uneven wrapping from the edits: one line is far longer than its neighbours, and one breaks after "The touch controls". It has no effect on the rendered page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Rewrap both paragraphs.                                                                                                                                                                                            |

### Checked, no problem found

- **Event order:** Touch handlers set `justDown` when the browser event arrives, `update` reads it, and `POST_UPDATE` clears it through `TouchControls.endFrame`. A tap between two updates is seen by exactly one update. A press that stays down continues through `down`, with no gap.
- **Pause:** `pauseUnder` calls `releaseAll`, which ends in `touch.reset()`. Phaser queues the pause, so when an overlay opens from a physics step that frame's `update` still runs, but the tap is already gone. A tap that arrives before the queued pause takes effect is cleared by `releaseAll('resume')` in `onResume`.
- **Shutdown and restart:** `destroy` and the constructor both reset the shared `touch` state, and the `POST_UPDATE` listener is removed by its own reference.
- **Dying or level done:** `updatePlayer` is skipped and `POST_UPDATE` drops the tap, as controls.md says.
- **Readers of `ActionKeys.isDown` in GameScene.ts:** only `aim` (2031), `left` and `right` (2352-2353) and `attack` (2401). No `pressed` call uses up these four actions first, so reading order doesn't matter. Jump and special still use `pressed`, so they can't fire twice.
- **Attack:** `attackReadyAt` still limits it, so one tap gives one attack.
- **Diagnostics:** `TouchControls` still reads `TouchState.isDown`, which is unchanged.
- **Input modes:** Laptops and desktops create no `TouchControls`, so `justDown` stays empty there.
- **Shared journey helper:** The move from `levels.spec.ts` keeps the same logic, with event names as a parameter. `quickTap` sends its `touchEnd` point the same way as `Fingers.up`.
- **Docs against code:** `pnpm audit --audit-level=high` matches "fails on high and critical only". Bosses come from `WORLD_BOSS` in `src/game/level.ts`. The removed ATTACK exception in game-design.md is correct.
- **Conventions:** TSDoc is present and explains why, with the ADR reference. No new `any`, and no unexplained assertions in `src/`.

### Notes for architect

Nothing blocks the merge. Decide on #1: accepting it with one line of documentation is reasonable, since it lasts one update and matches the keyboard. #2 and #3 are quick doc edits.

## Security

### Verdict: PASS

### Findings

| #    | Severity (critical/high/medium/low) | File:line | Issue                | Why it matters |
| ---- | ----------------------------------- | --------- | -------------------- | -------------- |
| none |                                     |           | No security findings |                |

What I checked:

- **`pnpm audit` claim is correct.** `.github/workflows/ci.yml:57` runs `pnpm audit --audit-level=high`, with no `continue-on-error`. No audit settings in `package.json`, `.npmrc` or `pnpm-workspace.yaml` change that. README.md:137 and docs/spec/deployment.md:86 match it.
- **`isUnread` adds no input surface.** `src/touch.ts:55` only reads an in-memory set of `Action` values. It is cleared at `POST_UPDATE` (`src/ui/TouchControls.ts:163` and `:426`) and by `touch.reset()` (`:165`, `:196`, `:447`).
- **Diagnostics are unchanged.** The panel state and log still use `touch.isDown` (`src/ui/TouchControls.ts:174` and `:190`), so they record nothing new.
- **Dev-only code stays dev-only.** `window.__tap` appears only in `tests/e2e/helpers.ts`. `__game` and `__log` are behind `import.meta.env.DEV` (`src/main.ts:62`). The only URL parameter read in production is `diag`, compared with `=== '1'` (`src/diag.ts:43`).
- **Out of the diff:** headers, workflows, dependencies, `wrangler.jsonc` and `.claude/` are not changed.

Not verified: I read files only. I ran no tests, build or audit, and did not inspect the production bundle.

### Notes for architect

Nothing to prioritise from security. Moderate and low advisories don't fail CI. That was already so, and the docs now say it.

## Performance

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                             | Issue                                                                                                                                                                                                                                         | Estimated impact                                                                                                                                                                                                                                                                                         |
| --- | ----------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | tests/e2e/touch.spec.ts:175 (weights in .github/workflows/ci.yml:189) | The new journey runs in both phone projects, and `PWTEST_SHARD_WEIGHTS` is unchanged. ADR 0011 (note of 2026-12-26) puts each shard at 7.9 to 8.2 min and leaves about 2.5 min for new tests across the suite, at a limit of 8.6 min a shard. | 34 s in the container is about 54 to 59 s on GitHub, using the ADR's factors of 1.58 to 1.74. That is over a third of the room left. If both copies land in one shard, it would reach about 9.1 min of tests, past 8.6 but far below the 20 min job limit. I did not work out which shards they land in. |

No fix is needed before merging.

Checked, no problem found:

- **Per-frame cost:** `ActionKeys.isDown` gains at most one `Set.has` per call. GameScene calls it at four places (aim, left, right, attack). `isUnread` allocates nothing. The `.some()` closure in `isDown` was there before this PR.
- **Leaks:** there are no new listeners, objects, tweens or timers in `src/`. The `justDown` set holds at most one entry per action. It is cleared by the existing `POST_UPDATE` handler and by `reset()`, and `TouchControls.destroy` removes that handler and calls `reset()`.
- **Touch handlers:** `sync()` still runs on touch events only, and nothing is redrawn more often.
- **Textures and start-up:** `generateArt` and the art are untouched.
- **Bundle:** the reported 68.49 kB gzip is under the 72,000 byte game budget, with about 3.5 kB spare. The budget file is unchanged and there are no new dependencies. I did not run the build.
- **Nightly `Slow frames` job:** it runs only the candy, forest and reef specs, so `touch.spec.ts` adds nothing to it.
- **Cloudflare Workers Builds:** no change to the build, so no extra build minutes beyond the normal deploy on merge.

### Notes for architect

Nothing to fix in the game code. After the first full CI run, compare the five shard times with the 12 minute rule in docs/spec/deployment.md, and count this journey against the 2.5 min of room in ADR 0011.

## Test quality

### Verdict: CONCERNS

The main regression is well guarded. If `touch.isUnread(a)` leaves `ActionKeys.isDown`, four unit cases and the touch journey fail. If `endFrame` stops clearing presses, the unit tests fail, and the journey's `actionHeld` check after each tap should too. The gaps are a slide across the joystick within one frame, and the overlay wiring.

Coverage, from the figures supplied (I ran nothing): 1573 passed, with statements, branches, functions and lines all at 100%. `vitest.config.ts` is not in the diff, so `coverage.exclude` did not grow and no threshold was lowered.

### Findings

| #   | Severity | File:line                                             | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Test that should exist                                                                                                                                                                                                                                                                  |
| --- | -------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `src/controls.ts:316`, `src/scenes/GameScene.ts:2352` | From reading the code, this PR adds a one-frame fault that no test covers. A finger lands left of the joystick's centre and slides right before the next update. `left` is up but unread and `right` is down, so both read as held. `dir` is 0 for that frame, so the hero doesn't move or turn, and an attack goes the old way. Before the PR, `right` alone counted. The same applies in reverse, to a second thumb that takes the joystick, and to a finger that lands high and slides down (`aim` stays on for that frame). It lasts one frame, but that is 100 ms at the slow limit. | Unit test with real `TouchControls` and `ActionKeys`: land left, slide right with no `postupdate` between, expect `right` true and `left` false. Mirror it, and add up-then-sideways for `aim`. It should fail on the current code. Keep the existing "tap left and lift" case passing. |
| 2   | medium   | `src/controls.test.ts:773`                            | "drops a tap when the controls let go of everything, as they do when an overlay opens" calls `touch.reset()` itself, so it doesn't test that opening an overlay does this. The `releaseAll` tests check only `held()` and `owners()`, which `sync()` already empties. If `touch.reset()` were removed from `releaseAll` (`src/ui/TouchControls.ts:196`), I found no unit test that would fail. That line now matters more: a puzzle can pause the scene before its last update, and an unread ATTACK would then fire under the overlay.                                                   | In `src/ui/TouchControls.test.ts`: land on ATTACK and lift, call `releaseAll('pause')`, expect `touch.isUnread('attack')` to be false. Repeat for `'resume'` and for `shutdown`.                                                                                                        |
| 3   | low      | `tests/e2e/touch.spec.ts:175`                         | The touch journey covers ATTACK only. Quick joystick taps are unit tested through `touch.set`, never through a real finger and `TouchControls`.                                                                                                                                                                                                                                                                                                                                                                                                                                           | A unit test through `TouchControls`: land on the joystick's left, right and top, lift, expect the action held until `postupdate` and not after. This is cheaper than another 16 s journey per project.                                                                                  |
| 4   | low      | `tests/e2e/helpers.ts:851`                            | The doc comment of `expectQuickTapsCount` says each tap "does its action once", but `attacked`, `jumped` and `usedSpecial` are booleans, so a second action would go unseen. The `actionHeld` check covers `attack` only. This was already so before the move.                                                                                                                                                                                                                                                                                                                            | Count the changes of `attackReadyAt` and expect one, or drop "once" from the comment.                                                                                                                                                                                                   |

Checked with no gap found:

- Moving the tap loop to `helpers.ts` kept every assertion of the key journeys.
- The set-up check (3 taps within one frame, both events seen) stops the journey passing without testing anything.
- The journey sets its own slow frames, so it tests this on every CI run, not only at night.
- It uses `waitForScene` and frame counts, with no fixed waits.
- The added `touch.endFrame()` calls in two older tests match the new rule and don't weaken them.

### Notes for architect

Do finding 1 first. It is a behaviour fault as well as a missing test, so decide whether an unread direction should give way when the opposite one is held, and the same for `aim` after a slide. Finding 2 is a few lines and protects the overlay rule in `docs/spec/controls.md`.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity | File:line | Data involved | Issue               | Fix direction |
| --- | -------- | --------- | ------------- | ------------------- | ------------- |
| -   | none     | -         | -             | No privacy findings | -             |

### Notes for architect

Checked by reading the full diff, privacy.md and the callers in `src`. No tests were run.

- **What is kept:** `TouchState.isUnread` (`src/touch.ts:56`) only reads the existing `justDown` set. It holds action names such as `attack`, with no coordinates, finger ids or times.
- **How long:** `justDown` is cleared by `endFrame` on `POST_UPDATE` (`src/ui/TouchControls.ts:163`) and by `reset`. The PR adds no new state and keeps nothing for longer than before.
- **Diagnostics:** the held-action values at `src/ui/TouchControls.ts:174` and `:190` still use `touch.isDown`. `isUnread` has one non-test caller, `ActionKeys.isDown` (`src/controls.ts:316`). The PR adds or changes no log entries.
- **Storage, network, SDKs, device reads, Cloudflare settings:** the diff changes none of these. The `docs/spec/deployment.md` edit only clarifies the `pnpm audit` threshold.
- **Test code:** `window.__tap` in `tests/e2e/helpers.ts` is set by Playwright in the test page, holds frame numbers and flags, and isn't in `src`.
- **privacy.md needs no change.** Its "cleared on release" sentence (lines 96 to 97) covers which finger is on which control and the knob position, and the PR touches neither.
