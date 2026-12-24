---
name: spec-sync
description: Compare docs/spec and the README with the code and report drift (maps, heroes, power-ups, levels, controls, saved data, headers). Reports only.
disable-model-invocation: true
context: fork
agent: Explore
---

Check that the specs, the README and the code agree. Do not edit anything.

1. Game design: compare docs/spec/game-design.md with `src/constants.ts`, `src/game/level.ts`,
   `src/game/map-select.ts`, `src/game/king.ts` and `src/puzzles.ts`: maps and their order,
   levels per map, heroes and their stats, strong and weak maps, power-ups and timers, lives and hit
   points, puzzle types per level.
2. README tables: the maps, heroes and power-ups tables in README.md against the same files.
3. Controls: docs/spec/controls.md against `DEFAULT_BINDINGS` in `src/controls.ts` and the touch
   controls, if present.
4. Privacy: docs/spec/privacy.md's storage inventory against every `localStorage` key in `src/`.
   Any stored key not in the inventory is drift.
5. Deployment: docs/spec/deployment.md against `wrangler.jsonc` and `public/_headers`.
6. `.claude/skills/codebase-overview/SKILL.md`: every path in its table exists, every file in `src/`,
   `scripts/` and `docker/` has a row or falls under one, and How a level runs matches the code.

Report as a table: area | spec says | code does | file:line | suggested owner (architect to
change spec, or a builder to change code).
