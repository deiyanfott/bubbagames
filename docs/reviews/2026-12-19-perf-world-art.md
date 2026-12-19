# Review: perf/world-art (W1), 2026-12-19

Branch `perf/world-art` against origin/main a03e7cc, uncommitted working tree. Diff: 18 files, 880 insertions, 322 deletions.

Tests: `pnpm test:coverage` 568 passed, no threshold failed (branches 98.55). Full e2e 133 passed, 3 skipped, 0 failed. Pen-tester not run (not a release review).

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | CONCERNS | 0        | 0    | 2      | 7   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 4   |
| Test quality | CONCERNS | 0        | 0    | 3      | 5   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |

**Overall: CONCERNS**

# Code quality

### Verdict: CONCERNS

The W1 lifecycle is correct. `useWorldArt` checks every map before it removes anything. It only skips a world whose count of marked keys matches the count recorded at its first draw, and it redraws a partly resident world in full. Everything shared is still drawn at boot and is never marked with a world: `shadow` (used by ground warnings from three bosses and the vulture), `poof`, `boom` and the hero shots. Each world-owned key I grepped is read only by its own world's code: `lavaball` (Desert boss lava column), `ship` (Tundra boss only), `water` and `sand_top` (Desert lakes only), and `cloud_thin` (Cloud cracks). `heart` and `spike` had no readers, so deleting them is right. Scene changes stop Game before the next scene's `create`, as in B1. I found nothing that would crash the game, lose a save or softlock a player.

### Findings

| #   | Severity | File:line                                                                                              | Issue                                                                                                                                                                                                                                                                                                             | Suggested direction                                                                                                                                                |
| --- | -------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium   | src/game/bosses.ts:461-470 (diff 1315-1321)                                                            | The Empress summon now loops over `BOSS_SUMMONS.empress`, but the log line still hardcodes `kind: 'eel', count: 2`. The same loop pattern in all four bosses spawns 2 per kind, so a two-kind list (the Baboon King in F3) puts 4 on screen even with 3 already active, which breaks the `countActive() < 4` cap. | Log the real kinds and count. Before F3, make the cap account for summons per call, or note this in the ADR's F3 slot.                                             |
| 2   | medium   | src/art.ts:652-653, src/art.test.ts:280-292                                                            | `art.ts` (pure drawing) now imports `game/enemies`, which loads the Phaser runtime and the `Enemy` class. The unit test has to mock `phaser` to load `art.ts`. The brief asked for this placement, but it ties the art module to sprite code.                                                                     | Ask the architect whether `KINDS[].tex` and `enemyTextureKeys` should move to a data module (for example `level.ts`) so `art.ts` has no Phaser runtime dependency. |
| 3   | low      | docs/decisions/0013-per-world-assets-and-budgets.md:92 and the brief's ownership table (diff line 123) | Both still list `heart` as shared art drawn at boot, but this branch deletes `heart` (and `spike`).                                                                                                                                                                                                               | Drop `heart` from both places and record the deletion in the PR, as the brief asks.                                                                                |
| 4   | low      | src/art.test.ts:551-559                                                                                | `generateArt draws no texture that a world owns` only checks `missingWorldTextures(...).length > 0`. The acceptance check says none of those frames may be shared, so this assertion would still pass if most enemy frames were drawn at boot.                                                                    | Assert that `missingWorldTextures` after `generateArt` equals the full key list for that map. Worth a look from test-quality-reviewer.                             |
| 5   | low      | tests/e2e/world-art.spec.ts:2063                                                                       | The new journey loops over a hardcoded `['desert', 'tundra', 'cloud', 'coral']`. The brief says "per map in `MAP_ORDER`", and other e2e specs already import from `src/constants`.                                                                                                                                | Import `MAP_ORDER` so Mossvine Wilds is covered without editing this test.                                                                                         |
| 6   | low      | tests/e2e/world-art.spec.ts:2073-2081, tests/e2e/helpers.ts:1701,1728                                  | The inline `__log` cast repeats the one in `worldArtLog`. The `customData as { world?: string }` casts have no comment saying why they are safe (code-style: assertions need one).                                                                                                                                | Add a `logEntries(page)` helper in helpers.ts, and narrow `customData` with `typeof` as `worldOf` does in art.ts.                                                  |
| 7   | low      | src/game/level.test.ts:1377, 1393                                                                      | `BOSS_SUMMONS[boss ?? 'lavaboss']` silently falls back to the Desert boss. `'forest' as MapId` is an unneeded cast, since `forest` is already a `MapId` (constants.ts:81).                                                                                                                                        | Narrow with `if (!boss) throw` and drop the cast.                                                                                                                  |
| 8   | low      | src/scenes/GameScene.ts:1567                                                                           | The missing-crack-texture check runs inside the per-crack loop, so it is tested once for every crack.                                                                                                                                                                                                             | Check once before the loop.                                                                                                                                        |
| 9   | low      | src/art.ts:875                                                                                         | The `sharedShapes` TSDoc line is about 106 characters, over the 100-character limit. Prettier does not wrap comments.                                                                                                                                                                                             | Wrap it onto two lines.                                                                                                                                            |

### Notes for architect

Decide #1 before F3 starts: a list of summons with a fixed 2-per-kind spawn breaks the summon cap. #2 is a structural choice about where enemy texture data lives. The rest are small fixes.

# Security

### Verdict: PASS

### Findings

| #    | Severity (critical/high/medium/low) | File:line | Issue | Why it matters |
| ---- | ----------------------------------- | --------- | ----- | -------------- |
| none |                                     |           |       |                |

Nothing in this change weakens security.

- **Headers, CSP, deploy:** the diff does not touch `public/_headers`, `wrangler.jsonc`, `package.json`, the lockfile or `.github/workflows`.
- **DOM writes:** no `innerHTML` or similar. World art is drawn on code-made canvases and registered with `textures.create`. Owners are recorded in `Texture#customData` (`src/art.ts`, `add()`).
- **URL parameters:** no new reads. The missing-textures check that moved from `BootScene` into `drawWorld` is still behind `import.meta.env.DEV` (`src/art.ts`, `if (!import.meta.env.DEV) return;` in `drawWorld`). The `?map=` / `?level=` shortcut in `src/scenes/MenuScenes.ts` is unchanged and still dev-only.
- **Untrusted input:** `useWorldArt` looks up `WORLD_ART[map]` by map name. The map reaches it from internal scene data, the dev-only URL shortcut, or a save that `isMapId` in `src/save.ts:16` checks against `MAP_ORDER`. So no prototype key such as `__proto__` can get there in production. Unknown maps throw rather than fail silently.
- **Dev-only globals:** `window.__game` and `window.__log` appear only in the e2e tests (`tests/e2e/helpers.ts`, `tests/e2e/world-art.spec.ts`), not in `src/`.
- **Secrets and network:** none added, and no `fetch` or other network calls.

### Notes for architect

There is nothing to fix for security. The one new production log line, `world art`, records only map names and texture counts, so it carries no personal data.

# Performance

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                                    | Issue                                                                                                                                                                                                                 | Estimated impact                                                                                                                                                                                                                                            |
| --- | ----------------------------------- | -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | src/art.ts `useWorldArt` (diff 1217 to 1253), src/scenes/GameScene.ts `create()` (diff 1551) | Changing world now draws sprites, tiles and backgrounds together. The slowest change is Tundra to Cloud at 29 ms, measured on desktop Chrome at 4x throttle. It is a one-off cost in `create()`, not a per-frame one. | 1 or 2 dropped frames at the world card. A weak phone could take about twice as long (around 60 ms), which is still under the 100 ms loading-card trigger. Boot drops by 37 ms, so boot plus Title goes from 64 ms to 45 ms overall.                        |
| 2   | low                                 | src/art.ts `useWorldArt`                                                                     | Every level start and life-loss restart scans all texture keys. It calls `worldOf` (`textures.get` plus `Reflect.get`) once per key, then `worldKeys` once or twice per map.                                          | Under 1 ms for about 70 to 100 keys. This is event-driven, not per frame, so it needs no change.                                                                                                                                                            |
| 3   | low                                 | src/art.ts:652 to 653                                                                        | `art.ts` now imports `enemies.ts` (a runtime Phaser import) and `level.ts` at runtime. Before, it only imported Phaser types. `missingWorldTextures` only does work in dev.                                           | No growth in gzip size, because the game ships as one bundle and these modules are already in it. The only cost is coupling: unit tests now need `vi.mock('phaser')`. A small pure data module for `enemyTextureKeys` would remove that coupling. Optional. |
| 4   | low                                 | tests/e2e/world-art.spec.ts:2063 to 2086                                                     | Adds 8 journeys (4 maps x levels 3 and 6), and each one boots the dev server game.                                                                                                                                    | Adds a few minutes of CI time per run, spread across the shards. These run in CI, not in Cloudflare Workers Builds, so build minutes there don't change.                                                                                                    |

### Leaks and frame cost

I found no memory leaks:

- **Order of work:** the old world's textures are removed before the new one is drawn, so two worlds are never in memory together.
- **Canvases:** every removed texture's canvas is shrunk to 0 by 0, so Safari can't keep the old pixels alive. This includes the icicle canvas that `icicle_0` and `_1` share. Both keys are removed in the same pass.
- **Sprites using removed art:** scenes that could still show a removed texture are already stopped when the new scene's `create()` runs. Pause quit stops Game before Title starts, and Victory and GameOver use `scene.start`.
- **Animations:** `anims.create` is not used, so removing a texture leaves no animation pointing at it.
- **`update()` loops:** the boss summon loops over `BOSS_SUMMONS` only run once per summon, not every frame. No other `update()` path changed.

### Notes for architect

Nothing blocks the merge. W3 should time Mossvine Wilds on a real mid-range phone rather than with 4x desktop throttling, since the current slowest change (Tundra to Cloud, 29 ms) is the closest one to the 100 ms trigger.

# Test quality

### Verdict: CONCERNS

All new behaviour in level generation has tests (`WORLD_BOSS`, `BOSS_SUMMONS`, `worldEnemyKinds`), and so does the per-world art lifecycle. No threshold was lowered, so nothing here is a FAIL. The gaps are a few weak or missing assertions on safety nets that F1 and F2 will rely on.

The drawn and removed counts are exact:

- **Unit tests:** every `toMatchObject` uses `worldCount(map)` or `worldCount(map) - 1`. None uses `>= 0` or `> 0`.
- **Journeys:** they read `worldTextureCount(page, ...)` from the live game and compare it with `toEqual`.

The unit counts come from the same `worldKeys` that `useWorldArt` uses to count `drawn`. So `drawn` is partly checked against itself, but `removed` is checked independently. The journeys are stricter than the brief, which asked only for zero or above zero. That is fine because they read live state.

### Findings

| #   | Severity | File:line                                                 | Gap                                                                                                                                                                                                                                                                                    | Test that should exist                                                                                                                                                                                                             |
| --- | -------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | src/art.ts:1199-1206 (drawWorld dev check)                | The `missing enemy textures` error is never shown to fire. The level 3 and 6 journeys only check that it is absent, so if the check were broken they would still pass. This is the net that catches F2 adding a kind with no art.                                                      | Unit test in `src/art.test.ts`: mock `./game/level` so `worldEnemyKinds` returns a kind with no art, call `useWorldArt(scene, ['desert'])`, then expect one `error` entry `missing enemy textures` with `map`, `count` and `keys`. |
| 2   | medium   | src/scenes/GameScene.ts:500-507, Theme.crack now optional | Desert and Coral lost `crack`. Only Coral is pinned to have no cracks (level.test.ts:198). A Desert level that generated cracks would throw at runtime, and the journeys only visit Desert levels 3 and 6.                                                                             | `src/game/level.test.ts`: for every map in `MAP_ORDER` and every level 1 to 6, `cracks.length > 0` only for `tundra` and `cloud`.                                                                                                  |
| 3   | medium   | tests/e2e/world-art.spec.ts:2063                          | The map loop hardcodes `['desert','tundra','cloud','coral']`, but the brief says "a dev URL per map in `MAP_ORDER`". When F1 adds forest to `MAP_ORDER`, this journey skips it without any error. `reef.spec.ts` already imports from `../../src/constants`, so importing is possible. | Loop over `MAP_ORDER` from `../../src/constants`.                                                                                                                                                                                  |
| 4   | low      | src/art.test.ts:557-558                                   | `missingWorldTextures(scene, map).length > 0` would still pass if `generateArt` drew all but one frame. In practice the first loop plus the "every world draws" test cover this, so the assertion adds little as written.                                                              | After `generateArt` only, expect `missingWorldTextures(scene, map)` to equal every checked frame for that map.                                                                                                                     |
| 5   | low      | src/art.ts:662-663, art.test.ts:592-600                   | The guard test covers only a shared key. The code comment also claims it blocks another world's key, which is untested. Nothing checks that `drawingWorld` is reset after a throw (the `finally`).                                                                                     | (a) Create a key marked `tundra`, draw Desert under that key, expect a throw. (b) After the throwing draw, run `generateArt` and expect every shared key to have no `customData.world`.                                            |
| 6   | low      | src/art.test.ts:76                                        | `draws sprites and tiles` was loosened from `> 50` to `> 30`, which is a count, not a behaviour.                                                                                                                                                                                       | Assert `generateArt`'s key set equals the ADR 0013 Shared row exactly.                                                                                                                                                             |
| 7   | low      | src/game/level.test.ts:1365-1380                          | `worldEnemyKinds` is checked for containment and no duplicates only. An extra kind no level uses would still pass.                                                                                                                                                                     | Assert that `worldEnemyKinds(map)` equals, as a set, the union of spawn-table kinds, `statics` kinds and `BOSS_SUMMONS[WORLD_BOSS[map]]`.                                                                                          |
| 8   | low      | src/game/bosses.ts:199-324                                | Summons now read `BOSS_SUMMONS`. Only the Empress summon is seen by a journey (reef.spec.ts:439). The eel summon log still hardcodes `kind: 'eel', count: 2`.                                                                                                                          | E2E coverage of the other three summons can wait for F3.                                                                                                                                                                           |

Coverage: all files at statements 99.88, branches 98.55, functions 100, lines 99.86, against thresholds of 99.88, 98.55, 100 and 99.86. `src/game/level.ts` at lines 99.2, statements 99.32, branches 97.77, functions 100. The uncovered line 387 is the old `pickOnPlat` fallback, not new code. Two thresholds were raised and none lowered. No real clock or fixed waits were added.

### Notes for architect

Fix #1 and #3 before `feat/mossvine-wilds`. #2 is a cheap generation guarantee to add now. The rest can go on the fix list as low.

# Privacy

### Verdict: PASS

### Findings

| #      | Severity (critical/high/medium/low) | File:line | Data involved | Issue | Fix direction |
| ------ | ----------------------------------- | --------- | ------------- | ----- | ------------- |
| (none) |                                     |           |               |       |               |

### Notes for architect

The W1 diff has nothing to report against docs/spec/privacy.md.

- **Storage:** The diff adds no localStorage, sessionStorage, IndexedDB or cookie access. In `src/`, only src/save.ts and src/controls.ts still touch storage, and this branch does not change either file. The only new storage access is a read of `bubbagames.biomebound.v1` in a Playwright test, and that key is in the inventory.
- **Network and third parties:** No fetch, XHR, WebSocket, sendBeacon, dynamic import from another site, outside URL or third-party SDK. The `await import('./art')` in a unit test is a local module.
- **Where world ownership is stored:** It sits on Phaser's in-memory `Texture#customData.world` (src/art.ts around line 76) and is never saved.
- **New log entries:** The `world art` info entry in src/art.ts around line 1843 and the dev-only `missing enemy textures` error (behind `import.meta.env.DEV`) go to the in-memory diagnostics log. They hold map ids, texture counts, texture keys and a draw time. None of that is player data or device data.
- **Device data:** No reads of location, camera, microphone or contacts, and no canvas or audio fingerprinting. Canvases are only drawn to and shrunk to 0 by 0 when freed.
- **Dev-only code:** The diff adds no new URL parameters. The existing `URLSearchParams` read in the game scene is still behind `import.meta.env.DEV`. The new uses of `window.__game` and `window.__log` are only in e2e tests (tests/e2e/helpers.ts, tests/e2e/world-art.spec.ts).
- **Cloudflare:** The branch does not change `wrangler.jsonc` or `public/_headers`.

I checked the diff for storage, network, logging and dev-only code. I did not read every line of the MenuScenes, ControlsScene and GameScene changes beyond what those searches turned up.
