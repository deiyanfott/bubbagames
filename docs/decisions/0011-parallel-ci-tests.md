# 0011 Run the browser journeys in parallel shards in CI

Status: accepted (2026-12-17). The user decided the direction: "it's better to run the browser
tests (and other tests that qualify) as parallel." This ADR settles how. The user accepted three
shards and their extra CI minutes on 2026-12-17. Amended the same day to shard by test
(`fullyParallel: true`) after the file-based split came out at 40, 29 and 21 tests. Amended
2026-12-19 by the user's decision to skip the journeys when a change touches no code, and
2026-12-21 by the user's request to skip them when only the PR description changes. Four shards
since PR #36 (note of 2026-12-21, ADR 0012 Sugarplum Peaks plan step 0). Amended again on
2026-12-21 (second amendment, accepted) by the user's request that a docs-only push to a PR
doesn't rerun the journeys. A third amendment (2026-12-23) balances the shards by time and
closes the gap in the gate for a normal cancel. A fourth (2026-12-24) adds a nightly run on slow
frames. A fifth (2026-12-26) adds a fifth shard. A sixth (2026-12-29) lets every run on `main` finish. See
the amendments and notes at the end.

## Context

The `e2e` job in `.github/workflows/ci.yml` runs 90 Playwright journeys in four projects
(`gameplay` and `production` at 960 by 540 on the desktop, `phone-portrait` and `phone-landscape`
in touch mode) on one worker with one retry. It took 13.9 to 28.9 minutes depending on the runner,
against a 35 minute limit (raised from 20 in PR #18). Each new journey, and each retry, eats the
margin, and the Coral Reef, Mossvine Wilds and Sugarplum Peaks maps will add more.

The journeys are timing sensitive (game timers and frame waits). Slow runners already caused
failures, fixed in D11 of the PR #18 review by sharing `SCENE_WAIT_MS` (30 s) and `GAME_WAIT_MS`
(20 s). The repo is private on GitHub Free, so standard runners have few cores (2 on the private
repo runners, from GitHub's runner docs, not re-checked today) and CI minutes are billed per job.

The `check` job (15 minute limit) runs format check, lint, typecheck, unit tests with coverage,
hook tests, the build, the bundle size check (ADR 0013, W2), `pnpm audit` and the dash check in
sequence on one runner. It is a few minutes long, far shorter than the journeys.

Playwright starts every `webServer` in the config whatever projects run: the Vite dev server on
`DEV_PORT` and the production build served by `tests/e2e/serve-dist.mjs` on `PROD_PORT`.

## Options

| Option                                                                                | For                                                                                                                         | Against                                                                                                                          |
| ------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| 1. Shard across runners (`--shard` with a matrix) (chosen)                            | Each shard gets a whole runner and one worker, so timing is the same as today. Wall time drops roughly by the shard count   | Every shard pays its own set-up (install, browser, build), so billed minutes go up. Reports come in pieces and need merging      |
| 2. Two or more workers on one runner                                                  | No workflow change, one report, no extra minutes                                                                            | Two browsers plus Vite on 2 cores slow each other down, which brings back the timing failures D11 fixed. Gains little on 2 cores |
| 3. Raise the job limit again                                                          | One line                                                                                                                    | Not parallel, nothing gets faster. Only moves the cliff                                                                          |
| 4. `fullyParallel: true` so shards split by test, not by file (chosen, with option 1) | Shards balance by test count (30 each instead of 40, 29 and 21). With `workers: 1` each shard still runs one test at a time | Tests from one file can run on different shards. Safe only while every test is independent (checked below)                       |

## Decision

### Journeys: three shards, one worker each

The `e2e` job becomes a matrix job, `e2e-shard`, with `shardIndex: [1, 2, 3]` and
`shardTotal: [3]`, running `pnpm test:e2e --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}`.
`fail-fast: false`, so one failing shard doesn't cancel the others and the report is complete.

`playwright.config.ts` keeps `workers: 1` and `retries: process.env.CI ? 1 : 0`, and sets
`fullyParallel: true`. Each shard runs on its own runner with one worker, one test at a time, so
the D11 timing margins stay valid.

`fullyParallel: true` is there for sharding, not for more workers. With it off, Playwright shards
by file within a project, and `playwright test --list --shard=N/3` gave 40, 29 and 21 tests on
the branch, so the slowest shard would have taken about twice as long as the fastest. With it on,
Playwright shards by test and each shard gets 30. Test count is not time (the boss and touch
journeys are longer than the header checks), but it is far closer than whole files. With one
worker the only other effect is that a file's tests can land on different shards. Local runs
without `--shard` are unchanged.

Measured on the green PR #19 run, the shards took 5.8, 7.2 and 9.5 minutes of tests, so the
slowest took 1.64 times the fastest. Playwright gives each shard a run of consecutive tests from
the list, so the long journeys, which sit together in the same files and projects, bunch onto the
same shard. A ratio between shards is therefore a poor limit. The limit is absolute (see Shard
count below).

That is safe because every spec file was checked for state shared between tests (2026-12-17):

- No `beforeAll`, `afterAll`, `test.describe.serial` or `test.describe.configure` anywhere.
- Every `beforeEach` (`levels`, `menus`, `diag`, `touch`, `touch-menus`) only clears
  localStorage, and Playwright gives each test a new browser context anyway.
- No module-level mutable state. Module constants (`SAVE` in `touch-menus.spec.ts`, `PAD`,
  `SCENE_WAIT_MS`, `GAME_WAIT_MS`) are read-only. `Fingers` is created per test.
- Every test opens its own URL and sets up its own save with `seedSave` where it needs one. None
  reads what an earlier test left behind.
- The `test.use` in `menus.spec.ts` ("a touchscreen laptop") sets context options for its one
  test and goes with it to whichever shard runs it.
- `production.spec.ts`'s bundle check reads `dist/assets`. Every shard starts both `webServer`
  entries whatever tests it holds, so every shard runs `pnpm build` before any test.

No file needs to stay whole. A future file that must run in order should first be rewritten so each
test sets up its own state. If that isn't possible, mark only that group with
`test.describe.configure({ mode: 'serial' })` and check with `--list --shard=N/5`, and
`PWTEST_SHARD_WEIGHTS` set as in `ci.yml`, that the group lands on one shard. Don't turn
`fullyParallel` off for the whole suite again.

### Shard count

Three, not two or four. About 30 tests a shard measured 5.8 to 9.5 minutes of journeys on the
PR #19 run. The old single-runner run took 13.9 to 28.9 minutes, so a slow runner is about twice
as slow. Scaling the 28.9 minute run by the slowest shard's share of the tests (9.5 of 22.5
minutes) gives about 12 minutes of journeys for the slowest shard on a slow runner. Four shards
would save only about 2 to 3 more minutes of wall time while adding a fourth set-up to the bill.

Revisit the count when the slowest shard goes over about 12 minutes of tests or the whole run
over 15 minutes, and check both in the PR that adds a new map's journeys. Don't use the ratio
between shards as the trigger.

Note (2026-12-26): CI now runs five shards (PR #65). See the fifth amendment at the end. It ran four from
2026-12-21 (PR #36, "Note 2026-12-21: four shards").

### The production build: each shard builds its own

Each shard keeps the `webServer` entries as they are, so each runs `pnpm build` (well under a
minute). Building once in a job and sharing `dist` as an artifact would save about a minute per
shard but adds a job that every shard waits for, an upload and a download, and a second way to
start the production server. Not worth it. Revisit if the build grows past about 2 minutes.

### Reports: blob reports merged by a gate job named `e2e`

- On CI the reporter becomes `[['list'], ['blob']]`. Local runs stay `'list'`.
- Each shard uploads `blob-report` as an artifact named `blob-report-<shardIndex>` (names must be
  unique per shard) with `if: ${{ !cancelled() }}` and `retention-days: 1`. The blob holds the
  traces kept by `trace: 'retain-on-failure'`.
- A new job named `e2e` (`needs: e2e-shard`, `if: ${{ !cancelled() }}`, `timeout-minutes: 5`) is
  the gate:
  - When `needs.e2e-shard.result` is not `success`: check out, install, download every
    `blob-report-*` artifact into one folder (`merge-multiple: true`), run
    `pnpm exec playwright merge-reports --reporter html <folder>` and upload `playwright-report`
    with `retention-days: 7`, the same artifact name and retention as today.
  - Last step, always: fail unless `needs.e2e-shard.result` is `success`.
- On a green run the gate does nothing but the final check, so it costs a minute at most.

Note (2026-12-23): the third amendment changes the gate. It always runs, a script decides the
result, and the reports are merged only after a failed shard.

The gate keeps the check name `e2e`, so anything that refers to it (the "Protect main" ruleset,
the PR checks list people are used to) doesn't change. Matrix jobs report as `e2e-shard (1, 3)`
and so on, which are awkward to require.

Merging needs `actions/download-artifact`, which ci.yml doesn't use yet. It is GitHub's own
action, the counterpart of the `actions/upload-artifact` already in use, not a third-party one.
Pin it to the commit of its current release like the others, and Dependabot keeps it current.
No other new action is needed.

### Unit tests and the rest of `check`: unchanged

`check` stays one job. The workflow's wall time is the slowest parallel job, which after sharding
is still a journey shard (10.2 minutes measured for the slowest shard job, about 13 estimated on a
slow runner) and not `check` (a few minutes). Splitting
`check` into lint, typecheck, unit and build jobs would not shorten a single run, and each job
adds about a minute of set-up to the bill.

Vitest already runs test files in parallel worker threads on one runner. Sharding Vitest across
jobs would split coverage, and the thresholds in `vitest.config.ts` would then be checked against
partial numbers unless the shards were merged again. The thresholds stay exactly as they are and
are checked in one run of `pnpm test:coverage`.

### Time limits

| Job         | Limit      | Why                                                                                                      |
| ----------- | ---------- | -------------------------------------------------------------------------------------------------------- |
| `check`     | 15 minutes | Unchanged                                                                                                |
| `e2e-shard` | 20 minutes | Slowest shard measured at 10.2 minutes with set-up. About 13 estimated on a slow runner (12 of journeys) |
| `e2e`       | 5 minutes  | Install and a merge, or a single shell check                                                             |
| `pr-title`  | 2 minutes  | Unchanged                                                                                                |

### Local runs

`pnpm test:e2e` is unchanged: one worker, all projects, `list` reporter. A builder can run one
shard locally with `pnpm test:e2e --shard=2/5` to reproduce a CI shard. It holds the same tests as
CI shard 2 as long as the test list is the same and, since the third amendment,
`PWTEST_SHARD_WEIGHTS` has the value in `ci.yml`.

### Branch protection

Set on 2026-12-23 at the user's request, as the ruleset "Protect main" on the default branch. The
repo was private when this ADR was written, and GitHub Free has no rulesets for private repos. It
went public on 2026-12-21.

- Every change needs a pull request, merged by squash. No approval is required, because the only
  maintainer can't approve their own PR.
- `check`, `e2e` and `pr-title` must pass, and only GitHub Actions can report them. `e2e` is the
  gate job, so the name doesn't change with the shard count.
- A PR doesn't have to be up to date with `main`, which would rerun the journeys after every merge.
- Force pushes to `main` and deleting it are blocked.
- Nobody can bypass the rules, the owner included.

Green checks on a PR from a fork prove less. The fork's own copy of the workflows runs, so it can
make all three pass. Before merging a fork PR, read any change to the files that decide what runs:
`.github/`, `scripts/` (above all `ci-changes.sh`, `e2e-gate.sh` and their tests),
`playwright.config.ts`, `vitest.config.ts` and the scripts in `package.json`.

No other workflow may have a job with one of these names, or it could answer for the required check.
The weekly TypeScript watch had a job named `check` until the third amendment renamed it to `watch`.

Renaming one of the three jobs needs the ruleset changed too, or every PR waits for a check that
never runs.

## Consequences

- The workflow's wall time drops from 14 to 29 minutes to 10.5 measured on the PR #19 run, and
  about 13 estimated on a slow runner. Adding journeys grows each shard by about a third of the
  time they add, more on the shard that gets the long ones.
- Billed minutes per run go up by about two set-ups (each shard job ran under a minute longer
  than its tests) plus up to a minute for the gate. On a private repo with GitHub Free that comes
  out of the monthly allowance.
- Editing a PR description starts a new run (the `edited` trigger, there before this ADR), and
  that now means three shards instead of one job. Fixed by the 2026-12-21 amendment.
- `e2e` is a required check since 2026-12-23. A gate that is skipped because the whole run was
  cancelled counts as passing in GitHub. The third amendment closes that gap for a normal
  cancel. A forced cancel while the shards run blocks the merge too (tested on PR #57, see the
  third amendment).
- A failure report is one merged HTML report, as now, plus a blob artifact per shard for a day.
- Every journey must stand alone, because tests from one file can run on different runners. None
  depends on another today (checked above). A new journey that needs an earlier one's state fails
  on some shard, and review should catch it first.
- Adding or removing journeys moves tests between shards. Check the shard times in the PR that
  adds a batch of them.

## Build brief

One PR from `main`, branch `ci/parallel-tests`, title `ci: run e2e journeys in three parallel
shards` (no scope: none of the scopes in `.claude/rules/git.md` covers CI).

| Task | Owner      | Files                                                    | Check                                              |
| ---- | ---------- | -------------------------------------------------------- | -------------------------------------------------- |
| 1    | `game-dev` | `.github/workflows/ci.yml`                               | The acceptance check below                         |
| 2    | `game-dev` | `playwright.config.ts` (CI reporter and `fullyParallel`) | `pnpm test:e2e` still green, `--list` shard counts |

Task 1, `ci.yml`:

- Rename the journeys job to `e2e-shard` with the matrix, `fail-fast: false`, `timeout-minutes:
20`, the `--shard` argument and the blob upload described above. Keep checkout, pnpm, Node,
  install and `playwright install --with-deps chromium` as they are. (The install step has since
  dropped `--with-deps`, see "Note 2026-12-23: browser install" below.)
- Add the `e2e` gate job described above. Pin `actions/download-artifact` to its current release
  commit with the version in a comment. Use the already pinned `actions/upload-artifact`.
- Comment the matrix (why three, why one worker per runner, link this ADR) and the gate (why it
  exists). Keep `permissions: contents: read` and the concurrency group.
- Don't change `check` or `pr-title`.

Task 2, `playwright.config.ts`: the CI reporter becomes `[['list'], ['blob']]` and
`fullyParallel` becomes `true`. `workers: 1` stays. Put a comment on `fullyParallel` saying it is
there so shards split by test, that `workers: 1` keeps one test at a time, and that every journey
must stand alone (link this ADR). Nothing else changes. Check that
`pnpm exec playwright test --list --shard=N/3` gives 30 tests for each of N = 1, 2 and 3, and put
the counts in the PR description.

Acceptance check, written into the PR description:

1. All jobs green on the PR: `check`, `e2e-shard (1, 3)`, `e2e-shard (2, 3)`, `e2e-shard (3, 3)`,
   `e2e`, `pr-title`.
2. Wall time of the whole workflow run at most 15 minutes, and the slowest shard at most about
   12 minutes of tests. Record each shard's test count and duration.
3. A deliberately failing journey is reported: push a temporary commit that makes one journey
   fail (for example an `expect` that can't pass in `menus.spec.ts`). Its shard fails, the other
   two finish, the `e2e` gate fails, and the run has the `blob-report-1` to `blob-report-3`
   artifacts and a merged `playwright-report` that shows the failure with its trace. Then remove
   the commit (a new commit, not a force-push of shared history) and show the run green again.
4. On the green run the three `blob-report-*` artifacts are present and no `playwright-report`
   artifact is made.
5. `pnpm test:e2e` locally still runs every project on one worker with the `list` reporter.

## Result (PR #19, 2026-12-17)

Green run: 10.5 minutes wall time. Each shard ran 30 tests, taking 5.8, 7.2 and 9.5 minutes of
tests (6.6 to 10.2 minutes a shard job with set-up). Failure check passed: one shard failed, the
other two finished, the gate failed and the merged `playwright-report` was uploaded. The temporary
failing journey was removed. Review triage: `docs/reviews/2026-12-17-parallel-ci-tests.md`.

## Amendment 2026-12-19: skip the journeys when no code changed

Decided by the user on 2026-12-19: the journeys must not run on CI when a change touches only
docs, Markdown or Claude config.

### Context

Each run of the three shards costs about 35 billed runner minutes. A docs-only change gets nothing
from them, since no journey reads a doc. PR #20 (docs only) still had to wait on three shards of
10 to 13 minutes each before it could merge.

### Options

| Option                                                             | For                                                                     | Against                                                                                                                                   |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| 1. `paths-ignore` on the workflow trigger                          | One block of YAML                                                       | Skips the whole workflow, so `check` and `pr-title` don't run either and the docs lose the dash check. A skipped workflow reports nothing |
| 2. A third-party path filter action (such as `dorny/paths-filter`) | Well known, little shell to write                                       | A third-party action in CI, which this repo avoids. Another pin for Dependabot to track                                                   |
| 3. A `changes` job that lists the changed files with git (chosen)  | Only GitHub's own `actions/checkout` and plain git. Fails safe in shell | A short script to maintain. Needs full history for the merge base                                                                         |

### Decision

A new `changes` job checks out with full history (`fetch-depth: 0`) and lists the changed files:

- Pull request: the files changed between the merge base of the PR's base and head, and the head.
- Push to `main`: the files changed between the push's before and after SHAs.

It sets the output `code=false` only when every changed file is under `docs/`, under `.claude/`,
a `*.md` file anywhere, or `LICENSE`. Any other file gives `code=true`, including `.github/`,
`src/`, `tests/`, `public/`, config files and `pnpm-lock.yaml`. It also gives `code=true` whenever
the list can't be worked out (a zero or missing before SHA, the first push of a branch, any git
error), so a doubt always runs the journeys.

Note (2026-12-20, PR #33): `docker/` and `.dockerignore` joined the skip list. The pen-test
container is not part of the game build or any journey, and `check` runs `pnpm check:docker` on
every change.

`e2e-shard` gets `needs: changes` and runs only `if: needs.changes.outputs.code == 'true'`.

The `e2e` gate still always runs, so the check name stays stable. It passes when the shards
succeeded, or when they were skipped because `code == 'false'`. If `changes` itself failed, the
shards are skipped without `code=false`, and the gate fails. A skip is never mistaken for a pass.

`check` and `pr-title` still run on every change. Together they take about a minute, and `check`
covers what a docs or Claude config change can break: the hook tests for `.claude/hooks`, Prettier
on Markdown and the em and en dash check.

### Consequences

- A docs-only PR is ready in about a minute and saves about 35 runner minutes a push.
- A change to `.claude/hooks` skips the journeys. The hook tests in `check` cover those scripts,
  and the game never loads them.
- A change to `.github/workflows` always runs the journeys, so a broken workflow shows on its PR.
- The earlier consequence about a cancelled run still holds: a gate skipped by a cancelled run
  counts as passing in GitHub. The new skip path is inside the gate, so it adds no gap. (The third
  amendment closed this one for a normal cancel.)
- A new folder that holds no code (for example design notes outside `docs/`) runs the journeys
  until it is added to the list. Add it here and in `ci.yml` together.

## Amendment 2026-12-21: PR edits run only the title check

Asked for by the user on 2026-12-21: "add a rule to skip e2e for description changes only."

### Context

`ci.yml` listens to `pull_request` `edited` so `pr-title` re-checks a retitled PR. Every edit,
including removing a footer from the description before merging, reruns `check`, `changes`, the
three shards and the gate, about 35 runner minutes. When this was raised the repo was private on
GitHub Free, whose included Actions usage is $12 USD a month, and the user had hit that cap.

The repo went public on 2026-12-21, so standard GitHub-hosted runners are now free and the cap no
longer applies. The change is still worth making: every description edit would otherwise wait on
and report a full CI run, which costs time, fills the checks list and can cancel a real run.

GitHub can't filter `edited` by field at the trigger. Any `edited` event that reaches a workflow
starts a run, and the filtering has to happen in job-level `if` conditions. Four things must still
hold:

1. A description edit must never leave the PR green for a commit whose journeys didn't run, either
   by cancelling a code run or by replacing its results.
2. Retargeting a PR (also an `edited` event, with `github.event.changes.base` set) changes the diff,
   so CI must run in full for the new base.
3. A title edit needs only `pr-title`.
4. Pushes to `main` and the docs-only skip keep working.

### Options

| Option                                                                                                                                          | For                                                                                                               | Against                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1. One file: gate every job but `pr-title` on `action != 'edited' \|\| changes.base`, edits in their own concurrency group                      | One file. A base change reruns CI by itself                                                                       | An edit still makes a CI run on the same commit, with `check`, `changes`, `e2e-shard` and `e2e` reported as skipped. GitHub shows the latest run of a workflow for a commit, and a skipped job counts as passing for a required check. So the edit run can hide a code run that is still going or has failed. A separate concurrency group stops the cancel but not this |
| 2. `pr-title` in its own workflow that listens to `edited`, `edited` dropped from CI, a base change re-added to CI with job-level `if`          | Description and title edits never touch CI                                                                        | Re-adding `edited` to CI brings back option 1's skipped-run problem for every description edit                                                                                                                                                                                                                                                                           |
| 3. `pr-title` in its own workflow, `edited` dropped from CI, and a base-change guard there that fails after a retarget until CI reruns (chosen) | Edits never start a CI run, so nothing in CI can be cancelled or hidden. No new actions, one read-only permission | A retarget needs one manual step (close and reopen the PR, or push) to rerun CI                                                                                                                                                                                                                                                                                          |
| 4. The title workflow starts CI itself after a retarget (`workflow_dispatch`)                                                                   | No manual step                                                                                                    | Needs `actions: write`. A dispatched run has no pull request context, so `changes` can't find the PR's base and the checks don't attach to the PR as they do today                                                                                                                                                                                                       |

### Decision

Option 3. It is the only one where a description edit can't affect any CI result, because no
CI run starts. Retargets are rare (PR #20 is the only one planned), and the guard turns the manual
step into a red check with the instruction in it, so it can't be forgotten.

The user accepted the manual step on 2026-12-21: after a PR's base branch changes, the guard fails
and the person closes and reopens the PR (or pushes) so CI reruns against the new base. The user
also chose one job with two steps over two jobs, for one fewer entry in the checks list.

- A new workflow, `.github/workflows/pr-title.yml` (`name: PR title`), listens to `pull_request`
  types `[opened, edited, synchronize, reopened]`. It holds one job, `pr-title`, so the check
  name a future ruleset requires stays `pr-title`. The job has two steps:
  - The title check, moved from `ci.yml` with the same script and comments. The Dependabot
    condition moves from the job to this step, so the step is skipped for Dependabot PRs.
  - The base-change guard. It runs on every event, also for Dependabot PRs and after a failed
    title step. On `opened`, `synchronize` and `reopened` it passes, because the event starts CI
    itself. On `edited` it looks up the newest `CI` run for the PR's head commit and fails unless
    that run was for the current base branch. So it stays red after a retarget, through any
    number of later edits, until CI has run for the new base.
- `ci.yml` drops `edited`: `types: [opened, synchronize, reopened]`. Its concurrency group,
  the push trigger, `changes` and the gate stay as they are. Reopening a retargeted PR starts a
  `reopened` run, and `changes` reads `pull_request.base.sha`, which is then the new base.
- `ci.yml` gains `run-name: "CI, base <base ref>"`, which the guard reads. See "Stateful guard"
  below for why the base comes from there.
- The new workflow has its own concurrency group, `pr-title-${{ github.ref }}`, with
  `cancel-in-progress: true`. A newer edit cancels an older title check, which is fine because
  the newer run checks the current title. It never shares a group with CI.
- `permissions: contents: read` and `actions: read`, no checkout and no third-party actions. The
  guard calls the API with `gh`, which the runner image has. The title still reaches the shell
  only through an environment variable.

### Stateful guard (review, 2026-12-21)

The first build checked only whether the current event changed the base. The review
(docs/reviews/2026-12-21-ci-skip-ci-on-description-edits.md) found that any later edit then ran a
passing guard that replaced the red one, with CI never rerun. The two fixes were a guard that
reads CI's state, or keeping the stateless guard and saying in the docs that an edit clears it.
The stateful guard was chosen, because the user accepted the manual step on the promise that
`pr-title` stays red until CI reruns. Details:

- The guard compares the base **branch name**, not the base SHA. The SHA moves whenever `main`
  gets a commit, and CI doesn't rerun for that, so a SHA match would fail every edit after any
  merge.
- CI's run records its base in `run-name`, evaluated once when the run starts. The run's
  `pull_requests[]` field from the API is not used, because it is empty for runs from fork PRs.
- `actions: read` is allowed for the read-only token that fork PRs get on `pull_request`.
- Only `edited` does the lookup. The other events start CI at the same moment, and a lookup then
  could run before CI's run exists.
- A newer edit can still cancel an older `pr-title` run. That is harmless, because the newer run
  does the same lookup. A CI run still in progress for the new base passes the guard, and CI's
  own checks report its result. An API error fails the guard.
- Two open PRs with the same head commit share CI runs in the lookup. That is rare, and the worst
  case is a red guard that a push clears.

### Consequences

- A description or title edit runs one short job (`pr-title`) instead of about 35 runner minutes
  of CI. Runners are free now that the repo is public, so the gain is time and a quieter checks
  list, not money.
- Pushes and reopens run the same single `pr-title` job as before, now with the guard step in it.
- Dependabot PRs now run `pr-title` with the title step skipped and the guard step run, where
  before the whole job was skipped. Either way the check passes.
- After retargeting a PR, `pr-title` goes red with the instruction to close and reopen the PR,
  and later title or description edits keep it red. Closing and reopening reruns CI in full
  against the new base and turns `pr-title` green. Clicking "Update branch" or pushing a commit
  also works.
- `CI` runs are titled `CI, base main` (or the PR's base) in the Actions list, instead of the
  commit message or PR title.
- When both steps fail on one event, the log shows both messages, because the guard step runs
  after a failed title step.
- The PR checks list shows two workflows, `CI` and `PR title`. A future ruleset requires `check`,
  `e2e` and `pr-title`. Job ids are the check names, so the move doesn't change them.
- The cancelled-run gap in the STATUS list is unchanged by this amendment, but edits no longer
  cause cancellations. A newer push still does, and so does closing and reopening the PR or
  cancelling a run by hand (corrected 2026-12-23, PR #47 review, sec #8).

### Build brief

One PR from `main`, branch `ci/skip-ci-on-description-edits`, title
`ci: run only the title check when a pr is edited` (no scope, as before). Owner `game-dev`.
Files: `.github/workflows/ci.yml` and the new `.github/workflows/pr-title.yml`. Both are on the
ask list in `.claude/settings.json`, so the user approves each edit.

`ci.yml`:

- `pull_request` `types: [opened, synchronize, reopened]`. Replace the comment above `on:` with:

  ```yaml
  # PR edits go to pr-title.yml, not here, so a description edit never starts or cancels the
  # journeys. Don't add `edited` back (ADR 0011, amendment 2026-12-21).
  ```

- Add, below `name: CI`:

  ```yaml
  # Records the base each run started against. pr-title.yml reads it to tell whether CI has run
  # since a PR's base changed. Pushes to main show `CI, base main`.
  run-name: 'CI, base ${{ github.base_ref || github.ref_name }}'
  ```

- Delete the `pr-title` job. Nothing else changes.

`pr-title.yml`:

```yaml
name: PR title

# PR edits (title, description, base) come here, not to CI, so editing a description never starts
# or cancels the journeys. See docs/decisions/0011-parallel-ci-tests.md, amendment 2026-12-21.
on:
  pull_request:
    types: [opened, edited, synchronize, reopened]

permissions:
  contents: read
  # The base-change guard reads CI's runs for this commit.
  actions: read

concurrency:
  group: pr-title-${{ github.ref }}
  cancel-in-progress: true

jobs:
  # One job with two steps (user decision 2026-12-21). The id stays `pr-title` so a ruleset can
  # require it by that name.
  pr-title:
    runs-on: ubuntu-latest
    timeout-minutes: 2
    steps:
      # The step from ci.yml with its comments. The Dependabot comment and condition move from
      # the job to this step. `github.event_name == 'pull_request'` is dropped, because this
      # workflow has no other trigger.
      - name: PR title follows Conventional Commits
        if: github.event.pull_request.user.login != 'dependabot[bot]'
        # env and run as in ci.yml today, except the last echo, which becomes
        # printf 'Got: %q\n' "$TITLE"
        # so the title stays on one line behind the prefix and the runner can't read it as a
        # workflow command.

      # CI doesn't listen to `edited`, so after a retarget the newest CI run for this commit is
      # for the old base. On an edit this step checks that run's base (from CI's run-name), so a
      # later edit can't clear the failure. Other events start CI themselves, so they pass. It
      # runs for Dependabot too and after a failed title step.
      - name: CI has run against the current base
        if: ${{ !cancelled() }}
        env:
          ACTION: ${{ github.event.action }}
          GH_TOKEN: ${{ github.token }}
          REPO: ${{ github.repository }}
          HEAD_SHA: ${{ github.event.pull_request.head.sha }}
          BASE_REF: ${{ github.event.pull_request.base.ref }}
        run: |
          if [ "$ACTION" != "edited" ]; then
            exit 0
          fi
          # Newest first. An API error stops the step (bash -e), so the guard fails closed.
          last=$(gh api "repos/$REPO/actions/workflows/ci.yml/runs?event=pull_request&head_sha=$HEAD_SHA&per_page=1" \
            --jq '.workflow_runs[0].display_title // ""')
          if [ "$last" != "CI, base $BASE_REF" ]; then
            echo "CI hasn't run against the current base ($BASE_REF) for this commit."
            echo "Close and reopen this PR (or push a commit) to rerun CI."
            exit 1
          fi
```

The guard compares branch names, not SHAs (see "Stateful guard"). Values go through environment
variables, as in the title check. `!cancelled()` replaces the default `success()`, so the guard
still runs after the title step fails.

Acceptance check, written into the PR description with the run links:

1. Push to the PR: `CI` runs `check`, `changes`, the shards (this PR changes `.github/`, so they
   run) and `e2e`. `PR title` runs one job, `pr-title`, green with both steps run.
2. Description edit while that `CI` run is in progress: only `PR title` starts a run. The `CI`
   run carries on to the end, is not cancelled, and no new `CI` run appears.
3. Title edit to a valid title: only `PR title` runs, `pr-title` green. Title edit to an invalid
   one (for example a capital after the colon): `pr-title` fails at the title step, the guard
   step still runs and passes, and `CI` doesn't run. Change it back.
4. Base change, on a throwaway PR or by retargeting this one to another branch: `PR title` runs
   and `pr-title` fails at the guard step with the message, `CI` doesn't start.
5. Then edit the description: `pr-title` runs again and stays red. Close and reopen: `CI` runs
   in full, titled `CI, base <new base>`, and `pr-title` is green. Retarget back to `main` and
   repeat the close and reopen.
6. The checks list has no `base-change` entry. On the next Dependabot PR, `pr-title` is green
   with the title step shown as skipped and the guard step run.
7. After the merge, the push to `main` runs `CI` as before (`changes` with the push range) and
   `PR title` doesn't run. A later docs-only PR still skips the shards with `e2e` green.

## Note 2026-12-21: four shards

PR #36 moved the journeys from three shards to four (`shardIndex: [1, 2, 3, 4]`,
`shardTotal: [4]`). It is step 0 of the Sugarplum Peaks build plan in ADR 0012 and the user's
decision 5 in that plan. With three shards, shard 1 took 17 to 19 minutes against the 20 minute
limit, too close to add the Sugarplum Peaks journeys.

Measured shard job times with four shards, in minutes, set-up included:

| Run                                       | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
| ----------------------------------------- | ------- | ------- | ------- | ------- |
| PR #36 first run, repo private            | 10.2    | 10.7    | 10.2    | 10.9    |
| PR #36 last run, repo public (2026-12-21) | 6.6     | 6.3     | 5.4     | 4.5     |

Shard 1 of the first run failed only on the flaky branch journey that PR #37 fixed. The
acceptance check (slowest shard under 15 minutes) passes on both runs. The 20 minute limit stays.

The repo is now public, so standard runners are free and the fourth set-up no longer costs
billed minutes. The original text above (three shards, `e2e-shard (1, 3)`, the PR #19 build
brief and result) is history. Instructions that name a shard count used four until the fifth amendment:
`--list --shard=N/4` and `pnpm test:e2e --shard=2/4`.

## Note 2026-12-23: browser install

The shards now run `playwright install chromium` without `--with-deps`, with a 5 minute limit on the
step (f25053d, PR #42). `--with-deps` also downloads Ubuntu packages, and a slow mirror used up a
shard's whole 20 minutes that way (run 51105376788). A retry was rejected: it would probably use the
same mirror, and a killed `apt` run can leave its lock behind.

The runner image already has what Chromium needs. Run 51206768743 passed all four shards with no
retries, and the install took 6 to 9 s a shard. Courier New and monospace fall back to the same
fonts with and without the packages, so text widths don't change. If a later runner image lacks a
library or changes the font, put `--with-deps` back and keep a step limit.

## Amendment 2026-12-21 (second): skip the journeys on a docs-only push to a PR

Status: accepted (2026-12-21). Asked for by the user on 2026-12-21: "incremental changes only to
docs should not trigger e2e." The user accepted the plan, including the run title
`CI, base <ref> at <sha>`, agreed that the first push after the base moves runs the journeys even
when it changes only docs, and chose to build it after PR #39 merged.

Revised 2026-12-21 after acceptance step 4 failed (see "Finding: the base SHA in the event is
stale"). The base tip now comes from the merge commit and is recorded as an artifact name, and
`run-name` goes back to `CI, base <ref>`. The user agreed to send it back with the artifact design
as the lead.

### Context

On `pull_request`, `changes` diffs the whole PR (`base...head`). Once a PR touches code, every
later push runs all four shards, even a push that changes only docs. PR #39 reran about 7 minutes
of journeys for a docs-only commit. The journeys test the PR's merge commit (head merged into the
current base), so a skip is safe only when that merge differs from one that already passed only
in docs.

### Options

| Option                                                                        | For                                                     | Against                                                                                                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| 1. `[skip ci]` in the commit message                                          | No workflow change                                      | Skips `check` too (dash check, Prettier). No checks at all on the head commit, so a required check would hang. Easy to misuse |
| 2. Diff only `before..after` of the push                                      | A few lines                                             | Trusts that `before` passed. A docs push after a failed or cancelled code push would go green with the journeys never run     |
| 3. Diff `before..after` and require a verified green run at `before` (chosen) | Skips only when the same code, on the same base, passed | More shell, a few API calls, `actions: read` for one job, and a tiny artifact per PR run that records the base tip            |

### Decision

Option 3. In `changes`, after the whole-PR diff says `code=true`, an incremental check may turn
it into `code=false`. Every condition below must hold, and any failure, error or missing value
keeps `code=true`:

1. The event is `pull_request` with action `synchronize`. `opened`, `reopened` and pushes to
   `main` keep today's behaviour. CI doesn't listen to `ready_for_review` and doesn't need to:
   marking a draft ready changes no commit, and the head already has its CI result.
2. `github.event.before`, `github.event.after` and the base tip (see below) are all 40 or 64 hex
   characters (this repository uses SHA-256 object names, found on PR #40's first run) and
   `before` is not all zeros.
3. `git merge-base --is-ancestor "$BEFORE" "$AFTER"` succeeds. A force-push or rebase fails it,
   or `before` isn't in the clone at all, which also fails.
4. `git rev-list --merges "$BEFORE..$AFTER"` is empty. A merge of `main` (or "Update branch")
   counts as code, whatever files it brings.
5. `git diff --name-only "$BEFORE" "$AFTER"` lists only files on the existing docs-only list
   (`docs/`, `.claude/`, `docker/`, `*.md`, `LICENSE`, `.dockerignore`). Move that `grep` into one
   shell function used by both diffs, so the list exists once.
6. A `CI` run for head SHA `before` exists with event `pull_request` and conclusion `success`,
   its `e2e` job concluded `success`, and it has an artifact named exactly
   `ci-base-<base tip of this run>`. A base that moved since that run gives a different tip, so
   the name doesn't match.

**Base tip.** On `pull_request`, `actions/checkout` checks out `GITHUB_SHA`, the test merge commit
of `refs/pull/N/merge`, which GitHub builds from the PR head and the base branch tip when it
creates the event. Every job in the run checks out that same commit, so its first parent is the
base the journeys test. In `changes` (`fetch-depth: 0`):

- `HEAD^1` is the base tip. `HEAD^2` must exist, must equal `github.event.after` (the PR head)
  and `HEAD^3` must not exist. If any of that fails, the merge ref is stale or missing and the
  check falls back to running. GitHub doesn't run `pull_request` workflows while the PR has a
  merge conflict, so that case shouldn't reach here, but the parent check covers it too.
- Before the incremental check, and whatever it decides, `changes` writes the tip to `base_tip`.
  A step after it uploads a one-line file with `actions/upload-artifact` (same pinned commit as
  the shards) named `ci-base-<base_tip>`, `retention-days: 30`, only on `pull_request` and only
  when `base_tip` is set. Runs that skip the shards upload it too, so chains keep working.
- The name is 8 plus 40 or 64 characters, well inside what `upload-artifact` accepts, and hex has
  none of its forbidden characters. Step 1 below confirms a 72 character name uploads.
- Uploading uses the runner's own artifact token, so no extra permission is needed.
- The name alone is the record. An expired artifact still lists and still matches. Once GitHub
  drops it from the list, the check falls back to running, which is safe.

The output gains `reason` (`whole-pr`, `incremental` or empty). The gate already passes when the
shards are skipped with `code=false`. It now prints the reason, naming `<before>`, the earlier
run's URL and that it passed `e2e` on the same base tip (the exact wording is in `ci.yml`).
The `changes` log prints which condition failed when the check falls back to running.

**Chains.** A run that skips this way still ends with `e2e` success and uploads its own
`ci-base-<tip>` artifact, so a second docs push finds it in step 6 and can skip too. That is sound
by induction: every passing `e2e` either ran the shards or verified, on the same base tip, a run
that did. A run with the shards cancelled by a newer push never reaches success, so a docs push
straight after a code push runs the journeys.

**`run-name` goes back to `CI, base <ref>`.** The `at <sha>` suffix came from
`github.event.pull_request.base.sha`, which is stale (see the finding below), so it would mislead
anyone reading the Actions list. `run-name` is evaluated before any job runs, so it can't carry
the tip computed in `changes`. PR and push runs are both titled `CI, base <ref>` again, as on
`main` before this amendment. `pr-title.yml`'s guard first kept accepting both forms ("equals
`CI, base $BASE_REF`, or starts with `CI, base $BASE_REF at `") for PR #40's earlier runs. The
review showed the prefix branch is already dead: the guard reads only the newest run for the
current head, and every head pushed since the revision has the plain title. It is dropped before
the merge (review fix C1), so the guard is a plain equality again.

**Lookup.** In `changes`, with `GH_TOKEN`, `REPO`, `BEFORE` and the computed tip from env or shell
variables:

```sh
gh api "repos/$REPO/actions/workflows/ci.yml/runs?event=pull_request&head_sha=$BEFORE&status=success&per_page=20" \
  --jq '.workflow_runs[] | "\(.id)\t\(.html_url)"'
# for each id (digits only):
gh api "repos/$REPO/actions/runs/$RUN_ID/jobs?per_page=100" --jq '.jobs[] | select(.name == "e2e") | .conclusion'
gh api "repos/$REPO/actions/runs/$RUN_ID/artifacts?per_page=100" --jq '.artifacts[].name'
# then, in bash, a line equal to "ci-base-$TIP"
```

No event value goes into a jq program. Names are compared in bash. The title match is dropped:
the artifact name pins the base more tightly than the ref did. `PR_BASE` stays only for the
whole-PR diff (`base...head` uses the merge base, which a stale base SHA doesn't change while the
head descends from it).

**Alternative considered: print the tip in the `changes` log and grep the earlier run's log.**
For: no artifact. Against: logs come as a download with timestamps on every line, their format
isn't a stable API, and a log line is easier to fake by accident (any echoed text matches). The
artifact list is structured, small and needs the same `actions: read`. Artifact chosen.

**Permissions and security.** `changes` gets job-level `permissions: contents: read, actions:
read` (job permissions replace the workflow's, so `contents: read` is repeated). Every other job
keeps `contents: read` only. `actions: read` is granted to the read-only token fork PRs get. SHAs,
refs and the token reach the script only through `env`, never inlined in `run:`. A fork PR can
already make its own CI green by editing `ci.yml` (on `pull_request` the workflow comes from the
PR), so trusting a green run for the same head SHA adds no new hole. The same holds for the
artifact: a fork run can upload any `ci-base-*` name, but it could already turn its own `e2e`
green, and the lookup only trusts runs whose head is `before`, a commit already in this PR. Two
PRs with the same head and base tip test the same merge, so sharing their runs is correct.

**Review fixes (2026-12-21,
docs/reviews/2026-12-21-ci-skip-e2e-on-docs-only-pushes-fixes.md).** The lookup also requires the
earlier run's `head_repository.full_name` to equal the PR's head repository, compared in bash, so
a run from another fork never counts even with the same head and tip. The `ci-base-<tip>` upload
is non-fatal (`continue-on-error: true`): a missing record only makes a later docs push run the
journeys, so it must not turn CI red. The `changes` logic moves from inline YAML to
`scripts/ci-changes.sh` with a Vitest test that drives it against a temporary SHA-256 repository
and a stub `gh`. Options: keep it inline (no test can run it), a Node script (the test harness is
Node, but the logic is git and `gh` calls, which bash expresses directly), or a bash script called
from the step with the same `env` (chosen, the smallest diff from the reviewed logic). On
`pull_request` the script comes from the PR's merge commit, as `ci.yml` itself does, so running it
in the job that holds `actions: read` adds no new trust.

### Finding: the base SHA in the event is stale (2026-12-21)

Acceptance step 4 on PR #40 moved the temporary base `test/ci-skip-base` from 2a57376 to 6b2eb36
with an empty commit, then pushed docs. The run's `github.event.pull_request.base.sha` was still
2a57376, and so was `.base.sha` from the pulls API. GitHub doesn't refresh a PR's `base.sha` when
the base branch moves. The title `CI, base <ref> at 2a57376...` matched the earlier run, and the
shards were skipped though the code was never tested on the new base. That broke the user's
decision that the first push after the base moves runs the journeys. Steps 1, 2, 3, 6 and the
retarget part of 8 passed. The design above replaces the event's base SHA with the merge commit's
first parent.

### Consequences

- A docs-only push to a PR that has passed CI is ready in about a minute, as a docs-only PR is.
- A docs push after a red, cancelled or still running code push runs the journeys.
- After `main` moves, the first push to any open PR runs the journeys, even a docs push.
- `CI` runs keep the title `CI, base <ref>`. Every PR run has a small `ci-base-<sha>` artifact.
- `actions/checkout` on `pull_request` checks out the merge commit. `before` and `after` are in
  its history with `fetch-depth: 0` when no force-push happened. `pull_request.base.sha` is not
  refreshed when the base moves (finding above), so nothing in this check reads it.

### Build brief

One PR from `main`, branch `ci/skip-e2e-on-docs-only-pushes`, title
`ci: skip e2e when a push to a pr changes only docs`. Owner `game-dev`. Files:
`.github/workflows/ci.yml` (`run-name`, the `changes` job and its permissions, the gate's log
line) and `.github/workflows/pr-title.yml` (guard match only, with its comment). Both are on the
ask list in `.claude/settings.json`. Update `docs/spec/deployment.md` if it describes the skip.

**Revision (2026-12-21), on the same branch and PR.** In `ci.yml`:

1. `run-name` back to `CI, base {0}` with `github.base_ref || github.ref_name` for both events,
   and its comment: the title records the base ref only, and the base tip lives in the
   `ci-base-<sha>` artifact.
2. In `changes`, compute the tip once before the whole-PR diff, on `pull_request` only: `HEAD^2`
   must equal `$AFTER` on `synchronize` (or `$PR_HEAD` on other actions), `HEAD^3` must not
   exist, and `HEAD^1` must match the hex pattern. Write `base_tip=<sha>` to `$GITHUB_OUTPUT`
   when all hold, and nothing otherwise. Add `base_tip` to the job outputs only if another job
   needs it (none does today).
3. In `incremental()`: drop `PR_BASE` from the hex check and add the tip, drop `want` and the
   title match, and after the `e2e` job check, list the run's artifacts and require a name equal
   to `ci-base-$tip`. Update the fall-back message ("no earlier green run with e2e passed for
   $BEFORE on base tip $tip").
4. A new step after `diff`: `actions/upload-artifact` at the pinned commit used by the shards,
   `if: github.event_name == 'pull_request' && steps.diff.outputs.base_tip != ''`, name
   `ci-base-${{ steps.diff.outputs.base_tip }}`, a one-line file holding the tip, written to
   `$RUNNER_TEMP`, `retention-days: 30`. The step must run on both the skip and the run path.
5. The gate's incremental log line says "on the same base tip".

In `pr-title.yml`, only the comment above the guard changes: runs are titled `CI, base <ref>`,
and the `at` prefix is accepted for PR #40's earlier runs.

Already passed before the revision: steps 1, 2, 3, 6 and the retarget part of 8. The revision
changes `run-name` and the lookup, so rerun 1, 2 and 3 in passing, then 4, 5, 7, the
description part of 8, and 9 after the merge.

Acceptance check, with run links in the PR description:

1. First push (code, it changes `.github/`): the shards run, `e2e` green, run titled
   `CI, base <ref>`, and the run lists an artifact `ci-base-<64 hex>` equal to the merge commit's
   first parent. `pr-title` green.
2. Push a docs-only commit: shards skipped, `e2e` green, its log names the earlier run, and the
   skipped run has its own `ci-base-<sha>` artifact.
3. Push a second docs-only commit: skipped again (chain).
4. Move the base again (on PR #40, an empty commit on the temporary base `test/ci-skip-base`,
   which still leaves the event's `base.sha` stale), then push a docs-only commit here: the
   artifact name now differs from the earlier run's, so the shards run. A further docs push then
   skips (chain on the new tip).
5. Click "Update branch" (a merge of `main`), then push docs: the merge push runs the shards.
6. Push a code commit and, while its shards run, a docs commit: the first run is cancelled and the
   docs push runs the shards.
7. Amend the last docs commit and force-push (the PR branch only, never `main`): the shards run.
8. Edit the PR description: `pr-title` green with the new `run-name` format. Retarget to a
   throwaway branch: the guard still fails as before. Retarget back and close and reopen.
9. After the merge, a push to `main` runs as today (`CI, base main`, push range).

## Amendment 2026-12-23 (third): balanced shards and a gate that survives a cancelled run

Status: accepted (2026-12-23, by the user). The user picked the "CI and build" items of
docs/STATUS.md as the next task, and approved the plan and its workflow edits. Built in PR #48. The
figures are under Results.

### Context

Shard 1 took 13.9 and 14.0 minutes on two full runs in a row, over the 12 minute trigger in
ADR 0014. On the second (run 51267632452, PR #47) the four shards had 13.3, 11.5, 5.9 and 6.7
minutes of tests, 37.4 in all. An even split over four is 9.4. Set-up adds under a minute to each.

Playwright gives each shard an equal count of tests, taken in order: project by project, then file
by file. The `gameplay` journeys come first and are the slow ones (25.3 of the 37.4 minutes), so
they fill shards 1 and 2.

The gate had a separate fault. It was skipped when the whole run was cancelled, and GitHub counts a
skipped required check as passing (Consequences, above).

### Options for the split

The times are estimates from that run, using the average time of a journey in each file. All of
them are test time only, for the slowest shard.

| Option                                                    | Jobs | Slowest  | A new spec                                           | Against                                                                                                |
| --------------------------------------------------------- | ---- | -------- | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| 1. No change                                              | 4    | 13.3 min | Always runs                                          | Over the trigger                                                                                       |
| 2. More shards, equal counts                              | 5    | 10.7 min | Always runs                                          | Still uneven, and one more job                                                                         |
|                                                           | 6    | 9.1 min  | Always runs                                          | Two more jobs for what four can nearly do                                                              |
| 3. Phone projects first in the config                     | 4    | 13.6 min | Always runs                                          | Moves the same block of slow journeys to shard 3                                                       |
| 4. Split by project: `gameplay` in three, the rest in one | 4    | 12.1 min | Always runs. A new project is left out until listed  | The phone and production journeys alone are 12.1 min. Splitting them gives 5 jobs and about 9.8 min    |
| 5. Our own list of files for each job                     | 4    | 9.6 min  | Left out unless one job runs "everything not listed" | A list, a script and tests to keep. File names need care, because `king.spec` matches `touch-king` too |
| 6. Playwright's shard weights (chosen)                    | 4    | 9.4 min  | Always runs                                          | `PWTEST_SHARD_WEIGHTS` is undocumented. The numbers drift as journeys are added                        |

### Decision: weighted shards

`e2e-shard` keeps four jobs and `--shard=N/4`, and its test step sets:

```yaml
env:
  PWTEST_SHARD_WEIGHTS: '40:41:68:81'
```

The weights are test counts, 230 in all, skipped ones included. With each journey's own time from
that run, the shards have 9.2, 9.5, 9.2 and 9.4 minutes of tests, so the slowest is 9.5. The 9.4 in
the table above came from the average for each file. A slow journey near a boundary can move a shard
by up to a minute.

- **Nothing can be left out.** Playwright's own code cuts one ordered list at three points, whatever
  the weights are, so every test lands in exactly one shard. A new journey moves the cuts a little.
- **It fails safe.** The wrong number of weights stops every shard with an error. If a later
  Playwright drops the setting, the split goes back to equal counts: slower, but complete.
- **Checked** in the code of Playwright 1.66.1, the version in the lockfile (`filterForShard` in its
  runner and the option in its CLI). The docs don't mention the setting, so `check` runs
  `pnpm check:shards` on every run. It compares the shard lists with the full list and fails when a
  test is in no shard or in two (PR #48 review, tests #3). It only lists tests and took 3.8 s
  locally. Playwright leaves tests that are always skipped out of the count, but CI counted
  our 8 skipped journeys (58, 58, 57 and 57 in run 51267632452), so 230 is right. If a later version
  drops the setting for good, use option 5, with one job that runs everything not listed.
- **Reports don't change.** The blob names, the merge and the check name `e2e` stay.
- **Upkeep.** The trigger stays: a shard over 12 minutes on two runs in a row. The first answer is
  now new weights, from several runs' times. A fifth shard stays the user's decision (ADR 0014).
- **Not tuned further yet (2026-12-23, PR #48 review, perf #2, #3).** A fit over four full runs (888
  timings) can't separate a runner's speed from what its shard holds. The fit says shard 4 is the
  heaviest, and the raw times said shard 3. A fifth run made both point to shard 4 (Results, below).
  New `gameplay` journeys push slow ones towards shard 3.
- **Trigger met (2026-12-23).** Shard 4 passed 12 minutes on two runs in a row. The next PR set the
  weights (New weights, below), so the numbers above are the first ones, not today's.

`pnpm test:e2e --shard=2/5` on a laptop matches CI's shard 2 only with the same variable set.

### Decision: the gate always reports

The `e2e` job gets `if: ${{ always() }}`. The decision moves to `scripts/e2e-gate.sh`, tested like
`ci-changes.sh`, with inputs through `env` only. It is green in two cases and red in all others:

| `changes`                             | `e2e-shard`                   | Gate  |
| ------------------------------------- | ----------------------------- | ----- |
| success, `code=true`                  | success                       | Green |
| success, `code=false`                 | skipped                       | Green |
| success, `code=true`                  | failure, cancelled or skipped | Red   |
| failure, cancelled or skipped         | anything                      | Red   |
| anything with a missing or odd output | anything                      | Red   |

- The script also reads why the journeys were skipped. `code=true` with a reason is red, and so is
  `code=false` without a known one. `incremental` needs an `https` link to the earlier run.
- The old gate didn't read the result of `changes` itself, so a `changes` job that failed after it
  wrote `code=false` would have passed. The script needs both.
- `scripts/e2e-gate.test.mjs` tests the script, its use in `ci.yml`, and that it accepts every
  decision `ci-changes.sh` can write.
- The gate now checks out the repo on every run, because the decision is in a file. If the checkout
  fails, the script is missing and the job is red. The checkout and the decision steps carry
  `if: always()`, so a cancelled run can't skip them.
- The steps that merge the report run only when `needs.e2e-shard.result == 'failure'`. After a
  cancelled run there is nothing worth merging, and a new run on the same branch waits until the old
  one has ended. The plan had `!cancelled()` here, which didn't work: the `e2e` job starts after the
  cancel, so the steps still ran and the merge failed (runs 51309153706 and 51309712700). The gate
  was red both times.
- A shard that hits its 20 minute limit may count as cancelled, and then there is no merged report.
  That is accepted.
- Keeping the decision inline was the alternative: no checkout, but no test can run it.
- `check` and `pr-title` don't depend on another job, so a cancelled run leaves them cancelled, not
  skipped (seen for `check`, see Results).

**Looked up in GitHub's docs (2026-12-23):** a job and its steps with `always()` keep going when a
run is cancelled. A required check passes with `success`, `skipped` or `neutral`, so a cancelled one
blocks the merge and a skipped one doesn't, which was the gap. Only the newest run of a workflow
counts for a commit. The proof below tests the first and the last.

**A forced cancel (tested on PR #57, 2026-12-24).** It takes write access. The worry was that it leaves
the gate skipped, which counts as passing. While the shards run, it doesn't. Run 51596343199 was force
cancelled twice at that point:

| Attempt                     | `check`   | `pr-title` | `e2e`     | Merge   |
| --------------------------- | --------- | ---------- | --------- | ------- |
| 1, before `check` had ended | Cancelled | Passed     | No result | Blocked |
| 2, after `check` had passed | Passed    | Passed     | No result | Blocked |

The gate never starts, so `e2e` has no result, and GitHub waits for a required check that is missing.
GitHub says only that the merge is blocked, not why. In the second attempt `check` and `pr-title` had
passed, and no approval is required, so the missing `e2e` is the only unmet rule of those under Branch
protection. The next full run was green, and GitHub then allowed the merge, still with no approval
(run 51600076119). After a forced cancel a new run has to be green first. One while the gate itself is
running was not tried, so don't merge after it either until a new run is green.

### Decision: lint the workflows and shell scripts

`check` gets one step that runs actionlint on `.github/workflows` and shellcheck on `scripts/*.sh`.
actionlint also passes the workflows' `run:` blocks to shellcheck.

- Both are release binaries at an exact version, downloaded with `curl --fail --retry 3` from their
  GitHub releases. Their SHA-256 values are written in `ci.yml`, and
  `sha256sum --check --strict` runs before anything is unpacked. No new action, no secret and no
  new permission.
- actionlint 1.7.12, `actionlint_1.7.12_linux_amd64.tar.gz`:
  `8aca8db96f1b94770f1b0d72b6dddcb1ebb8123cb3712530b08cc387b349a3d8`. shellcheck 0.12.0,
  `shellcheck-v0.12.0.linux.x86_64.tar.gz`:
  `11b3672390576d2dc9d7172d52d51a90f917100b07e0f840a1a96bcc6bc9294e`. Both are the digests GitHub
  shows for the release files (2026-12-23). They prove the file never changes later, not who built
  it.
- A container image was the alternative. ADR 0015 bans `docker` calls in repo files.
- Dependabot doesn't update these two, so a new version is a change by hand.
- The first run found nothing, so the step stayed in this PR.

### The other items

| Item                                      | When                | Why                                                                                                                                                                                                                                             |
| ----------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two old comments in `ci.yml`              | This PR             | The same lines change                                                                                                                                                                                                                           |
| Job `check` in `typescript-7-watch.yml`   | This PR             | Renamed to `watch`. No rule needs its name                                                                                                                                                                                                      |
| Per-PR coverage check                     | Closed              | `vitest.config.ts` asks for 100% on every file it counts, new ones included, so the 90% and 85% for new code are already met. Scenes and art aren't gated by that table. Reopen it if a threshold is ever lowered                               |
| Slow-frame job                            | Own PR              | Done in `ci/slow-frames`, see the fourth amendment                                                                                                                                                                                              |
| Headers missing from `production.spec.ts` | `test/journey-gaps` | Done there. A test change with its own review, not CI                                                                                                                                                                                           |
| pnpm major                                | Own PR              | Changes the lockfile, the Dockerfile and what Cloudflare builds with                                                                                                                                                                            |
| `_headers` on a 404                       | Own docs change     | Cloudflare's headers page for Workers static assets doesn't say (checked 2026-12-23), so it stays open. It has nothing to do with CI. Answered on 2026-12-26 from public code and a local run, not from the live site (docs/spec/deployment.md) |
| Bundle check for other file types         | Waits               | Until CSS or a file in `public/` ships                                                                                                                                                                                                          |
| Digest for the pen-test image             | Waits               | Until a pen test after a Playwright bump. Before that, each bump would need a new digest by hand for no gain. Added on 2026-12-26 at the user's request (ADR 0015)                                                                              |
| CODEOWNERS                                | Waits               | Until there is a second maintainer                                                                                                                                                                                                              |

### Build brief

One PR from `main`, branch `ci/rebalance-and-gate`, title
`ci: balance the shards and fail the gate on a cancelled run`. L1 to L4 all touch `ci.yml`, so one
builder does them in order and pushes once. Workflow edits are on the ask list.

| Step | Owner                                          | Files                                                                                                                        | Acceptance check                                                                                                                                                                                |
| ---- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| L0   | Main session                                   | None                                                                                                                         | The look-ups are answered, and the versions and SHA-256 values for L4 are recorded. The user says yes to the plan                                                                               |
| L1   | `game-dev`, with the user's yes                | `.github/workflows/ci.yml`                                                                                                   | With the weights set, `playwright test --list --shard=N/4` gives 40, 41, 68 and 81 tests. The four lists together equal the full list, with no test twice                                       |
| L2   | `game-dev`, then `test-writer`. The user's yes | `scripts/e2e-gate.sh`, `scripts/e2e-gate.test.mjs`, `.github/workflows/ci.yml`, `scripts/README.md`                          | Unit tests cover every row of the gate table, with empty and unknown values, and that `ci.yml` uses `always()`, passes both results and calls the script. Making any red row green fails a test |
| L3   | `game-dev`, with the user's yes                | `.github/workflows/ci.yml`, `.github/workflows/typescript-7-watch.yml`                                                       | The shard time comment has the new figures, the gate comment names the ruleset, and only `ci.yml` has a job named `check`                                                                       |
| L4   | `game-dev`, with the user's yes                | `.github/workflows/ci.yml`, and small fixes in `scripts/*.sh`                                                                | The step passes. Once by hand on the PR: a wrong hash fails it, and so does an unquoted variable in a script. Both are reverted                                                                 |
| L5   | `architect`. Main session for `.claude/`       | `docs/spec/deployment.md`, this ADR, `docs/STATUS.md`, `.claude/rules/testing.md` (the line about the per-PR coverage check) | They match what was built and measured                                                                                                                                                          |
| L6   | Main session                                   | None                                                                                                                         | The proof below, with run links in the PR description                                                                                                                                           |
| L7   | Main session                                   | `docs/reviews/`                                                                                                              | `/review`, triage and `/spec-sync`                                                                                                                                                              |

No journey is added. The change doesn't touch the game, its stored data or either input mode, and
docs/spec/privacy.md is unaffected.

**Proof on the PR (L6):**

1. A full run is green. The slowest shard has at most 11 minutes of tests, and the passed and
   skipped counts of the four shards add up to the full list.
2. Push a small code commit and cancel its run by hand while the shards run. `e2e` ends red, not
   skipped, its log says the shards were cancelled, and the PR can't be merged.
3. Rerun, and while the shards run, close and reopen the PR. The old run's `e2e` is red. When the
   new run is green on the same commit, the PR can be merged. If the old red check still blocks it,
   stop and go back to the architect.
4. Push a docs-only commit after a green run. The shards are skipped and `e2e` is green.
5. After the merge, the run on `main` is green.

A failed `changes` job is covered by the unit tests only.

### Results (PR #48, 2026-12-23)

**Shards.** Whole job times in minutes, with the time spent on tests in brackets:

| Run                                            | Shard 1   | Shard 2   | Shard 3     | Shard 4     |
| ---------------------------------------------- | --------- | --------- | ----------- | ----------- |
| `main` at 153d63e, equal counts                | 10.7      | 10.1      | 8.8         | 5.8         |
| 51306148400 at 1b21c61, the first with weights | 8.3 (7.9) | 9.7 (9.2) | 10.5 (10.1) | 9.6 (9.2)   |
| 51311025636 at 854e09c, weights                | 6.2 (5.9) | 6.3 (5.9) | 8.1 (7.7)   | 8 (7.7)     |
| 51316745130 at 03addb9, weights                | 8 (7.6)   | 7.6 (7.2) | 10.5 (10.0) | 13.4 (13.0) |
| 51320118130 at cdc8e14, `main` after the merge | 7.5       | 6.9       | 7.6         | 13.4        |

The first three weighted runs had 222 passed, 8 skipped and 0 failed. The shards hold 40, 41, 68 and
81 tests, checked by `pnpm check:shards`, which took 5 s on CI.

The first two runs met the 11 minute limit. In the last two, shard 4 took 13.4 minutes, for two
reasons. It holds too much, and it got a slow runner both times: every spec in it was slower by
about the same factor, roughly 1.4 to 1.7 times the two fast runs. That is two runs in a row over
12 minutes, so the trigger is met.

**Gate.** Run 51310463532 at 854e09c was cancelled by hand after `check` had passed. `e2e` ended as
a failure, not skipped, and it alone blocked the PR. In its rerun, closing and reopening the PR
cancelled the run: `e2e` was a failure again and `check` was cancelled. The new run on the same
commit (51311025636) passed, and the PR could then be merged, so the old red check doesn't count. A
docs-only push after it (run 51313161492 at 9707e14) passed with the shards skipped.

**Linters.** No findings on the first run. A planted unquoted variable (run 51309153706) and a wrong
hash (run 51309712700) each failed `check`. Both were reverted.

**After the merge** (proof step 5): the run on `main` is green (51320118130 at cdc8e14).

### New weights (2026-12-23, `fix/touch-letterbox-and-polish`)

The weights are now **48:50:75:74**, for 247 tests. The cuts were worked out in two steps for
48:50:73:72 (243 tests), and stayed the same when four tests were added after the review.

**Before the new journeys.** Six full runs, with 222 journeys timed in each, gave these minutes of
tests for the 230:

| Weights                 | Measured by | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
| ----------------------- | ----------- | ------- | ------- | ------- | ------- |
| 40:41:68:81, the first  | Median      | 7.3     | 7.4     | 8.9     | 9.8     |
| 40:41:68:81, the first  | Mean        | 7.4     | 7.6     | 8.7     | 10.1    |
| 45:47:64:74 (chosen)    | Median      | 8.3     | 8.4     | 8.3     | 8.3     |
| 45:47:70:68, not chosen | Mean        | 8.5     | 8.5     | 8.5     | 8.5     |

The median is used because the two slow runs hit shard 4, which pulls its mean up.

**With the 13 new journeys.** The plan was to keep those three cuts and add the new tests to
whichever shard they fell in. The build instead worked out the best cuts again for all 243:

1. Each old journey counts with its median over the six CI runs.
2. Each new journey has no CI time yet, so it counts with its container time times 1.74. That is how
   much longer CI took than the container over the 222 journeys timed in both.
3. The three cuts go where the slowest shard is shortest.

| Weights     | Measured by | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
| ----------- | ----------- | ------- | ------- | ------- | ------- |
| 48:50:73:72 | Median      | 8.9     | 8.9     | 8.8     | 8.8     |

By the mean, each shard also comes to about 9 minutes. These are estimates.

**First measurement.** The PR's own run (51339301151 at cdb3d88) is green. Minutes, set-up included,
with the time spent on tests below:

| Measured   | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
| ---------- | ------- | ------- | ------- | ------- |
| Whole job  | 9.0     | 8.6     | 8.3     | 8.4     |
| Tests only | 8.7     | 8.2     | 7.9     | 7.8     |

The shards are within a minute of each other and a little under the estimate. This is one run, so it
doesn't show what a slow runner does.

**After the review (48:50:75:74).** The fixes add two journeys, each run in both phone projects. The
portrait ones fall in shard 3 and the landscape ones in shard 4, the two shortest shards in that
run. The run was even, so the three cuts stay at the same tests and only those two numbers go up by
two.

| Run with 48:50:75:74          | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
| ----------------------------- | ------- | ------- | ------- | ------- |
| The PR, 51353408686           | 11.8    | 8.2     | 11.3    | 8.6     |
| `main` after #49, 51356478238 | 11.8    | 10.0    | 11.4    | 9.4     |

These are minutes a shard job, set-up included. Shards 1 and 3 were slow in both runs. Shard 1 held
the same tests in the even run (9.0 minutes), so a slow runner explains part of it, but two runs
can't rule out the cuts. Neither passed 12 minutes, so the rule doesn't ask for new weights yet.

A slow runner can still push a shard past 12 minutes. Two in a row with these weights is the point
to ask the user about a fifth shard.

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

## Amendment 2026-12-24 (fourth): a nightly run on slow frames

Some journeys passed at 60 frames a second and failed on a slow runner. `E2E_FRAME_MS` shows that by
hand, but nothing ran it regularly.

- **Own workflow, `slow-frames.yml`.** The shards stay as they are, and a red night never blocks a
  merge. Running it on every PR was rejected, because it would add a slow job to each one.
- **Every night and by hand.** Runners are free for a public repo. GitHub turns off a schedule after
  60 days without activity in the repo, and then it has to be turned on again by hand.
- **Also on a PR that changes the workflow file.** GitHub starts a workflow by hand only once it is on
  `main`, so without this a change to it couldn't be tried first.
- **`candy` and `forest`, with their touch specs.** They have the most timed hazards and boss moves.
  `reef` joined them on 2026-12-27 (note at the end).
- **`E2E_FRAME_MS=66`, not `E2E_CPU_THROTTLE`,** which barely changes the frame time. The 66 ms are
  added to the runner's own frame time, so frames on CI are slower than 15 a second. (Changed on 2026-12-27: the
  setting is now the whole frame, ADR 0018. The journey that measures the frame time now also fails when the
  average is more than 10% over the setting.)
- **No retries.** A journey that passes only sometimes on slow frames is what the job looks for.
- **One journey measures the frame time** and fails below `E2E_FRAME_MS`. It is skipped in `CI`, where
  the variable is unset. The job's own command fails first when the variable is missing or below 66,
  so the job can't pass at full speed.

## Amendment 2026-12-26 (fifth): five shards

Status: accepted (2026-12-26, by the user).

### Context

The suite has grown to 260 tests, about 39 minutes in all. Minutes a shard job, set-up included, with
the weights 48:50:75:74:

| Run                           | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
| ----------------------------- | ------- | ------- | ------- | ------- |
| `main` after #59, 51699266100 | 8.2     | 10.8    | 12.2    | 13.2    |
| PR #63, 51773645142           | 9.4     | 9.5     | 12.5    | 10.1    |
| PR #63, 51798412685           | 8.9     | 10.1    | 13.2    | 9.8     |
| `main` after #63, 51800274191 | 9.4     | 7.5     | 7.5     | 9.0     |
| PR #64, 51802513303           | 12.0    | 11.0    | 10.9    | 13.3    |
| PR #64, 51812798290           | 9.0     | 11.9    | 12.5    | 14.2    |
| `main` after #64, 51814818427 | 8.2     | 10.6    | 12.3    | 9.7     |

Six of the seven had a shard over 12 minutes. Shard 3 passed it on both PR #63 runs, one after the
other, so the rule in docs/spec/deployment.md is met.

Three full runs before these seven, with the same weights, are not in the table. On `main` at 109b94d shard 4
took 13.3 minutes. On the next full run, in PR #59, it took 11.4 and shard 1 took 11.7, so the count started
again (docs/reviews/2026-12-24-feat-boss-speech.md has all four times of both). On the last run of PR #59,
shard 4 took 7.7 minutes and shard 3 took 7.5. The next run on `main`, the first in the table, took 13.2 and
12.2 for the same two shards. One fast run therefore proves little.

Runner speed is a large part of it. Compared with each test's median over the seven runs, a shard's
runner took 0.6 to 1.4 times as long. No split changes that, but a shorter shard leaves room for it.

### Options

The cuts go where the slowest shard is shortest, using each test's median time. "Typical" and "9 of
10" are the slowest job of a run, from 20,000 made-up runs that give each shard one of the 28 runner
speeds seen above at random, plus 0.6 minutes of set-up. They are estimates.

| Split                             | Tests only, slowest | Typical | 9 of 10 under | Runs over 12 min       |
| --------------------------------- | ------------------- | ------- | ------------- | ---------------------- |
| 4 shards, 48:50:75:74             | 11.5                | 12.5    | 16.1          | 76%                    |
| 4 shards, new weights 57:54:70:79 | 9.9                 | 11.8    | 14.7          | 47%                    |
| 5 shards, 48:40:54:53:65 (chosen) | 7.9                 | 11.1    | 11.8          | Almost none, see below |
| 6 shards, 40:34:37:48:46:55       | 6.6                 | 9.4     | 10.1          | Almost none, see below |

**What the estimates can't show.** No made-up run has a runner slower than the slowest of the 28
seen, which took 1.44 times as long. For five shards that is about 7.9 x 1.44 + 0.6 = 12.0 minutes,
so the model can hardly pass 12. "Almost none" therefore says little about real runs. A slightly
slower runner, a retry or one long new journey can still take a shard past 12 minutes.

The model also reads low. For 48:50:75:74 it gives a typical slowest job of 12.5 minutes and 76% of runs
over 12. The seven real runs have a median of 13.2 and six of seven over 12. They are also the runs the
speeds came from, so this is no independent check, and seven are too few to say how far off it is.

**How the times were counted.** A retried test counts the time of all its tries, and the 9 tests that are
always skipped count as 0. The runner speed of a shard job is the median, over its tests of more than 2 s,
of the test's time divided by its median over the seven runs. The script wasn't kept. The logs can be
downloaded again with the run ids above, for as long as GitHub keeps them.

### Decision

Five shards with the weights **48:40:54:53:65**. New weights alone would leave about half the runs over 12
minutes. Minutes of tests with the chosen weights:

| Measured by | Shard 1 | Shard 2 | Shard 3 | Shard 4 | Shard 5 |
| ----------- | ------- | ------- | ------- | ------- | ------- |
| Median      | 7.9     | 7.8     | 7.8     | 7.9     | 7.8     |
| Mean        | 8.2     | 7.5     | 7.5     | 7.7     | 8.9     |

The cuts use the median. By the mean, shard 5 is the longest, so it is the one to watch. Its tests come from
the end of the old shard 4, which had three of the four slowest runner speeds. That can be chance or
something in the tests, and seven runs can't tell. The model gives every shard the same chance of a slow
runner, so it doesn't show this. The choice holds either way: 8.9 minutes and the set-up make 9.5.

A sixth shard isn't needed yet, but the room is limited. On a runner that takes 1.33 times as long, a job
passes 12 minutes once its shard has about 8.6 minutes of tests. In the model about half the runs have such a
runner on some shard. With balanced weights, that leaves about 3.5 minutes of new tests for the whole suite,
or 9%.

- **Cost:** one more job for each run that has the journeys. Runners are free for a public repo.
- **Unchanged:** the gate, the check name `e2e`, the 20 minute limit and the 12 minute rule. The next
  step after new weights is now a sixth shard, which is the user's decision.
- **Instructions that name a shard count** now use five: `--list --shard=N/5` and
  `pnpm test:e2e --shard=2/5`.

### First measurement

The PR's own run (51869829263 at 757c9c9) is green. Minutes, set-up included, with the time spent on tests
below:

| Measured   | Shard 1 | Shard 2 | Shard 3 | Shard 4 | Shard 5 |
| ---------- | ------- | ------- | ------- | ------- | ------- |
| Whole job  | 8.7     | 7.4     | 9.7     | 5.7     | 11.2    |
| Tests only | 8.1     | 7.0     | 9.2     | 5.3     | 10.7    |

This is one run, so it doesn't show how often a slow runner comes up.

### Note 2026-12-26: new weights for the missing journeys

The missing journeys take the suite from 260 tests to 280, 13 of them always skipped. The weights are now
**52:48:62:65:53**. Minutes of tests a shard, from each test's median over six full runs with five shards
(51869829263, 51871700203, 51873480889, 51876109600, 51879926841 and 51881395094):

| Weights                 | Shard 1 | Shard 2 | Shard 3 | Shard 4 | Shard 5 | Runs over 12 min |
| ----------------------- | ------- | ------- | ------- | ------- | ------- | ---------------- |
| 48:40:54:53:65 (before) | 7.9     | 7.4     | 8.6     | 5.9     | 10.9    | 43%              |
| 52:48:62:65:53 (chosen) | 8.1     | 8.2     | 8.1     | 8.2     | 7.9     | 16%              |
| Six shards, balanced    | 6.8     | 6.8     | 6.8     | 6.7     | 6.8     | Almost none      |

The table was made before CI had run the 16 new journeys that aren't skipped. It counts them with the median
of four runs in the container, times 1.74, about 1.8 minutes in all. In the first full run (51886188822) the
new and changed journeys took 1.58 times as long as in the container, corrected for the speed of each runner,
so the guess was a little high and the weights stay. The five jobs took 8.0, 8.1, 9.5, 9.9 and 8.8 minutes.
The last column comes from the model above, with the 30 runner speeds of the six runs, and has the same
limits. With 8.6 minutes a shard as the limit, as above, about 2.5 minutes of new tests still fit.

### Note 2026-12-27: the reef journeys on slow frames

Changed on 2026-12-27 (ADR 0018): the job also runs `reef.spec.ts` with its touch specs, and holds whole frames of
100 ms. The shell check rejects anything below 100. The trench journey in `reef.spec.ts` failed at 66 ms a frame
once the slow start was gone, and normal CI showed it only as a pass on a retry (ADR 0017). In the container the
three worlds took 5.9 and 4.8 minutes at 100 ms, as two shards side by side. A test in `scripts/` fails when one of
the spec files is renamed. The log has the frame time of each journey.

On GitHub three runs in a row on 4fc9bff were green (run 52078593176, attempts 1 to 3): 59 passed and 8 skipped each
time, in 10.7, 10.7 and 10.2 minutes. The longest of them times 1.44, the slowest runner seen, is about 15.4 minutes,
so the limits of 22 and 30 minutes stay.

### Note 2026-12-27: the King Karrot journeys on slow frames

The nightly run also covers `king.spec.ts` with its touch spec, in a second job beside the first. Two journeys in that
file failed at 100 ms a frame until #78 repaired them, and until now no regular run checked them at that speed.

In the container each journey ran twice at 100 ms: 50 passed, 4 skipped, none failed. One pass takes 7.6 minutes, as
the sum of two shards side by side. The three worlds took 10.4 there, the sum of their test times in the full suite
run at 100 ms for PR #79 (b7ab6e6). The 5.9 and 4.8 minutes in the reef note are from an older run. In one job that is
18 minutes, and times 1.44, the slowest runner seen, about 26, past the global timeout of 22 minutes. Raising the
limits would also work, but the run would take longer and one report would hold both. Two jobs need no new limit:
about 11 minutes for King Karrot on the slowest runner. The first run on GitHub (52129036480, 85b119f) took 7.4
minutes of tests for King Karrot and 11.0 for the three worlds. Times 1.44, that is about 10.7 and 15.8, both under
the limit.

- **By file, not `--shard`,** so the job's name says which part failed.
- **One frame time journey.** It is in `candy.spec.ts`, so it guards the first job only. The second has the shell check
  and the frame time of each journey in its log.
- **`fail-fast: false`,** so a failure in one job doesn't stop the other.

## Amendment 2026-12-29 (sixth): every run on `main` finishes

Status: accepted (user, 2026-12-29).

### Context

Two rules worked against each other. A newer push to a branch cancelled the older `CI` run, and a push to `main`
that changes only docs skips the journeys. #89 changed code. #90 changed docs and was merged nine minutes later,
while the journeys of #89 still ran on `main`. Run 52412986500 was cancelled, and run 52414281289 skipped the
journeys. No run on `main` finished them for that code.

It did no harm. The last commit of #89 has the same files as its merge commit, and the journeys passed on it (run
52411175582). That doesn't hold when `main` moves between a PR's own run and its merge.

### Options

| Option                                                       | Result                                                                                                                                                                                    |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. Wait for `main` before a docs merge                       | No change to CI, but someone has to remember it                                                                                                                                           |
| 2. `cancel-in-progress: false` on `main`                     | By default GitHub keeps one waiting run in a group, so a third quick merge drops the second. Each run also waits for the last                                                             |
| 3. A concurrency group for each run on `main` (chosen)       | Every run finishes, side by side                                                                                                                                                          |
| 4. Compare a docs push with the last green run, not the push | Also right, but more logic in `scripts/ci-changes.sh`                                                                                                                                     |
| 5. One group for `main` with `queue: max`                    | Up to 100 runs can wait, so none is dropped, but each waits for the last. It can't be combined with `cancel-in-progress: true`, so `main` and pull requests would need different settings |

### Decision

In `ci.yml` the group is `github.run_id` on `main` and `github.ref` everywhere else. A pull request keeps its rule: a
newer push cancels the older run. `Slow frames` and `PR title` don't change. A test in
`scripts/ci-changes.test.mjs` holds the setting.

### Consequences

- Two quick merges of code run the journeys twice at the same time. Runners are free for a public repo, and a full
  run uses at most 6 at once (`check` and five shards), but some jobs may wait for a free one.
- Only a real pair of quick merges on `main` shows that GitHub handles the group as meant. The next pair is the check.
