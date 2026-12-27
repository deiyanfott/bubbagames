# Fix list: journeys on slow frames (2026-12-27)

Triage of docs/reviews/2026-12-27-test-slow-frame-journeys.md (`test/slow-frame-journeys`, PR #76, at d153538).
**Approved by the user on 2026-12-27,** all of it, the rejection included.

The report has 18 findings, 5 medium and 13 low: 15 FIX NOW, 2 FIX LATER (both in PR #75) and 1 REJECT. No step
changes `src/`, a workflow or the number of tests. The architect read the code behind the findings and ran nothing.

## Question for the user

**May F1 to F3 go ahead, with the two items for PR #75 and the one rejection?** Recommendation: yes. F1 closes a real
gap: the second half of the swimming journey can pass without a single stroke.

## Decisions

| Finding  | Severity | Decision  | Reason                                                                                               |
| -------- | -------- | --------- | ---------------------------------------------------------------------------------------------------- |
| code #1  | medium   | FIX NOW   | True, same as test #3. A green night can hide PR 2's faults (F3)                                     |
| code #2  | medium   | FIX NOW   | True. This PR makes the sentence false, and the old figures don't say how they were measured (F3)    |
| code #3  | low      | FIX LATER | True. PR #75 edits that file anyway (F3 records it)                                                  |
| code #4  | low      | FIX NOW   | True. One more sentence in the dated note (F3)                                                       |
| code #5  | low      | FIX NOW   | True, same as test #5 (F2)                                                                           |
| code #6  | low      | FIX NOW   | True, but small. See below (F2)                                                                      |
| code #7  | low      | FIX NOW   | True, same as test #6 (F2)                                                                           |
| code #8  | low      | FIX NOW   | True (F2)                                                                                            |
| code #9  | low      | FIX NOW   | True. `hazardSetUp` two lines earlier already sets `hp` to `HP_MAX` (F2)                             |
| code #10 | low      | FIX NOW   | True (F1)                                                                                            |
| code #11 | low      | FIX NOW   | True. Naming the commit is enough (F3)                                                               |
| test #1  | medium   | FIX NOW   | True. The held hero's top is at 118, which already meets the check for 95 or more (F1)               |
| test #2  | medium   | FIX NOW   | True. No stroke starts at the line any more (F1)                                                     |
| test #3  | medium   | FIX NOW   | True, in the docs only. The step to 100 ms stays in PR #75, because before PR 2 it would go red (F3) |
| test #4  | low      | FIX LATER | True that green runs keep no report. PR #75 needs the frame times of its green runs (F3 records it)  |
| test #5  | low      | FIX NOW   | True, same as code #5 (F2)                                                                           |
| test #6  | low      | FIX NOW   | True, same as code #7. A plain catch is enough, because the call only reads one property (F2)        |
| test #7  | low      | REJECT    | Physics never gets a 613 ms frame. See below                                                         |

**A stroke at the line.** The press sets the speed to -330 in the game's update. In the next frame the physics steps
lift the body over the line, the tests' `update` listener runs, and then the game puts the hero back at the line and
sets the speed to 0. So his place can't prove the stroke, but the listener sees the speed: about -324 at 60 Hz and
-292 at 100 ms. It can count strokes at both speeds.

**Test #7.** Phaser replaces a frame over 200 ms with an earlier, shorter one, so about 12 steps run at most (ADR
0017). The speed is then still about -255, well past -100. If a stroke were ever missed, F1 would show it.

**Code #6.** Each hold lasts the full time, but `averageFrameMs` reads its own clock a moment after the hold. A late
first reading makes the average slightly short.

There are no privacy or security findings, and privacy.md needs no edit.

## Steps for this PR

`test-writer` owns F1 and F2. The main session owns F3. Push once, after all three.

### F1. The strokes at the surface (test #1, test #2, code #10)

File: `tests/e2e/reef.spec.ts`. Don't add a test.

- `holdUntilStroke` adds 1 to a counter on `window` (for example `__strokes`) when it lets go.
- The first stroke, from 40 px below the line, stays as it is.
- Replace the five later strokes and the single check after them. In each of the five rounds:
  1. Hold the hero with his top 1 px below the line, at `SEA_SURFACE_Y + 1 - topAboveSprite`. The 1 px keeps
     rounding from putting him over the line before the stroke.
  2. Then reset `__minTop`, so an earlier stroke can't count.
  3. Press ArrowUp, and wait until the counter has gone up (`GAME_WAIT_MS`, `polling: 'raf'`).
  4. `waitFrames`, then check that `__minTop` is at least `SEA_SURFACE_Y - 1`.
- A comment says why the counter is needed: the game puts the hero back in the same frame, so his place looks the
  same with and without a stroke.
- Add `holdUntilStroke` to the header's list of shortcuts. The comment on `STROKE_SPEED` names `SWIM_STROKE` instead
  of -330.

**Check,** in the container: the swimming journey passes 10 of 10 at normal speed and 10 of 10 with
`E2E_FRAME_MS=100`. Then these broken copies, one at a time, never in the repo:

- **Only the later strokes do nothing:** a stroke is ignored when the body's top is less than 20 px below the line.
  The first stroke starts 22 px below and still works. It must fail on the counter, at both speeds.
- No stroke at all: it must fail.
- No `keepBelowSurface`: it must fail on `__minTop`, at both speeds.

If the counter doesn't go up in the unbroken game, stop and ask the architect.

### F2. The frame times and the set-ups (code #5 to #9, test #5, test #6)

Files: `tests/e2e/helpers.ts`, `fixtures.ts`, `candy.spec.ts`, `forest.spec.ts`.

- **Start.** `lastMs` starts at the first `prestep`, and that frame is not held or counted. The comments in
  `helpers.ts` and `fixtures.ts` say that the times are those since the last page load.
- **Teardown.** `frameTimesText` catches a failed `page.evaluate` and returns undefined. The comment says that a note
  for the report must never decide a test.
- **Guard.** The lower check allows a named margin of 0.5 ms, with the reason under code #6. The upper check stays.
- **Set-ups.** Both `hazardSetUp` comments also say that it refills `hp`, clears enemy shots and stops the hero.
- **Second refill.** In "blue does not stop a reindeer or a marshmallow touching the hero", remove `g.hp = max` and
  its `HP_MAX` argument.

**Check,** in the container:

- The guard journey passes 10 of 10 at 66 and at 100. With the hold taken out in a copy, it fails.
- In a copy, a passing journey that closes its page at the end, and one that crashes it (`chrome://crash`), get the
  same result as with `E2E_FRAME_MS` unset.
- The reindeer and marshmallow journey passes 5 of 5 at normal speed. At 100 ms its result is reported.

### F3. The docs (code #1 to #4, code #11, test #3, test #4)

`docs/STATUS.md`:

- After "Until PR 2 is in, the nightly run on `main` can go red in `candy` and `forest`. It blocks nothing." add: "A
  green night proves nothing about the pit edges until PR #75 sets 100 ms, because at 66 ms the faults may not show.
  If the frame time journey fails with 'the runner is too slow for this check', the runner is slow and the game isn't
  at fault."

`docs/decisions/0018-very-slow-frames.md`:

- Context, after the first paragraph, add: "All `E2E_FRAME_MS` figures in this ADR were measured before PR 1, when the
  setting was added to the runner's own time. The two tables hold or state whole frames."
- Under the heading "The six journeys", add: "Line numbers are those of 7d984de."
- "`E2E_FRAME_MS` is added to the runner's own time. In the container 66 gives 79 ms" becomes "Before PR 1,
  `E2E_FRAME_MS` was added to the runner's own time. In the container 66 gave 79 ms", and "100 gives 112" becomes "100
  gave 112".
- At the end of "The nightly run", add: "From PR 1 until PR #75 the nightly run holds whole frames of 66 ms, below the
  70 and 75 ms where the two pit faults show. A green night then proves nothing about pit edges. A frame time journey
  that fails on its upper limit means a slow runner, not a game fault."
- Step 9, add: "Reword the comment at the top of the workflow to 'made to last'. Keep the report, or print the frame
  times, on green runs too." These are the two items for PR #75.

`docs/decisions/0011-parallel-ci-tests.md`, fourth amendment: at the end of the note of 2026-12-27 on the 66 ms, add:
"The journey that measures the frame time now also fails when the average is more than 10% over the setting."

When F1 and F2 are done, add the review line to STATUS.md: 18 findings, 15 fixed, 2 for PR #75 and 1 rejected.

**Check:** `pnpm format`, then `pnpm format:check`. The dash check finds nothing.

## Before the merge

- [x] The user approved this list.
- [x] F1 to F3 done. `git diff d153538 --stat -- src .github` shows nothing.
- [x] `pnpm typecheck` and `pnpm lint` pass, and `pnpm check:shards` lists as many tests as before.
- [x] One run of the candy, forest and reef journeys at `E2E_FRAME_MS=100`. Only the reindeer and fire ant edge
      journeys may fail, because PR 2 fixes them. For any other failure, read the frame time note first, then ask
      the architect.
- [ ] The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.
