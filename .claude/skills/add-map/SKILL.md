---
name: add-map
description: Scaffold a new world (five levels and a boss) from the Cloud Palace pattern: spec, art, enemies, boss, level features, theme, hero strengths and weaknesses, tests and README rows.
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
   - `src/art.ts`: tiles, three background layers (`bg_<id>_sky`, `_far`, `_near`), exit,
     platform, enemy art as `<tex>_0` and `<tex>_1`, and the boss.
   - `src/game/level.ts`: the spawn table for levels 1 to 5 and the map's features.
   - `src/game/enemies.ts` and `src/game/bosses.ts`: new enemy kinds and the boss move queue.
   - `src/scenes/GameScene.ts`: the theme entry.
   - `src/puzzles.ts`: map-themed hangman words.
4. Tests: extend `src/game/level.test.ts` and `src/constants.test.ts` for the new map (the
   map-wide checks loop over `MAP_ORDER`, so most run automatically), and add a Playwright journey
   that beats the new boss.
5. Update the README tables and docs/spec/game-design.md.
6. Hand off to `game-dev` to fill in behaviour, then `test-writer`, then run `/review`.
