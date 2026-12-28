# Fix list: King Karrot in the nightly run (2026-12-27)

Triage of `docs/reviews/2026-12-27-ci-nightly-king.md` (branch `ci/nightly-king`, PR #82, reviewed at
85b119f).

**Not approved yet.** Nothing here starts before the user says yes.

10 findings, all low, 8 without the duplicates: 10 fix now, 0 later, 0 rejected. No privacy or security
FAIL. All are comments, docs or a unit test, so they fit in one push.

## Question for the user

May F1 to F3 go ahead? Recommendation: yes. F3 changes the wording of `docs/spec/privacy.md` to match what
the code already does. The game stores nothing new.

## Decisions

| Finding                               | Severity | Decision    | Reason                                                                                    |
| ------------------------------------- | -------- | ----------- | ----------------------------------------------------------------------------------------- |
| code #1: comment in `candy.spec.ts`   | low      | FIX NOW, F1 | There are two jobs now, and the frame time journey runs in only one of them               |
| code #2: v1 key read "once"           | low      | FIX NOW, F3 | The spec is the source of truth for storage, and the code looks for the key on every load |
| code #3: 10.4 minutes has no source   | low      | FIX NOW, F3 | It seems to disagree with 5.9 + 4.8 in the reef note                                      |
| code #4: "no regular run checks them" | low      | FIX NOW, F3 | No longer true once this PR is merged                                                     |
| code #5: "In one" is unclear          | low      | FIX NOW, F2 | One line, and the PR changes this file anyway                                             |
| perf #1: same as code #3              | low      | FIX NOW, F3 | Duplicate                                                                                 |
| perf #2: only a container time        | low      | FIX NOW, F3 | The first GitHub run now gives the real time                                              |
| test #1: `E2E_FRAME_MS` not checked   | low      | FIX NOW, F1 | The King Karrot job has no frame time journey, so a lower value would go unnoticed there  |
| test #2: command only partly checked  | low      | FIX NOW, F1 | A filter, or a matrix entry without specs, would change what runs without a failing test  |
| privacy #1: same as code #2           | low      | FIX NOW, F3 | Duplicate                                                                                 |

## Steps

### F1. Check the whole command and the frame time (`test-writer`)

Files: `scripts/slow-frames.test.mjs`, and one comment in `tests/e2e/candy.spec.ts`.

1. Replace the body of "gives each job its own specs" (test #2):

   ```js
   // Without them the command would run every journey, in that job. The whole command is compared,
   // so a filter such as -g or --project can't be added unseen.
   expect(workflow).toContain(
     'pnpm test:e2e ${{ matrix.specs }} --retries=0 \\\n' +
       '            --reporter=list,html --global-timeout=1320000\n',
   );
   expect(workflow.match(/^ +- group: /gm)).toHaveLength(nightlyJobs().length);
   ```

2. Add one test after it (test #1):

   ```js
   it('runs at 100 ms a frame and refuses less', () => {
     expect(workflow).toMatch(/^ +E2E_FRAME_MS: '100'$/m);
     expect(workflow).toContain('if ! [ "${E2E_FRAME_MS:-0}" -ge 100 ]; then');
   });
   ```

3. Replace the comment above the frame time journey in `tests/e2e/candy.spec.ts` (code #1):

   ```ts
   // Guards the slow-frame job that runs the three worlds (.github/workflows/slow-frames.yml). If the
   // slow-down stopped working, every other journey would pass there at full speed and the job would
   // prove nothing. The King Karrot job has no such check of its own, but uses the same setting.
   ```

**Check:** `pnpm test` passes. Then break `slow-frames.yml` in each of these ways, one at a time, and put
it back each time. The named test must fail:

| Broken copy                                                  | Test that must fail                       |
| ------------------------------------------------------------ | ----------------------------------------- |
| `E2E_FRAME_MS: '66'`                                         | "runs at 100 ms a frame and refuses less" |
| The `E2E_FRAME_MS` line under `env` removed                  | "runs at 100 ms a frame and refuses less" |
| `-ge 66` in the shell check                                  | "runs at 100 ms a frame and refuses less" |
| `--project=gameplay` added after `${{ matrix.specs }}`       | "gives each job its own specs"            |
| `--shard=1/2` added after `--global-timeout=1320000`         | "gives each job its own specs"            |
| A third matrix entry, `- group: extra`, with no `specs` line | "gives each job its own specs"            |

At the end, `git diff .github/` shows nothing but F2.

### F2. Reword the matrix comment (`game-dev`)

File: `.github/workflows/slow-frames.yml`, comment only (code #5):

```yaml
# Two jobs side by side. In a single job, a slow runner could run past the global timeout
# (ADR 0011, note on the King Karrot journeys).
```

**Check:** `git diff` shows only the comment, and F1's tests pass.

### F3. Correct the docs (main session)

`docs/decisions/0011-parallel-ci-tests.md`, note on the King Karrot journeys:

- Code #4: "and no regular run checks them at that speed" becomes "and until now no regular run checked
  them at that speed".
- Code #3 and perf #1: "In an earlier run there, the three worlds took 10.4." becomes "The three worlds took
  10.4 there, the sum of their test times in the full suite run at 100 ms for PR #79 (b7ab6e6). The 5.9 and
  4.8 minutes in the reef note are from an older run."
- Perf #2: add at the end of the same paragraph: "The first run on GitHub (52129036480, 85b119f) took 7.4
  minutes of tests for King Karrot and 11.0 for the three worlds. Times 1.44, that is about 10.7 and 15.8,
  both under the limit."

`docs/spec/privacy.md` (code #2 and privacy #1):

- Line 16, "Read when": "Once, to migrate it to v2" becomes "When progress is loaded, to migrate it to v2 or
  remove a leftover".
- Lines 28 and 29: "is read once to migrate, then removed (see Migration below)." becomes "is looked for each
  time progress is loaded. If it is there, it is migrated or, beside a v2 save, only removed (see Migration
  below)."

**Check:** the new wording matches `migrate` and `loadProgress` in `src/save.ts`, and `pnpm format:check`
passes.

## What to run again

- Before the push: `pnpm test`, `pnpm typecheck`, `pnpm lint` and `pnpm format:check`.
- No container run. No journey, command, setting or game code changes.
- Push F1 to F3 together, once. The push reruns CI in full, and also `Slow frames`, because the PR changes
  `slow-frames.yml`. Let a `Slow frames` run that is under way finish first, since a push cancels it.
- No second review. F1 has its broken copies, and the rest is wording.

## Before the merge

- [x] The user approves F1 to F3 (2026-12-28).
- [x] F1 to F3 are done and their checks pass.
- [ ] `/spec-sync` finds no drift. It also settles the `king.spec.ts` open item in `docs/STATUS.md`, which
      this PR finishes. Its changes go into the same push.
- [ ] CI is green on the last commit.
- [ ] `Slow frames` is green in both jobs on the last commit. It isn't a required check, so look at it by
      hand.
