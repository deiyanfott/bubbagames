# 0018 Very slow frames

Status: accepted (user, 2026-12-27), with the recommended answer to all five questions.

## Context

Six journeys fail when a frame takes about 100 ms or more. In the container at `E2E_FRAME_MS=100`, three runs of
each: 18 of 18 pass on the game before #73, 6 of 18 when those journeys wait for Phaser's cool-down to end, and
8 of 18 now. So the faults are older than ADR 0017. The slow start hid them.

All `E2E_FRAME_MS` figures in this ADR were measured before PR 1, when the setting was added to the runner's own
time. The tables hold or state whole frames.

### How a frame runs

1. Physics runs every 1/60 s step that fits: 6 or 7 at 100 to 117 ms.
2. The scene's `update` runs once. Enemies choose a speed for the next frame.
3. Phaser adds the body's movement in this frame to the sprite (`World.postUpdate`).

So in `update`, `this.x` is still the place from **before** this frame's steps, and a new speed counts from the
next frame. An enemy that looks ahead can cover two frames of travel past the last place it judged safe:

`furthest centre past the edge = 2 x speed x frame time - look-ahead`

## The six journeys

Line numbers are those of 7d984de.

| Journey                | Verdict                  | Fails when                                       |
| ---------------------- | ------------------------ | ------------------------------------------------ |
| Reindeer, `candy:361`  | Game fault, measured     | A frame takes 70 ms or more                      |
| Fire ant, `forest:631` | Game fault, measured     | A frame takes 75 ms or more                      |
| Branch, `forest:568`   | Journey fault, confirmed | An earlier branch hit the hero before the set-up |
| Gumball, `candy:281`   | Journey fault, confirmed | An earlier gumball did                           |
| Swimming, `reef:210`   | Journey fault, confirmed | Strokes are more than 1.96 s apart               |
| Undertow, `reef:276`   | Journey fault, confirmed | The hero dies just before he is placed           |

The last four depend on how late or how slowly the test acts, so they have no fixed frame time.

**Reindeer and fire ant.** The reindeer journey plays on easy (315 px/s) and allows 8 px past the edge:
(36 + 8) / (2 x 315) = 70 ms. Furthest body centre past the edge in px, four tries each, with whole frames held:

| Enemy, difficulty | 17 ms | 50 ms | 67 ms | 83 ms | 100 ms | 133 ms |
| ----------------- | ----- | ----- | ----- | ----- | ------ | ------ |
| Reindeer, easy    | -23   | -4    | -3    | 15    | 28     | 32     |
| Reindeer, normal  | -20   | 5     | 24    | 37    | 44     | 68     |
| Reindeer, hard    | -18   | 19    | 37    | 49    | 39     | 72     |
| Fire ant, easy    | -18   | -15   | -10   | -8    | -3     | 2      |
| Fire ant, normal  | -17   | -9    | -3    | -2    | 7      | 17     |
| Fire ant, hard    | -15   | -6    | 2     | 8     | 14     | 23     |

No figure is more than 4 px above the formula, which leaves out that frames differ by a step. Crabs passed the
edge only on hard at 133 ms (7 px).

A player sees a fault only when the enemy drops into the pit. The reindeer did on normal at 100 ms (1 of 4) and
133 ms (4 of 4), and on hard at 83 ms (1), 100 ms (1) and 133 ms (3). By the formula it can from 71 ms on normal
and 57 ms on hard. Fire ants and crabs never fell in. It helps the player rather than hurting, but it breaks the
user's decision that reindeer stay out of the caramel (2026-12-21).

**After PR 2,** measured the same way in the container:

| Enemy, difficulty | 17 ms | 50 ms | 67 ms | 83 ms | 100 ms | 133 ms |
| ----------------- | ----- | ----- | ----- | ----- | ------ | ------ |
| Reindeer, easy    | -24   | -3    | -3    | -2    | -2     | -1     |
| Reindeer, normal  | -20   | -1    | 0     | -3    | -1     | -1     |
| Reindeer, hard    | -17   | 0     | 0     | -6    | -2     | -2     |
| Fire ant, easy    | -19   | -13   | -12   | -5    | -5     | 0      |
| Fire ant, normal  | -16   | -9    | -5    | -2    | -1     | 0      |
| Fire ant, hard    | -16   | -8    | -1    | -1    | -2     | 0      |

A 0 is a centre less than half a pixel before the edge. No centre passed an edge, crabs included, and nothing fell
in. At normal speed the guard never acted, over about two minutes of enemies running at pits. It first acted at 50 ms
for reindeer, 67 ms for fire ants and 133 ms for crabs.

**Branch and gumball.** `hazardSetUp` ran 4.5 to 4.9 s into the level and never refills `hp`. The first spawn
comes at 2.5 s, so its branch or gumball can hit the hero first. Of 12 runs 3 failed. Two of them had 12 `hp` and one
`hurt` entry before the set-up. The third, a gumball run, still had 14, with a live gumball. That one probably hit
between the recording and the set-up, which was not seen directly. All 9 passes had 14 `hp` and no gumball. GitHub
run 52038625076 failed the same way (-383 ms).

`hazardSetUp` doesn't skip enemies. It loops over `getChildren()` while destroying them, but in Phaser 4.3.0 that
call returns a new array each time (`Group.js`, `Array.from`). No copy is needed.

**Swimming.** All ten strokes counted in each of 4 runs. The first came 1.4 s after the placing and the others
2.3 s apart. A stroke lifts the hero 145 px and is used up after 1.96 s, so he sinks. A player taps far more often.

**Undertow.** A surge during the 2.5 s wait costs the Ant 9 of 14 life points, and a second loss ends the life. The
journey waits until he isn't dying and places him in a later call. In between he can die. With 12 s of waiting
before `quiet`, 1 of 5 runs failed that way: placed with 0 `hp`, he respawned at x 144, where nothing pushes him.
What took his last points was not recorded. Without the wait, 5 of 5 passed.

## The same pattern elsewhere

- **Boss runs: a game fault, measured.** The Evil Pirate Queen's dash, the Nutcracker's run and King Karrot's
  charge stop at a 110 px margin, judged from the same late `this.x`. At 17 ms their centres stay between 68 and
  888 on the 960 px screen. At 100 ms they reach -28 to 982 (queen), -82 to 1045 (Nutcracker) and -63 to 1025 (King
  Karrot), off the screen in up to 14 updates of 9 s. The Nutcracker and King Karrot are then completely invisible.

  **After PR 3,** the furthest left and right each boss was drawn in 9 s of runs, over normal and hard, at full and at
  40% health:

  | Boss              | 17 ms     | 100 ms    |
  | ----------------- | --------- | --------- |
  | Evil Pirate Queen | 71 to 889 | 48 to 908 |
  | Nutcracker        | 68 to 889 | 48 to 912 |
  | King Karrot       | 78 to 888 | 48 to 912 |

  None left 48 to 912. At 17 ms the guard acted once in two such tables, about 3.6 minutes of runs: on the queen on hard
  at 65 px, when a frame held more than one step. The guard measures from where the boss is drawn, because the queen's
  body is 4 px to the left of her sprite.

- **Keyboard: a short tap is lost. A game fault, measured.** Phaser's `Key.onUp` clears the press, so a key that goes
  down and up within one frame never counts: 0 of 20 strokes, against 20 of 20 when held for 260 ms. Nobody taps that
  fast at 60 Hz, but at 100 ms a frame people do. Touch kept the press for jump and special only (`src/touch.ts`), so
  a quick tap of ATTACK was lost there until PR 5.

  **After PR 4,** 60 of 60 taps within one frame counted at 100 ms, 20 each for jump, attack and special. Without the fix
  the first tap was lost in 6 of 6 runs. `ActionKeys` keeps a press until the end of the next update, so a tap acts
  as a key held for one frame.

  **After PR 5,** touch does the same for ATTACK and the joystick. A direction counts only if the finger lifted there
  or is still there, so a slide from left to right within one frame is right only. 12 of 12 taps of ATTACK within one
  frame counted at 100 ms, on a phone held upright and sideways. Without the fix the first tap was lost in both.

- **Late jump off a ledge:** the 100 ms of grace is gone once a frame takes 100 ms, on both inputs.
- **Hazards that hit twice within a frame, tunnelling:** none found. `time.now` stands still within a frame, and a step is always
  1/60 s.
- **One fall that costs two or three hits: a game fault, measured on 2026-12-28.** `hazardHit` put the hero back with
  `setPosition`, and Phaser then added the frame's whole fall to the new place. On a slow frame that is more than the
  20 px the hero is put back above the floor, so the hero sank through and was hurt again. At 100 ms a frame 4 of 12 falls
  cost more than one hit, at 33 ms 7 of 12. The lava journey's retry had hidden it. `hazardHit` now uses the body's
  `reset`, and none of 54 falls in the Desert and Cloud Palace cost more than one.
- **Walkers with no look-ahead** (scorpion, bear, yeti, elf) walk into pits at every frame rate. No change.

## Options

1. **A look-ahead that grows with the last frame's travel.** Small, and it can leave 60 Hz and 120 Hz alone. But it
   guesses the next frame from the last one. At 100 ms a reindeer on hard would look over 120 px ahead, past a
   96 px pit, so it must check the whole way. On a 144 px strip between two pits it finds no safe side.
2. **Decide everything in each physics step.** Exact at every frame rate. But it changes the order of movement and
   decision, so play at 60 Hz changes too, and a slow device does 6 times the enemy work in a frame.
3. **A guard in each physics step (recommended).** Enemies decide once a frame, as now. After each step, and after
   `update` sets a speed, an enemy with an edge rule stops if its next step would take its centre past the floor.
   Its next update turns it round. A running boss stops the same way at 48 px from a wall, where he is put back now.
   - 60 Hz and 120 Hz: no change. A reindeer on hard gets no nearer than 18 px to the edge and moves 9 px a step.
     The fastest boss got to 68 px from the wall and moves at most 19.5 px a step.
   - Slow devices: exact at any frame time. At worst an enemy stands still for a frame before it turns.
   - Cost: a few comparisons a step for at most 11 spawned enemies, the level's placed ones and 2 bosses. It must not allocate.
   - Existing tests: the headings and their unit tests stay as they are.
4. **Cap the steps in a frame.** Four steps would leave movement at 67% speed at 100 ms while warnings and
   power-ups run in real time. That is the slow motion ADR 0017 removed. Slowing the clock as well is fair, but
   changes every deadline.
5. **Change nothing and state a lower limit.** No risk. An honest limit would be about 18 frames a second, because
   of the reindeer on hard. The nightly run on GitHub is slower than that.

Keyboard and touch are the same in all five. None stores or sends anything (docs/spec/privacy.md).

## Recommendation

Option 3 for enemies and bosses, repairs to the four journeys, key taps that always count, and a promise: **the
rules of play hold down to 10 frames a second** (100 ms a frame, all work included). Below that the game still
runs, but nothing is promised. The late jump off a ledge is the known exception at that limit.

**Bosses: fix them, King Karrot included.** A boss that vanishes can't be dodged or hit, so on a slow device this is
the most visible fault here. His speed, damage, warnings and margin stay the same. Only the overshoot goes.

## The nightly run

Before PR 1, `E2E_FRAME_MS` was added to the runner's own time. In the container 66 gave 79 ms a frame on average
(longest 170) and 100 gave 112 (longest 197). On GitHub, 66 was perhaps 117 to 128 ms, worked out from two failures.

- **State the whole frame.** The hold in `throttleCpuFromEnv` waits until that many ms after the last frame's hold
  ended. The runner's own time then counts towards it.
- **Set it to 100,** the promise.
- **Measure it.** The guard journey fails below the target, and also more than 10% above it, with the text "the
  runner is too slow for this check". `fixtures.ts` notes the average and longest frame of each journey in the
  report.

**PR #75 stays on hold** until PRs 1 and 2 are in. Until then the nightly run on `main` can go red in `candy` and
`forest`. That is a true result, so don't add retries or skip the journeys.

From PR 1 until PR #75 the nightly run holds whole frames of 66 ms, below the 70 and 75 ms where the two pit
faults show. A green night then proves nothing about pit edges. A frame time journey that fails on its upper
limit means a slow runner, not a game fault.

## Build steps

Each PR needs the user's yes, and `/review` and `/spec-sync` before the merge.

**PR 1, `test/slow-frame-journeys`: tests and docs only**

1. **`test-writer`, `tests/e2e/candy.spec.ts`, `forest.spec.ts`, `reef.spec.ts`.**
   - Both `hazardSetUp`: also refill `hp`, stop the hero and clear the enemy shots, in the same call.
   - Undertow: check that he isn't dying and place him in one call, which also refills `hp`, makes him safe, removes
     live enemies and stops the spawns.
   - Swimming: hold the hero at the starting point in each update until a stroke begins, then let him go. Do the
     same for the strokes against the line.

   Check: 10 of 10 at normal speed and at 100 ms, the undertow also with 12 s of waiting before `quiet`. Each fails
   on a broken copy: a branch and a gumball that cost 2 hits, no surge push, no stroke, no `keepBelowSurface`.

2. **`test-writer`, `tests/e2e/helpers.ts`, `fixtures.ts`, the guard journey in `candy.spec.ts`.** The whole-frame
   hold and the frame times in the report. Check: 100 gives an average of 100 to 110 ms in the container, and the
   guard fails when the hold is taken out.

**PR 2, `fix/edges-on-slow-frames`: reindeer, fire ants and crabs**

3. **`test-writer`, `src/game/step-guard.test.ts`, `tests/e2e/candy.spec.ts`.** Unit tests for the rule: both
   directions, both sides of a pit, standing still. A journey that holds every frame for 100 ms itself, so it runs in
   normal CI: a reindeer charges at a pit on hard and its centre never passes the edge. Check: both fail first.
4. **`game-dev`, `src/game/step-guard.ts` (new), `src/game/enemies.ts`, `src/scenes/GameScene.ts`.** The rule as a
   pure function, called in `onWorldStep` and after an enemy's update. Check: step 3 passes, and so do
   `pnpm typecheck`, `pnpm lint` and `pnpm test:coverage`.
5. **`qa-tester`, no files.** The edge table again, then the full journeys at normal speed and at 100 ms. Check: no
   centre past an edge, the guard never acts in a minute at 60 Hz, and no failure that `main` doesn't have. A new
   failure goes to the architect first.
6. **`architect`, `docs/` and the codebase overview.** The promise in game-design.md, the results here, STATUS.

**PR 3, `fix/boss-runs-on-slow-frames`: the three boss runs**

7. **`test-writer`, then `game-dev`: `src/game/step-guard.ts` and its test, `src/game/bosses.ts`,
   `src/scenes/GameScene.ts`, `tests/e2e/king.spec.ts`.** The same guard at the walls, for the dash, the run and the
   charge, mini bosses too. A journey that holds every frame for 100 ms: King Karrot's centre stays between 48 and
   912 through a charge below half health. Check: it fails first. Then the boss figures again, all within 48 to 912
   at 100 ms and the same as before at 17 ms.

**PR 4, `fix/short-key-taps`**

8. **`test-writer`, then `game-dev`, `src/controls.ts` and its test.** Keep a press until the next update reads it,
   as touch does, and forget it after an update that doesn't. Menus, pause and sound stay as they are. Check: 20 of
   20 taps within one frame count, and the held key journeys pass.

**PR 5, `fix/short-touch-taps`** (added on 2026-12-27, PR #79 review, test #1)

**`game-dev`, `src/touch.ts`, `src/controls.ts`, `src/ui/TouchControls.ts`. `test-writer`, their tests and
`tests/e2e/touch.spec.ts`.** Keep a touch press until the next update has read it, for ATTACK and the joystick too.
Check: taps of ATTACK within one frame count at 100 ms, on a phone held upright and sideways.

**PR #75, `ci/nightly-reef`, after PR 2**

9. **`game-dev`, `.github/workflows/slow-frames.yml`. `architect`, ADR 0011 and deployment.md.** Update it from
   `main` and set 100, in the shell check too. Reword the comment at the top of the workflow to "made to last". Keep the
   report, or print the frame times, on green runs too. Check: three green runs in a row on GitHub, each with its frame time
   and under 19 minutes.

**Roll back:** each PR reverts on its own, with no save changes, except that PR 3 uses PR 2's file and goes first.
Reverting PR 2 or 3 brings its fault back. If PR 2 goes, the nightly run turns red.

## Questions for the user

Answered on 2026-12-27: yes to all five.

1. May the game promise its rules down to 10 frames a second, and no lower? Recommendation: yes.
2. May we make reindeer, fire ants and crabs stop at pit edges on slow devices too? Recommendation: yes. Fast
   devices see no change.
3. May we repair the four journeys? Recommendation: yes. The faults are in the tests, not in play.
4. May a quick key tap always count on a slow laptop? Recommendation: yes.
5. May we keep the Evil Pirate Queen, the Nutcracker and King Karrot on the screen on slow devices? King Karrot's
   fight needs your yes for any change. Recommendation: yes. His speed, damage and warnings stay the same.
