# Fix list: five shards for the browser journeys (2026-12-26)

Triage of docs/reviews/2026-12-26-ci-fifth-shard.md (`ci/fifth-shard`, PR #65, at 757c9c9).
**Approved by the user on 2026-12-26: F1 to F5 and the rejection.** F1 uses 1.44, the slowest speed
measured, instead of 1.43 worked out from the job times.

The report has 13 findings (2 medium, 11 low). Three pairs say the same thing, which leaves 10: 9 FIX NOW,
0 FIX LATER and 1 REJECT. The fixes are five small steps, F1 to F5. The weights and the number of shards
stay. The architect read the files and ran nothing.

## Question for the user

1. **May F1 to F5 go ahead?** Recommended: yes. They change docs and one comment in `ci.yml`.

## Decisions

| Finding          | Severity | Decision | Reason                                                                                                                   |
| ---------------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| code #1, perf #1 | medium   | FIX NOW  | True. The model can't draw a runner slower than those seen, so "Almost none" says little about real runs (F1)            |
| code #2, perf #6 | low      | FIX NOW  | True. With five weights set, a command for four shards stops with an error. Two more such lines found (F2)               |
| code #3          | low      | FIX NOW  | True. The last PR #59 run is in no file, and it shows how much one shard can change between two runs (F3)                |
| code #4          | low      | FIX NOW  | The unknown cause is worth a sentence. The proof figures are in the text of PR #64, so a pointer is enough (F4)          |
| code #5          | low      | FIX NOW  | True. It reads as today's count (F4)                                                                                     |
| code #6, perf #5 | low      | FIX NOW  | True. About 39 minutes of tests and five set-ups of 0.6 make 42 (F5)                                                     |
| perf #2          | low      | FIX NOW  | True. The means show shard 5 as the longest, and the medians hide it (F1)                                                |
| perf #3          | low      | FIX NOW  | True. The model reads low against the seven real runs. Two sentences (F1)                                                |
| perf #4          | low      | FIX NOW  | True. The ADR should say how much the suite can grow (F1)                                                                |
| tests #1         | low      | REJECT   | No false pass. The fixed five makes a change of count deliberate, and the edit is one line. The report calls it optional |

Security has no findings, and the privacy lens was skipped. Nothing here changes what the game stores or
sends.

## Steps for this PR

Owner of all five: main session.

### F1. The estimates in the fifth amendment (code #1, perf #1, #2, #3, #4)

File: `docs/decisions/0011-parallel-ci-tests.md`, the fifth amendment.

**Options, the table.** In the rows for 5 and 6 shards, "Almost none" becomes "Almost none, see below".

**Options, after the table.** Add:

```markdown
**What the estimates can't show.** No made-up run has a runner slower than the slowest of the 28 seen,
which took about 1.43 times as long (worked out from the job times). For five shards that is about
7.9 x 1.43 + 0.6 = 11.9 minutes, so the model can hardly pass 12. "Almost none" therefore says little about
real runs. A slightly slower runner, a retry or one long new journey can still take a shard past 12 minutes.

The model also reads low. For 48:50:75:74 it gives a typical slowest job of 12.5 minutes and 76% of runs
over 12. The seven real runs have a median of 13.2 and six of seven over 12. They are also the runs the
speeds came from, so this is no independent check, and seven are too few to say how far off it is.

**How the times were counted.** A retried test counts the time of all its tries, and the 9 tests that are
always skipped count as 0. The runner speed of a shard job is the median, over its tests of more than 2 s,
of the test's time divided by its median over the seven runs. The script wasn't kept. The logs can be
downloaded again with the run ids above, for as long as GitHub keeps them.
```

**Decision, the first paragraph.** Replace it with:

```markdown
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
```

**Check:** `pnpm format`, then `pnpm format:check`. The medians add up to 39.2 and the means to 39.8.

### F2. Instructions that still say four shards (code #2, perf #6)

File: `docs/decisions/0011-parallel-ci-tests.md`.

Line 86, the sentence that starts "If that isn't possible", becomes:

```markdown
If that isn't possible, mark only that group with `test.describe.configure({ mode: 'serial' })` and check
with `--list --shard=N/5`, and `PWTEST_SHARD_WEIGHTS` set as in `ci.yml`, that the group lands on one shard.
```

The note at line 101 becomes:

```markdown
Note (2026-12-26): CI now runs five shards (PR #65). See the fifth amendment at the end. It ran four from
2026-12-21 (PR #36, "Note 2026-12-21: four shards").
```

Line 163: `pnpm test:e2e --shard=2/4` becomes `pnpm test:e2e --shard=2/5`.

The reviewers didn't name the next two lines, but they also tell a reader what to type:

- Line 565, in the note on four shards: "Instructions that name a shard count now use four:" becomes
  "Instructions that name a shard count used four until the fifth amendment:".
- Line 862, in the third amendment: `pnpm test:e2e --shard=2/4` becomes `pnpm test:e2e --shard=2/5`.

The last bullet of the fifth amendment becomes:

```markdown
- **Instructions that name a shard count** now use five: `--list --shard=N/5` and
  `pnpm test:e2e --shard=2/5`.
```

Line 829 (the decision of the third amendment) and lines 961 and 975 (its build steps) stay. They say what
was decided and done then.

**Check:** `grep -nE 'N/4|2/4' docs/decisions/0011-parallel-ci-tests.md` finds only lines about the past: the
note on four shards, the decision of the third amendment and its step L1.

### F3. The missing runs and the first measurement (code #3)

File: `docs/decisions/0011-parallel-ci-tests.md`, the fifth amendment.

**Context.** After the paragraph that starts "Six of the seven", add:

```markdown
Three full runs before these seven, with the same weights, are not in the table. On `main` at 109b94d shard 4
took 13.3 minutes. On the next full run, in PR #59, it took 11.4 and shard 1 took 11.7, so the count started
again (docs/reviews/2026-12-24-feat-boss-speech.md has all four times of both). On the last run of PR #59,
shard 4 took 7.7 minutes and shard 3 took 7.5. The next run on `main`, the first in the table, took 13.2 and
12.2 for the same two shards. One fast run therefore proves little.
```

**At the end of the amendment.** Add this section, and fill in the ten times from run 51869829263 once it has
finished. If a shard failed or was cancelled, use the first green full run instead and change the run id and
the commit.

```markdown
### First measurement

The PR's own run (51869829263 at 757c9c9) is green. Minutes, set-up included, with the time spent on tests
below:

| Measured   | Shard 1 | Shard 2 | Shard 3 | Shard 4 | Shard 5 |
| ---------- | ------- | ------- | ------- | ------- | ------- |
| Whole job  | <job1>  | <job2>  | <job3>  | <job4>  | <job5>  |
| Tests only | <test1> | <test2> | <test3> | <test4> | <test5> |

This is one run, so it doesn't show how often a slow runner comes up.
```

If a whole job took more than 12 minutes, add which shard it was and that it is the first of the two runs in
a row that the rule needs.

**Check:** `pnpm format:check`, no `<` placeholder left in the ADR's new section, and the times match the jobs
of the run on GitHub.

### F4. STATUS (code #4, #5)

File: `docs/STATUS.md`.

**code #4.** The text under "Pit journeys" becomes the one below. First compare the second sentence with the
old item (`git show main:docs/STATUS.md`), because the architect saw only the reviewer's summary of it.

```markdown
Merged as #64 (091b0d1) on 2026-12-25. Both pit journeys clear the level first, so nothing can carry the
hero out of the pit, and they stop at once if the game is paused. How the hero got blue in the failed run was
never reproduced. The figures of the proof runs are in the text of PR #64. The review had 5 findings, all
fixed.
```

**code #5.** Under "CI and tools", "Parallel shards (#19, four since #36)" becomes
"Parallel shards (#19, four since #36, five since #65)".

**This phase.** Once F1 to F5 are done, the `/review` line becomes:

```markdown
- [x] `/review`: 13 findings, 12 fixed and 1 rejected (docs/reviews/2026-12-26-ci-fifth-shard-fixes.md)
```

**Check:** `pnpm format:check`.

### F5. The cost in the `ci.yml` comment (code #6, perf #5)

File: `.github/workflows/ci.yml`, line 87. "the journeys cost about 35 runner minutes" becomes
"the journeys cost about 42 runner minutes". The line breaks stay.

The "about 35" figures in older parts of ADR 0011 stay. They were right for their dates.

**Check:** `pnpm format:check`, and `git diff` shows only this comment changed in `ci.yml`.

## Before the merge

- **Don't push before run 51869829263 has finished.** A newer push to the branch cancels the older run, and
  its times would be lost.
- F1 to F5 done, as far as the user approved them. They can go in one push.
- F5 changes `ci.yml`, so that push runs all five shards again. The last commit must be green with `check` and
  all five `e2e-shard` jobs run and passed, not skipped.
- In the log of `check`, `pnpm check:shards` prints 48, 40, 54, 53 and 65.
- Look for retried tests in the shard logs, above all the first test of each shard, which meets a cold dev
  server.
