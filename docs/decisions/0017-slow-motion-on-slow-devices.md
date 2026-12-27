# 0017 Slow motion on slow devices

Status: accepted (user, 2026-12-26), with the recommended answer to all three questions. Built on
`fix/slow-motion` and merged as #73. Step 7, the check on a real slow device, was not done, because the user
has none (2026-12-27). It stays open in STATUS.

## Context

Until this ADR, STATUS and ADR 0012 said that Arcade physics takes one 1/60 s step per drawn frame while
timers run in real time. That was wrong.

### The cause

Read in Phaser 4.3.0:

- **Physics keeps up.** `World.update` banks the frame's delta and runs as many 1/60 s steps as fit.
- **The delta it gets is capped.** `TimeStep.smoothDelta` cuts each delta to 16.7 ms while a cool-down runs,
  and while the window is not in focus. The cool-down is 120 frames (`panicMax`). It starts when the game
  starts, when the window regains focus and when the tab is shown again. A new level doesn't start it.
- **Then it is smoothed.** A delta over 200 ms is replaced by an older one, and the last 10 are averaged.
- **`delayedCall` uses the same delta,** so those timers slow down with physics.
- **Deadlines don't slow down.** `time.now` and the `t` of `update` come from the page clock through
  `GameClock`: power-ups, invulnerability, cooldowns, boss warnings.
- **Tweens don't slow down either.** `TweenManager.getDelta` reads `Date.now()`.

So the slow motion is a phase after a start or a return to the game, not a permanent state. In it,
movement and `delayedCall` fall behind deadlines and tweens. Worked out for 120 frames: about 2 s lost at
30 frames a second, and about 7 s at 13. At 60 or more, almost nothing.

### Measurements

Share of game time that physics advanced. The scene's summed delta, which `delayedCall` counts, gave the
same figure every time.

- **As shipped, about 57 fps:** 95% in the first 4 s, 98% while blurred.
- **As shipped, about 23 fps:** 36% in the cool-down, which took about 5 s. 73% over the 5 s in which it ended.
- **As shipped, about 13 fps:** 21% in the cool-down, which took about 9 s, then 100%. 27% over 5 s while
  blurred. 21% again after focus.
- **`panicMax` 0, about 13 fps:** 92% in the first 5 s, then 100%. 93% after focus. Still 27% while blurred.

Limits: one run each, in a Linux container on a Mac, on the dev build of Desert level 1, with frames held up
by busy waiting. The script called `resetDelta()` to stand in for a page load, set `panicMax` at run time and
not in the config, and sent made-up blur and focus events. Tweens were not measured. No real phone or tablet
was, so we don't know how often iPadOS or Android blurs a page that stays visible (Split View, notification
shade, keyboard).

## Options

A physics step is always 1/60 s, so no option makes a body jump further in one step. The risk is many
steps in one frame, because the hero and enemies decide only once per frame.

1. **Do nothing.** No cost and no risk. Each return to the game on a slow device costs seconds of slow
   movement while boss warnings and power-ups run at full speed.

2. **`fps: { panicMax: 0 }` in `src/main.ts` (recommended).** One line, through a documented setting.
   - Long frame: one of up to 200 ms is spread over the next 10 frames, about one extra step each. One over
     200 ms is dropped from physics, as today after the cool-down. The draw of a world's art (31 ms on
     desktop at 4x throttle, ADR 0013) is caught up within 10 frames.
   - Burst: the average can't pass 200 ms, so at most about 12 steps a frame, and only at a steady 5 fps.
     Slow devices already run this way once the cool-down ends. More steps also make a frame longer, but the
     200 ms rule stops that from growing without end. What a step costs on a real phone is not measured. The
     device check (step 7) would show a problem.
   - 60 Hz and 120 Hz: no visible change. The cap hardly touches frames that short.
   - Pause, hidden tab and `GameClock`: unchanged. Phaser still resets its last frame time when the tab
     returns, so the time away never counts.
   - Left over: the average needs 10 frames to climb, which loses about 0.3 s at 13 fps. An unfocused window
     stays slow.

3. **Option 2 plus a rule for an unfocused, visible window.** Two ways:
   - **Treat it as focused:** set `game.loop.inFocus` back to true on blur. Small, but the types mark
     it read-only, so a Phaser update could break it.
   - **Pause on blur:** fair, and it needs no Phaser internals. But it is a new rule of play, and a phone
     that blurs for its own reasons would pause without being asked.

   Phaser already lets go of every key on blur, so a keyboard hero stands still there. What is left is
   touch beside another app, which nobody has seen fail.

4. **`fps: { smoothStep: false }` with our own clamp.** It fixes the unfocused window too, with no wait for an
   average. But it also drops the 200 ms rule, so without the clamp a 3 s frame runs 180 steps at once.
   With a 200 ms clamp, one long frame still runs 12 steps at once and not spread out. At 60 Hz, uneven
   frames would give 0 or 2 steps where the average gives 1, which can show as jitter on every device. The
   clamp has to sit in `hookClock`, and the other scenes need one too.

5. **Run `GameClock` on the capped delta.** Deadlines, physics and `delayedCall` slow down together, so fights
   stay fair, unfocused too. But the game still crawls for up to 9 s after each return, and tweens still run
   in real time. It changes every deadline in the game. Long frames cause no burst, 60 Hz and 120 Hz see
   almost nothing, and pauses would no longer need `resumed()`. It could be added to option 2 later.

## Recommendation

Option 2 alone. It removes most of the loss for one line, and puts every device in the state a slow one
reaches anyway after 120 frames. Leave the unfocused window until a real device shows it happens in play.
The `?diag=1` panel already logs `window blur` and `window focus`.

## What players notice

- **Slow devices:** after opening the game, or coming back to it, movement is at full speed within
  about 10 frames. That is also harder than the slow start they get now. Later play doesn't change.
  Drawn frames stay as few as before.
- **Fast devices:** nothing, except that a stutter in the first 2 s is caught up.
- Keyboard and touch behave the same. Nothing new is stored or sent (docs/spec/privacy.md).

## What rests on the old belief

- **`src/game/steps.ts`, `StepMeter`, `stepsTimedOut`: stay.** The header describes physics correctly. Counting
  steps is still right at 120 Hz, after a frame over 200 ms, and while unfocused.
- **ADR 0012, Frame rate: the rule stays, the reason needs an amendment.** Also its line that "the global
  physics step stays out".
- **ADR 0014, journeys: stays right.** `delayedCall` and boss moves can still drift apart, by less. The
  1991 ms confirm delay after a page load (C1 and C2 results) needs a new measurement, and so does the
  "about 2 s" in docs/spec/game-design.md.
- **`throttleCpuFromEnv` in `tests/e2e/helpers.ts`:** its comment on the first 120 frames becomes wrong.
- **STATUS, "With B7: timers at low frame rates":** the cap explains the 5 s death pause after a load or a
  focus. It is not proven for the `stuckDying` warnings around TRY AGAIN, because TRY AGAIN doesn't start
  a cool-down. They fit only if the page had loaded less than 120 frames before.
- **STATUS, lava that doesn't hurt:** not explained by this. It stays open.

## Build steps

On the branch `fix/slow-motion`, with this ADR in the same PR.

1. **`qa-tester`, no files.** Baseline on `main`: the full journeys in the container at normal speed and
   with `E2E_FRAME_MS=66`. Only candy and forest run at 66 ms every night, so others may fail already.
   Check: a list of failures and the total time of both runs. If the 66 ms run passes the time limit, run
   it in groups of spec files.
2. **`test-writer`, `tests/e2e/levels.spec.ts`.** A journey that holds every frame for 33 ms itself, so it
   runs in normal CI. It keeps the hero safe, sends a window `focus` event, and compares `physicsSteps`
   with `time.now` over the next 60 frames. Physics must reach 80% of game time.
   Check: it fails without the fix (about 36% expected) and passes 5 of 5 with it (about 95% expected), also
   with `E2E_FRAME_MS=66`.
3. **`game-dev`, `src/main.ts`.** Add `fps: { panicMax: 0 }` with a comment on why.
   Check: step 2 passes, and so do `pnpm typecheck`, `pnpm lint` and `pnpm test`.
4. **`qa-tester`, no files.** Repeat step 1 on the branch, and measure the confirm delay again.
   Check: no failure that step 1 didn't have. A new one goes to the architect before anyone edits that
   journey, because it may show a real change in play.
5. **CI time.** Compare the shard times of the PR with the last full run on `main`. The effect is not
   measured. Slow runners should wait less after a page load, and step 2 adds one short journey.
   Check: no shard's job passes 12 minutes, or new weights are worked out (docs/spec/deployment.md, CI).
6. **`architect` for `docs/`, `test-writer` for the comment in `tests/e2e/helpers.ts`.** Amend ADR 0012 and 0014, the
   confirm delay in game-design.md and STATUS. Then `/review`.
   Check: `/spec-sync` finds no drift.
7. **The user, on a real slow phone or tablet, before the merge.** Run `pnpm dev --host` and open the
   address it shows on the device, with `?map=desert&level=1&char=ant&diff=easy&diag=1`.
   Use a trusted home network, not public or guest Wi-Fi, because everyone on it can open the dev build while
   the server runs. Stop the server (Ctrl+C) after the check.
   - Go to the home screen and back, then at once time a walk between two landmarks. Wait 15 s and
     time the same walk. Check: both take the same time. On `main`, the first is slower on a slow device.
   - Open and close the notification shade, and on an iPad use Split View. Check: note whether the panel
     logs `window blur`, and whether `window focus` follows once you touch the game.

### Results of steps 1, 2, 4 and 5 (2026-12-27)

In the container, except the runs at normal speed, which are CI runs.

- **Full journeys at 66 ms a frame:** 271 passed, 12 skipped and 0 failed without the fix. With it, and with
  the new journey, 271 passed, 12 skipped and 1 failed: the trench hit in `tests/e2e/reef.spec.ts`.
- **Full journeys at normal speed:** 270 passed and 13 skipped without the fix (CI run 51966477794, the same
  code as `main`). With it 270 passed, 13 skipped and 1 passed on a retry, the same trench hit at 8.23 px (CI
  run 52025286255). The slowest shard took 8m53s, against 11m34s in the run before.
- **The new journey:** 10 of 10 pass with the fix. Without it, physics reached 0.39 and 0.37 of game time with
  the 33 ms hold, and 0.15 with another 66 ms on top. The limit is 0.80. With the fix it reached 0.95 to 0.96,
  and 0.93 to 0.94 with another 66 ms (five runs each).
- **Confirm delay,** CONTINUE straight after a page load at 66 ms a frame, three runs each: 448 to 457 ms
  with the fix, 2169 to 2180 ms without it (ADR 0014, amendment 12).

**The trench failure is in the test, not in play.** The hero must be within 8 px of where the hit sends him.
At 66 ms, six runs each:

- With the fix: 6 of 6 fail, 9.58 or 11.04 px off.
- Without the fix: 6 of 6 pass.
- Without the fix, started 12 frames after the cool-down ended: 6 of 6 fail, by the same 9.58 or 11.04 px.

The test starts to poll after the hero is placed, so it can read him a few frames after the hit, while he
sinks. At the reef's net gravity of 375 px/s², 9.58 and 11.04 px are 13 and 14 steps after the hit, about
three frames at this speed. In the cool-down, three frames were only about three steps.

The repair reads the hero in the scene's `postupdate` of the frame that logs `hazard hit`, and keeps the 8 px.
The rest of that frame's steps have run by then, because the hit comes from an overlap inside a step. That
is at most about 7 px, even at 12 steps a frame, and about 1 px at 66 ms (worked out, not measured).
The repaired test passes 6 of 6 at normal speed and 6 of 6 at 66 ms, and fails when the hit doesn't move the hero.

**Roll back:** revert the PR. That is one line and one journey, no save changes, and the merge deploys it.

## Questions for the user

Answered on 2026-12-26: yes to all three. On 2026-12-27 it turned out that the user has no slow device, so
step 7 was not done (see Status).

1. May we remove the slow start with the one-line setting (option 2)? Recommendation: yes.
2. When the game is visible but another app has the focus, leave it as it is until your device check
   shows a problem? Recommendation: yes. If it does, treat it as focused, and don't pause.
3. Do you have a slow phone or tablet, and will you do step 7 before the merge? Recommendation: yes,
   because every merge goes live. Without one, the fix is proven only in the container.
