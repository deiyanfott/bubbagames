# Fix list: pit edges on slow frames (2026-12-27)

Triage of docs/reviews/2026-12-27-fix-edges-on-slow-frames.md (`fix/edges-on-slow-frames`, PR #77, at 91f8f48).
**Approved by the user on 2026-12-27:** F1 to F3, the one rejection, and the repair of the two `king.spec.ts` journeys
in PR 3 if the measurements show a test fault. The row in the codebase overview was approved before.

The report has 8 findings, 1 medium and 7 low: 7 FIX NOW, 0 FIX LATER and 1 REJECT. No step changes how the game
plays or adds a journey. The architect read the code behind the findings and ran nothing.

## Questions for the user

1. **May F1 to F3 go ahead, with the one rejection?** Recommendation: yes.
2. **May PR 3 also repair the two `king.spec.ts` journeys that fail at 100 ms?** Recommendation: yes, once the
   measurements at the end of this list show that the tests are at fault.

## Decisions

| Finding | Severity | Decision | Reason                                                                                                         |
| ------- | -------- | -------- | -------------------------------------------------------------------------------------------------------------- |
| test #1 | medium   | FIX NOW  | True. `enemies.ts` isn't counted, and no test in normal CI fails when `fireant` or `crab` leaves the list (F1) |
| code #1 | low      | FIX NOW  | True. See below (F1)                                                                                           |
| code #3 | low      | FIX NOW  | True. The style rule asks for the reason (F1)                                                                  |
| test #2 | low      | FIX NOW  | True. With 10 frames the 0.5 ms margin covers a first reading 5 ms late, with 30 frames 15 ms (F2)             |
| test #3 | low      | FIX NOW  | The comment is out of date and gets corrected (F2). The report note stays as it is, see below                  |
| code #2 | low      | FIX NOW  | True. There are three such tables now (F3)                                                                     |
| perf #2 | low      | FIX NOW  | True. Only the wording is off (F3)                                                                             |
| perf #1 | low      | REJECT   | Nothing to fix. The reviewer says to keep the shard weights. F2 adds about 2 s to the estimated 10 to 12 s     |

**Code #1, when the enemy turns.** Say the guard stops an enemy during the steps of frame 1. The update of frame 1
still reads `this.x` from before those steps, so it can send the enemy at the pit again. The step check runs only
after a step has moved the body, so without the second call the next step would carry it over the edge. The second
call stops it. The update of frame 2 sees the new place and turns it. So it turns one update later at most, as the ADR
says ("stands still for a frame").

**Test #3, the report note.** Showing it without `E2E_FRAME_MS` would add a page call at the end of every journey in
normal CI, for one journey that already checks its own frame time.

Security and privacy have no findings, and privacy.md needs no edit.

## Steps for this PR

`test-writer` owns the test files, `game-dev` the files in `src/`, and the main session F3. Push once, after all three.

### F1. The list of enemies that turn (test #1, code #1, code #3)

1. **`test-writer`, `src/game/step-guard.test.ts`.** Add a test over every key of `ENEMY_TEX` (`src/game/level.ts`, a
   record over all kinds): `turnsAtEdge` is true for exactly `crab`, `fireant` and `reindeer`. Above `as LevelDef`,
   add a comment: the cast is safe because `solidAt` reads only `segs`.
2. **`game-dev`, `src/game/step-guard.ts`, `src/game/enemies.ts`.** Move `turnsAtEdge` with its comment to
   `step-guard.ts`, export it, and import it in `enemies.ts`. Nothing else in the code changes. In the comment on
   `stopAtEdge`, replace the text from "Its next update turns it round" to "(ADR 0018)." with:

   ```text
   It turns round once its update sees the new place, at most one update later. The scene calls
   this after every step, because a slow frame runs several between two updates. It also calls it
   after every update, because an update judges from the place before the frame's steps and can
   send the enemy at the pit again (ADR 0018).
   ```

**Check:** the new test fails before step 2. After it, it fails when `fireant` or `crab` is taken out and when
`scorpion` is added, one at a time, each put back. `pnpm typecheck`, `pnpm lint` and `pnpm test:coverage` pass at 100%.

### F2. The new journey (test #2, test #3)

`test-writer`, `tests/e2e/candy.spec.ts` and `tests/e2e/helpers.ts`:

- In "on the slowest frames a reindeer charging on hard never gets its centre past a pit edge", call
  `averageFrameMs(page)` with its default of 30 frames.
- The comment on `FrameTimes` says that the times are kept while frames are held, by `holdFrames` or `E2E_FRAME_MS`.
  The comment on `frameTimesText` says that the report shows them only with `E2E_FRAME_MS`.

**Check:** see the container run below.

### F3. The docs (code #2, perf #2)

`docs/decisions/0018-very-slow-frames.md`:

- "The two tables hold or state whole frames." becomes "The tables hold or state whole frames."
- "a few comparisons a step for at most 11 enemies and 2 bosses" becomes "a few comparisons a step for at most 11
  spawned enemies, the level's placed ones and 2 bosses".

`docs/STATUS.md`: add the review line (8 findings, 7 fixed, 1 rejected). If the user says yes to question 2, add "The
repair goes into PR 3." to the item on the two `king.spec.ts` journeys.

The overview row goes out as it is. It stays correct after F1.

**Check:** `pnpm format`, then `pnpm format:check`. The dash check finds nothing.

## Container reruns

Only one: the journey named in F2, 5 of 5 at normal speed. It holds its own 100 ms frames, and it also shows that the
moved rule is still wired in. The edge table, the full run at 100 ms and the broken copies of the guard needn't be
repeated, because F1 moves one pure function and changes no rule. CI runs the full suite on the push.

## Before the merge

- [x] The user approved this list.
- [x] F1 to F3 done, and the container run passed.
- [ ] `/spec-sync` done.
- [ ] The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.

## The two `king.spec.ts` journeys at 100 ms

Their repair belongs in PR 3, in a commit of its own. PR 3 edits the file and needs it green at 100 ms for its own
check. Measure first, at normal speed and at 100 ms, five runs each, in a container copy:

- **Mini boss shot.** Record the centre of the shot's body after every physics step (`worldstep`). The test reads the
  sprite in `update`, which is a frame behind. If the last place before the break is about the same at both speeds and
  between 690 and King Karrot's centre, the test is at fault, and the repair is to read it this way. If it differs by
  more than a step or two (about 7 px each), the game is.
- **CONTINUE.** Take out the live `intro` check, so the last check is reached: the first move comes over 1900 ms after
  the `arena difficulty` entry. If that holds at 100 ms, the entrance played in full and the test looked too late. Also
  note how long after that entry the live check ran. It should be over 2 s. The repair is to rely on the log times
  alone, if a copy with a shortened entrance still fails.

If either measurement points at the game, stop and ask the architect.
