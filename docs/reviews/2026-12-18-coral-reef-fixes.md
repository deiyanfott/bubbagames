# Fix list: Coral Reef (2026-12-18)

Triage of the release review of `feat/coral-reef` at `8641c81` (world 4, Coral Reef, and the
Driftlight Empress). Design: docs/spec/game-design.md (Coral Reef) and ADR 0009.

10 FIX NOW, 6 FIX LATER, 3 REJECT. Security, performance, privacy and pen test PASS. Code quality
and test quality CONCERNS. No privacy or security FAIL.

Finding ids refer to the review: code #n, perf #n, tests #n, privacy #n, pen #n. Fix ids are R1
to R10. Order: game-dev does R1, R2, R3 and R8 first, because R4 to R6 wait on the log messages R8
renames. test-writer writes the R1 and R2 unit tests against the helper signatures as soon as they
exist. Unit test helpers go in a file that counts for coverage (`src/game/swim.ts` and
`src/game/swim.test.ts`, not `enemies.ts` or `bosses.ts`, which `vitest.config.ts` excludes). No
coverage threshold may go down. Journeys follow the testing rule: no `scene.start`, use
`waitForScene` and named wait constants from `tests/e2e/helpers.ts`, and every journey stands
alone.

## Questions for the user

1. **When to run the trademark search for "Driftlight".** Every merge to `main` deploys
   (docs/spec/deployment.md), so if the IP Australia search comes after the merge, the name is
   already live when it is checked. Recommended: run the IP Australia and web search before
   merging. The real-device playtest can stay after the merge, with any tuning in a follow-up PR.
   The spec now says the reef is released when the PR merges and lists both checks as open in
   docs/STATUS.md. If the search finds a clash, renaming is a change to `BOSS_NAMES.coral`, the
   README and the spec only.

Everything else in the review is settled by the spec, ADR 0009 or this triage (see Decisions).

## FIX NOW

### R1. Box jellyfish sinks to the hero's height on every difficulty (code #1, tests #1)

- Owner: game-dev (code), test-writer (tests)
- Files: `src/game/enemies.ts` (jelly update, about lines 655 to 666, constants at 729 to 734),
  `src/game/swim.ts`, `src/game/swim.test.ts`, `tests/e2e/reef.spec.ts`
- Fix: implement the new jellyfish row in game-design.md. While the jelly's centre is above the
  hero's, it sinks at `JELLY_SINK_SPEED * ms` and doesn't pulse. At the start of each beat
  (`JELLY_BEAT_MS / ms`), if its centre is level with or below the hero's, it pulses at
  `-JELLY_PULSE_SPEED * ms` for `JELLY_PULSE_MS` (not scaled), then holds its depth (vertical
  speed 0) until it is above the hero again. The pulse decision is taken once at the beat start
  and kept for the whole pulse, so it doesn't flicker mid-pulse. Clamp so the body top never goes
  above `SEA_SURFACE_Y`, and keep the existing `JELLY_FLOOR_GAP_PX` floor gap. Put the vertical
  rule in a pure exported helper in `src/game/swim.ts` (for example
  `jellyVelocityY(jellyY, heroY, pulsing, enemySpeed)` plus a `jellyPulsesAtBeat(jellyY, heroY)`),
  and call it from `enemies.ts`. Fix the comment that says one beat rises as far as it sinks.
- Check:
  - Unit (`swim.test.ts`): simulate in 16 ms steps for easy, normal and hard, jelly at
    `JELLY_SPAWN_Y`, hero centre at `GROUND_Y - 60`. Every beat that starts with the jelly above
    the hero ends lower than it started. The jelly comes within 40 px of the hero within 15 s.
    After that it stays between the hero's y and 60 px above it. Its top is never above
    `SEA_SURFACE_Y`. A jelly 100 px below the hero rises toward it.
  - Journey (`reef.spec.ts`, one test per difficulty, normal and hard, through the dev URL
    `diff=`): level 4, hero standing on the floor, spawn a jelly at `JELLY_SPAWN_Y` 300 px ahead,
    wait with `GAME_WAIT_MS` until `abs(jelly.y - hero.y) < 40`. Make the hero invulnerable as a
    documented set-up shortcut so it can't die while waiting.
  - Fails on the current code for both difficulties.

### R2. The Empress's pull follows the hero every frame (code #2, tests #2)

- Owner: game-dev (code), test-writer (tests)
- Files: `src/game/bosses.ts` (about line 446), `src/scenes/GameScene.ts` (`bossWind`, about lines
  1596 to 1616), `src/game/swim.ts`, `src/game/swim.test.ts`, `tests/e2e/reef.spec.ts`
- Fix: the pull no longer stores a direction once. While the pull lasts, GameScene works out the
  push each frame from a pure helper, for example `pullDir(bossX, heroX)` in `src/game/swim.ts`,
  returning 1, -1 or 0, with 0 when the hero is within 16 px of her x (a named constant, so the
  push doesn't flip every frame under her). The Storm King's wind keeps its fixed direction.
- Check:
  - Unit: `pullDir` returns 1 for a hero to her left, -1 to her right and 0 within 16 px.
  - Journey: on the boss level, wait (`BOSS_CYCLE_WAIT_MS`, see R5) for the boss state `pull`
    with the hero left of her and check the hero's x increases. In the same pull, place the hero
    to her right and check its x decreases. Hero invulnerable as a documented set-up shortcut.

### R3. One difficulty rule for reef enemy timings (code #3)

- Owner: game-dev
- Files: `src/game/enemies.ts` (eel at about line 682, the reef constants at 715 to 737)
- Fix: the rule is in game-design.md (Coral Reef, Enemies) and the ADR 0009 addendum: speeds
  multiplied by enemy speed, cooldowns, rests and gaps divided by it, warnings and action lengths
  unchanged. In code that means: the eel's lurk becomes `EEL_LURK_MS` on every difficulty (drop
  the `/ ms`). The shark already follows the rule. R1 covers the jelly. Add one comment above the
  reef constants that states the rule. Other worlds don't change.
- Check: `pnpm typecheck` and `pnpm lint` pass. Grep shows no `EEL_LURK_MS / ms`,
  `SHARK_WARN_MS / ms`, `SHARK_CHARGE_MS / ms`, `JELLY_PULSE_MS / ms`, `CRAB_FORWARD_MS / ms` or
  urchin timing scaled by `ms`. The existing eel journey passes.

### R4. Rage, sting and shock journeys for the Empress (tests #3, #4)

- Owner: test-writer
- Files: `tests/e2e/reef.spec.ts`
- Fix: replace `toBeGreaterThanOrEqual(8)` with two journeys. At full health the first pulse sends
  exactly 8 `shock` orbs. After `takeDamage` drops her below half health, the next pulse sends
  exactly 12. Add three sting and shock journeys: hero on the floor under her during `sting`
  without blue, wait for a `sting hit` log entry and check hp dropped by exactly one hit from the
  hp before. Same set-up with blue active, wait for `sting resisted` with kind `empress` and check
  hp is unchanged. Hero with blue in the path of a pulse, wait for `shock resisted` and check hp
  is unchanged. Wait for the boss states with `BOSS_CYCLE_WAIT_MS`.
- Check: the five journeys pass on the gameplay project. Each fails if `this.rage` isn't passed to
  the orb count, or if the blue branch for the boss is removed (try once by hand, then revert).

### R5. Harden the reef and Storm King journeys (tests #5, #6, #7, #12, #13, code #15)

- Owner: test-writer
- Files: `tests/e2e/reef.spec.ts` (about lines 2595 to 2602, 2631 to 2684, 2746),
  `tests/e2e/levels.spec.ts` (about lines 239 to 248), `tests/e2e/helpers.ts`
- Fix:
  - Undertow test: stop reading `wasInUndertow` and writing `lastSafe`. Wait for a `respawn point
refused` entry (reason `undertow`) in `window.__log`. For the control, open the level with
    `log=debug` added to the dev URL (R8 moves `respawn point saved` to debug) and wait for
    `respawn point saved`. Extend the helper that builds the dev URL if it can't add `log=debug`.
    `nextSpawn` and `invulnUntil` stay as documented set-up shortcuts.
  - Trench test: set `invulnUntil` to 0 only at the moment of the hit you are testing, and record
    hp just before it. Assert the drop is exactly `HAZARD_HITS * HIT` from that value, not a
    literal. Read `backX` and `backY` from the `hazard hit` entry (renamed in R8) and check the
    hero is back there.
  - Surface clamp: first wait until `body.top <= SEA_SURFACE_Y + 4`, then check it stays at or
    above `SEA_SURFACE_Y - 1` across at least four more strokes.
  - Add `BOSS_CYCLE_WAIT_MS` to `helpers.ts` with a comment that explains the value (one full
    move queue plus margin), and use it in place of `timeout: 40_000`.
  - Storm King journey: replace the 16 `waitForTimeout(500)` samples with `waitForFunction` using
    `polling: 'raf'` that records the states, as reef.spec.ts does for the Empress.
- Check: `pnpm test:e2e` passes. Grep finds no `wasInUndertow`, `40_000` or `waitForTimeout` in
  the two specs.

### R6. Full-height zones and a touch boss fight (tests #8, #14)

- Owner: test-writer
- Files: `tests/e2e/reef.spec.ts`, `tests/e2e/touch-reef.spec.ts`
- Fix: one journey places the hero at `SEA_SURFACE_Y + 30` before the totem, holds right and waits
  for the Puzzle scene with `waitForScene`. One with the gate solved swims high through the exit
  and waits for level 2. Run the totem journey on phone-landscape too, moving with the joystick.
  Add a touch journey on the reef boss level (phone-landscape): tap ATTACK and wait until the
  boss hp goes down.
- Check: the new journeys pass on their projects. The totem journey fails if `fullHeightZone` is
  replaced by the floor-height zone (try once by hand, then revert).

### R7. Unit and storage checks for the reef (tests #10, #11, code #9)

- Owner: test-writer
- Files: `src/save.test.ts`, `src/game/level.test.ts`, `tests/e2e/levels.spec.ts`
- Fix: `loadProgress` returns a `{ map: 'coral', level: 6 }` save unchanged. In the Storm King
  journey, also check that localStorage holds `{ map: 'coral', level: 1 }` after the win. In
  `level.test.ts`, for every reef level 1 to 5: at least one seaweed, at least one urchin, and a
  trench count (not counting undertow trenches) no higher than the spec table. For every map and
  level, no two `winds` stretches overlap (the guarantee R8's `activeGust` comment relies on).
- Check: `pnpm test:coverage` passes with no threshold lowered.

### R8. Code and log clean-ups (code #6, #7, #8, #9, #10, #12, #13, perf #3, #4, #5)

- Owner: game-dev
- Files: `src/scenes/GameScene.ts`, `src/game/enemies.ts`, `src/constants.ts`, `src/log.ts`
  (category union only)
- Fix:
  - code #6: drop the dead `!this.has('rainbow')` (about line 1223). Log `sting hit` only for the
    box jellyfish, the eel and the Empress, not for crabs and sharks.
  - code #7: log lake entry and exit in `setSwimming` under a new `swim` category (added to the
    union in `src/log.ts`, already in ADR 0010). Rename `trench hit` to `hazard hit` and add
    `kind` (`trench` or `fall`).
  - code #8: add `BOSS_WIND_PUSH` (260) and a neutral `GUST_PUSH` (190, used by Cloud Palace wind
    and undertow) to `constants.ts`. Replace the default `push = 260` and `UNDERTOW_PUSH`.
  - code #9 and perf #3: `activeGust` goes back to a `for...of` loop that returns the first
    match, with a comment that stretches never overlap (tested in R7).
  - code #10: remove the dead `e.dir = right ? -1 : 1` for sharks (about line 900).
  - code #12: split the odd-state warning out of `keepBelowSurface` into `warnOddSwimState`.
  - code #13: sort the constants import.
  - perf #4: constant texture key arrays for the box jellyfish and the eel, and `setTexture` only
    when the frame changes. The shared `anim2` is FIX LATER.
  - perf #5: `respawn point saved` moves to `debug`, behind `log.on('debug')`, still at most every
    2 s. `respawn point refused` stays at info (ADR 0010 table updated).
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. Grep finds no `trench hit`,
  `UNDERTOW_PUSH` or `push = 260`. With `?diag=1` on a dev build, a minute on the reef floor adds
  no `respawn point saved` entries.

### R9. Spec, ADR, privacy and STATUS updates (code #4, #5, #14, privacy #1, perf #1)

- Owner: architect (done in this triage)
- Files: `docs/spec/game-design.md`, `docs/spec/privacy.md`,
  `docs/decisions/0009-coral-reef-underwater.md`, `docs/decisions/0010-diagnostics-log.md`,
  `docs/STATUS.md`
- Fix: see Decisions below. game-design.md: reef status, swim table, the difficulty rule, the
  jellyfish row, sharks over trenches, the pull direction, the Empress's hitbox, the water wash
  and the texture memory figure. privacy.md: enemy kind and obstacle or zone index in the
  game-state bullet. ADR 0009: Santa and undertow, and the difficulty addendum. ADR 0010: the
  `swim` category, the `respawn point saved` level and `hazard hit`. STATUS: stale lines removed,
  reef TODOs and FIX LATER items added.
- Check: `/spec-sync` after R1 to R8 finds no drift on these points. No "24 MB" or "about 6 MB"
  left in `docs/spec`, `docs/decisions` or `docs/STATUS.md`.

### R10. Per-world memory figure in the agent rules (perf #1)

- Owner: the user (files under `.claude/` are outside the architect's edit scope)
- Files: `.claude/rules/phaser.md` (line 53), `.claude/agents/perf-reviewer.md` (lines 13 to 14)
- Fix: numbers only. In phaser.md, "Each map adds about 6 MB of texture memory" becomes "Each map
  adds about 12 MB of texture memory". In perf-reviewer.md, "each map is about 6 MB" becomes "each
  map is about 12 MB".
- Check: grep finds no "6 MB" in either file.

## Decisions on the builder's choices and the open spec questions

- Reef status: "Released" in the world table, and the section says it is released when the PR
  merges, with the playtest and (unless done first) the trademark search open in STATUS. Merging
  deploys, so any wording that waits for a later release step would be wrong on `main`.
- Swim playtest and texture memory stay open in STATUS. The playtest now also covers Santa in
  undertow, the jellyfish on hard and the pull. Texture memory is corrected to about 50 MB (about
  12.4 MB a world) and is the first task before Forest Grove.
- Values the builder chose and the spec now states: boss bar `0x2ce8f5` (already in the spec),
  water wash alpha 0.2 at depth 7, Empress hitbox 100 by 130 at offset (16, 8).
- Box jellyfish at the hero's height: accepted as the intent, with the new pulse rule (R1). The
  350 ms pulse stays and is not scaled. The beat is scaled.
- Ant and Elfvis swim at 199.5 px/s: accepted. The spec says "199.5 (about 200)".
- `respawn point saved` limited to once every 2 s: kept, and moved to debug (R8, perf #5).
- Sharks may spawn over a trench: accepted and written into the spec.
- code #3: warnings and action lengths fixed, speeds and cooldowns scaled (R3, ADR 0009
  addendum).
- code #4: accepted for this release (ADR 0009 consequences). The playtest decides whether the
  push or the swim factor changes.

## FIX LATER (added to docs/STATUS.md)

| Id                  | Finding                                                                         | Reason to wait                                                                   |
| ------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| code #11            | `BossMove` union and one place for all four move queues                         | Touches the three released bosses. A typo already shows in the boss journeys     |
| tests #9            | Urchin and crab helpers with unit tests, seaweed journeys with and without pink | Lower risk than R1 and R2. Fits with moving more enemy rules out of `enemies.ts` |
| perf #1 and perf #2 | Draw only the current world's backgrounds                                       | About 50 MB is fine on the target devices. First task before Forest Grove        |
| perf #4 (`anim2`)   | Constant texture keys in the shared `anim2` helper                              | Pre-existing pattern on the released worlds. R8 does the new reef enemies        |
| perf #7             | Scratch arrays for `enemyList()` and the shots copy                             | Pre-existing, a few small arrays a frame. Its own `perf` PR                      |
| pen #1              | Security headers on 404s from the local test server                             | Local test server only. Cloudflare's replies are unaffected                      |

## REJECT

- pen #2: a hand-edited save can open any world. Progress is local only, there is nothing to win
  by it, and an integrity check would add code with no benefit.
- pen #3: `eval` through Playwright is the CDP default, not a gap in the CSP, which has no
  `unsafe-eval`.
- perf #6: the water wash costs about 0.5 MP of fill a frame, which is negligible.
