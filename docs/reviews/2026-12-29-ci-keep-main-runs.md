# Review of PR #91, `ci/keep-main-runs`

Reviewed on 2026-12-29 at af152ca, against `main` at 9135d69. Overall verdict: **PASS**.

| Lens         | Verdict | Critical | High | Medium | Low |
| ------------ | ------- | -------- | ---- | ------ | --- |
| Code         | PASS    | 0        | 0    | 0      | 1   |
| Security     | PASS    | 0        | 0    | 0      | 0   |
| Performance  | PASS    | 0        | 0    | 0      | 0   |
| Test quality | PASS    | 0        | 0    | 0      | 1   |

Skipped: privacy (nothing here touches player data) and `pen-tester` (the user said so).

Test data: 1615 unit tests passed with 100% coverage. `pnpm check:shards`: 306 tests, each in exactly one shard.

The reports are unchanged apart from paths, which are relative to the repo here, and heading levels.

## Checked by the coordinator

- Run 52411175582 is the PR run of #89 at 45bbbb6, with all five shards green. That commit and the merge commit b36fd96
  have the same git tree. #89 was merged at 23:59:32 UTC and #90 at 00:08:16 UTC, about nine minutes later.
- GitHub's page on workflow concurrency confirms that a group keeps one pending run by default and cancels the older
  pending one. Its own example uses `github.run_id` in a top-level group.
- The same page has a newer setting, `queue: max`, which lets up to 100 runs wait and can't be combined with
  `cancel-in-progress: true`. Option 2 in the sixth amendment says only that GitHub keeps one waiting run. That is the
  default, not the only choice. The chosen option still has the advantage that runs don't wait for each other.

## Code

### Verdict: PASS

### Findings

| #   | Severity | File:line                                     | Issue                                                                                                                                                                                               | Suggested direction                                                                                         |
| --- | -------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/decisions/0011-parallel-ci-tests.md:1313 | The ADR says the next pair of quick merges on `main` is the real check of the setting. The open items in `docs/STATUS.md` (CI and build, lines 33 to 45) don't mention it, so it is easy to forget. | Add one open item: after the next two quick merges, check that both `CI` runs on `main` finished. Optional. |

**Checked, no problem found**

- **Expression (ci.yml:27):** `==` binds tighter than `&&`, and `&&` tighter than `\|\|`, so it reads as intended. `github.run_id` is never empty or zero, so the `&& ... \|\|` form can't fall through to `github.ref` on `main`.
- **Pull requests:** their ref is `refs/pull/N/merge`, so they keep one group each and a newer push still cancels the older run. This also holds for a fork PR opened from the fork's own `main`.
- **`cancel-in-progress: true`:** it has nothing to cancel on `main`, because each run is alone in its group.
- **Docs skip:** `scripts/ci-changes.sh:96-111` diffs only the push range on `main` and skips on docs alone, as the comment, the test comment and the ADR say.
- **Other workflows:** `slow-frames.yml` still groups by `github.ref`, so deployment.md is right that a manual and a nightly run on `main` cancel each other. `PR title` runs only on pull requests.
- **Test:** the asserted text in `scripts/ci-changes.test.mjs:521-528` matches ci.yml exactly.
- **Stale statements:** I searched the Markdown files, `.claude/`, `.github/` and `scripts/`. No current doc, skill or comment still says a newer push on `main` cancels a `CI` run. Older ADR 0011 sections and dated files in `docs/reviews/` mention cancels by a newer push, but as history or about PR branches.
- **Writing rules:** I saw no dashes, semicolon-joined sentences or avoid-list words in the added prose.

**Not verified**

- The run ids, the nine minute gap, the results of runs 52412986500, 52414281289 and 52411175582, and the claim that #89's last commit has the same files as its merge commit. I had no `gh` or git access.
- GitHub's behaviour behind option 2 (one waiting run per group). I didn't look it up.
- I ran no tests, Prettier or actionlint. I read the diff file but couldn't confirm that it matches af152ca, or read the commit message body and PR description.

### Notes for architect

Nothing blocks the merge. Finding 1 is optional.

## Security

### Verdict: PASS

### Findings

| #   | Severity | File:line | Issue       | Suggested fix |
| --- | -------- | --------- | ----------- | ------------- |
| -   | -        | -         | No findings | -             |

What I checked, by reading only (no workflow was run, and GitHub's live settings were not checked):

- **PR or fork reaching main's group:** with `ci.yml` as written, no. It triggers only on `pull_request` and on `push` to `main` (`ci.yml:14-18`). A PR run, fork or not, has `github.ref` `refs/pull/N/merge`, so it gets `ci-refs/pull/N/merge`. Main gets `ci-<run_id>`, a bare number, so the two forms can't collide. No workflow uses `pull_request_target` or `workflow_run`.
- **A PR that edits `ci.yml` itself:** a `pull_request` run uses the PR's own workflow, so its author could write any group name, including `ci-<run id of main>`. This existed before: the old name `ci-refs/heads/main` was fixed and easier to target. The change doesn't worsen it.
- **Required checks and gate:** the `check`, `e2e` and `pr-title` jobs, `needs`, conditions and `scripts/e2e-gate.sh` are unchanged. PRs still cancel their older run.
- **Docs-only skip:** `scripts/ci-changes.sh` is unchanged. Its search for an earlier green run filters on `event=pull_request` (line 57), so extra runs on main can't count as proof. A push to main still compares only its own range. The earlier push's journeys are now no longer cancelled by a later one.
- **`pr-title.yml` lookup:** it filters on `event=pull_request` and `head_sha` (line 63), so runs on main never appear in it. Its own group is separate.
- **Expression injection:** the new expression is in `concurrency.group`, not in a shell. It uses only `github.ref` and `github.run_id`. `run_id` is never empty or zero, so the `&& ||` form doesn't fall through on main.
- **Permissions and supply chain:** no change to permissions, actions, dependencies or secrets.
- **Resource use:** only merges to main can start side by side runs, so outsiders can't multiply them this way. A code run is 8 jobs, each with a timeout (`e2e-shard` 20 minutes, `check` 15, `changes` and `e2e` 5). Quick merges can queue PR jobs for a while, which ADR 0011 already accepts.

### Notes for architect

Nothing to fix. As the ADR says, only the next pair of quick merges on `main` will confirm the behaviour on GitHub. The new test checks the text of the setting, not how GitHub acts on it.

## Performance

### Verdict: PASS

### Findings

No findings.

| #   | Severity | File:line | Issue | Suggested fix |
| --- | -------- | --------- | ----- | ------------- |
| -   | -        | -         | None  | -             |

**What I checked**

- **CI time per run:** unchanged. The jobs, shards, weights and time limits are the same, and pull requests still cancel their older run.
- **Added cost:** a code run on `main` that a quick merge used to cancel now finishes. That is at most one full run, about 42 runner minutes by the comment at `.github/workflows/ci.yml:94`. A docs merge behind it adds only the short jobs, as before.
- **Queueing:** by the `needs` chain a full run has at most 6 jobs at once (`check` and 5 shards), not 8, because `changes` ends before the shards start and `e2e` starts after them. From memory, GitHub Free allows 20 standard jobs at once. I didn't look that up or confirm the account's plan. On that figure three full runs fit side by side (18 jobs), and a fourth would queue some shards. That delays a PR's checks but fails nothing, because a job's `timeout-minutes` doesn't count time in the queue (also from memory).
- **ADR wording:** fair. `docs/decisions/0011-parallel-ci-tests.md:1311` says two quick code merges run the journeys twice, that runners are free, and that some jobs may wait. Line 1313 says the GitHub behaviour is still unproven.
- **Cloudflare Workers Builds:** no effect. They build once per merge to `main`, separately from Actions.
- **Game:** no game code, dependency or bundle budget change.

This was a read of the files. I didn't run the tests or look at any runs on GitHub.

### Notes for architect

Nothing to fix. Optional: ADR line 1311 could say that a full run uses at most 6 runners at once, so a reader can judge when queueing starts.

## Test quality

### Verdict: PASS

The new test catches the regression it was written for. It has one low-severity gap, which need not block the merge.

### Findings

| #   | Severity | File:line                       | Gap                                                                                                                                                                                                                                                                                                                                                                                      | Test that should exist                                                                                          |
| --- | -------- | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| 1   | low      | scripts/ci-changes.test.mjs:521 | The name says "never one on main", but the test only checks that the top-level block is present. If someone later adds a job-level `concurrency` with `group: e2e-${{ github.ref }}` and `cancel-in-progress: true` to `e2e-shard`, a newer run on `main` can cancel those jobs again and this test still passes. No such block exists today: `concurrency:` appears once, at ci.yml:26. | In the same test, also assert it is the only block: `expect(text.match(/^\s*concurrency:/gm)).toHaveLength(1)`. |

**Can it pass for the wrong reason?** Only as in finding 1.

- A job-level block can't satisfy the match. The string needs `group:` indented by exactly two spaces straight after `concurrency:\n`, and a job-level block indents it further.
- Commented-out lines don't match either, because each line would start with `#`.
- The only copy of the exact text in ci.yml is the real setting at lines 26 to 28.

**Does it catch real regressions?** By reading, it fails if the group goes back to `github.ref`, if `run_id` or the `main` condition is dropped, if the operands are swapped, or if `cancel-in-progress` changes or is removed.

**Is it too brittle?** No. An equivalent rewrite, reordered keys or a trailing comment would fail it, but the setting is three lines and the other tests in the block also match text. A YAML parser isn't a direct dependency in package.json, and adding one for this isn't worth it.

**.claude/rules/testing.md:** no breach that matters. The test uses no clock, network or fixed waits. No journey is needed, because no scene or control changed.

**Coverage:** the local report in `coverage/index.html` shows 100% on all four measures (1409/1409, 818/818, 360/360, 1224/1224). I didn't check when that report was made. `vitest.config.ts` isn't in the diff, so `coverage.exclude` didn't grow and no threshold was lowered. Coverage doesn't measure ci.yml, so 100% says nothing about this change.

**Not verified:**

- I can't run commands, so the 1615 passes, the failure with the old group, `pnpm check:shards` and CI run 52415373967 (with actionlint) are the author's claims. The claimed failure fits the code, since the old line doesn't contain the expected string.
- The test checks text, not how GitHub evaluates the expression. The ADR says this openly and names the next pair of quick merges as the check.

### Notes for architect

Finding 1 is a one-line optional addition. Before merging, wait for CI run 52415373967 to go green, because actionlint is the only automated check of the expression's syntax.
