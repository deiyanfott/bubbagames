# Fix list: balanced shards and the e2e gate (2026-12-23)

Triage of docs/reviews/2026-12-23-ci-rebalance-and-gate.md (PR #48, `ci/rebalance-and-gate` at
9707e14). Plan: ADR 0011, third amendment.

Of 25 findings, 21 are FIX NOW, 3 are FIX LATER and 1 is WON'T FIX. Two of the 21 leave a part for
later (sec #3) or a part not done (tests #6). Nothing waits for the user. Code quality, performance
and privacy PASS. Security and test quality CONCERNS. No lens failed.

Ids refer to the report: code #n, sec #n, perf #n, tests #n, privacy #n. Each was checked by reading
the files. Nothing was run for the triage. Playwright was read in 1.66.0, the version installed
locally. The lockfile has 1.66.1, so run `pnpm install` before M1.

Order: M1, M2, M4, then M5. M3 is done with this triage. `scripts/`, `.github/` and
`playwright.config.ts` count as code, so everything goes in one push, for one full CI run.

## FIX NOW

### M1. Workflow, scripts and Playwright config

Findings: sec #1, #4, perf #1, #7, tests #2, #3, privacy #1, and the comment in sec #3.

Owner: `game-dev`. Files: `scripts/ci-changes.sh`, `scripts/check-shards.sh` (new),
`scripts/README.md`, `.github/workflows/ci.yml`, `playwright.config.ts`, `package.json` (one
script line).

1. **Renames (sec #1).** `git diff --no-renames --name-only` in both places in `ci-changes.sh`.
   The old path of a moved file is then listed too, so moving code into `docs/` counts as code.
2. **File names in the log (sec #4).** Print `- ` before each name in place of two spaces. That the
   runner trims leading spaces is from memory, so the comment says the prefix stops a line from
   starting with `::`, and claims no more.
3. **Lint step (perf #1).** `timeout-minutes: 2` on the step, and `--connect-timeout 10` and
   `--max-time 30` on both `curl` calls, so a stalled download is retried and not only cut off.
4. **Gate comment (sec #3).** The comment above `e2e` in `ci.yml` says a forced cancel may still
   skip the job.
5. **Playwright config (perf #7, tests #2, privacy #1).**
   - The comment says `fullyParallel` splits by test and the weights in `ci.yml` do the balancing.
   - `forbidOnly: !!process.env.CI`.
   - `captureGitInfo: { commit: false, diff: false }`. The name and shape are in the types and code
     of 1.66.0, and `pnpm typecheck` checks them against 1.66.1. This drops the names, emails and
     diff. Playwright still stores the PR's title and number on GitHub Actions, which are public
     and have no switch here.
6. **Shard lists (tests #3).** `scripts/check-shards.sh`, run as `pnpm check:shards` in `check`,
   after `pnpm build`.
   - It reads the shard total and the weights from `ci.yml`, and stops when either is missing.
   - It runs `pnpm exec playwright test --list --reporter=list` once for the full suite and once
     for each shard with the weights set. A failed command fails the check.
   - It keeps the lines that name a test, sorts them without removing duplicates, and compares the
     full list with the shard lists joined together. A missing test and a repeated one both show
     as a difference. An empty full list fails.
   - The counts aren't fixed, or every new journey would break it.
   - `--list` only loads the test files. It starts no web server and no browser, so `check` needs
     no new download. The time wasn't measured. If the step takes more than 60 s on CI, take it
     out of this PR, report it, and keep the check by hand.

Acceptance: `pnpm format:check`, `pnpm lint` and `pnpm typecheck` pass, and the lint step passes on
CI. `pnpm check:shards` passes and finds 230 tests. By hand, then reverted: a `test.only` with
`CI=1` makes `pnpm exec playwright test --list` fail.

### M2. Unit tests

Findings: sec #1, #4, tests #1 to #6, code #4, privacy #1.

Owner: `test-writer`, after M1. Files: `scripts/ci-changes.test.mjs`, `scripts/e2e-gate.test.mjs`,
`scripts/check-shards.test.mjs` (new).

1. **Renames (sec #1).** One case for each path, with `git mv` of a code file into `docs/`. Keep
   them apart, because fixing one diff can hide the other:
   - Whole PR: action `opened`, and the move is the only change in the PR.
   - Incremental: an earlier code commit, then a push with only the move, with a matching green run.
2. **Prefix (sec #4).** The `::warning::` case expects `- ::warning::boom.ts`.
3. **Shard job (tests #1).** No `continue-on-error` in the job and no `exclude:` in the matrix.
   Exactly one step runs `test:e2e`. Its `run` line is exactly
   `pnpm test:e2e --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}`, it has no `if`, and
   the weights are in its own `env`. `test:e2e` in `package.json` is exactly `playwright test`.
4. **Required names (tests #4, code #4).** Over every `.yml` and `.yaml` file in
   `.github/workflows`, work out each job's check name: its `name:` without quotes, or its id.
   `check` and `e2e` appear once, in `ci.yml`, and `pr-title` once, in `pr-title.yml`. This
   replaces the test for `typescript-7-watch.yml`.
5. **Lint step (tests #5).** The step exists, `sha256sum --check --strict` comes before the first
   `tar`, both linters are called, the step has a time limit, and `check` has no
   `continue-on-error`.
6. **`jobs()` (tests #6).** It finds exactly `check`, `changes`, `e2e-shard` and `e2e` in `ci.yml`.
   Compare the decisions in the contract test without regard to key order. The other strict text
   matches stay: they fail loudly, and a YAML parser is a new dependency.
7. **Config (tests #2, privacy #1).** `playwright.config.ts` keeps `forbidOnly` on in CI, and
   `commit` and `diff` off.
8. **`check-shards.sh` (tests #3).** With a stub `pnpm` on `PATH`: green for a full split, red for
   a missing test, a repeated test, an empty list, a failed command and missing weights. `check`
   runs it, with no `if`.

Acceptance: `pnpm test:coverage` passes with no threshold lowered. By hand, each of these fails a
test and is then reverted: no `--no-renames` on either diff, one at a time, `continue-on-error` on
the shard job, a fixed `--shard=1/4`, `|| true` after the command, a job named `e2e` in another
workflow, and `tar` before the hash check.

### M3. Docs

Findings: code #2, #5, sec #2, #3, perf #4, #5, and the record of perf #2 and #3.

Owner: architect. Files: `docs/`. Done with this triage.

- [x] ADR 0011: 9.5 min is the slowest shard by each journey's own time, and 9.4 came from the
      average for each file (code #2, perf #4).
- [x] ADR 0011 and docs/STATUS.md: the advice for fork PRs names every file that decides what runs,
      not only the workflows (sec #2).
- [x] ADR 0011 and docs/spec/deployment.md: a forced cancel may still skip the gate. It is an open
      item in docs/STATUS.md (sec #3).
- [x] docs/spec/deployment.md: the times of both weighted runs (perf #5).
- [x] ADR 0011: why the weights stay for now (perf #2, #3). Proof step 4 is recorded.
- [x] docs/STATUS.md: the L1 line is wrapped (code #5), and the later items are listed.

### M4. The testing rule

Findings: code #1, tests #7, #8.

Owner: main session. File: `.claude/rules/testing.md`.

1. Take the "New code in each PR" row out of the table. The bullet below it already covers new code.
2. The bullet adds that shell scripts aren't counted, so each needs its own tests.
3. Add `**/*.test.mjs` to the paths.

The optional test that pins the thresholds isn't worth it. A lowered threshold shows in the diff of
one short file, and the rule already forbids it.

Acceptance: `pnpm format:check` passes, and the rule loads when a `.test.mjs` file is edited.

### M5. Close

Owner: main session, after M1, M2 and M4.

1. With `check:shards` in place, replace the check by hand after a Playwright bump in ADR 0011
   (the "Checked" bullet) and docs/spec/deployment.md (the shard paragraph and the `check` row).
   Add it to the list of checks in `README.md`.
2. Run `/spec-sync`, then push everything at once.
3. Record the run's shard times in ADR 0011, Results. That docs-only push skips the journeys.

Acceptance: `check`, `e2e` and `pr-title` are green on the last commit, the four shards add up to
230 tests, and `/spec-sync` reports nothing for this PR.

## THE USER DECIDES

Nothing. The edits to `ci.yml` still need the usual approval.

## FIX LATER

In docs/STATUS.md.

- **Code #3, "every response" in `public/_headers` and `wrangler.jsonc`.** With the `_headers` 404
  item, because the right wording depends on the answer. The comments in `production.spec.ts` and
  `serve-dist.mjs` describe the local server and are right.
- **Perf #2, #3, the weights.** The main session fitted four full runs (888 timings). Runner speed
  can't be separated from what a shard holds: the fit says shard 4 is the heaviest, the raw times
  say shard 3. New weights now would be a guess. Look again after more full runs, or at the 12
  minute trigger.
- **Sec #3, the forced cancel itself.** Try it once on a PR and see whether `e2e` ends as skipped.

## WON'T FIX

- **Perf #6, the gate also runs after a cancel.** That is how the gap is closed. It costs 0.1 to
  0.2 min for each replaced run, and the job is limited to 5 min.
