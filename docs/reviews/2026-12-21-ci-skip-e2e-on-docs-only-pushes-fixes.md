# Fix list: skip e2e on docs-only pushes (2026-12-21)

Triage of the review of `ci/skip-e2e-on-docs-only-pushes` (PR #40) against `main` at 2a57376.
Design: ADR 0011, second amendment and its revision, and docs/spec/deployment.md.

3 FIX NOW (C1 to C3, C3 done by the architect in this triage), 1 FIX LATER, 5 REJECT (plus merged duplicates). Code,
security and test quality CONCERNS. Performance and privacy PASS. No privacy or security FAIL.
`pen-tester` was not run (CI only, the user's choice).

Finding ids refer to the review: code #n, security #n, perf #n, tests #n, privacy #n. The stale
deployment.md paragraph is one item across all five lenses (code #1, #2, security #4, perf #5,
tests #7, privacy #1). The `at` prefix is one item (code #5, #6, security #3).

Order: game-dev does C1, then test-writer does C2 against the script from C1. The acceptance
reruns below come after both are pushed. No coverage threshold may go down.

## FIX NOW

### C1 (done, 1f6e4e8). Move the `changes` logic into a script and harden it (tests #1 script side, code #4, #5, #6, #7, #8, security #1, #2, #3, tests #5 local run)

- Owner: game-dev
- Files: new `scripts/ci-changes.sh`, `.github/workflows/ci.yml`, `.github/workflows/pr-title.yml`
- Fix:
  - tests #1: move `code_files`, the base-tip block, `incremental()` and the whole-PR and push
    diffs from the `diff` step into `scripts/ci-changes.sh`. The step runs
    `bash scripts/ci-changes.sh` with the same `env` as today and nothing inlined. The script
    reads only env, git and `gh`, and writes `code`, `reason`, `run_url` and `base_tip` to
    `$GITHUB_OUTPUT`. No behaviour change beyond the items below.
  - code #8: the hex pattern `^([0-9a-f]{40}|[0-9a-f]{64})$` is defined once at the top of the
    script. The repo uses SHA-256 object names (64 hex), and 40 stays accepted.
  - security #1: the run lookup also emits `.head_repository.full_name` (static jq program) and
    bash skips any run whose value isn't the PR's head repository, passed in env from
    `github.event.pull_request.head.repo.full_name` and checked against `^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$`.
  - security #2: print file names with a fixed prefix (`sed 's/^/  /'`) so a path can't start a
    workflow command. Already on `main`, but the line moves in this PR anyway.
  - code #4: the "Keep the base tip record" step gets `continue-on-error: true`, plus
    `overwrite: true` if v7.0.2 supports it (it should, check the action's `action.yml`).
  - code #5, #6, security #3: drop the `CI, base <ref> at ` prefix branch from the
    `pr-title.yml` guard, so it is a plain equality, and fix its comment. Remove the PR #40
    history note at `ci.yml:11-14`.
  - code #7: the gate comment says it also passes when "a docs-only push followed a verified
    green run".
  - tests #5: run actionlint (which runs shellcheck on `run:` blocks) and shellcheck on
    `scripts/ci-changes.sh` locally, through a container image pinned by digest. Ask the user
    before installing anything on the host.
- User decision (2026-12-21): actionlint and shellcheck are skipped for C1, with no install and no
  container. The check below drops them here. The FIX LATER item to run them in CI stays.
- Check: `pnpm lint`, `pnpm test` and `pnpm test:hooks` pass. actionlint and shellcheck report
  nothing, and their output goes in the PR description.

### C2 (done, 3c7923d). Commit the harness as a Vitest test (tests #1 test side, #2, #3, #4, #5 output wiring)

- Owner: test-writer, after C1
- Files: new `scripts/ci-changes.test.mjs` (Vitest already picks up `scripts/**/*.test.mjs`, as
  `scripts/check-docker-versions.test.mjs` shows)
- Fix: each case builds a temporary repository with `git init --object-format=sha256`, real
  merge commits built as `actions/checkout` does (`HEAD^1` the base tip, `HEAD^2` the PR head),
  a stub `gh` first on `PATH` that answers from a per-case fixture and records its calls, and a
  temporary `GITHUB_OUTPUT`. Assert `code`, `reason`, `run_url` and whether `base_tip` is
  written, and the log line for each fall-back. Cases:
  - Positive: a docs-only push after a green run with `e2e` success and a matching
    `ci-base-<tip>` (`reason=incremental`). The chain case, where the earlier run was itself an
    incremental skip. The whole-PR docs-only case (`reason=whole-pr`).
  - tests #2, each `code=true`: action `opened` and `reopened`. `before` all zeros. `before`
    missing from the clone. A push mixing docs and code. Run success but `e2e` failure or no
    `e2e` job. A `gh` error on one run and a later run that matches (proves `continue`). A
    non-numeric run id. An artifact name that only matches as a prefix or suffix of
    `ci-base-<tip>`. A run from another head repository (C1 security #1). 40-hex inputs are
    accepted, a 39 or 41 character value isn't.
  - tests #3: no `base_tip` for a non-merge HEAD, an octopus merge, a `HEAD^2` that isn't the PR
    head, and `EVENT=push`.
  - tests #4: a push event with a 64-zero `before` gives `code=true`. A normal push range keeps
    the old diff result for both a docs-only and a code range.
  - A file name starting with `::` is printed with the prefix (C1 security #2).
  - tests #5 wiring: read `ci.yml` as text and check that the `changes` job outputs map `code`,
    `reason` and `run_url` from the step, and that the upload step's `if:` and `name:` read
    `steps.diff.outputs.base_tip`.
- Time: no network. Each case under 2 s, the file under 20 s.
- Check: `pnpm test` passes with the new file. Breaking the `grep -qxF` match to a prefix match
  (`grep -q`) makes the prefix case fail, and removing the head repository check makes that case
  fail (try each once by hand, then revert).

### C3. Spec, ADR and STATUS (code #1, #2, #3, #9, #10, security #4, perf #5, tests #7, privacy #1)

- Owner: architect (done in this triage)
- Files: `docs/spec/deployment.md`, `docs/decisions/0011-parallel-ci-tests.md`,
  `docs/STATUS.md`, `.claude/skills/codebase-overview/SKILL.md`
- Done:
  - deployment.md describes the merge commit's first parent, the `ci-base-<tip>` artifact with
    30-day retention, the same-repository filter, `CI, base <ref>` as the only title, the guard
    as an exact match, the script and its test, and that the guard also has `actions: read`.
  - ADR 0011: the expired-artifact sentence reworded (code #9). The gate message is described
    rather than quoted, with the exact text left to `ci.yml` (code #10). The `at` prefix
    paragraph and a new "Review fixes" paragraph record C1's decisions.
  - STATUS: the PR #40 entry is current state (steps 1 to 8 passed on 2026-12-21, step 9 after
    the merge), the stale rebuild instruction and the post-merge `at` cleanup item are gone, and
    C1, C2 and the reruns are listed.
  - codebase-overview: `scripts/` names `ci-changes.sh`.
- Check: `/spec-sync` before the merge finds no drift on these points.

## Acceptance reruns on PR #40 after C1 and C2

C1 changes `ci.yml` and `pr-title.yml` again, but not what they decide. The cheapest set that
proves the moved script still works live, with run links in the PR description:

1. Step 1, on the push that carries C1 and C2 (code, so it is free): the shards run, `e2e` green,
   title `CI, base main`, and the run lists `ci-base-<64 hex>` equal to the merge commit's first
   parent.
2. Step 2: push a docs-only commit. Shards skipped, `e2e` green, the log names the step 1 run.
   This is the only live proof that the script's `gh` lookup, the head repository filter and the
   output wiring work together.
3. On the step 2 run, "Re-run all jobs" once: `e2e` stays green and the upload step doesn't turn
   it red (code #4). About a minute.
4. The description part of step 8: edit the PR description, `pr-title` green with the plain
   equality guard.

Steps 3 to 7 and the retarget part of 8 test git topology and the base tip, which C1 moves but
doesn't change, and C2 covers each of them offline. Step 9 stays after the merge.

## Decisions

- Script, not inline (tests #1): about 80 lines of fail-closed bash that only live runs had
  tested can't stay untested. Bash over Node keeps the diff to a move. See ADR 0011, "Review
  fixes".
- Same-repository filter now (security #1): one field and one comparison, and it makes the ADR's
  "a commit already in this PR" argument hold without relying on tree identity.
- Drop the `at` prefix now (code #5): the guard only reads the newest run for the current head,
  and every head since the revision has the plain title, so the branch is already dead. C1 pushes
  a new head anyway.
- Upload non-fatal (code #4): the ADR says doubt only ever leads to running the journeys. A lost
  record does exactly that on the next docs push, so it must not fail CI.
- actionlint locally now, in CI later: adding it to `check` needs a pinned binary or image and is
  its own change to the `check` job.

## FIX LATER (added to docs/STATUS.md)

| Id            | Finding                                   | Where it goes                                   |
| ------------- | ----------------------------------------- | ----------------------------------------------- |
| tests #5 rest | actionlint and shellcheck don't run in CI | Own PR: the `check` job, pinned binary or image |

## REJECT

- perf #1: 3 to 10 s per PR run for the upload, against about 6 minutes saved per docs push.
- perf #2: the worst case of 41 API calls stays well inside the 5-minute timeout and the rate
  limit, and the usual case is 3.
- perf #3: no new cost, the reviewer says so.
- perf #4: a gain, not a finding.
- tests #6: after C1 the guard is one string equality, and the step 8 rerun covers it live.
- code #2, security #4, perf #5, tests #7, privacy #1 as separate items: merged into C3.
- code #6 and security #3 as separate items: merged into C1 with code #5.
- tests #3, #4 as separate items: merged into C2.
