# Review of PR #82, `ci/nightly-king`

Reviewed on 2026-12-27 at 85b119f, against `main` at abacf2b. Overall verdict: **PASS**.

| Lens         | Verdict | Critical | High | Medium | Low |
| ------------ | ------- | -------- | ---- | ------ | --- |
| Code         | PASS    | 0        | 0    | 0      | 5   |
| Security     | PASS    | 0        | 0    | 0      | 0   |
| Performance  | PASS    | 0        | 0    | 0      | 2   |
| Test quality | PASS    | 0        | 0    | 0      | 2   |
| Privacy      | PASS    | 0        | 0    | 0      | 1   |

Skipped: `pen-tester` (the user said so, and nothing on the live site changes). Code #2 and privacy #1 are the same
point, and so are code #3 and performance #1.

Test data: 1586 unit tests passed with 100% coverage. Hook tests: 768 passed, 1 skipped. CI run 52129036492: 294
journeys, 281 passed, 13 skipped, no retries. `Slow frames` run 52129036480: worlds job 59 passed, 8 skipped in 11:25,
King Karrot job 25 passed, 2 skipped in 7:41.

The reports are unchanged apart from paths, which are relative to the repo here, and heading levels.

## Code

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                     | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                 | Suggested direction                                                                                                       |
| --- | ----------------------------------- | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | tests/e2e/candy.spec.ts:1232                  | The comment on the frame time journey still describes one job: "Guards the slow-frame job ... every other journey would pass there at full speed and the job would prove nothing." It now runs only in the `worlds` job. ADR 0011:1272 and deployment.md:93 say so, the comment doesn't.                                                                                                                                              | Say that it runs in the job with the three worlds and that the King Karrot job has no such check of its own.              |
| 2   | low                                 | docs/spec/privacy.md:16                       | "Read when: Once, to migrate it to v2" is narrower than the code. `loadProgress` also reads the v1 key when a v2 save exists, to find and remove a leftover (`src/save.ts:158`). It looks for v1 on every load without a v2 save (`src/save.ts:133`), and tries again after a blocked write (`src/save.ts:141`). Lines 57 to 61 of the spec describe the leftover and the retry correctly, so only the row and line 28 are too short. | For example: "When progress is loaded, to migrate it to v2 or remove a leftover". Adjust "read once" on line 28 to match. |
| 3   | low                                 | docs/decisions/0011-parallel-ci-tests.md:1266 | "In an earlier run there, the three worlds took 10.4", but the reef note just above (line 1253) gives 5.9 and 4.8 minutes, which is 10.7. I found no source for 10.4 in `docs/`. The conclusion holds with either figure (about 18 minutes, 26 on the slowest runner).                                                                                                                                                                | Use 10.7, or say which run gave 10.4.                                                                                     |
| 4   | low                                 | docs/decisions/0011-parallel-ci-tests.md:1263 | "no regular run checks them at that speed" is in the present tense, right after "The nightly run also covers `king.spec.ts`". The two sentences contradict each other.                                                                                                                                                                                                                                                                | "and until now no regular run checked them at that speed".                                                                |
| 5   | low                                 | .github/workflows/slow-frames.yml:31          | "In one, a slow runner could pass the global timeout" can be read as succeeding within the timeout, the opposite of what is meant.                                                                                                                                                                                                                                                                                                    | "In a single job, a slow runner could run past the global timeout".                                                       |

### Notes for architect

Nothing blocks the merge. All five are wording fixes and fit in one small pass, with 1 and 2 first because they describe current behaviour.

What I checked, by reading only (I ran no tests and opened no GitHub run):

- **Matrix:** the two `include` entries make two jobs, and `fail-fast: false` is in the right place. `matrix.specs` is unquoted, so the shell splits it into separate filters, as intended.
- **File filters:** each name also matches its `touch-` spec, and all eight files exist. No other spec matches.
- **Artifacts:** the names differ per job, so the uploads can't collide.
- **Timeouts:** 22 minutes global and 30 for the job apply to each job. The King Karrot estimate (7.6 x 1.44, about 11) is right.
- **Test counts:** 50 passed and 4 skipped matches the specs. There are 27 journeys a pass, 2 of them always skipped, run twice.
- **Concurrency:** the group is set for the whole workflow, so the two jobs don't cancel each other.
- **Script test:** it reads the matrix lines correctly and fails if the command stops using `matrix.specs`.
- **STATUS:** nothing open was lost. PR 5 is merged as #81, and the deferred review points are done or still listed. The per-PR review counts are gone, but all the review and fix files it points to exist. `session-start.mjs` handles a phase without its own section.
- **Other places:** README, deployment.md and the overview match the workflow. ADR 0017:123 ("Only candy and forest run at 66 ms every night") and STATUS.md:304 are dated records, so I would leave them.
- **Overview rows:** both match the exports of `src/game/map-select.ts` and `src/touch.ts`.

## Security

### Verdict: PASS

### Findings

| #    | Severity (critical/high/medium/low) | File:line | Issue                | Why it matters |
| ---- | ----------------------------------- | --------- | -------------------- | -------------- |
| none |                                     |           | No security findings |                |

What was checked (by reading, nothing was run):

- **Permissions:** `.github/workflows/slow-frames.yml:16-17` stays at `contents: read`, with no job-level override. The file references no secrets, and checkout keeps `persist-credentials: false` (line 41).
- **Template use in the shell:** `${{ matrix.specs }}` is expanded unquoted into `run:` at line 61. Its only values are the fixed strings at lines 35 and 37, with no shell metacharacters, so no PR title, branch name or other event data reaches the shell. The word splitting is needed to pass several spec names. `${{ matrix.group }}` (line 70) is used only in the artifact name. `github.ref` (line 20) is used only in the concurrency group, not in a shell.
- **Pinned actions:** all four `uses:` lines (39, 42, 43, 68) are pinned to full commit SHAs, unchanged by this PR and the same as in `ci.yml`. I did not check the SHAs against their upstream tags.
- **Fork PRs:** the trigger is `pull_request`, not `pull_request_target` (line 13). A fork can edit the workflow and run its own code on a runner, but the event gives it a read-only token and no repository secrets. That was already so before this PR, which only adds a second runner job. The repository's approval setting for fork workflows is not in the code, so I did not check it.
- **Supply chain:** no dependency changes. Install keeps `--frozen-lockfile --ignore-scripts` (line 47).
- **Other files:** `scripts/slow-frames.test.mjs` only reads local files. The `docs/spec/privacy.md` row for the v1 key matches `src/save.ts:94-149` and `155-159` (validated, migrated once, never written). One nuance: when a v2 save exists, the v1 key is removed without being parsed. No game code, headers, Cloudflare config, hooks or permissions change.

### Notes for architect

Nothing to fix for security. If the matrix values ever come from an input or event data, pass them through `env:` instead of expanding them in `run:`.

## Performance

### Verdict: PASS

No game code, dependency or bundle budget changes, so there is no effect on frame rate, memory or bundle size. The limits hold for both jobs.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                     | Issue                                                                                                                                                                                                                             | Estimated impact                                                                                                |
| --- | ----------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | docs/decisions/0011-parallel-ci-tests.md:1266 | The new note says the three worlds took 10.4 minutes in the container. The reef note (line 1253) gives 5.9 and 4.8, which add up to 10.7. "An earlier run" doesn't say which run it means, so the two notes seem to disagree.     | Docs only. With 10.7 the single job is 18.3 minutes, or 26.4 on the slowest runner. The conclusion is the same. |
| 2   | low                                 | docs/decisions/0011-parallel-ci-tests.md:1268 | The "about 11 minutes" for King Karrot comes from a container time only, and the note gives no GitHub time. The container matched GitHub closely for the three worlds (10.4 against 10.2 to 10.7), so the estimate is reasonable. | Low risk. The King Karrot pass could take 2.9 times its container time before reaching 22 minutes.              |

Arithmetic checked:

| Sum                      | Exact                              | ADR says   |
| ------------------------ | ---------------------------------- | ---------- |
| 7.6 + 10.4               | 18.0 min                           | 18         |
| 18.0 x 1.44              | 25.9 min, past the 22 minute limit | about 26   |
| 7.6 x 1.44               | 10.9 min                           | about 11   |
| 10.7 x 1.44 (worlds job) | 15.4 min                           | about 15.4 |

- **Time limits:** on the slowest runner seen, the worlds job keeps about 6.6 minutes under the global timeout and the King Karrot job about 11. If a run does use all 22 minutes and the browser download its full 5, 3 minutes of the 30 are left for the other setup steps and the report upload. This PR doesn't change that margin.
- **Running cost:** about 18 minutes of journeys a night over two runners (about 9 hours a month), plus a second checkout, install and browser download. It costs nothing on a public repo. The run ends when the worlds job does, so it should take about as long as now.
- **Pull requests:** the workflow still runs only on PRs that change its own file, so ordinary PRs get no slower.
- **Cloudflare:** the nightly run doesn't deploy or start a Workers build, so it uses none of the 3,000 build minutes.
- **Not checked:** I had no access to GitHub run results or the container logs. The measured times are the ones you gave me.

### Notes for architect

Nothing blocks the merge. This PR changes the workflow file, so it starts the King Karrot job itself: add that GitHub time to the ADR note, and settle 10.4 against 10.7 in the same edit.

## Test quality

### Verdict: PASS

I read the code and the diff and ran nothing. All run results and counts below are the ones you gave me.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                       | Gap                                                                                                                                                                                                                                                                                                                                                                     | Test that should exist                                                                                                                    |
| --- | ----------------------------------- | ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | scripts/slow-frames.test.mjs:25 | The script test never mentions `E2E_FRAME_MS`. If only the variable is lost, or set below 100, the shell check (slow-frames.yml:57) turns both jobs red. If the shell check goes too, the worlds and king jobs both pass at full speed, because the frame time journey skips itself when the variable is unset. That takes two edits. The gap was there before this PR. | Optional: assert that the workflow contains `E2E_FRAME_MS: '100'` and the `-ge 100` check.                                                |
| 2   | low                                 | scripts/slow-frames.test.mjs:27 | `toContain` stops at the space after `${{ matrix.specs }}`. An added `-g`, `--project` or `--shard` would drop journeys, such as all the touch ones, and the test would still pass. A third matrix entry with no `specs` line would run every journey, also unseen.                                                                                                     | Optional: compare the whole command, up to `--global-timeout=1320000`, and check that there are as many `group:` lines as `specs:` lines. |

**What the script test catches**

| Break                                                      | Caught?                                                                                                                                                      |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A spec dropped from the nightly run, or moved between jobs | Yes. The exact list at line 19 fails.                                                                                                                        |
| A renamed or deleted spec, or its touch spec               | Yes. The existence check at line 34 fails in `pnpm test`, in the PR that renames it. `Slow frames` itself wouldn't start on that PR, so this test is needed. |
| A job that runs everything                                 | Yes for a renamed or removed `specs` key, or a command that no longer uses `matrix.specs`. No for the extra entry in finding 2.                              |
| A job that runs nothing                                    | Yes for an empty or changed list. Narrowing options aren't caught (finding 2).                                                                               |
| Lost `E2E_FRAME_MS`                                        | Not by this test. The shell check catches it when the job runs (finding 1).                                                                                  |

A change to the project filters in `playwright.config.ts` isn't caught either. The PR #75 fix list already records that.

**Frame time journey only in the worlds job: acceptable.**

- Both jobs share one step, one variable and one shell check. Every king journey takes `test` from `tests/e2e/fixtures.ts`, which applies the same `holdFrames`. A broken slow-down therefore fails the worlds job the same night.
- What the king job lacks is the 10% upper limit. A slow king runner makes frames longer, so the likely result is a false failure, not a false pass. The frame time of each journey is in the log to explain it.
- ADR 0011 and `docs/spec/deployment.md` both state this limit. A second copy of the journey isn't needed.

**Numbers**

- Coverage is 100% and the thresholds passed (1586 tests passed). `vitest.config.ts` isn't in the diff, so `coverage.exclude` didn't grow and no threshold was lowered.
- Hook tests: 768 passed, 1 skipped, of 769.
- `Slow frames` totals add up: worlds 59 + 8 = 67, king 25 + 2 = 27. The container's 50 + 4 is exactly twice the king job.
- The skips in the king and touch specs that I found by search are orientation skips, so touch is covered in landscape.
- CI adds up too: 281 + 13 = 294.
- No game code changed, so no new unit test or journey is needed. The three script tests failed on the old workflow, so they do detect this change.

### Notes for architect

Nothing blocks the merge. If you take one item, do finding 1 together with the whole-command check from finding 2, as both are a few lines in `scripts/slow-frames.test.mjs`.

## Privacy

### Verdict: PASS

No personal data is stored, logged or sent, and there are no new network calls or SDKs. The diff touches no file under `src/`, `public/` or `wrangler.jsonc`. I read the code and the diff but ran no tests.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                              | Data involved        | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Fix direction                                                                               |
| --- | ----------------------------------- | ---------------------------------------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | low                                 | docs/spec/privacy.md:16 (also :28, where "read once" is older wording) | Old v1 progress save | "Read when: Once, to migrate it to v2" is narrower than the code. `loadProgress` (`src/save.ts:151-167`) looks for the v1 key on every progress load. With no v2 save it validates and migrates v1. With a v2 save it only checks whether v1 exists, then removes it (line 158). If the v2 write or the v1 removal is blocked, the next load reads it again. The Migration section (lines 57 to 61) covers nearly all of this, so the cell is imprecise, with no privacy effect. | Optional. For example: "When progress is loaded, to migrate it to v2 or remove a leftover". |

### Notes for architect

**The v1 row, cell by cell**

- **Key:** matches `KEY_V1` (`src/save.ts:26`).
- **Holds:** correct. `parseV1` (lines 94 to 109) reads only map, level, character and difficulty.
- **Written when, "Never. It is only removed":** correct. No `setItem` in `src/` uses the v1 key. Only the tests seed it (`tests/e2e/helpers.ts:264`, `src/save.test.ts`). It is removed after migration, when invalid, when v2 already exists, and by `clearProgress`.
- **Read when:** see finding 1.

**The sentences around it**

- **"All are validated on load":** correct for all three keys. An unknown v1 difficulty becomes `normal`. A bad v1 map, level or hero means no save, and the key is removed. A leftover v1 beside a v2 save is removed without being parsed, so its values are never used.
- **Reset Progress and King Karrot:** correct. Both call `clearProgress`, which removes both keys (lines 192 and 193).
- **Line 28:** the list of fields moved into the table, so nothing was lost.

**Inventory:** complete. The only browser storage calls in non-test `src/` code are in `src/save.ts` and `src/controls.ts`, for these three keys. I found no sessionStorage, IndexedDB, cookie, fetch, XHR, WebSocket or beacon use there. The v2 and controls rows still match the code.

**CI:** the second job uploads a Playwright report only on failure and keeps it for 7 days, as before. It comes from test runs, so it holds no player data. The workflow uses no new action or secret.

**Skill wording:** `.claude/skills/privacy-rules/SKILL.md` still says "Both are validated on load". It lists two keys as bullets and mentions v1 inside the first, so it isn't wrong. No change needed.
