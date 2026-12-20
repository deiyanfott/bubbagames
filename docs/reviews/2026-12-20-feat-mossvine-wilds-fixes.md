# Fix list: Mossvine Wilds (2026-12-20)

Triage of the review of `feat/mossvine-wilds` at 0c1030d (base origin/main fc28d7d). Design:
docs/spec/game-design.md (Mossvine Wilds), ADR 0012 (F1 to F14) and ADR 0013 (W1 to W3).

7 FIX NOW (M1 to M7, M7 done by the architect in this triage), 9 FIX LATER, 7 REJECT. Security,
performance, privacy and pen test PASS. Code and test quality CONCERNS. No privacy or security
FAIL.

Finding ids refer to the review: code #n, perf #n, tests #n, sec #n, privacy #n, pen #n.
Duplicates are merged: the drum branch after defeat (code #7, perf #5), the 404 headers and their
test (sec #1 to #3, pen #3, the `serve-dist.mjs` comment), the `enemyList` scratch array (code #8,
perf #4) and the Shift and M coverage (tests #7, #8).

Order: game-dev does M1 first, because M4 checks the drum timing that M1 changes. M2 at any time.
test-writer does M3, M5 and M6 at any time and M4 after M1. No coverage threshold may go down.

## Questions for the user

1. pen-tester ran on the macOS host, not in a container or VM. It used only the repo's own tooling
   (`pnpm`, Playwright's Chromium, `curl`) against the local build on 127.0.0.1, and nothing
   reached the network apart from `pnpm audit`. Its brief says to ask the user before running
   security tools outside a container. Do you accept this run as it was, and should future
   pen-tester runs on the host ask first, or run in a container only? Not decided here.
   **Answer (user, 2026-12-20):** no. pen-tester runs only in a container or the Claude Code
   sandbox, never on the host. Headless Chrome does not start in the sandbox on macOS, so a
   container is needed for the next run.

## FIX NOW

### M1. Boss and scene code tidy-ups (code #6, #7, #8, #10 to #14, perf #4, #5)

- Owner: game-dev
- Files: `src/game/bosses.ts`, `src/scenes/GameScene.ts`, `src/game/enemies.ts`,
  `src/game/forest.ts`, `src/game/level.ts` (or `forest.ts`) for the spawn bands, and their unit
  tests if a moved constant has one
- Fix:
  - code #6: replace the hand-tuned `DRUM_FALL_LEAD_MS` with a lead worked out from
    `DRUM_FALL_SPEED`, `GRAVITY`, the drop height (y -20) and `GROUND_Y`, so each branch reaches
    the floor as its own ground warning ends (spec: Boss, drum timing). Put the formula in a small
    exported pure helper with a unit test. Fix the comment to match.
  - code #7, perf #5: the delayed drum branch checks `this.hp > 0` as well as `this.active`, so
    no branch spawns after the defeat.
  - code #8, perf #4: the Elfvis special and `explode` loop over a copy
    (`[...this.enemyList()]`), because `onBossDefeated` refills the shared array mid-loop.
  - code #10: a comment on `checkPinkEnd` saying it runs on every map and logs under `forest` on
    purpose (spec, Log points: "shared with Sugarplum Peaks").
  - code #11: the flyer spawn bands `[140, 260]` and `[150, 230]` become named constants in
    `src/game/level.ts` or `forest.ts`, citing the spec enemy table.
  - code #12: rewrite the `forest.ts:27` TSDoc as short sentences that name the `rest` state,
    under 100 characters a line.
  - code #13: rename `SWIMMER_KEEP_PX` to `FAR_REMOVE_PX` and wrap the `isFarRemoved` comment.
  - code #14: `ENEMY_FRAME_KEYS` becomes a `Record<EnemyKind, readonly [string, string]>` with
    no `?? []` fallback.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. The new unit test shows a branch
  dropped with the computed lead lands within one 60 fps frame (17 ms) of its warning's end for
  the first and the last branch at rage. `forest.spec.ts` passes.

### M2. README map table (code #1)

- Owner: game-dev (README is outside `docs/`)
- Files: `README.md`
- Fix: the Mossvine Wilds row sits inside the indented Map table with no blank line before it,
  and the Coral Reef paragraph gets its two-space indent back. Run `pnpm format`.
- Check: the rendered README shows one table with five rows, and the paragraph stays inside the
  list item. `pnpm format` leaves the file unchanged on a second run.

### M3. Forest hazard journeys (tests #1, the core)

- Owner: test-writer
- Files: `tests/e2e/forest.spec.ts`, `tests/e2e/helpers.ts` if a shared helper is needed
- Fix: four journeys in the `gameplay` project on desktop only, each on forest level 1 with
  `quiet`, a placed hero and a spawned enemy next to it:
  - a flytrap logs its snap after its warning and costs the hero 1 hit (`HIT`);
  - a falling branch logs `branch spawned` and shows its shaking frame before it falls, and a
    hero without blue under it loses 1 hit;
  - with blue active, a falling branch landing on the hero costs no hp (the same set-up as the
    case above, so the pair shows blue is the cause);
  - the flytrap does not block: a hero walking right passes its x.
    Fire ants at a ravine, the mosquito dart, the chimp leap and the fairy bolt are FIX LATER.
- Frame rate: wait on log entries and game state with `polling: 'raf'`, never on time or a frame
  count. Spawn hazards right beside the hero so no wait depends on walking speed. Time limits are
  for game events of under 3 s each, at least 4x their 60 fps game time.
- CI time: the four journeys together add at most about 40 s on a 15 fps CI shard.
- Check: `pnpm test:e2e tests/e2e/forest.spec.ts` passes 3 runs in a row with
  `--repeat-each=3`. Turning off blue's resistance to the falling branch makes the blue journey
  fail (try once by hand, then revert).

### M4. Baboon King move journeys (tests #2, #10)

- Owner: test-writer, after M1
- Files: `tests/e2e/forest.spec.ts`, `tests/e2e/menus.spec.ts` if the Victory journey moves
- Fix:
  - One journey watches the first pass of his queue (toss, bark, chimps, pound, drum, about 10 s
    of game time on easy) with the hero placed left of him: during the bark the hero's
    `velocity.x` is below 0 and `bark push start` then `bark push end` are logged. After the
    pound, two `quake` shots move in opposite directions. During the drum, a ground warning sits
    at the hero's x before the first `branchfall` shot spawns. One run covers all three moves to
    save CI time.
  - One journey sets the boss hp to 1 through `window.__game`, then lands a real attack with the
    attack key, and Victory follows. The existing `takeDamage(999)` journey can stay.
  - tests #10: the summon journey also counts active `chimp` and then `evilfairy` enemies, not
    only log entries, and drops the "1 to 2" count for the exact 2.
- Frame rate: wait on log entries and boss state with `polling: 'raf'`. The first-pass journey
  uses `BOSS_CYCLE_WAIT_MS`, which is about 4x its game time.
- Check: `pnpm test:e2e tests/e2e/forest.spec.ts` passes with `--repeat-each=3`. Turning the bark
  push toward the boss makes the bark journey fail (try once by hand, then revert).

### M5. Shift and M, and the unit gaps (tests #3, #4, #5, #7, #8, #9, #12, #13)

- Owner: test-writer
- Files: `tests/e2e/menus.spec.ts` or `tests/e2e/gameplay.spec.ts`, `src/controls.test.ts`,
  `src/game/level.test.ts`, `src/save.test.ts`, `src/game/forest.test.ts`,
  `src/game/bosses.test.ts`
- Fix:
  - tests #7: a desktop journey presses Shift and an attack shot appears, then presses M and the
    special cooldown starts. Read state, not time.
  - tests #8: `assignKey(b, 'jump', 1, KC.SHIFT)` gives `attack[1] === KC.UP`,
    `clearKey(b, 'attack', 1)` is allowed because Q remains, and the `keyName` table has SHIFT
    and M rows.
  - tests #3: levels 4 and 5 assert their seeded ravine, boulder and flytrap counts, and counts
    never drop from one level to the next.
  - tests #4: `it.each` over levels 1 to 5 compares each forest spawn table with the spec table.
  - tests #5: the Desert fallback test also asserts no `flytrap` or `boulder`, and no `evilfairy`
    on levels 1 to 3.
  - tests #9: `returns a Mossvine Wilds boss save unchanged` (forest, level 6).
  - tests #12: drop `spaces ants 30 px apart`, which only restates a constant.
  - tests #13: a unit test for `summonPair` order and the eels' inward `dir`.
- Check: `pnpm test:coverage` passes with no threshold lowered, and the controls.ts branches at
  180 to 186 are covered. Emptying attack slot 1 in `DEFAULT_BINDINGS` makes the Shift journey
  fail (try once by hand, then revert).

### M6. 404 headers: fixture comment and full header check (sec #1, #2)

- Owner: test-writer
- Files: `tests/e2e/serve-dist.mjs`, `tests/e2e/production.spec.ts`
- Fix:
  - sec #1: the `applyHeaders` comment no longer claims Cloudflare's behaviour. It says the local
    server sends the `_headers` rules on every response, 404s included, so the test checks the
    rules themselves, and that Cloudflare's handling of 404s is not confirmed here (see
    docs/STATUS.md). No change to `wrangler.jsonc`.
  - sec #2: the 404 test checks the same header set as the 200 test: CSP (`default-src` and
    `frame-ancestors`), `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`
    and HSTS. Share the expected values between both tests.
- Check: `pnpm build && pnpm test:e2e --project=production` passes. Removing
  `Referrer-Policy` from the 404 path in `serve-dist.mjs` makes the 404 test fail (try once, then
  revert).

### M7. Spec, privacy and STATUS (code #2 to #5, privacy #1, pen #1, pen #2)

- Owner: architect (done in this triage)
- Files: `docs/spec/game-design.md`, `docs/spec/privacy.md`, `docs/STATUS.md`
- Done:
  - code #5: the spec records the builder choices. Drum ground warnings start at the slap. Each
    drum branch reaches the floor as its warning ends, with the lead worked out from the physics
    (code #6, fixed in M1). No branch falls after the defeat. Flytraps are rooted but not
    blockers. Blue resists falling branches, rocks and drum branches whether they land on the
    hero or the hero walks into them.
  - code #3: "Pink is decided by default" now says the user confirmed it on 2026-12-20.
  - code #4: the hangman hints paragraph is reflowed.
  - The Coral Reef section no longer says beating the Empress leads to Victory. It leads to
    Mossvine Wilds level 1.
  - privacy #1: the log bullet covers enemy, boss, summon and obstacle positions in game
    coordinates.
  - pen #1, pen #2: privacy.md says save and bindings checks cover shape, not history, so a
    hand-written save can unlock a released world and one key can sit on several actions, and
    why that is accepted.
  - code #2: STATUS ticks F1 to F5, the spec sync drift item and the budget bump, corrects F7 and
    the phase line, and lists M1 to M6.
- Check: `/spec-sync` before the merge finds no drift on these points.

## Decisions

- tests #1 and #2 (scope): FIX NOW covers the rules a player meets most and the ones only the
  builders chose: flytrap snap, branch warning and hit, blue against branches, flytrap not
  blocking, and the bark, pound and drum. One boss run covers three moves, so the cost is about
  six journeys and under two minutes of CI time across the shards. The remaining hazards keep
  their unit-tested helpers and wait for a later PR.
- code #6 (drum timing): the spec follows the builder's intent (the branch lands as the warning
  ends) and the code changes to match, by formula rather than a new hand-tuned number. 80 ms late
  is small, but a warning that ends before the hit teaches players to step back in too early.
- sec #1 (Cloudflare and 404 headers): no Cloudflare doc was checked in this triage, and probing
  the live site is out of scope (CLAUDE.md rule 8). The fixture comment stops making the claim
  now. Setting `not_found_handling` would change what players get on a missing path, which is a
  deployment change for its own PR if the docs show it is needed.
- pen #2 (duplicate bindings): not a security or privacy issue, and only reachable by editing
  storage. Controls reset recovers. The existing STATUS item (run loaded bindings through the
  duplicate-key check, PR #8 review) covers the usability fix.

## FIX LATER (added to docs/STATUS.md)

| Id              | Finding                                                          | Where it goes                                       |
| --------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| tests #1 rest   | No journey for ants at a ravine, mosquito dart, chimp leap, bolt | Earlier: forest hazard journeys, second batch       |
| tests #6        | The touch forest journey checks no forest rule                   | Mossvine Wilds: with F6, the real-device check      |
| tests #11       | Weak asserts after the seaweed wait in `reef.spec.ts`            | Earlier: tighten to the seaweed body's left edge    |
| sec #1 source   | No Cloudflare source for `_headers` on 404s                      | Earlier: read the docs, record it in deployment.md  |
| pen #2          | Loaded bindings accept duplicate keys                            | Existing item, deferred from the PR #8 review       |
| perf #1         | Boss texture key built every frame                               | Earlier: boss frame keys built once, like enemies   |
| code #9         | Flytrap snap and bark push end not logged on kill or defeat      | Earlier: log on kill or defeat                      |
| perf #2, #3     | Small closures per frame in ant, crab and branch checks          | Earlier: plain loops when those files are next open |
| F6 and W3 phone | Real-device check, already open                                  | Mossvine Wilds, after the merge (user, 2026-12-20)  |

## REJECT

- sec #3, pen #3: the year-long `Cache-Control` on a missing `/assets/*` path is harmless because
  asset names are hashed, so a real file never shares a missing file's URL.
- code #7 and perf #5 as separate items: merged into M1.
- code #8 and perf #4 as separate items: merged into M1.
- sec #2 as a separate item: merged into M6.
- tests #8 as a separate item: merged into M5 with tests #7.
- pen #1 as a fix: a hand-written save is accepted by design (no backend, nothing to protect),
  recorded in privacy.md (M7).
- perf #1 as FIX NOW: not a regression and too small to measure, so it waits (FIX LATER).
