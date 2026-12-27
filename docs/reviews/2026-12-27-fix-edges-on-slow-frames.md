# Review of PR #77, `fix/edges-on-slow-frames` (2026-12-27)

Reviewed at 91f8f48 against `main` (bd0e57c), with one uncommitted row in the codebase overview. File paths were
shortened to start at the repo root, and headings moved down a level. Nothing else in the reports was changed.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | PASS     | 0        | 0    | 0      | 3   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 2   |
| Test quality | CONCERNS | 0        | 0    | 1      | 2   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |

Not run: `pen-tester`, by the user's choice.

Test data: 1536 unit tests passed with 100% coverage. The hook tests passed (768 of 769, 1 skipped). CI run 52071571762
passed on this commit, 273 journeys passed and 13 skipped. At 100 ms a frame in the container, 272 passed, 12 were
skipped and 2 failed, both in `king.spec.ts` and both also without the guard.

## Code quality

### Verdict: PASS

I read the code and Phaser's source only. No tests, lint or typecheck were run, and I relied on the PR's own measurements. I couldn't read the commit body, because I have no shell.

### Findings

| #   | Severity | File:line                                  | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Suggested direction                                                                                                                                                       |
| --- | -------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | src/game/enemies.ts:416-419                | The comment says "Its next update turns it round". That isn't always true. In `update`, `this.x` is still the place from before this frame's steps (ADR 0018, "How a frame runs"). If that old place was farther from the edge than the look-ahead, the next update sends the enemy at the pit again, the second guard call stops it, and it turns one update later. The reason given ("several steps between two updates") also explains only the call after each step, not the one after the update. | Say that it turns once its update sees the new place, at most one update later. Add that the call after the update is there because the update judges from the old place. |
| 2   | low      | docs/decisions/0018-very-slow-frames.md:12 | "The two tables hold or state whole frames" is out of date, because this PR adds a third table (lines 62 to 69).                                                                                                                                                                                                                                                                                                                                                                                       | "The tables hold or state whole frames."                                                                                                                                  |
| 3   | low      | src/game/step-guard.test.ts:11             | `as LevelDef` on a partial object has no comment saying why it is safe (code-style, Language rules).                                                                                                                                                                                                                                                                                                                                                                                                   | One line: `solidAt` reads only `segs`.                                                                                                                                    |

**Checked, no fault found**

- **Order in Phaser 4.3.0:** `worldstep` fires after the bodies move and the colliders run, for the first step and each extra one (`World.js` 1058 to 1097 and 1109 to 1141). So `body.position` is current when the guard reads it. The step length matches `PHYSICS_STEP_MS`, and nothing in `src` changes the physics rate or time scale.
- **Level start and restart:** the listener is added to the new world in `create`, and Phaser's `shutdown` removes all listeners. `this.enemies` is created in the same `create`, before any step can run.
- **Destroyed enemies:** the `active` check comes before the body is read, and the guard never destroys anything while looping over the set.
- **Stunned enemies:** their speed is already 0, so the guard does nothing.
- **In a pit or over one:** the guard returns false when the centre isn't over floor, so the enemy keeps falling. It changes only the sideways speed, so one in the air over floor still lands.
- **Stuck at an edge:** I found no case. All three kinds look 24 to 36 px ahead, so once `this.x` catches up they turn away, and the guard allows a move away.
- **Normal speed:** the guard looks one step ahead (about 9 px for a reindeer on hard, per the ADR), well inside the look-ahead. This fits the measurement that it never acted.
- **Phaser rules and input:** the callback is stable and the loop builds no arrays. Nothing here depends on keyboard or touch.
- **`holdFrames`:** the move out of `throttleCpuFromEnv` keeps the behaviour. With both holds active, the longer one sets the frame time, as its comment says.

### Notes for architect

Nothing blocks the merge. Finding 1 is the one worth fixing, because PR 3 reuses this guard for bosses that also judge from the late `this.x`.

**Other lenses:**

- **Test quality: yes.** The new journey covers only the reindeer. From what I read, dropping `fireant` or `crab` from `turnsAtEdge` (enemies.ts:327) would not fail the new tests. I did not check whether the existing fire ant and crab journeys would catch it in normal CI.
- **Performance: a short look,** because the guard runs in every physics step. I saw no allocation.
- **Security and privacy: not needed.** There is no new input, storage or network use.

## Security

### Verdict: PASS

### Findings

| #   | Severity | File:line | Issue       | Why it matters |
| --- | -------- | --------- | ----------- | -------------- |
| -   | -        | -         | No findings | -              |

Checked by reading the full diff and searching `src/`. I did not run a build, inspect the bundle or run any tests.

- **Storage, URL, network, DOM, logs, CSP:** no production line added touches any of them. `src/game/step-guard.ts:14-17` is arithmetic on the level's floor segments. `src/game/enemies.ts:421-427` only sets a body's velocity to 0. `src/scenes/GameScene.ts:375-383` and `:2198-2202` only call it. `public/_headers`, `wrangler.jsonc`, dependencies, workflows, hooks and permissions are not in the diff.
- **Dev and test code:** no file in `src/` imports from `tests/` or from a test file. `holdFrames` is defined at `tests/e2e/helpers.ts:775` and used only there and in `tests/e2e/candy.spec.ts:431`. `__frameTimes` and `__pastEdge` don't appear in `src/`. The body of `holdFrames` is the block moved out of `throttleCpuFromEnv`, with no logic change. The import from tests to `src/game/candy` goes the safe way.
- **Overview row:** `.claude/skills/codebase-overview/SKILL.md:27` is one descriptive table row that matches the code. The frontmatter is unchanged and the row holds no instruction, command or permission, so it gives agents no new behaviour beyond pointing them to the file.

### Notes for architect

Nothing to fix for security.
Other lenses: performance should look, because `GameScene.ts:378` now visits every enemy on each physics step, several times in a slow frame. Code quality and test quality also fit the changed files. From this diff I see no need for the privacy lens or for pen-tester, though pen-tester stays the user's choice.

## Performance

### Verdict: PASS

I read the code only. I ran no profiler, build or journey. The timings marked "estimate" are worked out from the code and the ADR figures.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                   | Issue                                                                                                                                                                 | Estimated impact                                                                                                                                                                                                                                  |
| --- | ----------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | tests/e2e/candy.spec.ts:287                 | The new journey holds every frame at 100 ms and runs three charges in the required CI run.                                                                            | Estimate: 10 to 12 s once per full run, on one shard. ADR 0011 (line 1245) says about 2.5 minutes of new tests still fit, so this uses under a tenth of that. The weights `52:48:62:65:53` can stay. One more test moves the shard cuts a little. |
| 2   | low                                 | docs/decisions/0018-very-slow-frames.md:119 | "At most 11 enemies" counts only spawned ones (`maxAlive` 8 x 1.4 on hard). The loop also visits the level's static enemies, which `spawnTick` leaves out of the cap. | No real cost: a static enemy leaves `stopAtEdge` after up to three string comparisons. Only the ADR wording is off, so a fix is optional.                                                                                                         |

Checked, with no finding:

- **Cost per step and frame:** only reindeer, fire ants and crabs reach `solidAt`. It is a linear scan of the level's few floor segments and runs at most twice per enemy. With 11 such enemies and 8 steps, that is a few thousand simple comparisons in a slow frame (estimate). This is tiny next to the collision work in the same steps. A fast frame does one step plus the check after the update.
- **Slow devices:** the work grows with the steps per frame, but each step's share is too small to make a slow frame noticeably longer.
- **Allocation:** `onWorldStep` and `stopEnemyAtEdge` are each built once per scene object. `Group.children` is a native `Set` in this Phaser version, so `forEach` with the stored callback makes no array or closure. `getChildren()` is `Array.from(this.children)`, so avoiding it here is right. `stepLeavesFloor` and `solidAt` build no objects or closures of their own.
- **Per-frame loop:** `enemyList()` in `update()` already built an array before this PR. The PR adds a call inside that loop, not a new array.
- **Leaks:** the PR adds no listener to the game. It extends the existing `worldstep` handler, and Phaser's World calls `removeAllListeners()` when it is torn down, so nothing builds up across levels or restarts. The journey adds three `worldstep` listeners, but they end with its page.
- **Bundle:** your figures give +0.38 kB, or +0.13 kB gzip. `scripts/bundle-budget.json` is unchanged and there are no new dependencies. If the 72,000 byte game budget is gzip, about 3.8 kB is left.
- **Nightly job:** `slow-frames.yml` runs `candy.spec.ts`, so it picks up the new journey too. The longer of the two holds counts, so it still runs at 100 ms there. The cost is again about 10 to 12 s.
- **Textures, `generateArt`, input handlers and Workers Builds:** the diff doesn't touch them.

### Notes for architect

Nothing needs fixing for performance before merging. Keep the shard weights, and look at the shard times again if PRs 3 and 4 each add a 100 ms journey.

Other lenses: code quality and test quality should look, because the PR changes enemy movement and moves the frame hold into a shared helper (`holdFrames`). From the diff I see no need for security or privacy: there is no network, storage, header or new logging change.

## Test quality

### Verdict: CONCERNS

No FAIL condition is met. Read-only review: I ran nothing, so all run figures are yours.

- **Coverage (your run):** 100% statements (1379/1379), branches (800/800), functions (348/348) and lines (1199/1199).
- **Config:** `vitest.config.ts` isn't in the diff. No threshold was lowered and `coverage.exclude` didn't grow.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                   | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Test that should exist                                                                                                                                                                                                                                 |
| --- | ----------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium                              | src/game/enemies.ts:327     | `turnsAtEdge` is a new rule in a file excluded from coverage, and only its reindeer entry is tested on slow frames. Dropping `fireant` or `crab`, or adding `scorpion`, would pass normal CI. The fire ant journey (`forest.spec.ts:639`) only shows the fault from 75 ms, and the nightly run holds 66 ms. No crab pit edge journey exists at any speed. A crab at 100 ms wouldn't show it either, because without the guard crabs crossed only on hard at 133 ms. `testing.md` says a new rule goes in a counted file or gets its own test. | Move `turnsAtEdge` to `step-guard.ts` and unit test it over every enemy kind: true for exactly `reindeer`, `fireant` and `crab`. This needs no slow journey per enemy, because all three share the `stopAtEdge` call that the reindeer journey covers. |
| 2   | low                                 | tests/e2e/candy.spec.ts:437 | Possible flake. `averageFrameMs(page, 10)` keeps the 0.5 ms margin of the older check, which averages 30 frames. A first reading about 5 ms late fails it, against about 15 ms over 30 frames. CI has one retry, so this would show as flaky, not red. Not seen in your runs.                                                                                                                                                                                                                                                                 | Use the default 30 frames (about 2 s more).                                                                                                                                                                                                            |
| 3   | low                                 | tests/e2e/helpers.ts:759    | `frameTimesText` returns nothing unless `E2E_FRAME_MS` is set. The new journey records its frame times in normal CI, but the report never shows them. The comment at line 747 ("kept while `E2E_FRAME_MS` is set") is now out of date.                                                                                                                                                                                                                                                                                                        | No new test. Return the text whenever `__frameTimes` exists, and correct the comment.                                                                                                                                                                  |

**Would the tests catch a regression?**

- **Unit tests:** yes for the rule. They cover both directions, both edges, the exact boundary pixel, moving away, standing still and already over the pit. A wrong step length or sign, or a lost "already over the pit" check, fails. "Failed because the module was missing" is weak evidence alone, but the cases are specific enough.
- **Journey:** yes for the wiring. It fails with either call removed, 5 of 5 each. It only runs to the right, and the unit tests cover the left.

**Can the journey pass for the wrong reason?** I found no way.

- It reads the body after every physics step, not the late sprite.
- The frame time check rules out a full-speed pass.
- The lower bound proves the reindeer got within 36 px of the edge. It doesn't prove the guard acted, but the broken copies do.
- Listeners from earlier starts ignore their destroyed reindeer.
- The wait also accepts a "fell" entry, but the centre check would then fail.

**`holdFrames`:** the hold code moved unchanged and `throttleCpuFromEnv` still calls it under the same condition. With both active, each hold waits on its own clock, so the longer one counts, as the comment says.

**Hidden failures:** none found.

- No retry, skip or limit was loosened. `CLOCK_MARGIN_MS` only moved.
- The CI and container counts add up to 286. The extra CI skip fits the frame time journey, which skips when `E2E_FRAME_MS` is unset.
- The two `king.spec.ts` failures happen with the guard off too, and STATUS lists them. Their cause comes from reading the tests and is not proven, which STATUS says.

**Touch:** no touch journey is needed. The rule doesn't read input.

**Other lenses:** performance, for the loop over all enemies in every physics step. Code quality, as for any `src` change. I see no need for security or privacy: no storage, network or input handling changed.

### Notes for architect

Prioritise #1: a small move and one unit test close the fire ant and crab gap in normal CI. #2 and #3 are quick and needn't block the merge.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity | File:line | Data involved | Issue | Fix direction |
| --- | -------- | --------- | ------------- | ----- | ------------- |
| -   | -        | -         | -             | None  | -             |

I read the full diff, including the uncommitted SKILL.md row, against docs/spec/privacy.md. I ran nothing.

- **Storage:** no new localStorage, sessionStorage, IndexedDB or cookie use, so the inventory needs no change.
- **Network and SDKs:** no requests, URLs or new packages. The diff doesn't touch `public/_headers` or `wrangler.jsonc`.
- **Logging:** no log entries added or changed. `stopAtEdge` and `stepLeavesFloor` log nothing. The new journey waits for the existing `reindeer pit edge` entry (`src/game/enemies.ts:1231`), which holds an outcome, enemy state and rounded game position. Diagnostics allows all three.
- **Device data:** the shipped code reads only the enemy's body position and velocity, and the level layout. `holdFrames` reads `performance.now()`, but only in `tests/e2e/helpers.ts`. It keeps frame times on the test page's `window` and stores or sends nothing.
- **Personal details:** I found no names, emails or local paths in the diff. `docs/STATUS.md` holds only dates, commit hashes, PR numbers and a CI run number, and refers to "the user" without a name.

### Notes for architect

- No change to privacy.md is needed.
- `docs/reviews/2026-12-27-ci-nightly-reef.md` was untracked when I started and isn't in this diff, so I didn't review it. Check it if it is to be committed.
- Other lenses: nothing here calls for security or pen-test on privacy grounds. Code quality and test quality fit the changed files. Performance fits too, because `onWorldStep` in `src/scenes/GameScene.ts` now visits every enemy on each physics step.
