---
name: add-map
description: 'Scaffold a new world (five levels and a boss) from the Cloud Palace pattern: spec, art, enemies, boss, level features, theme, hero strengths and weaknesses, tests and README rows.'
argument-hint: [map-id e.g. coral, forest, candy]
disable-model-invocation: true
---

Scaffold the map `$ARGUMENTS`.

1. Look up the map in docs/spec/game-design.md. If its enemies, boss, hazards, power-up effects
   and hero strengths and weaknesses are not written down, stop and ask the architect (who asks
   the user for anything that is a design choice).
2. Check each hero stays at two strong and two weak maps after the change. If not, stop and ask.
3. Add, following how the Cloud Palace does it:
   - `src/constants.ts`: add the id to `MAP_ORDER` in the agreed position, plus names, titles,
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
4. Tests: extend `src/game/level.test.ts` and `src/constants.test.ts` for the new map (the
   map-wide checks loop over `MAP_ORDER`, so most run automatically), and add a Playwright journey
   that beats the new boss. In `tests/e2e/levels.spec.ts`, check the new world's backgrounds with
   `expectArt(page, worldKeys('<id>'))` where a journey first reaches it. The shared art budget
   (`SHARED_ART_PIXELS` in `tests/e2e/world-art.spec.ts`) must still pass with the new world's
   enemies and boss.
5. Update the README tables and docs/spec/game-design.md.
6. Hand off to `game-dev` to fill in behaviour, then `test-writer`, then run `/review`.
