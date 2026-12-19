# Fix list: per-world art (2026-12-19)

Triage of the review of `perf/world-art` (W1, uncommitted on the branch at review time, base
`a03e7cc`). Design: ADR 0013 (W1 build brief).

7 FIX NOW (A1 to A7, A7 done by the architect in this triage), 3 FIX LATER, 3 REJECT. Security,
privacy and performance PASS. Code and test quality CONCERNS. No privacy or security FAIL.

Finding ids refer to the review: code #n, perf #n, tests #n. Duplicates are merged: the boss
summon log and cap (code #1, tests #8), the `MAP_ORDER` loop (code #5, tests #3), the exact
`generateArt` assertion (code #4, tests #4) and the `enemies.ts` import (code #2, perf #3).

Order: game-dev does A1 first, then A2 and A3. test-writer does A5 and A6 in parallel with
game-dev, and A4 after A1 (A4 removes the `phaser` mock that A1 makes unneeded). Journeys follow
the testing rule: no `scene.start`, use `waitForScene` and named wait constants from
`tests/e2e/helpers.ts`, and every journey stands alone. No coverage threshold may go down.

## Questions for the user

None. Everything in the review is settled by ADR 0013, the game design spec or this triage (see
Decisions).

## FIX NOW

### A1. Enemy texture data moves to `level.ts` (code #2, perf #3)

- Owner: game-dev
- Files: `src/game/level.ts`, `src/game/enemies.ts`, `src/art.ts`
- Fix: add `ENEMY_TEX: Readonly<Record<EnemyKind, string>>` (each kind's texture name, with
  TSDoc), and move `isWind` and `enemyTextureKeys` from `enemies.ts` into `level.ts`. `KindDef`
  drops `tex`, and `Enemy` reads `ENEMY_TEX[kind]`. `enemies.ts` imports `isWind` from
  `./level`, with no re-export. `art.ts` imports `enemyTextureKeys` from `./game/level`. The
  `Record` type makes every new kind in F2 name its texture.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. Grep finds no `game/enemies` in
  `src/art.ts` and no `tex:` in `src/game/enemies.ts`. The only non-type import of `phaser`
  reachable from `src/art.ts` is gone (`art.ts` keeps `import type Phaser`).

### A2. The summon log names what was spawned (code #1 log part, tests #8 log part)

- Owner: game-dev
- Files: `src/game/bosses.ts`
- Fix: the Empress summon log gives `kind` as the summoned kinds joined with a comma (`'eel'`
  today) and `count` as the number actually spawned, both read from `BOSS_SUMMONS.empress`, not
  literals. The summon cap is not changed (see Decisions).
- Check: `pnpm test` passes, and `tests/e2e/reef.spec.ts` (the summon journey near line 439)
  passes unchanged. Grep finds no `kind: 'eel'` in `src/game/bosses.ts`.

### A3. Small code clean-ups (code #8, code #9)

- Owner: game-dev
- Files: `src/scenes/GameScene.ts`, `src/art.ts`
- Fix:
  - code #8: check for a missing crack texture once, before the per-crack loop, and throw only
    when the level has at least one crack.
  - code #9: wrap the `sharedShapes` TSDoc line to 100 characters or fewer.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. No line in `src/art.ts` is over
  100 characters.

### A4. `art.test.ts` safety nets (code #4, tests #1, #4, #5, #6)

- Owner: test-writer, after A1
- Files: `src/art.test.ts`
- Fix:
  - Remove `vi.mock('phaser')` and its comment, since A1 leaves `art.ts` with no runtime Phaser
    import.
  - tests #1: mock `./game/level` so `worldEnemyKinds('desert')` also returns a kind from another
    world (for example `'eel'`, so no cast is needed). `useWorldArt(scene, ['desert'])` then logs
    exactly one `error` entry `missing enemy textures` with `map`, `count` and `keys` (`eel_0`,
    `eel_1`).
  - code #4, tests #4: after `generateArt` alone, `missingWorldTextures(scene, map)` equals the
    full checked key list for that map, for every map in `MAP_ORDER`.
  - tests #5: (a) a key already marked `tundra` makes a Desert draw that adds the same key throw.
    (b) after a draw that throws, `generateArt` leaves every shared key with no
    `customData.world` (the `finally` reset).
  - tests #6: replace `> 30` with an exact set: `generateArt`'s keys equal the ADR 0013 Shared row
    (heroes built from `HEROES` ids with `_0`, `_1` and `_big`, then the fixed names), with a
    comment citing the row.
- Check: `pnpm test:coverage` passes with no threshold lowered. The tests #1 test fails if the
  dev check in `drawWorld` is removed (try once by hand, then revert).

### A5. `level.test.ts` guarantees (tests #2, #7, code #7)

- Owner: test-writer
- Files: `src/game/level.test.ts`
- Fix:
  - tests #2: for every map in `MAP_ORDER` and every level 1 to 6, a level with cracks is on
    `tundra` or `cloud` only. This pins the `Theme.crack` throw in GameScene to maps that set it.
  - tests #7: `worldEnemyKinds(map)` equals, as a set, the union of the map's spawn table kinds,
    both `staticKind` slots and `BOSS_SUMMONS[WORLD_BOSS[map]]`.
  - code #7: narrow `WORLD_BOSS[map]` with `if (!boss) throw new Error(...)` in place of
    `?? 'lavaboss'`, and drop the `'forest' as MapId` cast.
- Check: `pnpm test:coverage` passes with no threshold lowered.

### A6. Journey loop and log helper (code #5, tests #3, code #6)

- Owner: test-writer
- Files: `tests/e2e/world-art.spec.ts`, `tests/e2e/helpers.ts`
- Fix:
  - code #5, tests #3: the level 3 and boss journey loops over `MAP_ORDER` from
    `../../src/constants`, so F1 covers Mossvine Wilds without editing the test.
  - code #6: add `logEntries(page)` to `helpers.ts` with TSDoc, and use it in the spec and in
    `worldArtLog`. Narrow `customData` with `typeof` checks, as `worldOf` in `src/art.ts` does,
    in place of the `as { world?: string }` casts.
- Check: `pnpm test:e2e` passes on every shard with the same 8 journeys. Grep finds no
  `'desert', 'tundra', 'cloud', 'coral'` literal list and no `as { world` in `tests/e2e/`.

### A7. ADR 0013 and STATUS (code #3, code #1 cap, perf #1)

- Owner: architect (done in this triage)
- Files: `docs/decisions/0013-per-world-assets-and-budgets.md`, `docs/STATUS.md`
- Done:
  - code #3: `heart` is dropped from decision 1 and from the Shared row of the W1 ownership
    table. The edge case notes that W1 deleted `heart` and `spike`. The PR description still
    records the deletion.
  - code #2: the W1 API section says `enemyTextureKeys`, `isWind` and `ENEMY_TEX` live in
    `level.ts`, with the option not taken.
  - code #1: the F3 slot says each summon move spawns 2 of one kind, never the whole list, with
    a unit test in F3.
  - STATUS ticks W1a to W1d, lists A1 to A6, adds the F3 summon rule and the summon journeys,
    and adds the real-phone measurement to W3.
- Check: `/spec-sync` before the merge finds no drift on these points.

## Decisions

- code #2 (where enemy texture data lives): moved now (A1), into `level.ts`. The two options
  were keeping it in `enemies.ts` (no change, but `art.ts` loads Phaser and the `Enemy` class and
  its test mocks `phaser`) or a data module. `level.ts` already owns `EnemyKind`,
  `worldEnemyKinds` and `BOSS_SUMMONS`, and it imports Phaser types only. A new
  `src/game/enemy-art.ts` would work too but adds a module for no separation the code needs. Now
  is cheaper than after F2, which adds seven kinds.
- code #1 (the summon cap): no code change in W1, a rule in the ADR 0013 F3 slot. The spec gives
  the Baboon King two separate summon moves (Chimps, Fairies), each spawning 2 of one kind under
  the same "fewer than 4 active" rule. So the cap holds as long as no move spawns the whole list,
  and changing the cap now would change gameplay in a branch that promises none. F3 owns the
  test.

## FIX LATER (added to docs/STATUS.md)

| Id                    | Finding                                                            | Where it goes                                     |
| --------------------- | ------------------------------------------------------------------ | ------------------------------------------------- |
| code #1 cap           | A two-kind summon list spawned in one move passes the summon cap   | F3: one kind per summon move, unit test (ADR F3)  |
| tests #8 journeys     | Only the Empress summon has a journey                              | F3 and F5: Lava Monster, Queen, Storm King summon |
| perf #1 (real device) | Tundra to Cloud is 29 ms on desktop, perhaps 60 ms on a weak phone | W3: also measure on a real mid-range phone        |

## REJECT

- perf #1 as a code change: 29 ms is well under the 100 ms budget that raises the world card.
  Only the measurement moves to W3.
- perf #2: under 1 ms, once per level start or restart, never per frame.
- perf #4: the 8 journeys are W1's acceptance check. They spread across the shards and don't
  touch Cloudflare build minutes.
