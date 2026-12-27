---
name: codebase-overview
description: Map of the repo (folders, key files, how a frame runs, where to add things). Load before exploring the codebase or when unsure where something belongs.
user-invocable: false
---

# Codebase overview

Keep this file current. The architect updates it when structure changes, and `/spec-sync`
reports drift.

## Where things live

| Path                           | What it holds                                                                                      |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `src/main.ts`                  | Phaser game config and scene list. Dev-only `window.__game` and `window.__log`                     |
| `src/constants.ts`             | Game data: maps, heroes, difficulties, power-ups, screen size                                      |
| `src/game/level.ts`            | Seeded level generation and spawn tables                                                           |
| `src/game/enemies.ts`          | Enemy kinds and their behaviour                                                                    |
| `src/game/bosses.ts`           | Bosses and their move queues                                                                       |
| `src/game/forest.ts`           | Mossvine Wilds rules: flytrap, fire ants, mosquito, branches, chimp, fairy                         |
| `src/game/candy.ts`            | Sugarplum Peaks rules: gumball landing and pops, reindeer pit lookahead, lobs                      |
| `src/game/reef.ts`             | Coral Reef rules: urchin spike cycle, crab scuttle                                                 |
| `src/game/swim.ts`             | Swimming in the Coral Reef and Desert lakes, jellyfish pulses, the Empress's pull                  |
| `src/game/health.ts`           | What a hit or hazard costs, and the segments of the life bar                                       |
| `src/game/steps.ts`            | Physics step counting: `StepMeter`, `stepsTimedOut`, `PHYSICS_STEP_MS`, `closeOpenMove`            |
| `src/game/step-guard.ts`       | `stepLeavesFloor`, `stepReachesWall`: stop enemies at pit edges and bosses at walls on slow frames |
| `src/game/drops.ts`            | What a beaten enemy or a solved puzzle drops: `ENEMY_DROPS`, `PUZZLE_REWARDS`, `rollDrop`          |
| `src/game/speech.ts`           | What the bosses say and when: `BOSS_SPEECH`, `BossSpeech`                                          |
| `src/game/map-select.ts`       | Map select rules: first open card, card moves, Game Over choices, where a beaten boss leads        |
| `src/game/king.ts`             | King Karrot rules: phases, damage, mini bosses, arena items and their one slot, log points         |
| `src/game/clock.ts`            | `GameClock`: game time that stands still while paused or the tab is hidden                         |
| `src/scenes/GameScene.ts`      | The level: hero, physics, HUD, power-ups, checkpoints, puzzle gate                                 |
| `src/scenes/MapSelectScene.ts` | The six world cards after hero select and after each boss win (ADR 0014)                           |
| `src/scenes/MenuScenes.ts`     | Boot, title, hero select (new game, gold switch, final fight), pause, game over, victory           |
| `src/scenes/PuzzleScene.ts`    | Riddle, brain teaser and hangman overlay                                                           |
| `src/scenes/ControlsScene.ts`  | Key rebinding screen                                                                               |
| `src/controls.ts`              | Key bindings, saved bindings, `ActionKeys`                                                         |
| `src/touch.ts`                 | Touch mode detection, on-screen button state (for `ActionKeys`), control positions and bar areas   |
| `src/ui/TouchControls.ts`      | Joystick, ATTACK, SPECIAL and menu button, drawn over the level                                    |
| `src/ui/tap.ts`                | `tapZone`: tap targets for the menus and overlays in touch mode                                    |
| `src/style.css`                | Page styles: the canvas, CSS rotation and the diagnostics panel                                    |
| `src/orientation.ts`           | Landscape in touch mode: fullscreen and lock, or CSS rotation                                      |
| `src/log.ts`                   | In-memory diagnostics log: levels, categories, counters (ADR 0010)                                 |
| `src/diag.ts`                  | `?diag=1` panel, browser and Phaser input listeners, watchdogs                                     |
| `src/save.ts`                  | Progress v2 (with the cleared list) in localStorage, validated on load, v1 migrated once           |
| `src/art.ts`, `src/sfx.ts`     | All art (pixel maps, each world's art drawn on demand) and sound (Web Audio)                       |
| `src/puzzles.ts`               | Puzzle banks                                                                                       |
| `public/_headers`              | Security headers (CSP and others) applied by Cloudflare                                            |
| `wrangler.jsonc`               | Cloudflare Worker settings (serves `dist`)                                                         |
| `src/test-support/`            | Unit test fakes: storage, canvas, and `fake-boss-host.ts` to run the real `Boss`                   |
| `tests/e2e/`                   | Playwright journeys (King Karrot: `king`, `touch-king`) and production header checks               |
| `scripts/`                     | CI helpers: bundle size, shard and Docker version checks, e2e skip and e2e gate                    |
| `docker/pen-test/`             | Container for `pen-tester` and agents' journeys (`.dockerignore` is an allow list)                 |
| `docs/spec/`                   | Source of truth: game design, controls, privacy, deployment                                        |
| `docs/decisions/`              | ADRs. Read before changing a decided approach                                                      |
| `docs/STATUS.md`               | Current phase, open questions, TODOs                                                               |
| `.claude/`                     | Agents, skills, rules, hooks (tests in `.claude/hooks/hooks.test.mjs`)                             |
| `.github/`                     | CI, nightly slow frames, PR title check, Dependabot, TypeScript 7 watch, PR template               |

## How a level runs

Boot draws the shared art once (`generateArt`: the heroes and what several worlds or menus show),
then Title. Each world's own art (enemies, boss, tiles, three background layers) is drawn when the
world starts and removed when another takes over, through `useWorldArt` in `src/art.ts` (ADR 0013).
The menus keep Desert and Tundra. Map select after a boss, from CONTINUE or from Game Over, and the
final hero select, keep only Desert. Game Over keeps the world it was lost in.

Game builds the level from `buildLevel(map, level)`, then each frame reads input through
`ActionKeys` (keyboard, plus the touch controls in touch mode, ADR 0008), updates shots, enemies and
bosses, moves the hero and spawns enemies. Some timed moves (King Karrot's charge, the Nutcracker's
run and the reindeer's charge, for example) count Arcade physics steps from the world's `worldstep`
event through `StepMeter` (`src/game/steps.ts`), not `update` calls, so they last the same on 60 Hz
and 120 Hz screens. Others, such as the bear's charge and the Evil Pirate Queen's jump, end on scene
time. Pause, Puzzle and the gold power-up Select run as
overlays on top of the paused Game. Puzzle and Select report back through `gameSceneOf`. Pause resumes
Game, or stops it and opens Title.

Each level start saves progress, and reaching the exit starts the next
level. Beating a boss adds the world to the cleared list, saves, and opens map select, or once all
six are cleared, hero select in its `'final'` mode. That mode opens before every attempt at King
Karrot and starts his arena (map `'king'`, level 6, never on map select). Beating him erases the
save and shows Victory. The hero, difficulty, score and cleared list travel in
scene data between Title, hero select, MapSelect, Game and Game Over. Only the Title (and the
dev URL start) loads the save. Erasing it reads it once more, for the log entry.

## Where to add things

- New map: `/add-map <id>` (the user starts it, and builders follow the steps in
  `.claude/skills/add-map/SKILL.md`).
- New hero, power-up or rule: spec first in `docs/spec/game-design.md`, then `src/constants.ts`.
- New stored data: add it to the inventory in `docs/spec/privacy.md` first (user approval).
- New decision with real alternatives: an ADR in `docs/decisions/`.
