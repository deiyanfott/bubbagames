# Fix list: nightly run on slow frames (2026-12-24)

Triage of docs/reviews/2026-12-24-ci-slow-frames.md (`ci/slow-frames`, PR #55, at 7e21e77).
**The user approved S1, S2 and the five rejections (2026-12-24).**

There are 10 findings (1 medium, 9 low): five to fix now in two steps, S1 and S2, and five rejected.
The claims behind the fixes were checked by reading the code. Nothing was run.

## Decisions

| Finding  | Decision | Reason                                                                                                                                                                       |
| -------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| tests #1 | FIX NOW  | True. With the variable missing or misspelt the guard journey skips itself, and with `'1'` it compares against 1. The job is green at full speed either way (S1)             |
| code #3  | FIX NOW  | True. One comment (S1)                                                                                                                                                       |
| code #1  | FIX NOW  | True. The sentence leaves out the new workflow (S2)                                                                                                                          |
| code #2  | FIX NOW  | True. The paragraph is about `CI` only and doesn't say so (S2)                                                                                                               |
| code #5  | FIX NOW  | True. A leftover "and" (S2)                                                                                                                                                  |
| code #4  | REJECT   | Only a run by hand with a value under about 17 is affected. S1 stops the job from using one                                                                                  |
| perf #1  | REJECT   | The slowest journey took 28.1 s on GitHub, under the 40 s set as the point to act. On a runner 1.7 times slower that is about 48 s, still inside the 60 s limit              |
| perf #2  | REJECT   | The whole job took 6m30s of its 30 minutes, and the review asks for no change                                                                                                |
| tests #2 | REJECT   | The touch journeys take the slow-down from the same `fixtures.ts`, and a lint rule keeps it so                                                                               |
| tests #3 | REJECT   | The guard journey shows such a break the next night. Until then only this check is affected, not the game. That doesn't justify a slow job on each PR that edits the helpers |

## Steps

### S1. Fail the job when the slow-down isn't set

Owner: `test-writer`. Files: `.github/workflows/slow-frames.yml` and `tests/e2e/candy.spec.ts`.

1. In the workflow, replace the `run` of the journeys step. Its `env` stays as it is:

   ```yaml
   - run: |
       # Without this, a lost or misspelt E2E_FRAME_MS gives a green run at full speed, because the
       # journey that measures the frame time skips itself when the variable is unset.
       if ! [ "${E2E_FRAME_MS:-0}" -ge 66 ]; then
         echo '::error::E2E_FRAME_MS must be 66 or more, or this job proves nothing.'
         exit 1
       fi
       pnpm test:e2e candy.spec.ts forest.spec.ts --retries=0 --reporter=list,html \
         --global-timeout=1320000
   ```

2. In `candy.spec.ts`, above the last `expect` of the frame-time journey, add:
   `// The skip above doesn't narrow the type. Infinity is never reached, and would fail the check.`

The floor is in the command and the value is in `env`, so deleting, misspelling or lowering the `env`
entry leaves the check in place. Only an edit that also removes the check gets past it. A flag set
beside the value could be lost with it. `CI` doesn't run this file, so it stays as it is, and the
journey still skips itself there.

Check, both parts:

- **Bad values fail.** In the container, a script runs the `if` block above under `bash -e`, once per
  case and with no journeys. It exits 1 with the variable unset, with only `E2E_FRAME_MSS=66` set, with
  `1` and with `66ms`. It exits 0 with `66`.
- **The real value gets through.** The PR's own `Slow frames` run is green, with 26 passed and 2
  skipped. If `env` didn't reach the command, this run would be red, so no commit that breaks it on
  purpose is needed.

### S2. Docs

Owner: main session. After S1.

1. `docs/spec/deployment.md`:
   - Line 49: "`CI`, `PR title` and `Slow frames` use separate concurrency groups, so one never cancels
     another. On `main`, a `Slow frames` run by hand and the nightly one do cancel each other."
   - Line 61, after "One journey fails when the frames aren't slowed as asked.": "The job also fails,
     before any journey, when `E2E_FRAME_MS` is missing or below 66."
   - Line 123: "Artifacts:" becomes "`CI` artifacts:".
2. `docs/decisions/0011-parallel-ci-tests.md`, last bullet of the fourth amendment: "**One journey
   measures the frame time** and fails below `E2E_FRAME_MS`. It is skipped in `CI`, where the variable
   is unset. The job's own command fails first when the variable is missing or below 66, so the job
   can't pass at full speed."
3. `docs/STATUS.md`: in line 13, "(ADR 0004, amendment, #51), and a stricter guard" loses its "and".
   Tick "A green slow run on GitHub" with run 51564745186 (6m30s, slowest journey 28.1 s), and add S1 to
   the phase.

Check: `pnpm format:check` passes.

Acceptance for both steps: `pnpm lint`, `pnpm typecheck` and `pnpm format:check` pass, and `CI`
(actionlint included) and `Slow frames` are green on the last commit. No new review round is needed.
