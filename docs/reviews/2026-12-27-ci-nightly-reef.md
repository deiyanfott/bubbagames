# Review of PR #75: the reef journeys on slow frames every night

Branch `ci/nightly-reef` against `main`, at a7ecf2b, on 2026-12-27. `slow-frames.yml` also runs `reef.spec.ts`,
and with it `touch-reef.spec.ts` (ADR 0011).

| Lens        | Verdict | Critical/high/medium/low |
| ----------- | ------- | ------------------------ |
| Code        | PASS    | 0/0/0/3                  |
| Security    | PASS    | 0/0/0/0                  |
| Performance | PASS    | 0/0/0/4                  |
| Test        | PASS    | 0/0/1/4                  |

`pen-tester` was skipped (user). Privacy was left out, because no stored or sent data
changes. Test data: CI run 52038625059 on a7ecf2b is green: 272 of 285 journeys passed, 13 skipped. The `Slow frames`
run of the PR, 52038625076, finished after the reviews and **failed**: 53 passed, 8 skipped and 5 failed (two in
`candy`, one in `forest`, two in `reef`) in 11.9 minutes. The verdicts below were given before that result.

The reports are as the reviewers wrote them, with repo paths in place of full paths and smaller headings.

## Code

#### Verdict: PASS

The workflow change is correct. There are no blocking findings, but one claim in the docs and PR text contradicts the ADR it cites (#1). My pass does not cover the time limit: run 52038625076 was still running and has to confirm it.

#### Findings

| #   | Severity       | File:line                                                                                    | Issue                                                                                                                                                                                                                                                                                                                          | Suggested direction                                                                                                                                                                         |
| --- | -------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low            | docs/decisions/0011-parallel-ci-tests.md:1248-1249, and the "Why" in the PR text (pr75.md:7) | "Its trench journey was wrong on slow frames, and no regular run showed it (ADR 0017)" does not match ADR 0017. Lines 157-159 there say a normal CI run (52025286255) did show it, as a pass on a retry at 8.23 px. Lines 169-171 say the old test passed 6 of 6 at 66 ms before the `panicMax` fix and failed 6 of 6 with it. | Say what happened. For example: "Its trench journey failed at 66 ms a frame once the slow start was gone, and normal CI showed it only as a retry (ADR 0017)." Change the PR text to match. |
| 2   | low            | docs/decisions/0011-parallel-ci-tests.md:1251-1254                                           | The note doesn't say that the trial ran as two shards side by side, or that 5.6 and 3.3 minutes are summed test times. The logs show 5.0 and 4.2 minutes per shard, so a reader can't match the figures. Most reef tests ran in the other shard from candy, so the 58% is an estimate across two containers.                   | Add "as two shards side by side" and "summed test times".                                                                                                                                   |
| 3   | low (optional) | docs/decisions/0017-slow-motion-on-slow-devices.md:123                                       | "Only candy and forest run at 66 ms every night" is present tense and stops being true with this PR. It is the reasoning of a finished build step, so it can count as history.                                                                                                                                                 | Leave it, or change it to "ran at 66 ms every night then".                                                                                                                                  |

#### Notes for architect

Fix #1 first, in the ADR and the PR text together. #2 fits in the same edit. #3 is a matter of taste.

**Checked, no problem found**

- **Command:** `reef.spec.ts` also matches `touch-reef.spec.ts`. The project filters in `playwright.config.ts` send them to `gameplay` and the two phone projects. The line continuation, `--retries=0`, reporters and frame-time check are intact. The 22 minute global timeout is still below the 30 minute job limit.
- **Trial logs:** 33 + 33 = 66 tests, 58 passed, 8 skipped, 0 failed. All 8 skips are touch journeys in `phone-portrait`. Both `run.sh` files use 66 ms, no retries and the same three spec names.
- **Times, re-added from the logs:** candy 3.09, forest 1.94 and reef 2.90 minutes match yours. Candy and forest with touch come to 5.62, and reef with touch to 3.25, which is 58% more. 9.1 x 1.58 is 14.4, so "about 14.5" is fair.
- **The 44 tests:** the candy and forest part of the trial list has 44 tests, 5 of them skipped, which fits the 39 passed and 5 skipped you gave for the nightly run.
- **Other places:** README, deployment.md and the workflow comments agree. Besides #3, "candy and forest" remains only in finished-phase or review records (such as STATUS.md:293) and in the ADR 0011 line that this PR amends.
- **STATUS:** #74 is moved to Finished phases, the open item is removed, and the unticked boxes match the current state.
- **Style:** the changed comments and docs follow the comment and writing rules. The branch name and the commit subject `ci: run the reef journeys on slow frames every night` follow the git rules.

**Not checked**

- Run 52038625076 and its real duration.
- Nightly run 51998869480 on GitHub. I took its counts and 9.1 minutes from your message.
- That the trial image was built from 7d984de. The logs don't record a commit.
- The commit body, the PR title on GitHub, and #74's "7 findings: 5 fixed, 1 rejected and 1 that only asked for green CI" against PR #74 itself. The count does match the old STATUS text.
- I ran no tests, linters or actionlint, because I only have read and search tools.

## Security

#### Verdict: PASS

#### Findings

| #   | Severity | File:line | Issue                                                                  | Suggested direction |
| --- | -------- | --------- | ---------------------------------------------------------------------- | ------------------- |
| -   | -        | -         | No findings, either from this PR or from before it, in what I checked. | -                   |

#### What was checked (by reading only; no run or CI log was looked at)

- **Permissions:** `contents: read` for the whole workflow (`.github/workflows/slow-frames.yml:15-16`), with no job-level widening. Checkout sets `persist-credentials: false` (line 29).
- **Triggers and forks:** `schedule`, `workflow_dispatch` and `pull_request` limited to this file (lines 7-13). There is no `pull_request_target`. A fork PR can run its own code here, but under GitHub's `pull_request` rules it gets a read-only token and no repository secrets.
- **Pinning:** all four actions are pinned to full commit SHAs (lines 27, 30, 31, 56), the same ones `ci.yml` uses. I did not check the SHAs against the version comments upstream.
- **Script injection:** the only `${{ }}` is `github.ref` in the concurrency group (line 19), never in a `run:` step. The re-wrapped command (lines 49-50) has fixed arguments, and its line continuation is intact.
- **Secrets:** none are referenced. The install uses `--frozen-lockfile --ignore-scripts` (line 35).
- **Uploaded report:** only on failure, only `playwright-report`, kept 7 days (lines 54-61). It can hold traces with screenshots, game state and test source, all from a public repo and a fresh browser. `playwright.config.ts:24` turns off commit and diff capture. I did not open a real report.
- **Other hosts:** the added journeys open the game through `openGame` and `openTouchGame`, which use relative paths (`tests/e2e/helpers.ts:139,146`) against `http://localhost:5173`. A search of the reef specs, their helpers, `src/` and `index.html` found no request to another host. Dependency and Chromium downloads in the set-up steps are unchanged.
- **Docs:** the changed lines hold test counts, timings, PR numbers, commit hashes and one Actions run ID. No names, emails, local paths, tokens or account details.

#### Notes for architect

Nothing to fix for security. The PR adds only a fixed spec name to an existing command, with no new permission, action, secret or input.

## Performance

#### Verdict: PASS

The 14.5 minute estimate is sound. The run still fits at the slowest runner speed ADR 0011 has recorded, but with only about 1.3 minutes to spare. Nothing here blocks the merge. I did not see the result of run 52038625076, and I took the 9.1 minutes of run 51998869480 from your brief and the ADR.

#### Findings

| #   | Severity | File:line                                     | Issue                                                                                                                                                                                                                                                                                                                                                                                           | Suggested direction                                                                                                                                                          |
| --- | -------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | .github/workflows/slow-frames.yml:50          | Room on a slow runner is thin. 14.4 min x 1.4 = 20.2, and x 1.44 (slowest of the 28 speeds in ADR 0011) = 20.7, against 22. The limit is reached at about 1.53 times. The estimate rests on one GitHub run whose runner speed is unknown. If that runner was 10% faster than usual, a 1.44 runner needs about 23 minutes. Going over gives a red night with tests not run, not a blocked merge. | Merge as is if the PR run takes about 16 minutes or less. If it takes longer, or a night passes 19, raise the global timeout to 25 minutes and the job limit to 35 together. |
| 2   | low      | .github/workflows/slow-frames.yml:50          | Failures use up the same room. A journey that hangs runs to its 60 s limit instead of about 8 s, so roughly 8 or 9 of them on a usual runner reach 22 minutes, and the rest don't run.                                                                                                                                                                                                          | Accept. Read "did not run" in the report as unknown, not as passed.                                                                                                          |
| 3   | low      | .github/workflows/slow-frames.yml:13 and :20  | The path filter looks at the whole PR, so every push to this PR starts the job again, even a docs-only one. `cancel-in-progress` then stops the run under way, which now loses up to about 15 minutes.                                                                                                                                                                                          | Let 52038625076 finish before pushing the STATUS.md ticks. No workflow change needed.                                                                                        |
| 4   | low      | docs/decisions/0011-parallel-ci-tests.md:1251 | The note compares 14.5 with 22 but leaves out the slow-runner case, which is what decides the room.                                                                                                                                                                                                                                                                                             | Add one sentence: about 20 to 21 minutes on the slowest runner seen, from one GitHub baseline.                                                                               |

#### Checks

- **Estimate:** candy and forest with touch are 5.62 min in the container, and reef with touch is 3.25. The ratio is 1.578, and 9.1 x 1.578 = 14.4. The logs show 33 + 33 tests, 58 passed and 8 skipped. 44 of the 66 are candy and forest, which matches the nightly count.
- **Baseline runner:** GitHub took 9.1 / 5.62 = 1.62 times the container time. ADR 0011 measured 1.58 for other journeys at normal speed, corrected for runner speed. That suggests a roughly usual runner, but it is indirect evidence.
- **Is 1.4 fair here?** It was measured at normal frame speed. The fixed 66 ms hold should not grow on a slow runner, so the real spread may be smaller. That is my inference, not measured.
- **30 minute limit:** ADR 0011's model uses about 0.6 min of set-up, so 22 + 0.6 leaves about 7 minutes for the report and upload. If the browser download uses its full 5 minutes, about 27.6 is used, which still fits. `pnpm install` has no step limit of its own. This PR doesn't change that, and the job limit covers it.
- **Cost:** about 15 runner minutes a night with set-up, up from about 10. That is roughly 450 a month instead of 290. ADR 0011 says standard runners are free because the repo is public.
- **Competition with CI:** none that matters. The concurrency group `slow-frames-<ref>` is separate from `ci-<ref>`, so neither cancels the other. Each job has its own runner, and it isn't a required check. It doesn't run on pushes to `main`, and on a PR it runs only when this workflow file changes. There it adds one job beside the five shards.
- **Workers Builds and the game:** the job starts no Cloudflare builds. No game code, bundle budget or dependency changes.

#### Notes for architect

Wait for run 52038625076 and compare its Playwright time with 14.5 minutes. That gives a second GitHub measurement and decides whether finding 1 needs action. Findings 2 to 4 are optional.

## Test

#### Verdict: PASS

This holds only if Slow frames run 52038625076 and CI run 52038625059 go green. Both were still running when I was briefed, and I can't query them.

Coverage: every threshold in `vitest.config.ts` is still 100%. The diff doesn't touch that file, so `coverage.exclude` didn't grow. You reported that `check` passed. I didn't run anything myself.

#### Findings

| #   | Severity | File:line                                     | Gap                                                                                                                                                                                                                                                      | Test that should exist                                                                                                                |
| --- | -------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | .github/workflows/slow-frames.yml:49          | The time estimate rests on one GitHub run (9.1 min, scaled to about 14.5). A runner 1.5 times slower than that one would take about 21.7 of the 22 minutes. A timeout goes red, so this is a false alarm and not a false pass.                           | No new test. Record the PR run's Playwright time in the ADR note, and check the first few nights before adding more specs.            |
| 2   | low      | .github/workflows/slow-frames.yml:49          | The job can go green without reef. The arguments are file filters, so if `reef.spec.ts` is renamed, the other filters still match and the run passes. Nothing checks which specs ran. The frame-time guard is in `candy.spec.ts`, so it wouldn't notice. | A step before the run that uses `--list` and fails unless each of the six spec files appears.                                         |
| 3   | low      | .github/workflows/slow-frames.yml:12          | The job would have caught the trench fault, but only after the merge. A PR starts it only when it changes this workflow file, and #73 didn't.                                                                                                            | None needed, because ADR 0011 rejected a run on every PR. For PRs that change frame timing, start the workflow by hand on the branch. |
| 4   | low      | docs/decisions/0011-parallel-ci-tests.md:1248 | "No regular run showed it" is not quite right, and the PR text says the same. ADR 0017 (lines 157 to 159) records that CI run 52025286255 hit the trench failure at 8.23 px and passed on a retry.                                                       | Wording only: regular CI showed it once, hidden by a retry.                                                                           |
| 5   | low      | tests/e2e/king.spec.ts:105                    | King Karrot is the best next candidate. His fights depend on many timers, and neither `king` nor `touch-king` runs in the nightly job. This isn't a known fault: ADR 0017 records no king failure in the full 66 ms runs.                                | Add `king.spec.ts` in a later PR (it also matches `touch-king`), after timing it. It may not fit in the 22 minutes.                   |

#### Answers to your questions

- **Does it run every reef journey? Yes.** The filter matches both reef files. That is 16 keyboard tests and 3 touch tests in `phone-landscape`, and all 19 passed in the container logs. The other 3 of the 22 are the `phone-portrait` copies, which skip themselves by design. All of them use the `test` from `fixtures.ts`, which applies the slow-down.
- **Would it have caught the trench fault? Yes, once #73's speed fix was in.** ADR 0017 records 6 of 6 failures at 66 ms with the fix and the old test, and this job has no retries. Before the fix the old test passed 6 of 6 at 66 ms, so the job would have stayed green then.
- **Can it go green without proving anything? Not at full speed.** The shell check rejects a missing or low `E2E_FRAME_MS`, and the candy journey measures the real frame time. The remaining hole is finding 2.
- **Are any reef journeys likely to be flaky? None that I would block on.** This is from reading the code, not from repeat runs:
  - The Empress pull journey (`reef.spec.ts:688`) has the least room. It took 24.4 s in the container, start-up included, and its wait allows 40 s. It needs two pulls, and a missed one costs another cycle of her moves. A miss is unlikely, because a pull lasts about 2 s and the hero only has to drift 15 px.
  - The touch strokes use a fixed 120 ms tap, which can fall inside one slow frame. The press is latched in `src/touch.ts`, so the game still sees it.
  - The trench journey reads the hero in the frame of the hit, so slower frames add little error.

#### Notes for architect

Wait for the Slow frames run and record its time (finding 1). Finding 2 is a cheap fix that fits this PR. Finding 4 is a one-line correction. Finding 5 is the user's decision, in a separate PR.
