# Review: five shards for the browser journeys (PR #65)

Branch `ci/fifth-shard` at 757c9c9 against `main` at 091b0d1, reviewed on 2026-12-26.

| Lens         | Verdict | Critical | High | Medium | Low |
| ------------ | ------- | -------- | ---- | ------ | --- |
| Code quality | PASS    | 0        | 0    | 1      | 5   |
| Security     | PASS    | 0        | 0    | 0      | 0   |
| Performance  | PASS    | 0        | 0    | 1      | 5   |
| Test quality | PASS    | 0        | 0    | 0      | 1   |

Skipped: privacy, because nothing touches player data, and `pen-tester`, by the user's choice.

Test data: 1527 unit tests in 33 files pass with 100% coverage. `pnpm check:shards` finds 260 tests,
each in exactly one of the five shards (48, 40, 54, 53 and 65). CI run 51869829263 was still running.

The reports are unchanged, except that local paths are now paths in the repo and the headings are one
level lower. The script behind the estimates was gone from the temporary folder when the reviewers
looked for it.

## Code quality

### Verdict: PASS

The CI change is correct by reading. The matrix, `shardTotal`, the five weights, the comments, the blob names and the test all agree. The gate and `check-shards.sh` don't depend on the count. The findings are about docs only.

### Findings

| #   | Severity | File:line                                           | Issue                                                                                                                                                                                                                                                                                                                                                                                                                   | Suggested direction                                                                                                                             |
| --- | -------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | docs/decisions/0011-parallel-ci-tests.md:1164, 1170 | "Almost none" over 12 minutes is stronger than the model supports. The simulation only reuses the 28 speeds seen, so its worst case for five shards is about 7.9 x 1.4 + 0.6 = 11.7 to 11.8, and it can barely pass 12 by construction. It also reads low on its own data. For the current split it gives 12.5 typical and 76% over 12, but the table at 1138 to 1146 has a median slowest job of 13.2 and 6 of 7 over. | Say that the estimate can't show a runner slower than those seen, and that 11.8 leaves about 0.2 minutes of room. The choice of five can stand. |
| 2   | low      | same file:86, 101, 163                              | Text that describes today still says four: `--list --shard=N/4`, "CI now runs four shards" and `--shard=2/4`. Line 163 tells the reader to use the `ci.yml` weights, which now hold five numbers. By the ADR's own note (line 843), the wrong number of weights stops the run with an error. Line 1176 says these instructions "now use five", but only deployment.md was changed.                                      | Change 86 and 163 to five, and point the note at 101 to the fifth amendment.                                                                    |
| 3   | low      | docs/STATUS.md:65                                   | The old item said to add the runs to ADR 0011 in this PR. The ADR table starts at `main` after #59. The 109b94d run and the PR #59 run at 8638b2c are only in docs/reviews/2026-12-24-feat-boss-speech.md. The last PR #59 run (shard 4 at 7m43s, shard 3 at 7m28s) is in no Markdown file now. It is useful evidence, because the next run on `main` took 13m14s and 12m14s.                                           | Add the missing runs to the ADR, or one sentence with the 7m43s and 7m28s figures and a link to the review for the others.                      |
| 4   | low      | docs/STATUS.md:203                                  | The pit journey summary drops that the way the hero got blue in the failed run was never reproduced. It also drops the proof figures (16 runs, 12 on slow frames, x 1079 against x 1971). I found neither x 1971 nor "1 of 4 runs" in any other Markdown file. The text of PR #64 may have them, which I couldn't check.                                                                                                | Keep one sentence on the unreproduced cause, and link PR #64 if it has the figures.                                                             |
| 5   | low      | docs/STATUS.md:417                                  | "Parallel shards (#19, four since #36)" reads as the current count.                                                                                                                                                                                                                                                                                                                                                     | Add "five since #65".                                                                                                                           |
| 6   | low      | .github/workflows/ci.yml:87                         | The comment says the journeys cost "about 35 runner minutes". The ADR now says about 39 minutes of tests, and five set-ups of 0.6 make it about 42. This line is outside the diff.                                                                                                                                                                                                                                      | Update the figure while the file is open.                                                                                                       |

**Numbers checked:**

- All three new weight sets add up to 260.
- The five shard times add up to 39.2, which matches "about 39".
- "Six of the seven" and "Shard 3 passed it on both PR #63 runs" match the table.
- The rows of the options table fit each other within rounding.

**Style:** I found no semicolon-joined sentences, words from the avoid list or marketing tone in the added text.

**Not checked:**

- `shards.mjs` doesn't exist, and no `shards*` file is in that folder. I couldn't check the method, the medians or the simulation at source.
- I have no shell, so I didn't run `pnpm check:shards` or the unit tests, or compare the run times with GitHub.

### Notes for architect

Fix 2 and 3 first: 2 leaves a local command that fails with today's weights, and 3 loses a measurement. Finding 1 needs only a sentence or two. Before the merge, confirm in the PR's CI log that `check:shards` prints 48, 40, 54, 53 and 65, and add this run's shard times to the ADR as the first real measurement.

## Security

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line | Issue       | Why it matters |
| --- | ----------------------------------- | --------- | ----------- | -------------- |
| -   | -                                   | -         | No findings | -              |

What I checked, by reading only. I ran no tests and did not look at the PR's CI run or the live ruleset. Paths are in the repo.

- **Gate:** when code changed, `scripts/e2e-gate.sh:42-46` is green only if the whole matrix result is `success`. A failed, cancelled or skipped shard job is red. The `e2e` job and its decision step both use `always()` (`.github/workflows/ci.yml:206,243`).
- **Missing shard:** the gate itself doesn't count shards. `scripts/e2e-gate.test.mjs:328-337` does, by requiring the indexes to be 1 to `shardTotal` with one positive weight each. `shardIndex` has 1 to 5, `shardTotal` is 5 and there are five weights (`ci.yml:164-165,184`).
- **Left-out tests:** `scripts/check-shards.sh:43-61` compares the full list with all the shards and fails on a missing or repeated test. It reads the total and weights from `ci.yml`, and runs in the required `check` job (`ci.yml:51`). Installed Playwright 1.66.1 also throws if the number of weights differs from the shard total (`playwright/lib/runner/index.js:2584-2585`). The weights add up to 260, the test count in ADR 0011.
- **Artifacts:** `blob-report-${{ matrix.shardIndex }}` gives five unique names, and `blob-report-*` picks up all of them (`ci.yml:191,227`). The merge runs only after a failure and can't turn the gate green.
- **Permissions and supply chain:** unchanged. The workflow has `contents: read`, and only `changes` adds `actions: read`. Actions in `ci.yml` are pinned to SHAs, and there are no new dependencies. The only expressions in a `run:` step are the fixed matrix numbers (`ci.yml:180`).
- **Public docs:** the added text holds run ids, PR numbers, commit hashes and timings. I saw no secrets, personal data or local paths. The CODEOWNERS note about fork PRs in `docs/STATUS.md` was there before this PR.

### Notes for architect

Nothing to fix for security. Before merging, confirm that all five `e2e-shard` jobs and `check` ran and passed on the last commit, because a green `e2e` can also mean the journeys were skipped.

## Performance

### Verdict: PASS

Five shards is the right choice, and the weights are sound as far as I could check. The findings are about how firmly ADR 0011 states its estimates, plus two stale lines. No game code, dependencies or bundle budget change.

**Not checked:** `shards.mjs` doesn't exist (I searched the whole session folder). I did not see the per-test times, the cut algorithm, the simulation code or how retries are counted. I worked backwards from the ADR's tables, assuming 0.6 min of set-up. My runner speeds come from whole-job times, so they are approximate. I ran nothing and did not look at this PR's own CI run.

### Findings

| #   | Severity | File:line                                          | Issue                                                                                                                                                                                                                                                                                                                                                                                    | Estimated impact                                                                                                                                                                                                     |
| --- | -------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `docs/decisions/0011-parallel-ci-tests.md`:1164    | "Almost none" over 12 min comes from the method. The simulation can't draw a runner slower than the slowest of the 28 seen (about 1.43). 7.9 x 1.43 + 0.6 is about 11.9, so five shards can hardly pass 12 min in it. The 11.8 for "9 of 10" is that same ceiling: with five draws, about 17% of runs get the slowest speed. The real tail is unknown.                                   | About 0.1 to 0.2 min of headroom on the slowest runner seen. A slightly slower runner, a retry or one long new journey can pass 12 min. Say "none in the simulation, which can't go beyond the slowest runner seen". |
| 2   | low      | same file:1156 to 1158                             | Speeds are drawn as if any shard were equally likely to be slow. Of the four slowest (about 1.33 to 1.43), three are old shard 4 (13.2, 13.3, 14.2 against its median of 10.1). That could be chance (about 4% for shard 4, about 15% for any one shard) or something in its tests. The median hides it. The mean shows it: 8.9 min for new shard 5, which holds the end of old shard 4. | Shard 5 is the likeliest to be slowest. Even at 1.43 times its 7.8 min it comes to about 11.8, so the decision holds. The ADR should give the means (8.2, 7.5, 7.5, 7.7, 8.9) and name shard 5 as the one to watch.  |
| 3   | low      | same file:1162                                     | The model reads a little low for the old split. It gives a typical slowest job of 12.5 min and 76% over 12. The seven real runs have a median of 13.2 and six of seven over 12. These are the same runs the speeds came from, so this is not an independent check. The older 11-run table also has shard 1 slow in 7 of 11 runs, so slow runners may be more common than 4 in 28.        | "Typical 11.1" could be about half a minute low. Seven runs are too few to say more.                                                                                                                                 |
| 4   | low      | same file:1160 to 1171                             | "A sixth shard isn't needed yet" is fair, but the ADR doesn't say how little growth five shards allow.                                                                                                                                                                                                                                                                                   | At a speed of 1.33, which about half of runs reach on some shard, 12 min is passed once a shard has about 8.6 min of tests. That is about 3.5 min more over the suite (about 9%), or roughly one new map's journeys. |
| 5   | low      | `.github/workflows/ci.yml`:87                      | The comment says the journeys cost "about 35 runner minutes". It is now about 39 of tests plus five set-ups.                                                                                                                                                                                                                                                                             | About 42 minutes. Comment only.                                                                                                                                                                                      |
| 6   | low      | `docs/decisions/0011-parallel-ci-tests.md`:86, 163 | The amendment says instructions that name a shard count now use five, but these two still say `N/4` and `2/4`. Line 163 says it reproduces a CI shard.                                                                                                                                                                                                                                   | With five weights, `--shard=2/4` stops with an error (the ADR's own note on a wrong number of weights).                                                                                                              |

**What holds up**

- **Weights:** 48+40+54+53+65 = 260, the current test count. The five times add to 39.2 min, matching "about 39", and are within 0.1 min of each other. The four-shard and six-shard alternatives also add to 260.
- **Trigger:** six of seven runs are over 12 min, and shard 3 passed it on both PR #63 runs (12.5, 13.2). The rule is met.
- **Speed range:** 0.6 to 1.4 agrees with the job table.
- **New weights alone:** 47% over 12 min follows from the same speeds, so going straight to a fifth shard is justified.
- **Median or mean:** the mean doesn't change the choice. Its slowest shard is 8.9 min, or 9.5 with set-up. Don't multiply 8.9 by 1.43, because the mean already includes the slow runs.
- **Cost:** one more set-up, about 0.6 runner minutes a run, free on a public repo. `check:shards` lists the tests once more, probably about a second. The browser download keeps its 5 minute limit and the job its 20. The number of Cloudflare builds doesn't change.

### Notes for architect

Fix the "Almost none" wording and add the means with shard 5 as the one to watch (1 and 2). Correct the stale lines (5 and 6) in the same edit. Keep the weights, and add this PR's five shard times to the ADR as the first measurement. The script isn't in the repo and is already missing from the scratchpad, so consider committing it or describing its steps for the next reweighting.

## Test quality

### Verdict: PASS

The existing tests would catch a mismatch between shardIndex, shardTotal and the weights, and I found no journey that depends on another. I read the code and ran nothing. CI run 51869829263 was still running when you sent this, so the merge still needs it green.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                             | Gap                                                                                                                                                                                    | Test that should exist                                                                                                               |
| --- | ----------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low                                 | scripts/check-shards.test.mjs:132-137 | The real-workflow test hardcodes the shard count (five lists, `/5`), so every shard change needs a hand edit here. It gives no false pass, and it does make a count change deliberate. | Optional. Read `shardTotal` from `ci.yml`, as the test already does for the weights, and build the lists and expected calls from it. |

**Mismatches that would be caught**

- **`shardIndex` still `[1, 2, 3, 4]` with `shardTotal: [5]`:** `check-shards.sh` can't see this, because it loops to `shardTotal` and never reads `shardIndex`. `e2e-gate.sh` can't either, because it only sees the combined result. "gives one positive weight to each shard" (`scripts/e2e-gate.test.mjs:328-337`) catches it, because it requires the indexes to be exactly 1 to `shardTotal`.
- **Four or six weights for five shards, or a zero weight:** the same test fails.
- **A wrong total in `ci.yml`:** that test, or the hardcoded five in `check-shards.test.mjs`, fails.
- **A test in no shard or in two:** `pnpm check:shards` fails. `e2e-gate.test.mjs:395-401` checks that the `check` job always runs it.
- **An `exclude:`, a changed shard command, a conditional journey step or `continue-on-error`:** `e2e-gate.test.mjs:344-361` fails.
- **Not checked by any test:** whether the weights balance the run times. Bad weights only make CI slower. The new weights add up to 260, the current test count, and match the listed 48, 40, 54, 53 and 65.

**Journeys standing alone**

- A search of `tests/e2e` found no `beforeAll`, `afterAll`, serial mode, saved `storageState` or module-level `let`, and no module-level empty arrays, objects or `new` collections. Set-up is in `beforeEach`, and each test gets Playwright's own `page`.
- `production.spec.ts` reads files from disk, but each shard's web server command runs `pnpm build` first.
- I searched for these patterns and did not read every spec in full. The test that now starts each shard also meets a cold dev server, which only the CI run can show.

**Coverage (your figures, not rerun)**

- 100% statements (1377/1377), branches (798/798), functions (347/347) and lines (1197/1197). 33 files and 1527 tests pass, with none failed or skipped.
- `vitest.config.ts` is not in the diff, so `coverage.exclude` didn't grow and no threshold was lowered.
- No game code, scene or control changed, so no new journey is needed.

### Notes for architect

Nothing blocks on test quality. Before merging, confirm that run 51869829263 is green with five `e2e-shard` jobs, and check for retried tests, especially the first one in each shard. Finding 1 is optional.
