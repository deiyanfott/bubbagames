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
- The build is one JavaScript bundle. Phaser is most of it. Each world adds a few kB of gzip
  (perf review).

## Decisions

### 1. Each world's art is drawn when the world starts and removed when it ends

Per-world art means everything only one world uses: its three backgrounds, tiles, platforms,
obstacles, enemies, boss and boss effects. Shared art stays drawn at boot for the whole session:
heroes (`<id>_0`, `_1`, `_big`), power-up orbs, HUD art (heart), flags, gate, exit, shared
projectiles and effects, and anything two or more worlds use.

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

### 3. One bundle for now, no per-world code splitting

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
| Shared art                        | 640,154 px (every texture that is not a `bg_` layer). Set as 581,958 px at Cloud Palace level 1 plus 10%, and kept after B1e found a peak of 609,398 px (see below) | Journey: non-background pixels in a level and on the Title are at most the budget, and a level's total is at most the budget plus one world |
| Boot draws                        | Shared art plus the menu worlds' backgrounds. Adding a world adds nothing (from W1)                                                                                 | Unit test: `generateArt` makes no per-world key                                                                                             |
| World draw time                   | 100 ms at most on desktop Chromium with 4x CPU throttling                                                                                                           | Measured and written in each world's PR from the `world art` log entry. Not gated: CI runners are too noisy                                 |
| Bundle size (from W2)             | Total gzip JavaScript in `dist` at most the size when W2 lands plus 10%. A world adds 25 KB gzip at most                                                            | CI step after `pnpm build`, with the budget in a checked-in file                                                                            |

Pixel counts are deterministic, so they gate CI. Times are not, so they are measured and written
down.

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

| Phase                             | Parts                                                                                                                                                                                         |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1 now (`perf/world-backgrounds`) | Backgrounds per world with `MENU_WORLDS`, `textures.create`, freeing the canvas, boot and world draw timing in the log, the background budgets and their checks                               |
| Mossvine Wilds                    | W1 all per-world art per world (its own PR `perf/world-art`, merged before `feat/mossvine-wilds`), W2 the bundle size check, W3 measure Mossvine's draw time                                  |
| When a trigger fires              | Code splitting (decision 3 triggers, then the user is asked again), the world card (draw budget exceeded), per-world audio buffers (first pre-rendered sound), dropping canvases after upload |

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

## Mossvine Wilds phase tasks

| #   | Agent         | Task                                                                                                                                                                                                                                                                  | Files                                                                     | Test                                                                                                                             |
| --- | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| W1  | `game-dev`    | One draw function per world for all its art, a shared list for art two worlds use, and `useWorldArt(scene, maps)` in place of `useWorldBackgrounds`. The dev enemy texture check moves from boot to each world's draw. Mossvine Wilds gets its own entry in F2 and F3 | `src/art.ts`, `src/scenes/*.ts`, `src/game/enemies.ts` (texture key list) | Unit: each world's keys cover its spawn tables and boss, no key belongs to two worlds, per-world pixel budget. B1d journeys pass |
| W2  | `test-writer` | CI bundle size check after `pnpm build`: gzip size of all JavaScript in `dist`, and of the game code outside Phaser, against a checked-in budget                                                                                                                      | `.github/workflows/`, `scripts/`, `package.json`                          | The CI step fails on a build over budget                                                                                         |
| W3  | `game-dev`    | Measure the Mossvine Wilds draw time as in B1e. Over 100 ms raises the world card (decision 4) with the architect                                                                                                                                                     | None                                                                      | Written figures in the PR                                                                                                        |

## User decisions (2026-12-19)

1. Code splitting: not now. The game stays one bundle. If a size trigger in decision 3 fires,
   the architect asks the user again before any splitting.
2. Controls screen: the Desert sky (`bg_desert_sky`), as in B1b.
3. World card, if it is ever built: the world name only (for example "MOSSVINE WILDS"), styled
   like the level banner. No "LOADING" text.

## Consequences

- Memory stays near one world's art in a level and two worlds' backgrounds on the menus, however
  many worlds are added.
- A world change costs a draw. Players see it as a slightly longer hold after "DEFEATED!" and when
  continuing a save from the Title.
- Every new texture needs an owner. A shared texture filed under one world shows Phaser's missing
  texture in another world, which the B1d and W1 checks catch.
