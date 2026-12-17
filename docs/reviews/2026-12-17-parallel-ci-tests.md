# Fix list: PR #19 parallel CI journeys (2026-12-17)

Triage of the PR #19 review. Branch `ci/parallel-tests`. Design: ADR 0011.

3 FIX NOW, 2 FIX LATER, 1 REJECT. Security PASS with notes only. Code review CONCERNS on the
time estimates and the balance rule in the docs. No privacy or security FAIL.

Finding ids refer to the review: code #n, sec note n. Fix ids are P1 to P3. The run measured on
CI: 10.5 minutes wall time, 30 tests a shard, 5.8, 7.2 and 9.5 minutes of tests (6.6 to 10.2
minutes a shard job with set-up), balance 1.64. The failure check passed and the temporary
failing journey is removed.

## FIX NOW

### P1. Measured times and a slow-runner estimate (code #1)

- Owner: architect (docs, done in this triage) and the user (`.github/workflows/ci.yml` line 56)
- Files: `docs/decisions/0011-parallel-ci-tests.md`, `.github/workflows/ci.yml` (comment only)
- Fix: the ADR records the measured figures and the estimate for a slow runner: the old 28.9
  minute run scaled by the slowest shard's share (9.5 of 22.5 minutes) gives about 12 minutes of
  tests on the slowest shard, about 13 with set-up. Updated in the fullyParallel section, Shard
  count, the `check` section, the time limits table, Consequences and a new Result section. The
  20 minute shard limit stays. The ci.yml comment is replaced by the user with the line in the
  architect's report. No other workflow change.
- Check: no "5 to 10", "8 to 13", "up to 10" or "about 3 minutes" of set-up left in ADR 0011 or
  ci.yml.

### P2. Absolute limit instead of the 1.5 times balance rule (code #2)

- Owner: architect (done in this triage)
- Files: `docs/decisions/0011-parallel-ci-tests.md`, `docs/spec/deployment.md`
- Fix: revisit the shard count when the slowest shard goes over about 12 minutes of tests or the
  whole run over 15 minutes. The ADR records the 1.64 ratio and its cause: Playwright gives each
  shard a run of consecutive tests, so the long journeys bunch onto one shard. The acceptance
  check item 2 uses the absolute limits. deployment.md states the rule.
- Check: no "1.5 times" left in ADR 0011.

### P3. Ragged line breaks (code #7)

- Owner: architect (done in this triage)
- Files: `docs/spec/deployment.md` (Continuous integration), `docs/STATUS.md` (the
  `ci/parallel-tests` TODO)
- Fix: rewrapped while applying P1 and P2. The user runs Prettier.
- Check: `pnpm format` leaves both files unchanged.

## FIX LATER (added to docs/STATUS.md)

| Id         | Finding                                                                                | Reason to wait                                                              |
| ---------- | -------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| sec note 1 | If `e2e` becomes a required check, a gate skipped by a cancelled run counts as passing | No required checks exist (GitHub Free, private repo). Fix before requiring  |
| sec note 2 | Editing the PR description (`edited` trigger) now starts three shards                  | Trigger predates this PR. Costs minutes only. Needs its own workflow change |

Both are also in ADR 0011, Consequences.

## REJECT

- code #3: with no blob artifacts, `merge-reports` fails and the gate still fails, with a less
  clear message. The run is red either way, which is the job of the gate.

## Questions for the user

None. Findings code #4 to #6 were not in the summary passed to the architect. Triage them here if
the full report has any.
