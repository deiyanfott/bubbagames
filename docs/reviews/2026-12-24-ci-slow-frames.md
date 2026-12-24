# Review: nightly run on slow frames (`ci/slow-frames`, PR #55)

Reviewed at 7e21e77 against `main` (5a5fdc9) on 2026-12-24.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | PASS     | 0        | 0    | 0      | 5   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 2   |
| Test quality | CONCERNS | 0        | 0    | 1      | 2   |

Skipped: privacy (nothing touches data, storage or the network) and `pen-tester` (user, 2026-12-24).

Test data, all at 7e21e77:

- `pnpm test:coverage`: 1386 passed, every figure at 100%.
- CI run 51564745041: 249 journeys, 240 passed, 9 skipped. Shard jobs took 8m09s, 11m16s, 8m32s and
  10m54s.
- Slow run 51564745186 on GitHub: 28 journeys, 26 passed, 2 skipped, job 6m30s. The slowest took
  28.1 s. The code, security and performance reviews ended before this result was in.

The reports below are unchanged, except that file paths are shortened to start at the repo root.

## Code quality

### Verdict: PASS

No critical, high or medium findings. I read the code and docs only. I ran no journeys and did not see a GitHub run. Whether the job finishes inside its 22 minute global timeout is unconfirmed.

| #   | Severity | File:line                    | Issue                                                                                                                                                                                                                       | Suggested direction                                                    |
| --- | -------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| 1   | low      | docs/spec/deployment.md:49   | "`CI` and `PR title` use separate concurrency groups" was not updated for the fourth workflow. `Slow frames` has its own group (`slow-frames.yml:18-20`), and on `main` a manual run and the nightly run cancel each other. | Add `Slow frames` to the sentence.                                     |
| 2   | low      | docs/spec/deployment.md:123  | The "Artifacts:" paragraph lists the CI artifacts as if complete, but leaves out `slow-frames-report`, which is described only at line 62.                                                                                  | Say the paragraph is about `CI`, or add the new artifact.              |
| 3   | low      | tests/e2e/candy.spec.ts:1058 | `frameMs ?? Infinity` has no stated reason. It is there because `test.skip` does not narrow the type. A reader may think `Infinity` is a real case.                                                                         | Add a short comment on why the fallback exists and that it fails safe. |
| 4   | low      | tests/e2e/candy.spec.ts:1051 | The check only proves the slow-down when `E2E_FRAME_MS` is above the normal frame time (about 16.7 ms at 60 fps). A hand run with, say, 10 passes with the slow-down broken. The job uses 66, so it is not affected.        | Optional: mention the limit in the comment.                            |
| 5   | low      | docs/STATUS.md:13-15         | The edited list now reads "..., and a stricter guard ..., and slow frames ...", with a leftover "and" before the second-last item.                                                                                          | Drop the first "and".                                                  |

Notes for architect:

- Wait for the green slow run on GitHub that STATUS.md:24 still lists as open before merging. It is the only check that 22 minutes is enough with 66 ms added to each frame on a CI runner. Findings 1 to 5 are small text edits.
- Checked and correct:
  - **File filters:** `candy.spec.ts` and `forest.spec.ts` also match the touch specs, as the workflow comment says.
  - **CLI flags:** `--retries=0` and `--reporter=list,html` override the CI defaults in `playwright.config.ts`. The HTML report goes to the uploaded `playwright-report` path.
  - **Failure upload:** the global timeout (22 min) plus the 5 minute install limit fits in the 30 minute job limit, so a slow run should end as a failure and still upload its report, provided the other set-up steps take under about 3 minutes.
  - **Frame measurement:** `prestep` fires inside each counted frame, so the average cannot fall below the setting while the slow-down works. At normal speed it would be about 17 ms and fail against 66.
  - **Pins and docs:** the action SHAs match `ci.yml`. The workflow count, the PR trigger, the retention days and ADR 0011's fourth amendment match the workflow.

## Security

### Verdict: PASS

| #    | Severity (critical/high/medium/low) | File:line | Issue                | Why it matters |
| ---- | ----------------------------------- | --------- | -------------------- | -------------- |
| none |                                     |           | No security findings |                |

What was checked:

- **Fork PRs:** `.github/workflows/slow-frames.yml:12` uses `pull_request`, not `pull_request_target`. No workflow references `secrets.`. A fork can edit the workflow in its own PR, but that gives it nothing it couldn't already do by editing `ci.yml`.
- **Permissions:** `contents: read` only (lines 15 to 16). `persist-credentials: false` is set on checkout (line 29), and no step receives a token through `env`.
- **Pinning:** all four actions are pinned to full commit SHAs, the same ones `ci.yml` uses.
- **Injection:** no `${{ }}` in any `run:` step. The only expression is `github.ref` in the concurrency group (line 19). For a PR that is the PR's own merge ref, so a fork can't cancel the nightly run on `main`.
- **Cache:** the pnpm cache is set up as in `ci.yml`. GitHub scopes caches saved by a PR run to that PR's merge ref, so a fork can't poison the cache the nightly run restores. Install uses `--frozen-lockfile --ignore-scripts` (line 35).
- **Artifact:** only `playwright-report` is uploaded, on failure, for 7 days (lines 48 to 55). `captureGitInfo` in `playwright.config.ts:24` keeps commit names, emails and the diff out of it. Traces show the local game with test data, and the job has no secrets to leak.
- **Test helpers:** `averageFrameMs` and the exported `slowDownSetting` (`tests/e2e/helpers.ts:269` and `:664`) are test code only. `window.__game` stays behind `import.meta.env.DEV` (`src/main.ts:59`).
- **Not touched by the PR:** `src/`, `public/_headers`, `wrangler.jsonc`, `package.json`, the lockfile and `.claude/`.

Not checked: the pinned SHAs against their upstream tags (no network), and the repo's GitHub settings, such as approval for fork PR runs. I ran nothing.

Notes for architect: Nothing to fix for security. Optionally, the user can confirm in the GitHub Actions settings that workflow runs from outside contributors need approval. That covers `ci.yml` as much as this workflow.

## Performance

### Verdict: PASS

No game code, bundle or dependency change. By reading the code, I found the time limits, runner cost and frame-time measurement sound. I ran nothing, and there is no GitHub runner timing yet.

| #   | Severity | File:line                            | Issue                                                                                                                                                                                                                                                                                                                                             | Estimated impact                                                                                                                                                                                                                           |
| --- | -------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low      | .github/workflows/slow-frames.yml:42 | The 60 s per-test limit is the tight one, not the 22 minute global limit. ADR 0011 found CI takes about 1.74 times as long as the container, and slow runners took a further 1.4 to 1.7 times. The slowest test (23.3 s) then takes about 41 s on a normal runner and 57 to 69 s on a slow one. With no retries, one timeout makes the night red. | Possible false red nights. These are upper estimates, because the fixed 66 ms wait doesn't scale with runner speed. Check the slowest test in the first GitHub run. If it passes about 40 s, consider `--timeout=90000` for this job only. |
| 2   | low      | .github/workflows/slow-frames.yml:25 | Set-up gets the 8 minutes left after the 22 minute global limit. The browser download is capped at 5 minutes, but `pnpm install` has no step limit (the same as `ci.yml`). If set-up passes 8 minutes and the tests also use all 22, the job is cancelled, and `if: failure()` doesn't upload the report.                                         | Rare. Needs a slow set-up and a slow run together. No change needed unless it happens.                                                                                                                                                     |

Notes for architect: Nothing to fix before merge. Read the first GitHub run for total time and the slowest test, then decide on finding 1.

Checked:

- **Total time:** 5.3 minutes in the container is about 9 minutes on a normal runner and 13 to 16 on a slow one, by the same ratios. That fits in 22.
- **Cost:** one job a night, roughly 5 runner hours a month at 9 to 10 minutes each. The ADR says runners are free for this public repo. The workflow doesn't use Cloudflare build minutes.
- **Existing shards:** the new journey is skipped in `CI`, so it costs only a page set-up. It adds one to the test count, and the weights in `ci.yml` are proportions, so a cut may move by a test. I didn't list the shards to confirm where. `pnpm check:shards` checks that every test is still in exactly one.
- **Frame-time measurement:** sound. Phaser raises `loop.frame` after the step's callback, and the 66 ms wait runs in `prestep`, so 30 counted frames contain 30 full waits. The average shouldn't fall below 66 ms while the slow-down works. It takes about 2 s and leaves no listener behind.

## Test quality

### Verdict: CONCERNS

No FAIL condition is met. The one medium finding is a way the slow-frames job can still pass at full speed.

I read the diff, specs, config and workflows. I ran nothing, so the test and coverage numbers are the ones you supplied.

- **Coverage:** 100% statements, branches, functions and lines (31 files, 1386 passed). `vitest.config.ts` is not in the diff, so `coverage.exclude` did not grow and every threshold is still 100.
- **Rule changes:** nothing in saves, key bindings, level generation or puzzles changed.

| #   | Severity (critical/high/medium/low) | File:line                                                             | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Test that should exist                                                                                                                                                                                                                                                                        |
| --- | ----------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium                              | tests/e2e/candy.spec.ts:1056, .github/workflows/slow-frames.yml:44-47 | The guard skips itself when `E2E_FRAME_MS` is unset. If the workflow's `env` entry is deleted or misspelt, all journeys run at full speed, the guard is skipped and the job is green. The container check with the variable unset confirms the skip. The guard also compares only with whatever value is set, so `E2E_FRAME_MS: '1'` passes too. ADR 0011 (fourth amendment) says "the job can't pass at full speed", which holds only for a broken listener. | In the slow-frames job, a missing or too small `E2E_FRAME_MS` must fail. For example, a workflow step that fails unless the guard journey is reported as passed (not skipped) and the value is at least 66. See it fail once with the `env` entry removed. Otherwise narrow the ADR sentence. |
| 2   | low                                 | tests/e2e/candy.spec.ts:1054                                          | The guard runs only in the `gameplay` project, because `playwright.config.ts` limits the phone projects to `diag` and `touch*`. The slow-down is not measured on the two touch journeys. The risk is small, since they use the same `fixtures.ts` and a lint rule enforces that.                                                                                                                                                                              | Optional: the same frame-time check in a touch spec on `phone-landscape`.                                                                                                                                                                                                                     |
| 3   | low                                 | .github/workflows/slow-frames.yml:11-13                               | A PR that breaks `throttleCpuFromEnv`, `fixtures.ts` or the guard does not start this workflow, and normal CI skips the guard. The break shows only in the next nightly run after the merge. ADR 0011 deliberately rejects running on every PR, so this is a trade-off and not a mistake.                                                                                                                                                                     | Optional: add `tests/e2e/helpers.ts` and `tests/e2e/fixtures.ts` to `paths`, at the cost of a run of about 6.5 minutes on PRs that touch them.                                                                                                                                                |

Checked, with no finding:

- **The measurement is sound.** Phaser raises `loop.frame` after the `prestep` callback, so each counted frame includes the full hold. A frame-time average over 30 frames has to use the real clock, and it checks only a lower bound, so a slow runner can't make it flaky.
- **The guard catches a broken listener.** It failed with 16.28 against 66 when attached to the wrong event.
- **A run that is cut short can't look green.** There are no retries, and the global timeout (22 minutes) is under the job limit (30 minutes).
- **The skips are explained.** The 2 in the slow run are the touch journeys on `phone-portrait`, which run on `phone-landscape`.

Notes for architect: Prioritise #1. It is a small workflow change and closes the remaining false green. #2 and #3 are optional.
