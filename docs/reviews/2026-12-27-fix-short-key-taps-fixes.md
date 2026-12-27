# Fix list: short key taps (2026-12-27)

Triage of docs/reviews/2026-12-27-fix-short-key-taps.md (`fix/short-key-taps`, PR #79, at b7ab6e6).
**Approved by the user on 2026-12-27:** F1 to F3, the five rejections and a PR of its own for touch.

The report has 18 findings, 5 medium and 13 low: 12 FIX NOW, 1 FIX LATER and 5 REJECT. The only change to the game is
two lines in `src/controls.ts` (F1). The architect read the code behind the findings and ran nothing.

## Questions for the user

1. **May F1 to F3 go ahead, with the five rejections?** Recommendation: yes. F1 fixes a fault that this PR brought in: a
   key pressed just before a puzzle or the gold power-up prompt opens can still fire a jump or spend the special move.
2. **On touch, a quick tap of ATTACK is still lost on slow frames. Fix it in a small PR of its own, straight after this
   one, or here?** Recommendation: its own PR, next. See below.

## Decisions

| Finding  | Severity | Decision  | Reason                                                                                                               |
| -------- | -------- | --------- | -------------------------------------------------------------------------------------------------------------------- |
| code #1  | medium   | FIX NOW   | True, and new in this PR. `update` still runs once after the pause (F1)                                              |
| test #8  | low      | FIX NOW   | Shares the fix and the test of code #1 (F1). The blur half is rejected with code #3                                  |
| test #6  | low      | FIX NOW   | True. The fake key accepts any event name (F1)                                                                       |
| test #7  | low      | FIX NOW   | True. Phaser's `Key.onDown` clears the release, the fake doesn't. Same class as test #6 (F1)                         |
| test #2  | medium   | FIX NOW   | True. 30 tries would not fit in 60 s. One test for each key solves it (F2)                                           |
| test #3  | medium   | FIX NOW   | True. One line in the journey (F2)                                                                                   |
| code #4  | low      | FIX NOW   | True, same as test #4. Phaser clears `blocked.down` only at the next step (F2)                                       |
| test #4  | low      | FIX NOW   | Same as code #4 (F2)                                                                                                 |
| test #9  | low      | FIX NOW   | True. One condition (F2)                                                                                             |
| code #6  | low      | FIX NOW   | True. This is the third copy of both constants (F2)                                                                  |
| code #2  | medium   | FIX NOW   | True. The docs promise more than touch does (F3). The fault itself is test #1                                        |
| code #5  | low      | FIX NOW   | True. The Controls screen and puzzles act on `keydown` (F3)                                                          |
| test #1  | medium   | FIX LATER | True, but older than this PR. Its own PR comes next, unless the user chooses otherwise                               |
| code #3  | low      | REJECT    | It is a real press, and it acts once. A visible game without focus keeps running, so there it is even right          |
| code #7  | low      | REJECT    | Nothing left to do. The user approved both sentences and the PR description says so. The bear and queen timing holds |
| perf #1  | low      | REJECT    | It asks for no change. The threshold is under Before the merge                                                       |
| test #5  | low      | REJECT    | A unit test checks that a tap reports its release, and this PR doesn't change the code that cuts the jump            |
| test #10 | low      | REJECT    | Wrong. In Phaser 4.3.0 `getChildren()` returns a new array (ADR 0018)                                                |

Security and privacy have no findings, and privacy.md needs no edit.

## The touch gap (code #2, test #1)

`TouchState` keeps a press for `pressed()` only. Jump and special read that. Attack, aim, left and right read
`isDown`, which is false again once the finger is up. For the joystick this hardly matters, for ATTACK it does.

|             | Fix it here                                                             | Document it now, own PR next (recommended)                      |
| ----------- | ----------------------------------------------------------------------- | --------------------------------------------------------------- |
| For         | Both input modes keep the promise at once. The code is about four lines | This PR stays as reviewed. Touch gets its own review and checks |
| Against     | New game code and a touch journey after the review, so a second review  | Phones and tablets keep the gap for one more PR                 |
| Player cost | None                                                                    | None new. The gap is there today, and holding ATTACK works      |

It should be the next PR and not an open-ended item, because slow devices are mostly phones and tablets.

**The later PR, `fix/short-touch-taps`:** `game-dev` adds a method to `TouchState` that is true while a press is
unread, and only `ActionKeys.isDown` reads it as well. `TouchState.isDown` stays as it is, because the diagnostics panel
and log in `src/ui/TouchControls.ts` use it to show which fingers are down. `test-writer` adds unit tests for one update
of attack, aim, left and right, and an ATTACK tap journey at 100 ms a frame. Two touch tests in `controls.test.ts`
expect a lifted finger to stop counting at once. They then need the end of the frame first.

If the user wants it here, do these steps as F4 and leave out the exception and the open item in F3.

## Steps for this PR

Push once, after F1 to F3.

### F1. A press doesn't act under an overlay (code #1, test #6 to #8)

1. **`test-writer`, `src/controls.test.ts`.**
   - `FakeKey.on` keeps listeners by event name, and `down()` calls only those for "down". `down()` also clears
     `upOnce`, as Phaser does.
   - Add `PAUSE: 'pause'` to the mocked scene events.
   - New test: tap, emit `pause`, then `pressed('jump')` is false. The same for `isDown('attack')`.
   - New test: tap jump, then press and hold it before the update. `pressed` is true and `released` is false.
   - The shutdown test also expects no `pause` listener.
2. **`game-dev`, `src/controls.ts`.** `forget` also runs on the scene's `PAUSE` event, and comes off on `SHUTDOWN`. The
   comment gives the reason: an overlay can open before the scene's update in the same frame, and that update still
   runs once.

**Check:** the two pause tests fail before step 2. These broken copies must fail, one at a time, each put back:

- Without the `PAUSE` line: the pause tests.
- Without taking `PAUSE` off at shutdown: the shutdown test.
- Listening to "up" instead of "down": a new test that letting go of a held key is no press. The tap tests can't see it,
  because a tap ends with an "up" too.

`pnpm typecheck`, `pnpm lint` and `pnpm test:coverage` pass.

### F2. The journey (test #2 to #4, test #9, code #4, code #6)

`test-writer`, `tests/e2e/levels.spec.ts`, `helpers.ts`, `candy.spec.ts` and `king.spec.ts`:

- **One test for each key,** in a loop over `TAPPED_KEYS`, as `king.spec.ts` does for its mini bosses. The limit stays
  at 60 s and 10 tries.
- **A tap ends.** After the check of each tap, `actionHeld(page, 'attack')` is false.
- **The hero stands.** `readyHero` sets `blocked.down` to false where it places him, so only a step that lands him
  sets it again.
- **Set-up faults.** A try with `downFrame` -1 is skipped like a split tap, so it ends in the "set-up:" message.
- **One copy.** `SLOWEST_FRAME_MS` and `CLOCK_MARGIN_MS` move to `helpers.ts` with their comments, and all three specs
  import them. One function sets the empty `__tap`.

**Check,** in the container, one build for each copy:

- The three new tests pass 5 of 5 each at normal speed, each in under 40 s.
- Without the `POST_UPDATE` line in `controls.ts`: the `q` test fails on the new check.
- Without the line that fills `wentDown`: all three fail.

The constants need no rerun of the other journeys. `pnpm typecheck` and CI cover them.

### F3. The docs (code #2, code #5)

Main session:

- **`docs/spec/game-design.md`, Slow devices:** "One known exception: the short grace for a jump just after a ledge is
  gone at that limit." becomes "Two known exceptions at that limit: the short grace for a jump just after a ledge is
  gone, and on touch a tap of ATTACK that starts and ends within one frame doesn't count."
- **`docs/spec/controls.md`:** "A tap while the hero can't act is dropped." becomes "A tap while the hero can't act, or
  just as an overlay opens, is dropped." The last sentence becomes "Menus, pause and sound need the key to be down when
  a frame starts. Puzzles and the Controls screen act on the key press itself, so a quick tap counts there."
- **`tests/e2e/helpers.ts`:** the comment on `press` stays. It names menus, Pause and Sound only, which is right.
- **`docs/decisions/0018-very-slow-frames.md`:** "Touch keeps the press (`src/touch.ts`)." becomes "Touch keeps the
  press for jump and special only (`src/touch.ts`). A quick tap of ATTACK is still lost there."
- **`docs/STATUS.md`:** add to this phase "PR 5, `fix/short-touch-taps`: a quick tap of ATTACK counts on touch (PR #79
  review, test #1)", unticked. The phase line loses "and last". Add the review line: 18 findings, 12 fixed, 1 for PR 5
  and 5 rejected.

**Check:** `pnpm format`, then `pnpm format:check`. The dash check finds nothing.

## Before the merge

- [x] The user approved this list and answered question 2.
- [x] F1 to F3 done.
- [x] The full journeys at 100 ms a frame at b7ab6e6: 290 tests, 278 passed, 12 skipped, none failed. They needn't run
      again after F1.
- [ ] Shard times read from the run of the last push. At 12 minutes or less for each shard, change nothing. A shard
      over 12 goes into the STATUS item on shard times, and twice in a row means new weights in their own PR. The four
      shards known so far took 8 min 40 s at most.
- [ ] No journey of F2 is marked "flaky" in CI.
- [ ] `/spec-sync` done.
- [ ] The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.
