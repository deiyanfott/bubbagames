# Fix list: the reef journeys in the nightly run (2026-12-27)

Triage of docs/reviews/2026-12-27-ci-nightly-reef.md (`ci/nightly-reef`, PR #75, at a7ecf2b), with step 9 of ADR 0018.
**Approved by the user on 2026-12-27:** F1 to F4, the one item for later and the three rejections.

The report has 12 findings, 1 medium and 11 low: 8 FIX NOW, 1 FIX LATER and 3 REJECT. No step changes `src/`. The
architect read the files on the local tree and the report, not the branch itself, and ran nothing.

## Questions for the user

1. **May F1 to F4 go ahead, with the one item for later and the three rejections?** Recommendation: yes.
2. **Will you start the second and third run on GitHub yourself (F4)?** It is one command or one click each.
3. **May `king.spec.ts` join the nightly run later, in a PR of its own after PR 3?** Recommendation: yes, once it is
   timed. A yes only adds an item to STATUS.md.

## Decisions

| Finding | Severity | Decision  | Reason                                                                                                       |
| ------- | -------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| code #1 | low      | FIX NOW   | True, same as test #4. ADR 0017 says that normal CI showed the trench fault once, as a pass on a retry (F3)  |
| code #2 | low      | FIX NOW   | True. The old trial figures are replaced, because the setting now means something else (F3)                  |
| code #3 | low      | REJECT    | Optional by the reviewer's own words. The line belongs to a finished build step                              |
| perf #1 | low      | FIX NOW   | True. The three runs decide whether the limits go up (F4)                                                    |
| perf #2 | low      | REJECT    | True, but it asks for no change. A run that hits the limit is red                                            |
| perf #3 | low      | FIX NOW   | True. Solved by the order of work: one push, then no other until the runs are done (F4)                      |
| perf #4 | low      | FIX NOW   | True. One sentence, with the new times (F3)                                                                  |
| test #1 | medium   | FIX NOW   | True, same cause as perf #1. The real times go into ADR 0011 (F4)                                            |
| test #2 | low      | FIX NOW   | True, but with a unit test and not a `--list` step. See below (F1)                                           |
| test #3 | low      | REJECT    | It asks for no test. PRs 3 and 4 are checked at 100 ms in the container before the merge                     |
| test #4 | low      | FIX NOW   | True, same as code #1 (F3)                                                                                   |
| test #5 | low      | FIX LATER | Two `king.spec.ts` journeys fail at 100 ms until PR 3. A PR of its own after that, if the user says yes (F3) |

**Test #2, why not a `--list` step.** It would go into `slow-frames.yml` after `pnpm install`, and could only fail the
night after a rename was merged. A unit test fails in `check`, in the PR that renames the file, and runs without a
push. It doesn't notice a change to the project filters in `playwright.config.ts`.

**Frame times on green runs: print them.** The time is then in the log of every run and every attempt, with nothing to
download. Keeping the report instead needs one line less, but hides the times in a zip file. The report stays for
failed runs only.

Security has no findings, and privacy.md needs no edit.

## Steps for this PR

Start with a merge of `main` (709ccd9 or later) into the branch, not a rebase. In STATUS.md take the side of `main`,
then make the edits of F3. Do F1 to F3 locally and push once.

### F1. The spec names and the frame times (test #2, review of PR #76)

`test-writer`:

- **`scripts/slow-frames.test.mjs` (new).** It reads `.github/workflows/slow-frames.yml` and takes the spec names from
  the `pnpm test:e2e` command. They must be exactly `candy.spec.ts`, `forest.spec.ts` and `reef.spec.ts`, and for each
  one both the file and its `touch-` file must exist in `tests/e2e`. Vitest already picks up `scripts/**/*.test.mjs`.
- **`tests/e2e/fixtures.ts`.** Where the note is added to the report, also write it as one line with
  `process.stdout.write`, because `no-console` is an error. Start the line with "frame time:" and add the journey's
  title. Nothing is printed without `E2E_FRAME_MS`. Update the comment.

**Check,** no push needed:

- `pnpm test` passes. The new test fails when `reef.spec.ts` is taken out of the command, and when `touch-reef.spec.ts`
  is renamed, one at a time, each put back.
- In the container, the frame time journey with `E2E_FRAME_MS=100` passes and `run.log` has the line. Any other
  candy journey without the variable prints none.
- `pnpm typecheck`, `pnpm lint` and `pnpm test:coverage` pass.

### F2. The workflow (ADR 0018, step 9)

`game-dev`, `.github/workflows/slow-frames.yml`:

- `E2E_FRAME_MS: '100'`. In the shell check `-ge 100`, and "must be 100 or more" in its message.
- The top comment says: "Runs the candy, forest and reef journeys with every game frame made to last 100 ms (at most
  10 frames a second, the slowest the rules of play are promised for, ADR 0018)". The rest of it stays.
- The limits stay at 22 and 30 minutes for now (F4).

**Check:** run the `if` lines alone in bash. With the variable unset, 66 and 99 they exit 1, and with 100 they go on.
actionlint runs in `check`.

### F3. The docs (code #1, code #2, perf #4, test #4, test #5)

Main session:

- **`README.md`:** "`slow-frames.yml` runs the candy, forest and reef journeys at 10 frames a second every night."
- **`docs/spec/deployment.md`:** the candy, forest and reef journeys, `E2E_FRAME_MS=100` (at most 10 frames a second),
  and "missing or below 100". Add: "The log has the frame time of each journey, on green runs too."
- **`docs/decisions/0011-parallel-ci-tests.md`:** in the fourth amendment, replace the branch's note of 2026-12-27
  with the text below. The original bullets stay as history.

  ```text
  Changed on 2026-12-27 (ADR 0018): the job also runs `reef.spec.ts` with its touch specs, and holds whole frames of
  100 ms. The shell check rejects anything below 100. The trench journey in `reef.spec.ts` failed at 66 ms a frame
  once the slow start was gone, and normal CI showed it only as a pass on a retry (ADR 0017). In the container the
  three worlds took 5.6 and 4.7 minutes at 100 ms, as two shards side by side. A test in `scripts/` fails when one of
  the spec files is renamed. The log has the frame time of each journey.
  ```

- **`docs/STATUS.md`:**
  - "On `main`" is at 709ccd9. The phase line names the third PR, on `ci/nightly-reef`.
  - Tick PR 2: "Merged as #77 (709ccd9) on 2026-12-27". The line of PR #75 loses "on hold until PR 2 is in".
  - Take out the two sentences on red and green nights before PR 2 and PR #75. Keep the one on "the runner is too
    slow for this check".
  - Take out the open item "Add `reef.spec.ts` to the nightly `slow-frames.yml`".
  - After a yes to question 3, add under CI and build: "Add `king.spec.ts` to the nightly run, in a PR of its own
    after PR 3 of ADR 0018, once it is timed (PR #75 review, test #5)."
  - Add the review line: 12 findings, 8 fixed, 1 for later and 3 rejected.
- **The PR text:** the same correction on the trench journey, the 100 ms, and the new test.

**Check:** `pnpm format`, then `pnpm format:check`. The dash check finds nothing. In README, deployment.md and the
workflow, a search for "66" finds nothing about this job.

### F4. Three green runs in a row (perf #1, perf #3, test #1)

1. The push of F1 to F3 starts run 1. Push nothing more until all three are done, because a push cancels the run.
2. When run 1 is green, the main session gives the user its number. The user types this in the session:

   ```text
   ! gh run rerun <run number>
   ```

   Or on GitHub: Actions, Slow frames, the run, "Re-run all jobs". Both repeat the same commit under the same number.

3. When that one is green, the user does it once more.

**Check,** from the log of each attempt: green, the frame time journey has an average of 99.5 to 110 ms, and Playwright
took under 19 minutes.

- **A journey fails:** don't rerun it to get a green one. Read its frame time, find the cause, and count from one again
  after the repair.
- **"The runner is too slow for this check":** GitHub can't keep the promise of 100 ms. Stop and ask the architect.
  Don't widen the 10%.
- **Any run takes over 16 minutes:** raise the global timeout to 25 minutes (1500000) and the job limit to 35 together,
  also in deployment.md. 16 minutes is about 23 on the slowest runner seen (1.44 times, ADR 0011). The green runs
  still count, because only the limits change.

Then the main session adds the three times to the note in ADR 0011, with one sentence: the longest of them times 1.44
is the estimate for the slowest runner seen. This last push starts a fourth run. It needn't be waited for if only docs
or the limits changed.

## Before the merge

- [x] The user approved this list.
- [x] F1 to F4 done, with three green runs in a row and their times in ADR 0011.
- [x] `/spec-sync` done.
- [x] The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`. The last push changed
      docs only, so the shards ran on the commit before it.
