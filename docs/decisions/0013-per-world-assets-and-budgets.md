# 0013 Per-world art, memory and boot budgets as worlds are added

Status: accepted (2026-12-19). Step 1 (B1) carries out ADR 0012 decision 5, which the user
accepted on 2026-12-18. The user answered the three open questions on 2026-12-19 (User
decisions, below).

## Context

Boot (`BootScene.create`, `src/scenes/MenuScenes.ts`) calls `generateArt` (`src/art.ts`), which
draws every texture of every world: heroes, enemies, bosses, tiles, obstacles and twelve
960 by 540 background layers. More worlds and features are planned, so boot time and memory grow
with every world. The aim is a fixed, small cost per world.

What the code does today, read on 2026-12-19:

- `add()` registers each canvas with `textures.addCanvas`. In Phaser 4.3 that makes a
  `CanvasTexture`, whose constructor also calls `getImageData` over the whole canvas and keeps the
  result (`node_modules/phaser/src/textures/CanvasTexture.js:119`). Nothing in `src/` uses the
  `CanvasTexture` features (pixel reads, `refresh`). So each background layer is probably held
  three times: about 2.07 MB of GPU texture, 2.07 MB of canvas backing store and 2.07 MB of
  `ImageData`. The perf review (2026-12-18) counted only the first two (about 50 MB). If the
  third copy is real, the backgrounds alone take about 75 MB today. B1 measures it with a heap
  snapshot (B1e found the copies: 148 `ImageData` objects on main, see B1 results).
- Menus use world backgrounds: the Title shows Desert on the left and Tundra on the right, the
  new-game Select and the Victory screen use Desert and Tundra, Game Over uses the world the hero
  died in, and Controls uses `bg_cloud_sky` (`src/scenes/ControlsScene.ts:46`).
- In-game, `buildBackground` (`src/scenes/GameScene.ts`) adds the three layers as tile sprites.
  In WebGL a tile sprite reads the texture directly. Only Phaser's canvas renderer makes its own
  copy per tile sprite.
- `scene.start` queues a stop of the current scene before the start of the next
  (`ScenePlugin.start`), so the old scene's images are destroyed before the next scene's
  `create` runs. That makes `create` a safe place to remove the previous world's textures.
- Sound is synthesised on demand with Web Audio oscillators (`src/sfx.ts`). No audio buffers are
  kept, so sound costs code size only.
- The build was one JavaScript bundle when this ADR was written. Phaser is most of it. Each
  world adds a few kB of gzip (perf review). Since W2, Phaser sits in its own `phaser-<hash>.js`
  file and both files load at startup (decision 3).

## Decisions

### 1. Each world's art is drawn when the world starts and removed when it ends

Per-world art means everything only one world uses: its three backgrounds, tiles, platforms,
obstacles, enemies, boss and boss effects. Shared art stays drawn at boot for the whole session:
heroes (`<id>_0`, `_1`, `_big`), power-up orbs, flags, gate, totem, shared
projectiles and effects, and anything two or more worlds use. Exit doors are per world
(`exit_<map>`, one world each), as the W1 build brief settles.

| Option                                             | For                                                                                     | Against                                                                                                                      |
| -------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Draw everything at boot (today)                    | No lifecycle code                                                                       | Boot time and memory grow with every world. About 12 to 19 MB more per world                                                 |
| Backgrounds only per world (ADR 0012 decision 5)   | Takes almost all the memory. Small change                                               | Boot still draws every world's sprites, so boot time keeps growing a little per world                                        |
| All per-world art per world, in two steps (chosen) | Boot and memory stay flat as worlds are added. Lays the ground for code splitting later | Every texture key needs an owner (shared or one world). Cross-world reuse must be listed, or a world shows a missing texture |

Step 1 is B1 (backgrounds, below). Step 2 is W1 in the Mossvine Wilds phase: the rest of the
per-world art moves into one draw function per world, called by the same lifecycle.

Menus keep a fixed set of "menu worlds", Desert and Tundra (`MENU_WORLDS`), because the Title,
the new-game Select, Controls and Victory show them. So the most ever resident is shared art plus
two worlds' backgrounds on the menus, or shared art plus one world in a level, however many
worlds exist.

### 2. Textures are registered with `textures.create`, and the canvas is kept

| Option                                              | For                                                      | Against                                                                                                                     |
| --------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `textures.addCanvas` (today)                        | No change                                                | Keeps a full `ImageData` copy of every texture we never read                                                                |
| `textures.create(key, canvas, w, h)` (chosen)       | Same rendering, no `ImageData` copy. One line in `add()` | No `CanvasTexture` helpers, which nothing uses                                                                              |
| `create`, then drop the canvas after the GPU upload | Halves the remaining memory again                        | Phaser re-uploads from the source after a lost WebGL context (phones do lose it), and the canvas renderer fallback needs it |

Removing a texture: read its source canvas, call `textures.remove(key)` (which deletes the GPU
texture), then set the canvas `width` and `height` to 0. Safari keeps a canvas's backing store
until garbage collection, and zeroing frees it straight away. For the same reason the small
canvas that `pixelCanvas` draws on in art pixels is zeroed once it has been scaled up, and a
world whose layers are only partly resident has its remaining layers removed (and zeroed)
before the drawer redraws all three.

### 3. Everything loads at startup, no per-world code splitting

| Option                                                     | For                                                                                     | Against                                                                                                                                                                                                                       |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| One bundle (chosen for now)                                | After the page loads the game makes no requests and plays offline. Nothing can go stale | Download and parse grow with every world, by a few kB of gzip each                                                                                                                                                            |
| Vite `import()` per world (art, level data, enemies, boss) | Boot parses only the shared code and the first world                                    | A request to our own origin at each world change. Breaks offline play after load. A tab opened before a deploy asks for chunk names the new deploy no longer serves, so the world fails to load unless we add retry or reload |
| `import()` per world, all chunks preloaded at boot         | Parse is still split. No requests at world change                                       | Same download as one bundle. Adds the build and stale-chunk complexity for a small parse saving                                                                                                                               |

The CSP allows same-origin chunks: `script-src 'self'` covers `import()` of a file from our own
build, and Vite's preload helper adds `<link rel="modulepreload">` from script, not inline code.
`base: './'` keeps chunk paths relative. No header change would be needed. Rule 2 in CLAUDE.md
says "everything ships in the build". Chunks are part of the build, but loading one mid-game is a
network request to our own origin. The user chose one bundle for now and is asked again before
any splitting (user decision 1).

Phaser vendor split (W2, user decision 4 of 2026-12-20). W2 must measure the game code outside
Phaser. `vite.config.ts` therefore puts Phaser in its own `phaser-<hash>.js` file with a
`codeSplitting` group. This is not lazy loading: the game has no `import()`, `index.html` loads
both files at startup (Vite adds a `modulepreload` link for Phaser), and nothing is fetched
mid-game. So none of the worries in the table above apply: play stays offline after load and no
chunk can go stale. It also means a returning player downloads about 46 kB after a game-only
deploy instead of about 453 kB, because the Phaser file keeps its hash until Phaser is upgraded.
The other option was one file, with Phaser measured from rolldown's chunk metadata or a separate
analysis build. It keeps one request but makes the check depend on build internals, and it gives
up the caching gain. Per-world `import()` and any other lazy loading still need the user's
agreement first.

Revisit when either trigger fires (W2 reports both numbers on every build): the game code
outside Phaser passes 200 KB gzip, or one world's code passes 30 KB gzip.

### 4. The level banner hides drawing time, with a loading card only if needed

| Option                                                                     | For                                                                               | Against                                                                                          |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Draw in `create`, before the first frame, behind the level banner (chosen) | No new UI. The previous frame ("LEVEL CLEAR!" or "DEFEATED!") holds while drawing | A slow phone may hold that frame for a moment at a world change                                  |
| A world card that draws one layer per frame, then starts the level         | Smooth on slow phones. Shows the world name                                       | New UI, input and physics must wait, and journeys must wait for it                               |
| Draw in a Web Worker with `OffscreenCanvas`                                | Main thread stays free                                                            | Needs a worker file and transfer code. `OffscreenCanvas` 2D is missing on iOS Safari before 16.4 |

The fallback for slow phones is the world card (row 2), added only when the draw budget below is
exceeded. It shows the world name only, styled like the level banner (user decision 3).

### 5. Sound stays synthesised on demand

Sounds are oscillator notes made when played, so a world's sounds cost no memory between plays.
If a future feature needs pre-rendered `AudioBuffer`s (music, long effects), they are rendered
when the world starts and released when it ends, through the same lifecycle as the art.

### 6. Budgets and the checks that catch a regression

| Budget                            | Value                                                                                                                                                               | Check                                                                                                                                       |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Backgrounds resident in a level   | Exactly the current world's 3 layers, 1,555,200 px (about 6.2 MB GPU plus 6.2 MB canvas)                                                                            | Journey: `bg_` keys and their pixels through `window.__game.textures` (dev)                                                                 |
| Backgrounds resident on the menus | Exactly the 6 layers of `MENU_WORLDS`, 3,110,400 px                                                                                                                 | Journey on the Title                                                                                                                        |
| Other per-world art (from W1)     | 300,000 px a world at most                                                                                                                                          | Unit test sums the canvases each world's draw function makes                                                                                |
| Shared art                        | 283,258 px (every texture no world owns). Set after W1 as the measured peak, 257,507 px, plus 10%. It was 640,154 px from B1 until W1 moved the sprites (see below) | Journey: non-background pixels in a level and on the Title are at most the budget, and a level's total is at most the budget plus one world |
| Boot draws                        | Shared art plus the menu worlds' backgrounds. Adding a world adds nothing (from W1)                                                                                 | Unit test: `generateArt` makes no per-world key                                                                                             |
| World draw time                   | 100 ms at most on desktop Chromium with 4x CPU throttling                                                                                                           | Measured and written in each world's PR from the `world art` log entry. Not gated: CI runners are too noisy                                 |
| Bundle size (from W2)             | Total gzip JavaScript in `dist`, and the game code outside Phaser, at most the size when W2 lands plus 10%. A world adds 25 KB gzip at most, through a budget bump  | CI step after `pnpm build`, with the budget in a checked-in file                                                                            |

Pixel counts are deterministic, so they gate CI. Times are not, so they are measured and written
down.

The bundle budget (W2 landed at 499 kB total and 51 kB game code) is a regression gate, not a
world allowance. Its 10% headroom is about 5 kB of game code, so a new world will normally pass
it. That PR raises the budget with `pnpm check:bundle --write` and gives, in its description, the
growth of both numbers. The reviewer accepts up to 25 KB gzip of game code per world. More than
that comes back to the architect. So does a decision 3 trigger, and if that trigger means
splitting, the user is asked. Mossvine Wilds (`feat/mossvine-wilds`) is the first PR expected to
bump it. Other PRs that grow the bundle give a reason for the bump in the same way (fix list:
docs/reviews/2026-12-20-ci-bundle-size-fixes.md).

W1 (PR #29) reset the shared art budget to 283,258 px (`SHARED_ART_PIXELS` in
`tests/e2e/world-art.spec.ts`): the measured peak of 257,507 px plus 10%, once each world's sprites
had left shared art. Peaks since then are 261,038 px with Mossvine Wilds (W3 results) and 266,568 px
with King Karrot (ADR 0014, B5 and B6 results), so it still holds. The rest of this section is the
decision that applied between B1 and W1.

The shared art budget stays at 640,154 px after B1e. B1e measured 581,958 px at Cloud Palace
level 1, as the test assumed, but boss levels hold more: the peak across all six heroes and both
easy and hard is 609,398 px (Coral Reef level 6 with the Penguin). The Title after a level holds
618,584 px, 15,048 px more than a fresh Title, because the Game scene's runtime textures stay
resident.

| Option                                               | For                                                                                                                                                                     | Against                                                                                                                     |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Keep 640,154 px (chosen)                             | Covers every measured case, 30,756 px above the level peak and 21,570 px above the Title after a level. A tighter gate catches shared art growth sooner. No code change | The 10% is over the Cloud level 1 figure, not over the peak, so the margin over the peak is about 5%                        |
| 670,338 px (the peak, 609,398, plus 10%, rounded up) | The stated rule (measured figure plus 10%) applied to the true peak                                                                                                     | Lets 30,184 px more shared art through unnoticed. W1 moves most sprites out of shared art and resets the budget soon anyway |

Keep 640,154 px. It already passes every case with room to spare, and the budget exists to make
shared art growth a deliberate decision. Adding something large to shared art before W1 should
trip it and come back here. W1 measures shared art again once the per-world sprites leave it and
sets a new budget from the largest level or menu figure plus 10%.

### 7. Out of scope

- No backend, no download of art or code from anywhere but our own build, no asset files (rule 3).
- No service worker. The game makes no requests after load, so offline caching has nothing to
  serve, and a stale worker cache would be one more way to show an old build.
- No lower-resolution backgrounds (ADR 0012 decision 5: `PX` 3 can't scale back onto the pixel
  grid).

## Phases

| Phase                             | Parts                                                                                                                                                                                                   |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 now (`perf/world-backgrounds`) | Backgrounds per world with `MENU_WORLDS`, `textures.create`, freeing the canvas, boot and world draw timing in the log, the background budgets and their checks                                         |
| Mossvine Wilds                    | W1 all per-world art per world (its own PR `perf/world-art`, merged before `feat/mossvine-wilds`), W2 the bundle size check, W3 measure Mossvine's draw time                                            |
| When a trigger fires              | Per-world code splitting (decision 3 triggers, then the user is asked again), the world card (draw budget exceeded), per-world audio buffers (first pre-rendered sound), dropping canvases after upload |

## B1 build brief

Branch `perf/world-backgrounds`. Expected numbers: on the Title 6 background layers instead of
12, in a level 3. Boot no longer draws the Cloud Palace and Coral Reef backgrounds (perf #2 of
docs/reviews/2026-12-18-coral-reef.md).

| #   | Agent         | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Files                                                                                                | Test                                                                                        |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| B1a | `game-dev`    | In `add()` use `textures.create(key, c, c.width, c.height)`. Move the background parts of `drawBackgrounds`, `cloudArt` and `coralArt` into one drawer per map. Export `MENU_WORLDS` (Desert, Tundra), `backgroundKeys(map)` and `useWorldBackgrounds(scene, maps)`: remove every other map's existing `bg_` keys (source canvas, `textures.remove`, canvas size to 0), then draw any missing layers of `maps`. Calling it again with the same maps draws nothing. A map with no drawer throws an `Error` naming it. Log `scene` `world art` with kept maps, drawn and removed counts and ms. `generateArt` no longer draws backgrounds. Boot logs `scene` `boot art` with ms and the texture count                             | `src/art.ts`, `src/scenes/MenuScenes.ts` (`BootScene`)                                               | B1c                                                                                         |
| B1b | `game-dev`    | Call `useWorldBackgrounds` before any background image is added: Game with `[map]` in `buildBackground`, Title, new-game Select, Controls and Victory with `MENU_WORLDS`, Game Over with `[map]`. The gold power-up Select (`mode: 'switch'`) must not call it, because the paused Game still shows its world. Controls uses `bg_desert_sky` instead of `bg_cloud_sky` (user decision 2). Victory keeps Tundra                                                                                                                                                                                                                                                                                                                  | `src/scenes/GameScene.ts`, `src/scenes/MenuScenes.ts`, `src/scenes/ControlsScene.ts`                 | B1d                                                                                         |
| B1c | `test-writer` | Unit test with a fake texture manager and a stubbed `document.createElement('canvas')` (no-op 2D context, in `src/test-support/`): `generateArt` adds no `bg_` key, every map in `MAP_ORDER` draws three 960 by 540 layers, switching from `MENU_WORLDS` to `['coral']` removes six keys and zeroes their canvases, a second call draws nothing, `'forest'` throws until it has a drawer                                                                                                                                                                                                                                                                                                                                        | `src/art.test.ts`, `src/test-support/fake-canvas.ts`                                                 | The test itself                                                                             |
| B1d | `test-writer` | Journeys, with two helpers in `tests/e2e/helpers.ts`: `backgroundKeys(page)` and `missingTextures(page)` (objects in active scenes whose texture is `__MISSING`). Assert keys and no missing textures on: the Title, a dev URL level (`?map=coral&level=1`), the existing boss to next world journeys, CONTINUE from a seeded save in another world, Game Over then BACK TO TITLE and RETRY, Pause then quit to title, Controls, the Victory journeys, a gold switch on a reef level (coral keys still there after the overlay closes), and a touch project run of the dev URL level. Level 1 to 2 in the same world logs `world art` with 0 drawn. Total texture pixels in a level stay under the shared budget plus 1,555,200 | `tests/e2e/world-art.spec.ts`, `tests/e2e/helpers.ts`, existing specs where they reach those screens | The journeys, on all shards                                                                 |
| B1e | `game-dev`    | Measure on `main` and the branch, desktop Chromium with 4x CPU throttling: boot art ms, each world's draw ms, texture pixels on the Title and in a level, and a heap snapshot to confirm or rule out the `ImageData` copy. On the branch, boot is the `boot art` ms plus the Title's first `world art` ms (the menu worlds are boot work, decision 6). Also measure the Title after a reef level (6 layers redrawn). Put the figures in the PR description                                                                                                                                                                                                                                                                      | None                                                                                                 | Written figures. The architect copies them into this ADR and the shared art budget into B1d |

Edge cases the builder checks: the dev URL shortcut goes from Boot straight to Game, so only that
world is drawn. Restarting a level or respawning at a checkpoint keeps the textures. Game Over
shows the world the hero died in, which is still resident. Touch mode changes nothing here, but
the touch run catches a slower device path. After a lost WebGL context Phaser re-uploads only the
textures still registered, which is correct.

The B1 PR also updates `docs/spec/game-design.md`, `docs/spec/privacy.md` (art timing in the
log) and `.claude/rules/phaser.md`. After B1 merges, the architect updates the
`codebase-overview` skill, and the main session updates the `add-map` skill (a new map needs a
background drawer).

## B1 results (B1e, 2026-12-19)

Desktop Chrome at 1280 by 720 with 4x CPU throttling, Vite dev server, five fresh loads per tree,
median with the range in brackets. "Main" is `a15a4a5`, the branch's base. An earlier column
taken from a stale local `main` without Coral Reef (9 layers) is dropped.

| Measure                                 | Main                   | B1 branch              |
| --------------------------------------- | ---------------------- | ---------------------- |
| Boot art ms (`boot art`)                | 347 (338 to 370)       | 51 (38 to 51)          |
| Title's first `world art` ms (6 layers) | none                   | 10 (10 to 11)          |
| Boot plus the Title's art ms            | 347                    | 61 (48 to 62)          |
| Textures on the Title                   | 144                    | 138                    |
| Title background px                     | 6,220,800 (12 layers)  | 3,110,400 (6 layers)   |
| Title total px                          | 6,824,336              | 3,713,936              |
| Level background px                     | 6,220,800 (12 layers)  | 1,555,200 (3 layers)   |
| Level 3 total px (Desert to Coral)      | 6,794,523 to 6,802,656 | 2,128,923 to 2,137,056 |
| `ImageData` objects in a heap snapshot  | 148                    | 12                     |

World background draws on the branch, entered from the Title: Title to a Desert level 0 ms (3
removed, none drawn), Desert to Tundra 4 ms, Tundra to Cloud Palace 19 ms, Cloud Palace to
Coral Reef 5 ms, and a reef level back to the Title (6 menu layers redrawn) 6 ms. Every draw is
far under the 100 ms budget, so no world card is needed.

The heap snapshot confirms the `ImageData` copy: `textures.create` removed 136 of them. Their
pixel buffers sit outside the JS heap, so the JS heap barely moves (Title 7.3 MB on main, 7.1 MB
on the branch). The pixel drop above comes from holding fewer backgrounds. Shared art is the same
on main and the branch at every level, and the shared art budget is covered in decision 6.

## W3 results (2026-12-20)

Measured on `feat/mossvine-wilds` as in B1e: desktop Chrome at 1280 by 720 with 4x CPU
throttling, Vite dev server. Where a range is known it is in brackets.

| Measure                                           | Mossvine Wilds branch                    |
| ------------------------------------------------- | ---------------------------------------- |
| Coral boss to Mossvine level 1 (real Empress win) | 13 ms (12 to 15)                         |
| Coral to Mossvine level 3                         | 17 ms                                    |
| Coral to Mossvine level 6 (boss)                  | 13 ms                                    |
| Slowest world change                              | Tundra to Cloud Palace, 31 ms            |
| Boot art                                          | 18 ms, 36 textures                       |
| Boot plus the Title's art                         | 49 ms                                    |
| Forest world art (besides backgrounds)            | 86,202 px (29% of 300,000)               |
| Shared art peak                                   | 261,038 px (Title after the forest boss) |
| Game code outside Phaser, gzip                    | 51.43 kB (was 46.10 kB)                  |

Every forest draw is far under the 100 ms budget, so no world card is needed. The forest added
nothing to boot, because all its art is drawn by its world draw. The shared peak stays under
`SHARED_ART_PIXELS` (283,258) with 7.8% headroom. W1's peak was 257,507 px. This PR raises the
checked-in bundle budget to cover about 5.3 kB of game code growth, inside the 25 kB per world
allowance.

## Mossvine Wilds phase tasks

| #   | Agent         | Task                                                                                                                                                                                                                                                                  | Files                                                                     | Test                                                                                                                             |
| --- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| W1  | `game-dev`    | One draw function per world for all its art, a shared list for art two worlds use, and `useWorldArt(scene, maps)` in place of `useWorldBackgrounds`. The dev enemy texture check moves from boot to each world's draw. Mossvine Wilds gets its own entry in F2 and F3 | `src/art.ts`, `src/scenes/*.ts`, `src/game/enemies.ts` (texture key list) | Unit: each world's keys cover its spawn tables and boss, no key belongs to two worlds, per-world pixel budget. B1d journeys pass |
| W2  | `test-writer` | CI bundle size check after `pnpm build`: gzip size of all JavaScript in `dist`, and of the game code outside Phaser, against a checked-in budget                                                                                                                      | `.github/workflows/`, `scripts/`, `package.json`, `vite.config.ts`        | The CI step fails on a build over budget                                                                                         |
| W3  | `game-dev`    | Measure the Mossvine Wilds draw time as in B1e. Over 100 ms raises the world card (decision 4) with the architect                                                                                                                                                     | None                                                                      | Written figures in the PR                                                                                                        |

## W1 build brief

Branch `perf/world-art` from `main` at `a03e7cc` (B1 merged as #27). Merged before
`feat/mossvine-wilds`. No gameplay change: every world looks and plays as before.

### Ownership rule

A texture belongs to a world when exactly one world's levels or boss use it and no menu or
overlay shows it. Everything else is shared and drawn at boot by `generateArt`. A texture that a
second world starts to use moves to shared in the same change. Menus and overlays may show only
shared art and the art of `MENU_WORLDS`.

Ownership as read from the code on 2026-12-19 (enemy keys mean both `_0` and `_1`):

| Owner  | Textures                                                                                                                                                                                                                                                                                      |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Desert | scorpion, cactus, sandworm, vulture, imp, lavaboss, `poison`, `lavaball`, `sand_top`, `sand_fill`, `plat_desert`, `lava`, `water`, `exit_desert`, `bg_desert_*`                                                                                                                               |
| Tundra | yeti, bear, snowman, seal, deckhand, icicle, queen, `snowball`, `boulder`, `bullet`, `cannonball`, `ship`, `ice_top`, `ice_fill`, `crack_top`, `plat_tundra`, `icewater`, `exit_tundra`, `bg_tundra_*`                                                                                        |
| Cloud  | thundercloud, harpy, gargoyle, `gargoyle_stone`, statue, stormimp, stormking, `bolt`, `hail`, `cloud_top`, `cloud_fill`, `cloud_thin`, `skygap`, `plat_cloud`, `exit_cloud`, `bg_cloud_*`                                                                                                     |
| Coral  | crab, shark, boxjelly, eel, urchin, seaweed, empress, `shock`, `reef_top`, `reef_fill`, `trench`, `plat_coral`, `exit_coral`, `bg_coral_*`                                                                                                                                                    |
| Shared | heroes (`<id>_0`, `_1`, `_big`), `pw_pink`, `pw_blue`, `pw_gold`, `pw_rainbow`, `flag_off`, `flag_on`, `gate`, `totem`, `shadow` (ground warnings in three worlds), `poof` (wind enemies and bursts), `boom`, and the hero shots `fish`, `gift`, `sparkle`, `bubble`, `wave`, `bite`, `tidal` |

Edge cases found:

- No enemy is used by two worlds today. Each boss summons a kind from its own world (imp, deckhand,
  stormimp, eel). The imp and stormimp are separate textures.
- `crack_top` is named in the Desert and Coral themes in `GameScene.ts` but only Tundra has cracks.
  Make `Theme.crack` optional, set it for Tundra only, and throw an `Error` if a level has cracks
  and its theme has none.
- `sand_top` is also the Desert lake floor, and `water` is only used by Desert lakes. Both stay
  Desert.
- `spike` has no reader in `src/`, and `heart` none outside `art.ts`. If a full search confirms
  a texture is unread, delete it (no dead code) and say so in the PR. W1 confirmed both unread
  and deleted them, so neither is shared art any more.
- Menus show no enemy or boss art. The Title and new-game Select show `<id>_0` and `_big`, Victory
  shows `_big`, and the gold switch overlay shows `pw_gold`, `<id>_0` and `_big`. All shared. The
  gold switch Select still never calls the lifecycle, because the paused Game shows its world.
- Unbuilt maps fall back to Desert data: `themeFor`, `SPAWNS[map] ?? DESERT_SPAWNS` and the
  `staticKind` default (seal and snowman). After W1 a fallback would show missing textures, but
  `useWorldArt` throws first for a map with no drawer. W1 leaves the fallbacks alone. F1 adds
  forest entries to all three.

### API

- `WORLD_ART: Partial<Record<MapId, (scene: Phaser.Scene) => void>>` in `src/art.ts` replaces
  `BACKGROUND_DRAWERS`. Each world's function draws all its rows above, backgrounds included.
  `cloudArt` and `coralArt` become the Cloud and Coral draws. The Desert and Tundra parts of
  `generateArt`, `drawShapes` and `drawTiles` move into new Desert and Tundra draws.
- `add()` marks ownership: while a world draw runs, `useWorldArt` sets a module variable with the
  world, and `add()` writes it to `texture.customData.world` (Phaser 4 `Texture#customData`).
  Shared textures have no `world`. If a world draw adds a key that exists as a shared texture,
  `add()` throws an `Error` naming the key, so one key never has two owners.
- `useWorldArt(scene, maps)` replaces `useWorldBackgrounds` at every call site with the same
  arguments. It removes every texture whose `customData.world` is not in `maps` (source canvas,
  `textures.remove`, canvas size to 0, as decision 2), then draws each world in `maps` that is not
  fully resident. A world is fully resident when its marked key count equals the count recorded
  at its first draw (deterministic). A partly resident world has its remaining keys removed, then
  is drawn again in full. A map with no entry throws an `Error` naming it. The `world art` log
  keeps its fields, but `drawn` and `removed` now count textures of every kind.
- The whole world is the unit, on menus too: `MENU_WORLDS` keep all their art, not only
  backgrounds. That costs at most 600,000 px on the menus and keeps Title to Desert level 1 free of
  draws, as B1 measured.
- GameScene calls `useWorldArt(this, [this.map])` as the first line of `create()`, before terrain,
  player, enemies or boss, instead of in `buildBackground`.
- `backgroundKeys(map)` stays (the background budget checks use it). New:
  `worldKeys(scene, map): string[]` lists the resident keys marked with that world, sorted. B1's
  e2e helper `worldKeys(...maps)` builds background keys only, so rename it `bgKeys`.
- Game data owns which enemies a world uses, so the art never lists them. In `src/game/level.ts`:
  `WORLD_BOSS: Readonly<Partial<Record<MapId, BossKind>>>` (GameScene's `Theme.boss` goes),
  `BOSS_SUMMONS: Readonly<Record<BossKind, readonly EnemyKind[]>>` (the summon code in
  `src/game/bosses.ts` reads it), and `worldEnemyKinds(map)`: every kind in the map's five spawn
  tables, both `staticKind` slots and its boss's summons. `BossKind` is a type-only import.
- `enemyTextureKeys(kinds)` takes the kinds and returns their `_0` and `_1` keys, skipping wind
  kinds. After the W1 review it lives in `src/game/level.ts` with `isWind` and
  `ENEMY_TEX: Readonly<Record<EnemyKind, string>>` (each kind's texture name), and `KINDS` in
  `src/game/enemies.ts` reads its texture from `ENEMY_TEX`. That keeps `src/art.ts` free of the
  Phaser runtime: it imports Phaser types only, and its unit test needs no `phaser` mock. The
  first build put the function in `enemies.ts`, which loads the `Enemy` sprite class and Phaser.
  A new `src/game/enemy-art.ts` module was the other option. It was not chosen because
  `level.ts` already owns `EnemyKind` and `worldEnemyKinds`, and one more module adds an import
  for no separation the code needs. Fix list: docs/reviews/2026-12-19-perf-world-art-fixes.md.
- The dev enemy texture check leaves `BootScene`. `missingWorldTextures(scene, map)` in `src/art.ts`
  returns the keys of `enemyTextureKeys(worldEnemyKinds(map))` plus the boss's `_0` and `_1` that
  are not resident. Under `import.meta.env.DEV`, `useWorldArt` calls it after each world it draws
  and logs `error` `missing enemy textures` with the map, count and keys, as Boot does today.
  `useWorldArt` still takes typed `MapId`s only.

### Budgets

The per-world budget is 300,000 px of art besides the three backgrounds. The unit test measures
it with the fake texture manager: run `generateArt`, then `useWorldArt(scene, [map])`, and sum
`width x height` of each source canvas at `create` for keys marked with `map` that don't start
with `bg_`. It runs for every map in `MAP_ORDER`. The budget lives in the test as
`WORLD_ART_PIXELS = 300_000`, citing this decision.

`SHARED_ART_PIXELS` (640,154 today) is reset after W1. W1d measures shared art (no world mark,
not `__`) on the Title after a level and at every boss level with every hero on easy and hard,
takes the largest figure, adds 10% and rounds up. That figure replaces the constant in
`tests/e2e/world-art.spec.ts` and the Shared art row in decision 6. Expect roughly 250,000 to
350,000 px, since the heroes are most of it.

`texturePixels(page)` in `tests/e2e/helpers.ts` returns `{ backgrounds, world, shared, worlds }`:
`backgrounds` is `bg_` keys, `world` is other keys with a `customData.world`, `shared` is the
rest except Phaser's `__` keys, and `worlds` is the sorted list of world marks present. In a level
`worlds` is exactly `[map]`, `world` is at most 300,000 and the total at most
`SHARED_ART_PIXELS + 1,555,200 + 300,000`. On the Title `worlds` is `['desert', 'tundra']` and
`world` at most 600,000.

### Tasks

| #   | Agent         | Task                                                                                                                                                                                                                                                                                                                                                        | Files                                                                                                                           | Test                                            |
| --- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| W1a | `game-dev`    | Everything under API above: world draws, ownership mark, the shared key guard, `useWorldArt`, `worldKeys`, `missingWorldTextures` and the dev check, `WORLD_BOSS`, `BOSS_SUMMONS`, `worldEnemyKinds`, `enemyTextureKeys(kinds)`, optional `Theme.crack`, the GameScene call at the top of `create()`, Boot without the enemy check, every call site renamed | `src/art.ts`, `src/game/level.ts`, `src/game/bosses.ts`, `src/game/enemies.ts`, `src/scenes/*.ts`                               | W1b, W1c                                        |
| W1b | `test-writer` | Unit tests listed under Acceptance checks                                                                                                                                                                                                                                                                                                                   | `src/art.test.ts`, `src/test-support/fake-canvas.ts` (fake textures gain `customData`), `src/game/level.test.ts`                | The tests                                       |
| W1c | `test-writer` | Journey changes listed under Acceptance checks                                                                                                                                                                                                                                                                                                              | `tests/e2e/helpers.ts`, `tests/e2e/world-art.spec.ts`, `tests/e2e/touch-world-art.spec.ts`, other specs that use the B1 helpers | The journeys, every shard                       |
| W1d | `game-dev`    | Measure as B1e on `main` and the branch: boot art ms, each world's draw ms, shared and world pixels on the Title, in a level and at each boss. Set `SHARED_ART_PIXELS` as under Budgets. Figures in the PR description                                                                                                                                      | `tests/e2e/world-art.spec.ts` (the constant only)                                                                               | Written figures. The architect copies them here |

### Acceptance checks

Unit, in `src/art.test.ts` unless named:

- `generateArt draws no texture that a world owns`: no key from any world's draw, and none of
  the enemy and boss frames that `missingWorldTextures` checks for any map.
- `every world draws the enemy and boss textures its levels and boss use`: for each map in
  `MAP_ORDER`, `missingWorldTextures` is empty after `useWorldArt(scene, [map])`.
- `no texture key belongs to two worlds or to a world and the shared art`: the key sets of
  `generateArt` and each world's draw are disjoint.
- `each world draws at most 300,000 px besides its backgrounds`.
- `a world draw that adds a shared key throws`.
- `switching worlds removes every texture of the old worlds and zeroes their canvases`, `a second
call with the same worlds draws nothing`, `a world with one texture removed is drawn again in
full` and `a map with no world art throws` (`'forest'`): the B1c tests, widened from `bg_` keys
  to all world keys.
- `src/game/level.test.ts`: `worldEnemyKinds lists every spawn table kind, placed obstacle and
boss summon of the map`, and `no enemy kind is used by two worlds` (if one ever is, its art
  moves to shared and this test changes with it).

Journeys, in `tests/e2e/world-art.spec.ts` unless named:

- Every B1d journey passes with the renamed helpers. `world art` log checks assert `drawn` and
  `removed` as zero or above zero, not exact counts, which the unit tests own.
- `a level holds one world's art and stays inside the texture pixel budget` and `the Title holds
the menu worlds' art and no more`: the `texturePixels` checks under Budgets.
- New: `every world's level 3 and boss arena show no missing textures and log no missing enemy
textures`, a dev URL per map in `MAP_ORDER` at level 3 (cracks, lakes and both obstacle slots)
  and level 6. Boss shots stay covered by the boss to next world journeys.
- The gold switch journey on a reef level also checks that `texturePixels(page).worlds` is still
  `['coral']` after the overlay closes.
- `tests/e2e/touch-world-art.spec.ts`: the touch run checks `worlds` is `['coral']`.

### Slots Mossvine Wilds needs from W1

W1 builds none of this. It only shapes the API so F1 to F3 add data, not structure.

- `WORLD_ART.forest` arrives in F1 with backgrounds, tiles, exit and the boulder obstacle. F2 adds
  the enemies and F3 the boss to the same draw. All three land in the one `feat/mossvine-wilds`
  PR, because the W1b tests fail while a forest spawn table names a kind with no art.
- `BOSS_SUMMONS` holds a list because the Baboon King summons two kinds (chimpanzee and evil
  fairy, F3). The list says which kinds a boss can summon, so `worldEnemyKinds` and the art
  checks see them. It is not what one summon move spawns. Today each boss's summon loops over its
  list and spawns 2 per kind, which is right only while every list has one kind. A two-kind
  loop would put 4 on screen on top of up to 3 already active, past the "fewer than 4 active"
  rule in docs/spec/game-design.md. The spec gives the Baboon King two separate moves (Chimps
  and Fairies), each spawning 2 of one kind. So F3 gives each summon move its kind
  (`BOSS_SUMMONS.baboon[0]` for Chimps, `[1]` for Fairies), keeps the same cap check, and adds a
  unit test that one summon move adds at most 2 enemies. W1 leaves the cap alone (no gameplay
  change).
- The evil fairy's texture must not be `fairy`: `fairy_0` and `fairy_1` are the hero, shared.
  The shared key guard throws if F2 tries.
- The tundra yeti's shot is already `boulder`. If F2 names the boulder obstacle `boulder`, its
  frames are `boulder_0` and `boulder_1`, which is legal but easy to confuse. A distinct name is
  clearer. If the Baboon King's toss reuses the `boulder` shot, it moves to shared.
- The falling branch can use `groundWarning` (`shadow`, shared).
- F1 adds forest entries to `THEMES`, `WORLD_BOSS`, `SPAWNS` and `staticKind`, because each
  falls back to Desert or Tundra data otherwise.
- W3 reads Mossvine's draw time from the `world art` log, now covering all its art.

After W1 merges, the architect updates the `codebase-overview` skill and decision 6 (Shared art
and Other per-world art rows), and the main session updates `.claude/rules/phaser.md` (enemy
texture check at the world draw, `useWorldArt`) and the `add-map` skill (a new map needs a world
draw).

## User decisions (2026-12-19)

1. Code splitting: not now. The game stays one bundle. If a size trigger in decision 3 fires,
   the architect asks the user again before any splitting.
2. Controls screen: the Desert sky (`bg_desert_sky`), as in B1b.
3. World card, if it is ever built: the world name only (for example "MOSSVINE WILDS"), styled
   like the level banner. No "LOADING" text.

## User decision (2026-12-20)

4. Phaser vendor split: allowed. W2 puts Phaser in its own `phaser-*.js` file so the bundle
   check can measure the game code alone. Both files load at startup and nothing is fetched
   mid-game (decision 3). Lazy loading of any kind still needs the user's agreement first.

## Consequences

- Memory stays near one world's art in a level and two worlds' backgrounds on the menus, however
  many worlds are added.
- A world change costs a draw. Players see it as a slightly longer hold after "DEFEATED!" and when
  continuing a save from the Title.
- Every new texture needs an owner. A shared texture filed under one world shows Phaser's missing
  texture in another world, which the B1d and W1 checks catch.
