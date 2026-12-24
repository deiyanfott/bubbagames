# Fix list: docs and comments that match the code (2026-12-24)

Triage of docs/reviews/2026-12-24-docs-spec-sync-fixes.md (`docs/spec-sync-fixes`, PR #56, at c77ea24).
**The user approved D1 to D4 (2026-12-24). The 12 minute rule counts the same shard's whole job, and
there is no fifth shard for now.**

There are 15 findings (4 medium, 11 low). All 15 are fixed now, in four steps, D1 to D4. None is left
for later or rejected. The claims were checked by reading the code. Nothing was run.

## Decisions

| Finding  | Decision | Reason                                                                                                        |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| perf #1  | FIX NOW  | True. The rule can be read four ways, and one of them is met. The user picks, the text says so meanwhile (D1) |
| perf #2  | FIX NOW  | True. The complete table still can't separate slow runners from a shard that holds too much (D1)              |
| perf #3  | FIX NOW  | True of the old table. The complete one shows it: no shard did it twice in a row with these weights (D1)      |
| perf #4  | FIX NOW  | True. Same sentence as code #2 (D1)                                                                           |
| perf #5  | FIX NOW  | True. The spec's 8.3 to 9.0 minutes is one run. The slowest shard's median is 11.8 (D1)                       |
| code #1  | FIX NOW  | True. Same sentence as perf #3 (D1)                                                                           |
| code #2  | FIX NOW  | True. The jobs took 6.4 to 13.0 minutes, and two tests were added on the way (D1)                             |
| code #3  | FIX NOW  | True. No clean run is recorded, so the item goes back (D2)                                                    |
| tests #4 | FIX NOW  | Same as code #3 (D2)                                                                                          |
| tests #1 | FIX NOW  | True. A skipped check reads like a clean one (D3)                                                             |
| tests #2 | FIX NOW  | True. Faults seen only at 568 by 320 are reported as information. The supported size doesn't change (D3)      |
| tests #3 | FIX NOW  | True. Touch mode needs a coarse pointer, and the puzzle is random (D3)                                        |
| code #4  | FIX NOW  | True. The comment sits below two of its casts and leaves out `pickups` (D4)                                   |
| code #5  | FIX NOW  | True. Three casts get a reason. The fourth isn't needed, so it goes (D4)                                      |
| sec #1   | FIX NOW  | True. The same overclaim this PR corrects elsewhere (D4)                                                      |

## Questions for the user

1. **What does the 12 minute rule count?** Recommended: the same shard, whole job. The same shard twice
   points to the weights, which we can change, while two different shards point to slow runners. GitHub
   shows whole job times without opening a log, and set-up is under a minute. The cost: slow runs that
   move from shard to shard never set it off.
2. **A fifth shard?** Recommended: not now. The longest job took 13.0 of its 20 minutes. By a rough
   estimate a fifth shard brings the average job from about 10 minutes to 8, for one more runner on
   every run and new weights. If yes, it is its own PR.

D1 can be built before the answers. Only the sentence marked RULE changes with question 1. No text
changes with question 2.

## Steps

### D1. Shard times and the 12 minute rule

Owner: main session. Files: `docs/decisions/0011-parallel-ci-tests.md` and `docs/spec/deployment.md`.
Covers perf #1 to #5, code #1 and #2.

1. In the ADR, replace everything from "**Later runs (2026-12-24).**" up to the heading of the fourth
   amendment with:

   ```markdown
   **Later runs (2026-12-24).** Same weights, minutes a shard job with set-up. With the two runs above,
   these are the first 11 full runs, in date order. A run that a newer push cancelled is left out. PR
   #54 added one test (248) and PR #55 another (249), one each in shards 1 and 2.

   | Run                           | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
   | ----------------------------- | ------- | ------- | ------- | ------- |
   | PR #52, 51479222815           | 8.2     | 7.3     | 6.8     | 12.9    |
   | PR #52, 51484415881           | 12.3    | 8.4     | 8.6     | 8.8     |
   | `main` after #52, 51487105875 | 8.4     | 9.9     | 8.7     | 11.1    |
   | PR #54, 51560615328           | 11.9    | 7.0     | 6.8     | 13.0    |
   | `main` after #54, 51563175605 | 12.0    | 11.1    | 6.7     | 8.7     |
   | PR #55, 51564745041           | 8.2     | 11.3    | 8.5     | 10.9    |
   | PR #55, 51573414332           | 11.6    | 11.3    | 11.4    | 8.7     |
   | `main` after #55, 51582886961 | 11.5    | 11.3    | 12.6    | 10.9    |
   | PR #56, 51584688488           | 8.3     | 10.1    | 6.4     | 9.7     |
   | Median of all 11              | 11.6    | 10.0    | 8.6     | 9.7     |
   | Mean of all 11                | 10.5    | 9.6     | 9.0     | 10.2    |

   The slowest shard took 10.1 to 13.0 minutes, with a median of 11.8. It was shard 1 in five runs,
   shard 4 in three, shard 2 in two and shard 3 in one.

   **The cause is open.** Runner speed matters: shard 1 took 8.2 to 8.4 minutes in four runs and 11.5 to
   12.3 in the other seven, with nearly the same tests. It may also hold a little too much, as it has the
   highest median and mean. These runs can't separate the two, so the weights stay and shard 1 is the
   one to watch.

   **The 12 minute rule.** Four runs had a shard over 12:00: 51479222815 and 51560615328 (shard 4),
   51484415881 (shard 1) and 51582886961 (shard 3). Shard 1 took exactly 12:00 in 51563175605. Only the
   two PR #52 runs came one after the other, in different shards, and the second had 11.8 minutes of
   tests. So with these weights the rule is met only if it counts any shard and the whole job. Counting
   the same shard, or only the tests, it isn't. The Shard count section above counts minutes of tests,
   and Upkeep doesn't say. What counts now is in docs/spec/deployment.md. A fifth shard is the user's
   decision and a PR of its own.
   ```

2. In the spec, replace the text from "The one run with the same cuts" to "about a fifth shard." with
   the text below, then wrap the paragraph again. The last sentence is the one marked RULE:

   ```markdown
   In the first 11 full runs with these weights the slowest shard job took 10.1 to 13.0 minutes, set-up
   included, with a median of 11.8 (ADR 0011, New weights). Runner speed varies: shard 1 took from 8.2 to
   12.3 minutes with nearly the same tests. When a shard passes 12 minutes on two full runs in a row
   (ADR 0014, B5 and B6 results) or the whole run passes 15 minutes, work out new weights first. If that
   happens with these weights, ask the user about a fifth shard. Whether the 12 minutes mean the same
   shard or any shard, and the whole job or only its tests, is still the user's to decide.
   ```

3. RULE: once the user has answered question 1, replace that last sentence with one of these:
   - Same shard, whole job: "The 12 minutes count when the same shard's whole job, set-up included,
     passes them on both runs."
   - Any shard, whole job: "The 12 minutes count when any shard's whole job, set-up included, passes
     them on both runs, even if it is a different shard each time."
   - Same shard, tests only: "The 12 minutes count when the same shard's tests, without set-up, pass
     them on both runs."
   - Any shard, tests only: "The 12 minutes count when any shard's tests, without set-up, pass them on
     both runs, even if it is a different shard each time."

Check: the ADR rows match the table in the review report. `pnpm check:shards` gives 49, 51, 75 and 74,
249 in all. If it doesn't, correct "one each in shards 1 and 2".

### D2. Put the spec sync item back

Owner: main session. File: `docs/STATUS.md`. Covers code #3 and tests #4.

Add as the first item under Performance and clean-up:

```markdown
- [ ] Run `/spec-sync` on `main` once this phase is merged, to confirm a clean baseline. The run on
      PR #55 found five mismatches, which this phase fixes, so no clean run is recorded yet.
```

Check: the item is there, and the ticked items of this phase are unchanged.

### D3. A visual check that can't be skipped unnoticed

Owner: main session. File: `.claude/agents/qa-tester.md`. Covers tests #1 to #3.

1. Replace the opening of the "Visual check" bullet, up to "Look at each one for:", with:

   ```markdown
   - Visual check, when art, menus, the HUD or touch controls changed. Take screenshots of each changed
     screen at 960 by 540, and in touch mode at 844 by 390, 390 by 844 and a small phone (568 by 320).
     Touch mode needs `hasTouch: true` and `isMobile: true` in the browser context, as in
     `playwright.config.ts`. A small window alone stays in keyboard mode. Open every image with Read
     and look for:
   ```

2. Replace the "Clipping" point with:

   ```markdown
   - Clipping: text or art cut off by the screen edge, a panel or a card. Try the longest text, such
     as the longest puzzle question or hero name. Puzzles are random. To get entry `i` (from 0) of the
     `n` in a list in `src/puzzles.ts`, load the page again, make `Math.random` return `(i + 0.5) / n`
     just before the puzzle opens, and put the real one back after. `dropBranchOnHero` in
     `tests/e2e/forest.spec.ts` does the same for a falling branch.
   ```

3. Replace the paragraph "Report what is wrong and on which screen and size." and the sentence after it
   with:

   ```markdown
   Report one line for each screen and size: the screenshot path, whether you opened it, and pass or
   fail for each of the four points, with what is wrong. A size you didn't capture or an image you
   didn't open is "not checked", never a pass. 568 by 320 is below the smallest supported phone
   (docs/spec/controls.md), so report a fault seen only there as information, not as a fail. Art
   style is the user's call, so don't judge it.
   ```

Keep the indentation of the lines around each piece. The points sit one level below the bullet.

Check: the four points, the localhost rule and the container rule are still there.

### D4. Comments in the code

Owner: `game-dev`. Files: `src/scenes/GameScene.ts` and `tests/e2e/serve-dist.mjs`. Covers code #4 and
#5, sec #1. The line numbers are those at c77ea24.

1. `GameScene.ts` 792 to 793: delete the comment there. Put this above the "Blockers such as seals"
   comment at 779, with an empty line after it:

   ```ts
   // The casts in the callbacks below are safe, because each group only ever holds one kind of
   // sprite: shots in the shot groups, enemies in `enemies`, bosses in `bosses` and power-ups in
   // `pickups`.
   ```

2. `GameScene.ts` 1365, above `as Shot` in `enemyShot`:

   ```ts
   // A new sprite has none of a shot's extra fields yet. The ones an enemy shot uses are set below.
   // `dmg`, `pierce` and `hitSet` stay unset, because only the hero's shots use them.
   ```

3. `GameScene.ts` 1597, above `as PowerId` in `collectPower`:

   ```ts
   // Only `dropPower` adds to `pickups`, and it sets `kind` to a `PowerId`.
   ```

4. `GameScene.ts` 1957, above `as Shot` in `playerShot`:

   ```ts
   // A new sprite has none of a shot's extra fields yet. The required ones are all set below.
   ```

5. `GameScene.ts` 1766, in `touchEnemy`: `(e as Enemy).dir` becomes `e.dir`. `Enemy` and `Boss` both have
   `dir` as a number, so no comment could give a true reason for the cast. This is the only change that
   isn't a comment. Casts are gone from the built game, so nothing the player gets changes.
6. `serve-dist.mjs` 1 to 2:

   ```js
   // Serves the production build (dist/) on localhost with the rules from dist/_headers, so the e2e
   // production checks see headers set by the same rules Cloudflare reads. Test use only.
   ```

Check: `pnpm typecheck` and `pnpm lint` pass. The file names under `dist/assets` after `pnpm build` are
the same before and after this step, because they carry a hash of the content.

## Acceptance

`pnpm format` has run on the changed Markdown (this file and the report too), `pnpm format:check` passes,
and `CI` is green on the last commit with all four shards run, because D4 touches code. No new review
round is needed.
