# Fix list: short touch taps (2026-12-27)

Triage of docs/reviews/2026-12-27-fix-short-touch-taps.md (`fix/short-touch-taps`, PR #81, at 18cbd11).
**Approved by the user on 2026-12-27**, option (a) and the one rejection included.

The report has 8 findings, 2 medium and 6 low: 7 FIX NOW, 0 FIX LATER and 1 REJECT. The only change to the game is a
few lines in `sync` in `src/ui/TouchControls.ts` (F1). The architect read the code behind the findings and ran nothing.

## Question for the user

**May F1 to F3 go ahead, with option (a) for the joystick and the one rejection?** Recommendation: yes. F1 fixes a fault
that this PR brought in: on slow frames, a thumb that lands on one side of the joystick and slides to the other makes
the hero brake for one frame, and a shot in that frame goes the old way.

## Decisions

| Finding | Severity | Decision | Reason                                                                                                             |
| ------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------ |
| test #1 | medium   | FIX NOW  | True, and new in this PR. See the options below (F1)                                                               |
| code #1 | low      | FIX NOW  | The same fault as test #1 (F1)                                                                                     |
| test #3 | low      | FIX NOW  | True. The tests of F1 need a real finger on the joystick anyway, so this is the same table of cases (F1)           |
| test #2 | medium   | FIX NOW  | True. Nothing fails when `releaseAll` loses `touch.reset()`, and ATTACK could then fire under an overlay (F2)      |
| test #4 | low      | FIX NOW  | True. The word "once" goes. Jump and special are used up when read, and `actionHeld` covers a repeated attack (F2) |
| code #2 | low      | FIX NOW  | True. The build steps leave out PR 5 (F3)                                                                          |
| code #3 | low      | FIX NOW  | True. One line in game-design.md has the same fault (F3)                                                           |
| perf #1 | low      | REJECT   | It asks for no change. The two copies landed in shards 4 and 5 (16.4 and 16.2 s), and no shard passed 12 minutes   |

Security and privacy have no findings, and privacy.md needs no edit.

## A slide across the joystick (code #1, test #1)

**What happens now.** Touch events reach `TouchControls` between two updates. Each landing, move and lift ends in
`sync`, which sets left, right and aim from the knob.

1. A thumb lands left of the centre: `left` is down and unread.
2. It slides right before the next update: `left` is let go but still unread, and `right` is down.
3. `updatePlayer` reads both, so `dir` is 0. The hero brakes and `facing` stays. `attack`, later in the same update,
   uses that `facing`, and `aim` the same way after a thumb lands high and slides down.
4. `POST_UPDATE` clears the unread press, so the next update is right.

A second thumb that takes the joystick does the same: `takeJoystick` makes the first finger idle, `moveKnob` uses the
new one, and `sync` lets go of the old direction. So does a thumb that lifts and lands on the other side in one frame.

| Option                                                               | For                                                                                | Against                                                       |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------- |
| (a) While a finger has the joystick, only its latest position counts | Fixes all these cases. A flick that lifts within one frame still counts. Few lines | Touches `sync`, so the touch journeys run again               |
| (b) `ActionKeys.isDown` keeps unread presses for ATTACK only         | Smallest change. The joystick is as it was before this PR                          | A quick flick is lost again, though it counts on the keyboard |
| (c) Accept and document                                              | No code                                                                            | A new fault stays, on the devices this phase is for           |

**Choice: (a).** The place is `sync`, because it alone knows whether a finger is on the joystick (`joyHeld`). A slide
and a lift look the same inside `TouchState.set`. All paths above go through `sync`, so nothing changes in `claim`,
`steer`, `takeJoystick`, `dropJoystick` or `up`.

- **Lift:** `joyHeld` is false, so the last direction stays unread and counts for one update.
- **Slide, then lift, in one frame:** the slide drops the first direction and the lift keeps the second.
- **A slide back to the middle without a lift:** nothing counts, as before this PR.

The keyboard stays as it is. Left and right there are two keys, and a tap of one while the other is held is two real
presses.

## Steps for this PR

Push once, after F1 to F3.

### F1. Only the latest joystick position counts (code #1, test #1, test #3)

1. **`test-writer`, `src/ui/TouchControls.test.ts`.** An action counts when `touch.isDown` or `touch.isUnread` is true,
   as `ActionKeys.isDown` reads it. Check left, right and aim together, with the file's `landOnGame`, `landInBar`,
   `slide` and `lift`, and with no `postupdate` in between.

   These must fail first:

   | In one frame                                                       | Counts     |
   | ------------------------------------------------------------------ | ---------- |
   | Land left, slide right, and the mirror image                       | Right only |
   | Land at the top, slide right                                       | Right only |
   | Land left, slide right, lift                                       | Right only |
   | A palm lands in the left bar, then a thumb lands right on the game | Right only |
   | Land left, lift, land right                                        | Right only |

   These pass before and after, and cover test #3: land left, right or at the top and lift. The action counts until
   `postupdate` and not after it.

2. **`game-dev`, `src/ui/TouchControls.ts`.** Add a constant for the three joystick actions beside `HELD_ACTIONS`. In
   `sync`, replace the three `touch.set` lines for left, right and aim with:

   ```ts
   for (const a of JOY_ACTIONS) {
     touch.set(a, this.joyHeld && joy[a]);
     // Only the latest position of a finger that is still down counts, or a slide from left to right
     // within one slow frame would read as both. A lift keeps the press, so a flick counts (ADR 0018).
     if (this.joyHeld && !joy[a]) touch.pressed(a);
   }
   ```

   `touch.pressed` reads the press and throws it away, so `src/touch.ts` and `src/controls.ts` don't change.

**Check:** the five cases fail before step 2 and pass after it. Two broken copies must fail, each put back:

- Without the `touch.pressed` line: the five cases.
- Without `this.joyHeld &&` in that line: the cases that lift.

### F2. The overlay rule and a comment (test #2, test #4)

`test-writer`:

- **`src/ui/TouchControls.test.ts`.** Land on ATTACK and lift, then call `releaseAll('pause')`: `touch.isUnread('attack')`
  is false. The same for `releaseAll('resume')` and for `shutdown`.
- **`src/controls.test.ts`.** The name of "drops a tap when the controls let go of everything, as they do when an overlay
  opens" loses its second half, because the new test covers that.
- **`tests/e2e/helpers.ts`.** In the comment on `expectQuickTapsCount`, "does its action once and is then over" becomes
  "does its action and is then over".

**Check:** without `touch.reset()` in `releaseAll` the pause and resume cases fail, and without it in `destroy` the
shutdown case fails. Put both back.

After F1 and F2, `pnpm typecheck`, `pnpm lint` and `pnpm test:coverage` pass.

### F3. The docs (code #2, code #3)

Main session:

- **`docs/spec/controls.md`.** To the "Joystick:" point under Touch add: "While a finger is on it, only its latest
  position counts, even when it slides across within one slow frame. A flick that lifts within one frame still counts
  for one frame." Rewrap the paragraph on quick taps. Its words stay.
- **`docs/decisions/0018-very-slow-frames.md`.**
  - After "touch does the same for ATTACK and the joystick." add: "A direction counts only if the finger lifted there or
    is still there, so a slide from left to right within one frame is right only."
  - Rewrap the paragraph that ends "was lost there until PR 5."
  - After step 8 add the build step below, without a number, so that step 9 keeps its own:

    ```markdown
    **PR 5, `fix/short-touch-taps`** (added on 2026-12-27, PR #79 review, test #1)

    **`game-dev`, `src/touch.ts`, `src/controls.ts`, `src/ui/TouchControls.ts`. `test-writer`, their tests and
    `tests/e2e/touch.spec.ts`.** Keep a touch press until the next update has read it, for ATTACK and the joystick too.
    Check: taps of ATTACK within one frame count at 100 ms, on a phone held upright and sideways.
    ```

- **`docs/spec/game-design.md`, Slow devices.** Rewrap the paragraph. Its words stay.
- **`docs/STATUS.md`.** Add the review line: 8 findings, 7 fixed and 1 rejected.

**Check:** `pnpm format`, then `pnpm format:check`. The dash check finds nothing.

## What to run again

In the container, one build, after F1 and F2:

- `touch.spec.ts` in both phone projects at normal speed, once. It has the joystick, pause and resume journeys and the
  ATTACK taps.
- The same with `E2E_FRAME_MS=100`, once. A failure that `main` also has at 100 ms isn't from this PR. Any other goes to
  the architect first.

The key journeys needn't run again, because F2 changes only a comment in their helper. CI runs the full suite on the
push.

## Before the merge

- [ ] The user approved this list.
- [ ] F1 to F3 done, and both container runs read.
- [ ] Shard times read from the run of the last push. The slowest shard took 10 min 49 s in the first run. At 12 minutes
      or less, change nothing. Over 12 goes into the STATUS item on shard times, and the same shard twice in a row
      means new weights in their own PR.
- [ ] `/spec-sync` done.
- [ ] The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.
