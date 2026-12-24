---
name: add-map
description: 'Scaffold a new world (five levels and a boss) from the Cloud Palace pattern: spec, art, enemies, boss, level features, theme, hero strengths and weaknesses, tests and README rows.'
argument-hint: [map-id]
disable-model-invocation: true
---

Scaffold the map `$ARGUMENTS`.

1. Look up the map in docs/spec/game-design.md. If its enemies, boss, hazards, power-up effects
   and hero strengths and weaknesses are not written down, stop and ask the architect (who asks
   the user for anything that is a design choice).
2. Check each hero stays at two strong and two weak maps after the change. If not, stop and ask.
3. Six worlds are built in, so a seventh needs a plan from the architect. Stop here until the plan
   answers all of these:
   - **Map select:** `CARD_YS` in `src/scenes/MapSelectScene.ts` has two rows of three. Where does a
     seventh card go, on a phone too? Add its colour to `MAP_SWATCH`.
   - **Order:** a version 1 save counts every world before its own as cleared (`src/save.ts`), so a
     world put in the middle of `MAP_ORDER` would be marked as beaten.
   - **King Karrot:** he opens when every world in `MAP_ORDER` is cleared. A saved game at his arena
     would go back to map select until the new world is beaten. Is that wanted?
   - **His fight:** one mini boss for each world, but `KING_PHASE_PERCENTS` has six phases. The new
     boss needs a `MINI_QUEUES` entry, and his arena must stay in its art budget.
   - **The text "six"** in the specs, the README, `game-rules` and `privacy-rules`.
4. Add, following how the Cloud Palace does it:
   - `src/constants.ts`: add the id at the end of `MAP_ORDER` (step 3 says why), plus names, titles,
     boss name, common power-ups and `POWER_DESC` entries, and the heroes' `strong` and `weak` lists.
   - `src/art.ts`: a world draw in `WORLD_ART` with the map's tiles, exit, enemy art as
     `<tex>_0` and `<tex>_1`, the boss and three background layers (`bg_<id>_sky`, `_far`,
     `_near`). It is drawn only while the world is in use (ADR 0013). Use `textures.create`,
     not `addCanvas`, and keep each world's own art under 300,000 px. Name each new enemy's
     texture in `ENEMY_TEX` in `src/game/level.ts`, and its boss in `WORLD_BOSS` and
     `BOSS_SUMMONS`.
   - `src/game/level.ts`: the spawn table for levels 1 to 5 and the map's features.
   - `src/game/enemies.ts` and `src/game/bosses.ts`: new enemy kinds and the boss move queue.
   - `src/scenes/GameScene.ts`: the theme entry.
   - `src/puzzles.ts`: map-themed hangman words.
5. Tests: extend `src/game/level.test.ts` and `src/constants.test.ts` for the new map (the
   map-wide checks loop over `MAP_ORDER`, so most run automatically), and add a Playwright journey
   that beats the new boss. In `tests/e2e/levels.spec.ts`, check the new world's backgrounds with
   `expectArt(page, bgKeys('<id>'))` where a journey first reaches it. The shared art budget
   (`SHARED_ART_PIXELS` in `tests/e2e/world-art.spec.ts`) must still pass with the new world's
   enemies and boss.

   Also cover what step 3 raises:
   - Map select reaches the new card by keyboard (`tests/e2e/map-select.spec.ts`) and by tap
     (`tests/e2e/touch-map-select.spec.ts`).
   - `src/save.test.ts`: a version 1 save doesn't mark the new world as cleared, and a save at King
     Karrot's arena without the new world does what the plan says.
   - `src/game/king.test.ts`: the phases and the new boss's `MINI_QUEUES` entry.
   - A touch journey in which ATTACK hurts the new boss, as in `tests/e2e/touch-reef.spec.ts`.

6. Update the README tables and docs/spec/game-design.md.
7. Hand off to `game-dev` to fill in behaviour, then `test-writer`, then run `/review`.
