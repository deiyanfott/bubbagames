# Fix list: every run on `main` finishes (2026-12-29)

Triage of `docs/reviews/2026-12-29-ci-keep-main-runs.md` (branch `ci/keep-main-runs`, PR #91, reviewed at af152ca).

**Approved by the user on 2026-12-29:** F1 to F3.

Two low findings and two notes: 4 fix now, 0 later, 0 rejected. No privacy or security FAIL. `ci.yml` doesn't
change.

## Question for the user

1. May F1 to F3 go ahead? Recommendation: yes. They are small, and F1 corrects the ADR before it reaches `main`.

## The chosen design stands

A group for each run on `main` is still the best option. `queue: max` would also let every run finish, but one after
another, so each result comes later. It can't be combined with `cancel-in-progress: true`, which pull requests need,
so `main` and pull requests would need different settings. Its one advantage is fewer runners in use at once. That
doesn't outweigh the wait, because runners are free here and one full run needs at most 6.

## Decisions

| Finding                                       | Severity | Decision    | Reason                                                                                  |
| --------------------------------------------- | -------- | ----------- | --------------------------------------------------------------------------------------- |
| coordinator: `queue: max` missing from ADR    | note     | FIX NOW, F1 | Option 2 states a default as if it were the only choice. The ADR must show the real one |
| performance: at most 6 runners for a full run | note     | FIX NOW, F1 | Half a sentence in a section F1 edits anyway. It shows when queueing can start          |
| test #1: only the top-level block is checked  | low      | FIX NOW, F2 | One assertion. A block on a job could cancel runs on `main` again unnoticed             |
| code #1: no open item for the real check      | low      | FIX NOW, F3 | The ADR relies on that check, and nothing else reminds anyone of it                     |

## Steps

### F1. Correct the options in ADR 0011 (main session)

File: `docs/decisions/0011-parallel-ci-tests.md`, sixth amendment. The other option numbers stay as they are.

1. The result of option 2 becomes:

   > By default GitHub keeps one waiting run in a group, so a third quick merge drops the second. Each run also waits
   > for the last

2. New row after option 4:

   > `| 5. One group for main with queue: max | Up to 100 runs can wait, so none is dropped, but each waits for the last. It can't be combined with cancel-in-progress: true, so main and pull requests would need different settings |`

   Put `main`, `queue: max` and `cancel-in-progress: true` in backticks, as in the other rows.

3. The first point under Consequences becomes:

   > - Two quick merges of code run the journeys twice at the same time. Runners are free for a public repo, and a full
   >   run uses at most 6 at once (`check` and five shards), but some jobs may wait for a free one.

**Check:** `pnpm format`, then `pnpm format:check` passes. The Decision section is unchanged.

### F2. Allow only one `concurrency` block (`test-writer`)

File: `scripts/ci-changes.test.mjs`, at the end of "cancels an older run on a pull request, and never one on main":

```js
// A block on a single job could cancel that job on main again.
expect(text.match(/^ *concurrency:/gm)).toHaveLength(1);
```

**Check:** `pnpm test` and `pnpm lint` pass. Then add this under `e2e-shard:` in `ci.yml`, see the test fail on the new
line, and take it out again:

```yaml
concurrency:
  group: e2e-${{ github.ref }}
  cancel-in-progress: true
```

At the end, `git diff .github/` is empty.

### F3. Add the open item (main session)

File: `docs/STATUS.md`, at the end of CI and build:

```md
- [ ] The next time a merge follows a code merge while its `CI` run on `main` is still going, check that both
      runs finish and neither is cancelled. The test only reads the setting (ADR 0011, sixth amendment, and
      PR #91 review, code #1).
```

**Check:** `pnpm format:check` passes.

## Before the merge

- [x] The user approves F1 to F3.
- [x] F1 to F3 are done, their checks pass, and they go up in one push with the review and this list.
- [ ] `/spec-sync` finds no drift.
- [ ] CI is green on the last commit. It includes actionlint, the only automated check of the expression's syntax.

No second review: the fixes are one assertion and text.
