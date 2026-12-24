# Review: docs and comments that match the code (`docs/spec-sync-fixes`, PR #56)

Reviewed at c77ea24 against `main` (62ee701) on 2026-12-24.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | PASS     | 0        | 0    | 0      | 5   |
| Security     | PASS     | 0        | 0    | 0      | 1   |
| Performance  | CONCERNS | 0        | 0    | 3      | 2   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |
| Test quality | CONCERNS | 0        | 0    | 1      | 3   |

Skipped: `pen-tester` (user, 2026-12-24). Only comments change in what ships.

Test data, all at c77ea24:

- `pnpm test:coverage`: 1386 passed, every figure at 100%. `pnpm test:hooks`: 347 passed, 1 skipped.
- CI run 51584688488: 249 journeys, 240 passed, 9 skipped, none failed or flaky.

## Shard times, collected after the performance review

Every full CI run with the weights 48:50:75:74, in date order. Minutes a shard job, set-up included,
from the GitHub job times. Bold is over 12:00.

| Run                           | Shard 1  | Shard 2 | Shard 3  | Shard 4  |
| ----------------------------- | -------- | ------- | -------- | -------- |
| PR #49, 51353408686           | 11.8     | 8.2     | 11.3     | 8.6      |
| `main` after #49, 51356478238 | 11.8     | 10.0    | 11.4     | 9.4      |
| PR #52, 51479222815           | 8.2      | 7.3     | 6.8      | **12.9** |
| PR #52, 51484415881           | **12.3** | 8.4     | 8.6      | 8.8      |
| `main` after #52, 51487105875 | 8.4      | 9.9     | 8.7      | 11.1     |
| PR #54, 51560615328           | 11.9     | 7.0     | 6.8      | **13.0** |
| `main` after #54, 51563175605 | 12.0     | 11.1    | 6.7      | 8.7      |
| PR #55, 51564745041           | 8.2      | 11.3    | 8.5      | 10.9     |
| PR #55, 51573414332           | 11.6     | 11.3    | 11.4     | 8.7      |
| `main` after #55, 51582886961 | 11.5     | 11.3    | **12.6** | 10.9     |
| PR #56, 51584688488           | 8.3      | 10.1    | 6.4      | 9.7      |

Shard 1 took exactly 12:00 in 51563175605. Run 51584233963 is left out because a newer push cancelled
it.

## Reports

Unchanged.

### Code quality: PASS

The code changes are comments only. No critical, high or medium findings.

| #   | Severity | File:line                                              | Issue                                                                                                                                                                                                                                                                                                             | Suggested direction                                                                                                            |
| --- | -------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low      | docs/decisions/0011-parallel-ci-tests.md:1076          | "No shard has passed 12 minutes twice in a row" is too broad. Lines 988 to 991 of the same ADR record shard 4 doing that with the first weights. Line 1063 also says not every run is listed, so the table alone can't prove it for the current weights.                                                          | Write "With these weights, no shard in the runs listed here has passed 12 minutes twice in a row", or check the unlisted runs. |
| 2   | low      | docs/decisions/0011-parallel-ci-tests.md:1074-1075     | "The same shard takes anything from 8 to 12 minutes with the same tests" doesn't match the table. Shard 3 runs from 6.7 to 11.4, shard 2 from 7.3 to 11.3 and shard 4 from 8.7 to 12.9. The tests also changed slightly: 247, then 248 after #54, then 249 in #55. The conclusion about slow runners still holds. | Use the real range ("from about 7 to 13 minutes") and "nearly the same tests". Mention the 248 tests on the `main` row.        |
| 3   | low      | docs/STATUS.md (removed from Performance and clean-up) | The item "Run spec sync on `main` once, after the PR of this phase, to confirm a clean baseline" was dropped, and I found no record of a clean run. The run on PR #55 found five mismatches, which this PR fixes, so a clean baseline isn't confirmed yet.                                                        | Keep the item until a run after this PR is clean, or add "`/spec-sync` finds nothing" to line 28.                              |
| 4   | low      | src/scenes/GameScene.ts:792-793                        | The comment covers "the casts in these callbacks" but sits below the `e as Enemy` casts at 784 and 787. It also names only the shot, enemy and boss groups, so the `pickups` cast at 830 has no reason given. What it does say is true.                                                                           | Move it above the collider at 780 and add "power-ups in `pickups`".                                                            |
| 5   | low      | src/scenes/GameScene.ts:1365, 1597, 1766, 1957         | These casts still have no reason beside them (`as Shot` twice, `as PowerId`, `as Enemy`). They are older than this PR and outside the lines PR #42 code #6 named. The removed STATUS text said "some casts have no reason beside them", so dropping it loses track of them.                                       | Add a short reason to each, or keep a narrower STATUS item.                                                                    |

Notes for architect: Fix 1 to 4 in this PR, as they are small text edits. Finding 5 can stay as a STATUS item.

Checked against the code and correct:

- **Groups:** each has one kind of sprite. The only `add` calls are at `src/scenes/GameScene.ts` 736 and 1501 (bosses), 1215 (enemies), 1366 and 1958 (shots) and 1577 (pickups).
- **`PastBoss` comment:** `src/game/bosses.ts:478` matches the reason in `next()` at 428. `spawnMini` takes its kind from `miniOrder`, which returns `PastBoss[]`.
- **Save read:** `loadProgress` is called only in Boot's dev URL start and in Title. `clearProgress` reads the save once more for its log entry.
- **Crack textures:** only Tundra (`crack_top`) and Cloud Palace (`cloud_thin`) set `crack`, so the three spec edits and the removed forest comment are right.
- **Dev globals:** `window.__log` is set in `src/main.ts`.
- **Header comments:** they agree with `docs/spec/deployment.md`, the README and `tests/e2e/serve-dist.mjs`. The 404 question is still open in STATUS.
- **Other STATUS removals:** the shard times moved to ADR 0011, the custom domain note is covered by ADR 0002 (lines 8 and 21), and the `qa-tester` checklist is in this PR. The #55 summary matches its fix list.

Shard times: run 51564745041 matches the PR #55 review file, and both PR #52 rows match the figures removed from STATUS where it gave them. I had no GitHub access, so these are unconfirmed: runs 51563175605 and 51573414332, the other PR #52 shard figures, and the claim that the two extra tests fall in shards 1 and 2 (`pnpm check:shards` would show it). The repo records only the first of those two tests, as 49, 50, 75 and 74.

I read files only and ran no tests, lint or format check. I didn't check the commit messages beyond their subject lines.

### Security: PASS

| #   | Severity | File:line                  | Issue                                                                                                                                                                                                            | Why it matters                                                                                                                                                                                               |
| --- | -------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low      | tests/e2e/serve-dist.mjs:1 | The file header (lines 1 to 2) still says the production checks "see the same headers Cloudflare sends". Not changed by this PR. Lines 38 to 40 of the same file say Cloudflare's 404 handling is not confirmed. | This is the same overclaim the PR corrects elsewhere. A reader could take the passing 404 journey as proof about the live site. Suggested wording: "see the headers set by the same rules Cloudflare reads". |

Requested checks:

- **Header rules:** unchanged. The only edit in `public/_headers` is the comment on line 1. The CSP, the other seven `/*` headers and the `/assets/*` cache rule are untouched. The CSP has no `unsafe-inline`, `unsafe-eval` or other origin.
- **Worker settings:** unchanged. The only edit in `wrangler.jsonc` is the comment on lines 6 to 7. `name`, `compatibility_date`, `assets.directory`, `workers_dev: true` and `preview_urls: false` are untouched.
- **404 comments:** accurate against the repo. `public/_headers:1` and `wrangler.jsonc:7` now claim only "the files it serves", which matches `docs/spec/deployment.md:23`. `tests/e2e/production.spec.ts:25` is right that the test server adds the headers to 404s: `tests/e2e/serve-dist.mjs` calls `applyHeaders` on both 404 paths (lines 53 and 63). The Cloudflare question is still open at `docs/STATUS.md:112`, as the comment says. The assertions are unchanged.
- **qa-tester limits:** kept. `.claude/agents/qa-tester.md:12` still sends journeys and screenshots to the container, which covers the new visual check. Line 34 still allows only localhost and never the live site. The tools list and the ban on changing game code are unchanged. The new text adds no command, host or permission.
- **Source changes:** `src/game/bosses.ts` and `src/scenes/GameScene.ts` change comments only. The diff has no dependency, workflow, hook or permission change, and no secrets.

Not checked: Cloudflare's real 404 behaviour and its docs. I read the diff and files only, and ran no tests.

Notes for architect: Nothing blocks the merge. Finding 1 is a one-line comment fix that would fit this PR. The Cloudflare 404 question stays open in `docs/STATUS.md`.

### Performance: CONCERNS

The diff changes only docs and comments. `public/_headers`, `wrangler.jsonc`, `src/game/bosses.ts`, `src/scenes/GameScene.ts` and `tests/e2e/production.spec.ts` have comment lines only. There is no effect on runtime, bundle, CI or build minutes. Keeping the weights for now is reasonable, but the ADR paragraph doesn't support it well enough.

| #   | Severity | File:line                                              | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Estimated impact                                                                                                                                                                                                                      |
| --- | -------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | docs/decisions/0011-parallel-ci-tests.md:1074-1076     | **The trigger is read in a way the rule doesn't state.** `docs/spec/deployment.md:76` says "when a shard passes 12 minutes on two runs in a row". It doesn't say the same shard, or whether set-up counts. The PR #52 runs had 12.9 (shard 4) and 12.3 (shard 1). Read as "any shard, whole job", the trigger is met, and with these weights the next step is to ask the user about a fifth shard. The ADR instead assumes the same shard, without saying so. The PR #54 triage used another reason: the limit counts test time, and the second run had 11.8 minutes of tests (`docs/reviews/2026-12-24-test-journey-gaps-fixes.md:115-116`). That figure was in the STATUS item this PR removes, and the ADR doesn't carry it over. | No runtime cost. The question about a fifth shard may be missed, or argued again on every slow run. Fix: state the rule once (same or any shard, tests only or whole job) in `docs/spec/deployment.md`, and give the 11.8 in the ADR. |
| 2   | medium   | docs/decisions/0011-parallel-ci-tests.md:1075          | **"Slow runners explain it better than the weights do" is stronger than the data.** I combined the new table with the two earlier 48:50:75:74 runs (lines 1053-1054). Shard 1 took 11.6 minutes or more in 5 of 7 runs. The medians for shards 1 to 4 are 11.8, 10.0, 8.6 and 8.8, and the means are 10.8, 9.7, 9.2 and 9.7. Runner speed clearly matters, since shard 1 also took 8.2 twice, but it may also hold too much. Seven runs can't separate the two.                                                                                                                                                                                                                                                                      | Shard 1's median is about 3 minutes above shards 3 and 4, and the slowest shard sets the wait for CI. Fix: say the cause is open and that shard 1 is the one to watch.                                                                |
| 3   | medium   | docs/decisions/0011-parallel-ci-tests.md:1063,1076     | **"No shard has passed 12 minutes twice in a row" can't be checked from this table.** Line 1063 says not every run is listed, so "in a row" is unknown. The closest case is shard 1: 12.3 in 51484415881, then 12.0 in the next listed run, 51563175605. The 12.0 is rounded, so the job may have been just over 12:00. The sentence is also false for the ADR as a whole, because shard 4 did it with the first weights (lines 988-991).                                                                                                                                                                                                                                                                                            | The conclusion depends on this claim. Fix: check the exact time of shard 1 in 51563175605 and the unlisted full runs, then limit the sentence to "with these weights".                                                                |
| 4   | low      | docs/decisions/0011-parallel-ci-tests.md:1074-1075     | "Anything from 8 to 12 minutes with the same tests" doesn't match the table. Its range is 6.7 to 12.9, and shard 3 alone runs from 6.7 to 11.4. "The same tests" is also loose, because the PR #55 runs add one test to shards 1 and 2, as line 1064 says.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Wording only. Suggested: "from about 7 to 13 minutes with nearly the same tests".                                                                                                                                                     |
| 5   | low      | docs/spec/deployment.md:74-76 (not changed by this PR) | The spec still gives 8.3 to 9.0 minutes from "the one run with the same cuts". Its range of 8.1 to 13.4 is for the first weights. The new table shows the slowest shard at 11.3 to 12.9 with today's weights.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | A reader of the spec expects shards about 3 minutes faster than the slowest one really is. Fix it in this PR, since its purpose is to match docs to measurements.                                                                     |

Not checked: I had no access to GitHub, so I did not compare the table with the CI logs. Three runs do agree with figures already in the repo: 51479222815 (shard 4) and 51484415881 (shards 1 and 4) with the removed STATUS item, and 51564745041 (shards 1 to 3) with `docs/reviews/2026-12-24-ci-slow-frames.md:17`.

Notes for architect: Fix 1 to 3 together by rewriting the closing paragraph of the ADR note. The user should settle what the trigger means, and if it is "any shard, whole job", the fifth shard question is due now. No new weights are needed in this PR, and all listed jobs are well under the 20 minute limit.

### Privacy: PASS

No findings.

- **Nothing collected, stored or sent changes.** The hunks in `src/game/bosses.ts`, `src/scenes/GameScene.ts`, `public/_headers`, `wrangler.jsonc` and `tests/e2e/production.spec.ts` change comment lines only. The CSP line is untouched, and no Cloudflare logging or analytics setting is added.
- **The new save sentence is right** (`.claude/skills/codebase-overview/SKILL.md:79`, "loads the save. Erasing it reads it once more, for the log entry"). `loadProgress()` is called only in `BootScene` (dev URL start) and `TitleScene`. `clearProgress()` (`src/save.ts:181`) reads the v2 key once, and logs only the map and level that passed `parse`. This matches the "Read when" column and the Progress version 2 section of `docs/spec/privacy.md`.
- **The `window.__log` addition is right.** `src/main.ts:59` sets it and `window.__game` behind `import.meta.env.DEV`.
- **No personal data in the diff.** It adds CI run ids, PR numbers, a commit hash, dates and shard times. There are no names, emails, local paths or credentials.
- **The `qa-tester` screenshots stay local.** The existing localhost-only rule sits directly below the new checklist.
- **Not checked:** I read the diff and source only. I ran no build or journeys, and did not check the ADR 0011 shard times or run ids against GitHub.

### Test quality: CONCERNS

No test, assertion, threshold or `coverage.exclude` entry is changed. The one medium finding is that the new visual check can be skipped without anyone noticing.

| #   | Severity | File:line                                              | Gap                                                                                                                                                                                                                                                                                                           | Test that should exist                                                                                                                                                                                           |
| --- | -------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | .claude/agents/qa-tester.md:21-32                      | The visual check only says to report what is wrong. A check that was skipped, missed a size, or took screenshots nobody opened reads the same as a clean one. The container script's exit code 0 (`.claude/rules/container-journeys.md:108`) shows that the script ran, not that anyone looked at the images. | A required result line for each screen and size: screenshot path, opened with Read, pass or fail for each of the four points. Anything not captured or not opened is reported as "not checked", never as a pass. |
| 2   | low      | .claude/agents/qa-tester.md:22                         | 568 by 320 is smaller than the smallest supported landscape phone in `docs/spec/controls.md:138-139` (844 by 390). The agent can't tell whether small text or tap targets at that size are a fault.                                                                                                           | Say in the checklist how to report problems at 568 by 320, for example as information below the supported size, or have the user change the supported size in the spec.                                          |
| 3   | low      | .claude/agents/qa-tester.md:22, 25-26                  | Two steps don't say how to do them. Touch mode needs a coarse primary pointer (`src/touch.ts`), so resizing the window is not enough. The puzzle is picked with `Math.random` (`src/scenes/PuzzleScene.ts:30`), so the longest question rarely appears by itself.                                             | Name the settings `hasTouch: true` and `isMobile: true` (as in `playwright.config.ts:46-47`). Point to a fixed `Math.random` for choosing the question (precedent: `tests/e2e/forest.spec.ts:395-406`).          |
| 4   | low      | docs/STATUS.md (removed from Performance and clean-up) | The open item "Run spec sync on `main` once, after the PR of this phase, to confirm a clean baseline" is deleted. The five mismatches found on PR #55 are ticked, but nothing records a clean run on `main` afterwards. This is a check and not a test item.                                                  | Keep the item until a clean run after the merge, or record that the run on PR #55 replaces it.                                                                                                                   |

Coverage and test results:

- These numbers are from the caller, at c77ea24. I have no tool to run tests, so I didn't rerun them.
- Coverage is 100% for statements, branches, functions and lines. 1386 unit tests passed in 31 files, 0 failed, 0 skipped.
- Hook tests: 347 passed, 0 failed, 1 skipped. The reason for the skip was not given and I didn't look into it.
- CI run 51584688488: 249 journeys, 240 passed, 9 skipped, 0 failed or flaky.
- `vitest.config.ts` is not in the diff, so `coverage.exclude` did not grow and every threshold is still 100.

Checked, no gap:

- `tests/e2e/production.spec.ts`: only the comment changed, and it is true. `tests/e2e/serve-dist.mjs` applies the header rules on its 200 path and both 404 paths, and `/*` in `public/_headers` matches every path. Both tests that follow the comment call `expectSecurityHeaders`. `docs/STATUS.md:112-117` still holds the open Cloudflare question.
- The changes in `src/`, `public/_headers` and `wrangler.jsonc` are comments only, so no new unit test or journey is needed.
- The Tests section of `docs/STATUS.md` is untouched. The test for the drop and reward rolls (tests #9 and #3) is still in the reworded refactor item. The removed checklist, shard times and cast items are done in this PR.
- The qa-tester has the tools for the check (Bash for the container, Read for images), and the container rules cover screenshots.

Notes for architect: Fix finding 1 first: a few lines in the checklist are enough. Findings 2 and 3 fit in the same edit. Two points outside test quality:

- `docs/decisions/0011-parallel-ci-tests.md:1060-1061` says two in a row past 12 minutes is the point to ask the user about a fifth shard. Both listed PR #52 runs passed 12 minutes, in different shards. The new text reads the rule as the same shard twice, so the user should confirm that reading.
- The new cast comment in `src/scenes/GameScene.ts:792-793` does not name the `pickups` cast at line 830, and it sits below the `Enemy` casts at lines 784 and 787.
