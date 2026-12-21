# Fix list: Sugarplum Peaks (2026-12-21)

Triage of the release review of `feat/sugarplum-peaks` (PR #39, draft) at 10124b0, against
`origin/main`. Design: docs/spec/game-design.md (Sugarplum Peaks) and the Sugarplum Peaks build
plan in ADR 0012.

7 FIX NOW (P1 to P7, P7 done by the architect in this triage), 10 FIX LATER, 6 REJECT. Security
PASS. Code, performance, test quality and privacy CONCERNS. No privacy or security FAIL.
**pen-tester has not run** (the container runtime was off). It runs in the container before the
merge and its findings get their own triage. This list does not wait for it.

Finding ids refer to the review: code #n, perf #n, tests #n, privacy #n. Duplicates are merged:
the gumball landing (code #1, tests #1), the reindeer lookahead (perf #1, tests #7, code #8) and
the step counting (code #4, code #5, the frame-rate note).

Order: game-dev does P1 and P2 first, then P3 and P4. test-writer does P5 after P1 and P6 after
P2. The user answered both questions below on 2026-12-21. No coverage threshold may go down.

**Done (2026-12-21):** P1 to P6 are committed on the branch and CI is green. P1 to P4 by game-dev
in 4356b66, d0fcbd4, 42f8eed, a9acfc8 and f8d4689. P5 and P6 by test-writer in e6f628b, c3e5e6e
and 4e0d225.

## Questions for the user

1. code #14: should a walking reindeer also stop at a caramel pit edge? Today only a charging
   reindeer checks, so a walking reindeer that follows the hero across a pit falls in every time.
   The spec's wording ("instead of charging in") covers only the charge. **Recommendation: yes,**
   a walking reindeer turns back at a pit edge too, like the fire ants at a ravine. Reindeer are
   the commonest enemy here (weight 3 on every level), and one that walks into hot caramel looks
   like a bug and empties the level. If yes, game-dev adds it in P1, test-writer adds a walking
   case to P5, and the architect changes the reindeer row in game-design.md.
   **Answer (user, 2026-12-21):** yes. In P1 and P5, and the reindeer row is updated.
2. P2: fix the 120 Hz physics-step counting in this PR, or defer it? **Recommendation: this PR.**
   **Answer (user, 2026-12-21):** fix it in this PR, as P2 describes.

## FIX NOW

### P1. Gumball, reindeer and blue against sweets (code #1, #4, #6, #8, perf #1, tests #7 code side) (done)

- Owner: game-dev
- Files: `src/game/enemies.ts`, `src/game/candy.ts`, `src/game/candy.test.ts`,
  `src/game/level.ts`, `src/scenes/GameScene.ts`, `src/game/bosses.ts`
- Fix:
  - code #1: a gumball keeps `vx` 0 until its first bounce, then rolls. Add a pure
    `gumballLandingX(spawnX)` (or the equivalent) in `candy.ts` that the warning uses, so the
    warning and the drop share one x.
  - code #4: "gumball alive" counts physics steps since the drop with the step helper from P2,
    not wall time.
  - perf #1, tests #7: `solidAt` in `level.ts` becomes a plain `for` loop over `def.segs`, and the
    "allocates nothing" comment becomes true. The reindeer's 36 px lookahead becomes a pure
    `reindeerFloorAhead(def, x, dir)` in `candy.ts`. The crab lookahead gets the loop for free.
  - code #8: the reindeer "fell" check uses `PIT_SURFACE` or a shared sunk-y name, not
    `GUMBALL_PIT_Y`.
  - code #6: one mechanism for blue. Rename the shot flag `lava` to `resistedByBlue` (the scene
    and bosses.ts call it two names today), pass `true` for cream blobs and peppermints, and drop
    `SWEET_SHOTS`. Every shot that blue resisted before still is (rocks, shock orbs, walnuts,
    rain) and no other shot is.
  - code #14 (user, 2026-12-21): a walking reindeer also turns back at a pit edge, through the
    same `reindeerFloorAhead`.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. Unit tests: `gumballLandingX` equals
  the warning x, and `reindeerFloorAhead` at both edges of a pit in both directions. The P5
  journeys pass.

### P2. Physics steps counted from the physics world (code #5, the frame-rate note, code #7) (done)

Result: forced to 120 fps, 5 s gave 552 updates and 297 physics steps. Steps are counted from
`worldstep` through `StepMeter` in `src/game/steps.ts`.

- Owner: game-dev
- Files: new `src/game/steps.ts` and `src/game/steps.test.ts`, `src/game/bosses.ts`,
  `src/game/enemies.ts`, `src/game/candy.ts`, `src/game/candy.test.ts`, `src/game/forest.ts`,
  `src/scenes/GameScene.ts`, their tests
- Why now: Arcade's default `fixedStep` accumulates time (node_modules/phaser/src/physics/arcade/
  World.js:1043 to 1097). At 120 Hz roughly every second `update` has no physics step, so a count
  of `update` calls reaches its limit in about half the real time: the reindeer charge, the
  gumball pop, the Nutcracker's run and hop and the Baboon King's pound (on main) all end early on
  120 Hz phones and iPads. The fix is small and the helper is already open on this branch.
- Fix:
  - First confirm on a dev build: log `physics.world.stepsLastFrame` beside the update count with
    the game loop forced to 120 fps (`fps: { target: 120, forceSetTimeOut: true }` locally, not
    committed). Record the result in the PR description.
  - If updates and steps differ: count steps from the world's `worldstep` event (it fires once per
    step, extra catch-up steps included), not per `update`. `Enemy.steps` and the boss
    `moveSteps` read that count. If they never differ, keep the counters and say so in the
    `PHYSICS_STEP_MS` comment.
  - code #5: move `stepsTimedOut`, `PHYSICS_STEP_MS` and `closeOpenMove` into `src/game/steps.ts`
    (no Phaser import) and drop the `phaser` mock from `candy.test.ts`.
  - code #7: `closeOpenMove` returns `void`.
  - Anything beyond counting `worldstep` events (stepping physics by real time, ADR 0012 "global
    physics step") goes back to the architect.
- Check: unit tests in `steps.test.ts` (the 179 and 181 step limit for 3000 ms still holds).
  `pnpm test`, `candy.spec.ts` and `forest.spec.ts` pass, and pass again with
  `E2E_CPU_THROTTLE=80`.

### P3. Boss tidy-ups (code #9 to #13, perf #2) (done)

- Owner: game-dev
- Files: `src/game/bosses.ts`, `src/art.ts`
- Fix: rename `HOP_REST_MS` to `HOP_MIN_AIR_MS` (code #9). A one-line why on the
  `Object.fromEntries` assertion or a typed loop (code #10). `nutcrackerFrame` calls `paintRows`
  (code #11). The summon height reuses a named constant (code #12). Rewrite the `rainTiming` TSDoc
  as "When gumball `i`'s warning ends and when it is released, in ms after the move starts."
  (code #13). The boss skips `setTexture` when the key has not changed, like `setFrame2`
  (perf #2).
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. Boss journeys in `candy.spec.ts`
  pass.

### P4. README power-up table (code #2, #3) (done)

- Owner: game-dev (README is outside `docs/`)
- Files: `README.md`
- Fix: add the seventh delimiter cell to the power-up table, and the Sugarplum Peaks blue cell
  reads "Gain sweets resistance", the user's wording in `POWER_DESC` (game-design.md, Power-ups).
  Run `pnpm format`.
- Check: the rendered README shows the power-up table as a table with every world column.
  `pnpm format` reformats it (proof Prettier now sees a table) and leaves it unchanged on a
  second run.

### P5. Landing and blue journeys (tests #1, #2, #3, #6, #7 test side) (done)

- Owner: test-writer, after P1
- Files: `tests/e2e/candy.spec.ts`, `tests/e2e/touch-menus.spec.ts`, `tests/e2e/helpers.ts`,
  `src/game/candy.test.ts`
- Fix:
  - tests #1: record the gumball's x at its first bounce and expect it within the hero's
    half-width of the warning x. `GUMBALL_OFFSET_PX` becomes 0 and the helper comment that
    relies on the roll goes.
  - tests #3: record each rain gumball's x as it reaches `GROUND_Y`, expect it within a few px of
    its warning, and expect a hero standing on warning 0 with blue off to lose `HIT`.
  - tests #2: blue on, a hero placed beside a cream shooter, an evil elf and the Nutcracker's crack
    in turn: the blob, the peppermint and a walnut reach him and hp stays `HP_MAX`. One negative:
    blue does not stop a reindeer or marshmallow contact hit. Keep the three positives in one
    journey where the set-up allows it, to save CI time.
  - tests #6: `expect.poll(() => hasSave(page)).toBe(false)` after the Nutcracker Victory, on the
    keyboard journey and the tap journey in touch-menus.spec.ts.
  - tests #7: unit tests for `reindeerFloorAhead` (both pit edges, both directions). Code #14
    (user, 2026-12-21): a journey where a walking reindeer reaches a pit edge, logs its turn and
    stays out.
- Frame rate: wait on log entries and game state with `polling: 'raf'`, limits at least 4x the 60
  fps game time.
- Check: passes with `--repeat-each=3`. Putting the roll back during the fall makes the landing
  journey fail, and setting a cream blob's `resistedByBlue` to false makes the blue journey fail
  (try each once by hand, then revert). The new journeys add at most 90 s of CI time across the
  shards.

### P6. Test names and the throttle hook (tests #9, #11) (done)

- Owner: test-writer, after P2
- Files: `tests/e2e/helpers.ts`, `tests/e2e/candy.spec.ts`, `tests/e2e/touch-candy.spec.ts`,
  `tests/e2e/forest.spec.ts`, `src/constants.test.ts`
- Fix: the `throttleCpuFromEnv` doc and the file header give 80 as the example (4x did not slow
  the game). Install it in every ADR 0012 journey file (candy, touch-candy, forest). Rename the
  `constants.test.ts:66` test to include Sugarplum Peaks.
- Check: `pnpm test` passes. `E2E_CPU_THROTTLE=80 pnpm test:e2e tests/e2e/forest.spec.ts
tests/e2e/candy.spec.ts` passes once, and the times go in the PR description.

### P7. Spec, privacy and STATUS (privacy #1, code #15 to #18)

- Owner: architect (done in this triage)
- Files: `docs/spec/privacy.md`, `docs/spec/game-design.md`, `docs/STATUS.md`
- Done:
  - privacy #1: the log bullet in privacy.md names enemy velocities.
  - code #15: game-design.md says the run end logs under `boss` and adds the reason `defeat`.
  - code #16: "off screen" is gone from the gumball removal reasons. The 5 s alive warning counts
    physics steps (P1).
  - code #17: the art table and theme line use `caramel`, `#f7d6e4` and `creamshooter_0/1`.
  - code #1: the gumball row says it drops straight down onto its warning and rolls from its
    first bounce.
  - code #18: STATUS marks the user's decisions 1 to 7 decided (2026-12-20), ticks step 0 and S1
    to S5, lists P1 to P6, the FIX LATER items and the pen test.
- Check: `/spec-sync` before the merge finds no drift on these points.

## Decisions

- Bundle (perf #4): the budget is gzip bytes (`scripts/check-bundle-size.mjs`), so 63,000 against
  56.76 kB leaves about 6.2 kB, more than these fixes need. Don't raise it pre-emptively. If the
  check fails after P1 to P4, game-dev runs `pnpm check:bundle --write` once and gives both
  numbers' growth in the PR. The game code stays within the plan's cap of 25 kB over 51.43 kB
  (76.43 kB). The total of 511,000 stays: it is what `--write` produced, and lowering it buys
  nothing.
- Frame rate: investigate now (P2) rather than in STATUS. The Phaser source shows the accumulator,
  120 Hz Android phones and iPad Pro screens are common, and the effect (charges, pops and runs
  ending early) is a gameplay change on real devices that CI can't see. The fix lives in the step
  helper this branch already moved, so `poundTimedOut` on main gets it for free. The global
  physics step stays out, as ADR 0012 says.
- code #6 (blue): a flag on the shot, not texture keys. A set of texture keys breaks silently when
  a shot is renamed or reused, which is the gap tests #2 points at.
- tests #2 scope: three sweet shots plus one negative, in as few journeys as the set-up allows.
  The marshmallow, peppermint throw and mini hop as hazards of their own wait (FIX LATER), as the
  second forest batch did.

## FIX LATER (added to docs/STATUS.md)

| Id            | Finding                                                         | Where it goes                                           |
| ------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| pen test      | pen-tester not run (container runtime off)                      | Done: rerun in the container on 2026-12-21, PASS        |
| tests #4      | No journey for 5 cracks and 6 rain gumballs below half health   | Sugarplum Peaks hazard journeys, second batch           |
| tests #5      | No journey for the marshmallow hop, elf throw or mini hop       | Sugarplum Peaks hazard journeys, second batch           |
| tests #9 rest | No CI job runs the journeys at `E2E_CPU_THROTTLE=80`            | Earlier: a manual or nightly CI job on candy and forest |
| tests #12     | Touch candy journey covers only the walk to the totem           | Sugarplum Peaks: with S6, the real-device check         |
| perf #3       | `bossSay` builds a new `Text` per run                           | Earlier: one text made at boss spawn, shown or hidden   |
| perf #1 old   | The ant and branch closures (Mossvine perf #2, #3) are still on | Existing item, deferred from the Mossvine review        |
| S6            | Real-device check, already open                                 | Sugarplum Peaks, after the merge (user, 2026-12-20)     |
| W3 phone      | The phone draw-time figure is the only open performance check   | Existing item, with S6                                  |
| P5 finding    | A new walking reindeer logs `idle` on its first pit-edge turn   | Sugarplum Peaks, after the merge                        |

## REJECT

- perf #5: the repo has been public since 2026-12-21, so standard Actions runners are free.
- tests #8: the two boss journeys read the log from 0 on a fresh page, and the comment says why.
  Taking the count before set-up would miss a first move logged during set-up.
- tests #10: `src/art.test.ts` "per-world ownership" already checks the full candy key set, and
  `expectArt` checks for missing textures on screen.
- code #1 and tests #1 as separate items: merged into P1 and P5.
- code #8 and tests #7 as separate items: merged into P1 and P5.
- code #4 and code #5 as separate items: merged into P1 and P2.
