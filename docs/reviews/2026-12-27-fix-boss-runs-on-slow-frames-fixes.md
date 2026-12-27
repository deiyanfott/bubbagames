# Fix list: boss runs on slow frames (2026-12-27)

Triage of docs/reviews/2026-12-27-fix-boss-runs-on-slow-frames.md (`fix/boss-runs-on-slow-frames`, PR #78, at 1ed60de).
**Approved by the user on 2026-12-27:** F1 to F3, the two thresholds, the three rejections and the new text of the
`step-guard.ts` row in the codebase overview.

The report has 11 findings, 2 medium and 9 low: 6 FIX NOW, 2 decided by a number from CI, 0 FIX LATER and 3 REJECT. No
step changes how the game plays or adds a journey. The architect read the code behind the findings and ran nothing.

## Question for the user

**May F1 to F3 go ahead, with the two thresholds and the three rejections?** Recommendation: yes.

## Decisions

| Finding | Severity | Decision  | Reason                                                                                                             |
| ------- | -------- | --------- | ------------------------------------------------------------------------------------------------------------------ |
| test #1 | medium   | FIX NOW   | True. The body's centre was used once already and failed only 1 of 12. A unit test catches it every time (F1)      |
| test #5 | low      | FIX NOW   | True. The full-size queen in the test of F1 covers it. No journey                                                  |
| test #4 | low      | FIX NOW   | True. The journey reads the sprite itself, so the formula goes out of it (F2)                                      |
| code #1 | low      | FIX NOW   | True. The comment hides why the call after the update must stay (F1)                                               |
| code #2 | low      | FIX NOW   | True. ADR 0018 records one act of the guard at 17 ms (F1)                                                          |
| code #3 | low      | FIX NOW   | True. The queen's update ends in the same clamp (F1)                                                               |
| perf #1 | medium   | BY NUMBER | See the thresholds                                                                                                 |
| perf #2 | low      | BY NUMBER | See the thresholds                                                                                                 |
| test #2 | low      | REJECT    | Three journeys with three runs each check the same call. If half the runs miss it, all nine do about 1 time in 500 |
| test #3 | low      | REJECT    | A page hitch of nearly 2 s, just in that spot, would have to hide a shortened entrance, and only in that one run   |
| test #6 | low      | REJECT    | Older than this PR. The bounds already show that the shot flew up to him and stopped at him                        |

**Findings 2 and 4 don't share a fix.** Finding 4 is solved by reading less. Finding 2 would need a new forced case.
Finding 1 covers 5.

There are no security or privacy findings, and privacy.md needs no edit.

## The two thresholds

Read them from CI run 52094503834. The push of the fixes then starts a second full run.

**Result of run 52094503834:** green, 276 passed, 13 skipped, none flaky. The slowest shard took 9 min 32 s, the whole run
10 min 11 s and the slowest new journey 23.7 s. So nothing changes for either.

**perf #1, the shard times** (whole job, set-up included, as in docs/spec/deployment.md):

- **Every shard at 12 minutes or less, and the whole run at 15 or less:** change nothing.
- **A shard over 12:** note its number and time under "Watch the shard times" in STATUS.md, and merge. If the same
  shard is over 12 in the next full run too, work out new weights in a PR of their own, before PR 4.
- **The whole run over 15:** new weights in a PR of their own, before PR 4.

**perf #2, the slowest of the three new journeys:**

- **40 s or less:** change nothing.
- **Over 40 s:** `test-writer` puts `test.setTimeout(90_000)` at the start of all three, in F2.

A `king.spec.ts` journey marked "flaky" in either run is a failure, whatever the times. Stop and ask the architect.

## Steps for this PR

### F1. The guard's test and comments (test #1, test #5, code #1 to #3)

1. **`test-writer`, `src/game/bosses.test.ts`.** Test the real `stopAtWall` on `Object.create(Boss.prototype)`, as
   "a defeat mid-run" does, so the stand-ins in `src/test-support` stay as they are. Give it `active`, `state`,
   `displayOriginX` and a `body` with `position`, `offset`, `halfWidth`, `velocity` and `setVelocityX`. At 600 px/s he
   moves 10 px a step. These places tell the drawn place from the body's centre:

   | Queen     | Offset, half width, origin | Body's left edge | Drawn at | Runs  | Expected |
   | --------- | -------------------------- | ---------------- | -------- | ----- | -------- |
   | Full size | 28, 40, 72                 | 860              | 904      | right | stops    |
   | Full size | 28, 40, 72                 | 16               | 60       | left  | runs on  |
   | Mini      | 14, 20, 36                 | 881              | 903      | right | stops    |
   | Mini      | 14, 20, 36                 | 37               | 59       | left  | runs on  |

   Add two cases that are left alone in the first place of the table: the move `shoot`, and a boss who isn't active.

2. **`game-dev`, `src/game/bosses.ts`, comments only.** On `stopAtWall`, replace the text from "The scene calls it" to
   the end with:

   ```text
   The scene calls it after every physics step, because a slow frame runs several before he looks
   at the wall again. It also calls it after every update, because an update judges from the place
   before the frame's steps and can send him at the wall again. His run ends at most one update
   later (ADR 0018). When a frame holds one step he has stopped long before.
   ```

3. **`game-dev`, `src/game/step-guard.ts`, comment only.** "That is where King Karrot and the Nutcracker are put back
   in each update." becomes "That is where these bosses are put back in each update."

**Check:** all four places fail when `drawnX` becomes `b.position.x + b.halfWidth`, then put it back. The `shoot` case
fails without the `runsToWall` check, and the other without the `active` check. `pnpm typecheck`, `pnpm lint` and
`pnpm test:coverage` pass.

### F2. The journeys read the drawn boss (test #4)

`test-writer`, `tests/e2e/king.spec.ts` and `king-helpers.ts`. In `reachOfThreeRuns`:

- Record `runner.x` at the scene's `postupdate` event, and not the body after each step. Phaser has moved the sprite by
  then, so this is where he is drawn. A run goes one way within a frame, so the end of the frame is its furthest point.
- Leave out the check on `runner.state`. A run that goes too far can end in the same frame, and the check would skip
  the furthest place.
- Take out `drawnFromLeft` and the type fields that nothing else uses (`displayOriginX`, `offset`). Correct the comments.

**Check,** in the container: the three journeys, three times each at normal speed, all pass. Then two broken copies,
each once with `--repeat-each=3`: without both calls of the guard, and without the call after the update. Every run of
the three journeys fails on a wall limit. If one passes, stop and ask the architect.

Nothing else needs a rerun. F1 changes no game code, so the boss figures in the ADR stand.

### F3. The docs

Main session:

- **`docs/spec/game-design.md`, Slow devices.** The PR's changes there are right. One rule is missing, because the boss
  tables say that a run stops at x 110. After the list add: "On slow frames a running boss can pass the place where his
  run normally stops, but his centre stays at least one tile (48 px) from the wall."
- **`docs/decisions/0018-very-slow-frames.md`.** The new table and text agree with the code. No change.
- **`docs/STATUS.md`.** The PR's changes are right, and the riddle item is in the right group. To the line of PR 3 add:
  "Also repairs two `king.spec.ts` journeys that failed at 100 ms (the tests were at fault)." The PR takes the old item
  out, and nothing else in the docs says how it ended. Add the review line: 11 findings, 6 fixed, 2 decided by the CI
  times and 3 rejected.
- **`.claude/skills/codebase-overview/SKILL.md`.** The approved row.

**Check:** `pnpm format`, then `pnpm format:check`. The dash check finds nothing.

## Before the merge

- [x] The user approved this list.
- [x] F1 to F3 done, in one push.
- [ ] Both thresholds read, and no flaky `king.spec.ts` journey in either run.
- [ ] `/spec-sync` done.
- [ ] The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.
