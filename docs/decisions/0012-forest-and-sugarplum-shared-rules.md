# 0012 Mossvine Wilds and Sugarplum Peaks: blockers, falling hazards, group spawns and boss helpers

Status: accepted (2026-12-18). The user chose both worlds' enemies, bosses and helpers on
2026-12-18 and asked for them to be designed together and built apart. The same day the user
named the bosses (the Baboon King and the Gingerbread Nutcracker) and chose the blue power-up
effects (falling things in the forest, sweets in Sugarplum Peaks). Pink passing through boulders
was confirmed by the user on 2026-12-20. Pink passing through candy cane statues was confirmed by
the user on 2026-12-19. The world designs are in
docs/spec/game-design.md (Mossvine Wilds, Sugarplum Peaks). Mossvine Wilds was called Forest
Grove until the user renamed it on 2026-12-18. Its `MapId` stays `'forest'`, which is why this
file's name still says forest.

## Context

The user's lists bring in things no world has yet, or not in this form: statue-like boulders and
candy canes, branches and gumballs falling from the sky, fire ants, and bosses that call two kinds
of helper "in turns". The two worlds would also take texture memory from about 50 MB to about 75 MB. Neither world needs
a new movement rule: both are ordinary land levels.

## Decisions

### 1. Boulders and candy cane statues are blockers, like Cloud Palace statues

Both reuse the statue rules exactly (`isBlocker`): immovable, not pushable, no gravity, pinned to
the floor, can't be hurt, and the pink power-up passes through them. They sit in the `deco` slots.
Their bodies stay lower than the lowest jump of any hero (jump stat 2: 640 px/s, about 136 px), so
a level test can check every hero can jump them.

| Option                          | For                                                                           | Against                                                                    |
| ------------------------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Blockers like statues (chosen)  | "Like statues" is what the user asked for. No new code path. Gives pink a job | Wider boulders make "inside a blocker when pink ends" more likely (logged) |
| Harmful statics like the cactus | More danger                                                                   | Not "still like a statue". Pink would have nothing to do in either world   |
| Breakable obstacles             | Rewards attacking                                                             | New rule, and the Ant (strong in the forest) would clear them too easily   |

### 2. Falling branches and gumballs use the icicle rule

Both are spawn table entries that appear above where the hero will be in about 0.45 s, warn, then
fall: the Tundra icicle's rule. Branches shake in the canopy for 700 ms and are wide and flat, so
the hero dodges sideways. Gumballs show a ground warning for 600 ms, then bounce twice and roll
before they pop. The bounce is new enemy physics (Arcade `bounce` on the body), the only part
that isn't reuse.

| Option                                                          | For                                                                         | Against                                             |
| --------------------------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------- |
| Icicle rule from the spawn table (chosen)                       | Proven, tested spawn path. Danger follows the hero, so it never feels empty | Random, so a layout can't be learned                |
| Fixed drop zones placed by the generator, triggered by the hero | Learnable, part of the seeded layout                                        | New level data and tests. Easy to outrun once known |
| Boss-only falls                                                 | Simplest                                                                    | The user listed both as level enemies               |

### 3. Fire ants spawn as a group

One spawn table entry (`fireant`) spawns 2 ants on levels 1 and 2 and 3 from level 3, in a line
30 px apart from one edge. Each ant counts toward `maxAlive` and the group shrinks to fit the cap,
so the cap still holds. Each ant has 1 hp and a body at least 27 px tall, so every hero's attack
reaches it.

| Option                   | For                                     | Against                                                             |
| ------------------------ | --------------------------------------- | ------------------------------------------------------------------- |
| Group of 2 or 3 (chosen) | Reads as a trail of ants, a new pattern | A new spawn shape, so the cap check needs a test                    |
| One ant at a time        | No new code                             | A single tiny ant is just a weak scorpion                           |
| A swarm of 6 or more     | Dramatic                                | Fills `maxAlive` alone on early levels and blocks every other enemy |

### 4. Boss helpers come in turns through two fixed summon moves

Each boss's move queue holds two summon moves, one per helper kind (`chimps` and `fairies`,
`minis` and `elves`). Each summons two helpers at the walls if fewer than 4 enemies are active,
like every boss today. The queue order alone makes them alternate.

| Option                                              | For                                                          | Against                                                         |
| --------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------- |
| Two fixed summon moves in the queue (chosen)        | No extra state. The move log already names which helper came | Twice as many summons per cycle as older bosses (9 moves each)  |
| One `summon` move and a counter that flips the kind | Keeps one summon per cycle                                   | Extra state to reset on retry, and the log needs the kind added |
| Random kind per summon                              | Varied                                                       | Not "in turns", and fights differ from run to run               |

### 5. Draw only the current world's backgrounds

Before the Mossvine Wilds build, in its own PR (`perf/world-backgrounds`): the three background
layers (`bg_<map>_sky`, `_far`, `_near`) are drawn when a world's level starts and the previous
world's are removed. Every other texture stays drawn at boot. Each world costs about 12.4 MB,
mostly its backgrounds (6.2 MB of GPU texture plus 6.2 MB of source canvas, perf review
2026-12-18), so the game holds about 50 MB with four worlds. Drawing only the current world's
backgrounds keeps memory near the four-world level instead of about 75 MB with six.

ADR 0013 extends this to all per-world art in a later step, keeps Desert and Tundra drawn on the
menus, and holds the detailed B1 tasks (B1a to B1e).

| Option                                    | For                                   | Against                                                                                                                  |
| ----------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Current world's backgrounds only (chosen) | Memory stays flat as worlds are added | A short pause (drawing three layers) when a new world starts. Needs care so the title and select screens don't need them |
| Keep drawing everything at boot           | No change                             | About 75 MB of textures. Older phones and iPads may drop the WebGL context                                               |
| Draw backgrounds at lower resolution      | Halves their memory                   | `PX` is 3, so a half-size layer can't scale back onto the same pixel grid and looks blurred                              |

### 6. Small rules

- Each world gets its own level seed: Mossvine Wilds 5000 + level x 37, Sugarplum Peaks 6000 +
  level x 37 (the Coral Reef is 4000 + level x 37).
- The `MapId` stays `'candy'`. Only `MAP_NAMES` and `MAP_TITLES` change to Sugarplum Peaks. The id
  is never shown to players.
- The boss bar colour goes in each world's theme (`bossBar` in `THEMES`, `src/scenes/GameScene.ts`),
  the per-map lookup the reef build added.
- The diagnostics log gains the categories `forest` and `candy` (ADR 0010).

## Consequences

- Most of both worlds is reuse: pits, blockers, the icicle spawn, the snowman-style shooter, the
  imp hop, the bear-style charge and the Pirate Queen's ground boss. New code is limited to the
  gumball bounce, the fire ant group, the flytrap snap, the mosquito dart, the bark push (the Storm
  King's boss wind, pointed away) and the shockwave.
- Victory moves twice: to the Baboon King in the Mossvine Wilds PR, then to the Gingerbread
  Nutcracker in the Sugarplum Peaks PR. Each PR adds a journey into its world's level 1. Each journey adds CI
  time (ADR 0011). Check the shard times after each PR.
- A hero left inside a wider blocker when pink ends is the most likely new bug. Both worlds log it
  and the build checks what the game does today with statues before adding boulders.

## Build brief

Branch names and order: `perf/world-backgrounds` from `main`, then `feat/mossvine-wilds` from `main`
after B1 is merged (the Coral Reef PR merged on 2026-12-19), then `feat/sugarplum-peaks` from `main` after Mossvine Wilds is
merged. Each runs `/review` and `/spec-sync` before merging. Use the `add-map` skill for the
checklist.

### Backgrounds (before Mossvine Wilds)

| #   | Agent      | Task                                                                                                                                             | Files                                                                                                                      | Test                                                                                                                                                            |
| --- | ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | `game-dev` | Draw a world's three background layers when its level starts and remove the previous world's. Split into B1a to B1e in ADR 0013 (B1 build brief) | `src/art.ts`, `src/scenes/GameScene.ts`, `src/scenes/MenuScenes.ts` (`generateArt` at boot), `src/scenes/ControlsScene.ts` | Unit test of the texture list per world. Existing journeys pass. A journey from Desert level 6 into the next world shows its backgrounds. Full list in ADR 0013 |

### Mossvine Wilds

| #   | Agent         | Task                                                                                                                                                                                                                                                               | Files                                                                                      | Test                                                                                                                        |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| F1  | `game-dev`    | `MAP_ORDER` (after `coral`), `MAP_NAMES.forest` and `MAP_TITLES.forest` to Mossvine Wilds (`MapId` stays `'forest'`), `BOSS_NAMES`, `COMMON_POWERS`, `POWER_DESC`, boss bar colour. Spawn tables, features (ravines, boulders, flytraps), interleaving and seed    | `src/constants.ts`, `src/game/level.ts`, `src/game/level.test.ts`, `src/constants.test.ts` | Level guarantees for all five forest levels, feature counts per level, every blocker lower than 136 px, the new seed        |
| F2  | `game-dev`    | Enemies: flytrap, falling branch, fire ant group, mosquito, boulder, chimpanzee, evil fairy, their spawn cases and art                                                                                                                                             | `src/game/enemies.ts`, `src/scenes/GameScene.ts`, `src/art.ts`                             | Unit tests for the fire ant group cap and the flytrap snap timing where the logic is pure. Dev texture check passes at boot |
| F3  | `game-dev`    | The Baboon King (`'baboon'`): move queue, toss, bark push, pound shockwaves, drum, both summons, theme                                                                                                                                                             | `src/game/bosses.ts`, `src/scenes/GameScene.ts`, `src/art.ts`                              | Unit test of the move order. Journey: beat the boss on easy                                                                 |
| F4  | `game-dev`    | Hangman words and hints, the `buzz` and `bark` sounds, forest log points, README rows (maps, enemies, power-ups)                                                                                                                                                   | `src/puzzles.ts`, `src/sfx.ts`, `src/log.ts`, `README.md`                                  | Hangman word test covers the new words. Log entries checked in a unit test with the log on                                  |
| F5  | `test-writer` | Move the Victory journeys to the Baboon King. Add a journey for the Driftlight Empress to Mossvine Wilds level 1, one on touch for a level 1 run to the totem, and one that ends pink inside a boulder                                                             | `tests/e2e/`                                                                               | The journeys themselves, on all three shards                                                                                |
| F6  | `qa-tester`   | Real-device check on an iPad and a phone: fire ants readable under the touch pads, branch warnings visible, the bark push can be walked against on touch                                                                                                           | None (report only)                                                                         | Written report                                                                                                              |
| F7  | `game-dev`    | Shift as a second attack key and M as a second special key, in the empty second slots of `DEFAULT_BINDINGS`. Saved bindings keep their own slots. The architect updates `docs/spec/controls.md` in the same PR (Shift tapped quickly can open Windows Sticky Keys) | `src/controls.ts`, `src/controls.test.ts`, `README.md` (controls table)                    | Controls unit test: the new defaults, and a saved binding set loads unchanged                                               |
| F8  | `game-dev`    | Move the special cooldowns from `applyCharacterCooldown` in `GameScene.ts` to a `SPECIAL_COOLDOWN_MS` table in `src/constants.ts` (code-style rule, PR #20 spec sync)                                                                                              | `src/constants.ts`, `src/constants.test.ts`, `src/scenes/GameScene.ts`                     | Constants test: one positive cooldown per hero. Existing journeys pass                                                      |
| F9  | `game-dev`    | A `BossMove` string union and all bosses' move queues in one place, the Baboon King's included (Coral Reef review code #11). Do it before F3                                                                                                                       | `src/game/bosses.ts`, its unit test                                                        | Unit test of every boss's move order. Boss journeys pass                                                                    |
| F10 | `game-dev`    | Pure helpers for the urchin cycle and the crab's turn at a trench, with unit tests (Coral Reef review tests #9)                                                                                                                                                    | `src/game/enemies.ts` or a new pure module under `src/game/`, its test                     | Unit tests of both helpers                                                                                                  |
| F11 | `test-writer` | Journeys for seaweed with and without pink (Coral Reef review tests #9)                                                                                                                                                                                            | `tests/e2e/reef.spec.ts`                                                                   | The journeys themselves                                                                                                     |
| F12 | `game-dev`    | Constant texture key arrays in the shared `anim2` helper, set the texture only when the frame changes (Coral Reef review perf #4)                                                                                                                                  | `src/game/enemies.ts`                                                                      | Existing journeys pass. Dev texture check passes                                                                            |
| F13 | `game-dev`    | Reuse scratch arrays for `enemyList()` and the enemy shots copy in GameScene (Coral Reef review perf #7)                                                                                                                                                           | `src/scenes/GameScene.ts`                                                                  | Existing journeys pass                                                                                                      |
| F14 | `test-writer` | Send the `/*` security headers on 404s from the local test server too (Coral Reef review pen #1)                                                                                                                                                                   | `tests/e2e/serve-dist.mjs`, `tests/e2e/production.spec.ts`                                 | A production check that a missing path returns the CSP header                                                               |

F7 to F14 come from STATUS (moved into this build by the user on 2026-12-19). They are small and
independent, so the builder may land them as separate commits in the Mossvine Wilds PR. ADR 0013
adds W1 to W3 to this phase (W1 in its own PR before `feat/mossvine-wilds`).

### Mossvine Wilds build plan (2026-12-20)

W1 merged as #29 (main at 26d4927). `feat/mossvine-wilds` branches from `main`. Steps run in this
order, each step's acceptance check passes before the next starts, and `pnpm typecheck`,
`pnpm lint` and `pnpm test` pass after every step.

W2 goes in its own PR, `ci/bundle-size`, from `main`, merged before the Mossvine Wilds PR asks for
review. ADR 0013 decision 6 sets the bundle budget at the size when W2 lands plus 10%, and a world
may add 25 KB gzip at most. Landing W2 first makes the baseline the four-world game, so the
Mossvine Wilds PR is the first build measured against both rules. Inside the Mossvine Wilds PR the
baseline would already include the forest and the 25 KB rule couldn't check it. It is also a CI
change with its own review lens, and keeping it out keeps the world PR's diff smaller.

| Step | Agent         | Task                                                                                                                                                                                                                                                                                                                                                             | Files                                                                                                                                                                                           | Acceptance check                                                                                                                                                                                                                                                                |
| ---- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| W2   | `test-writer` | Own PR `ci/bundle-size`: the CI bundle size check (ADR 0013 W2)                                                                                                                                                                                                                                                                                                  | `.github/workflows/`, `scripts/`, `package.json`, a checked-in budget file                                                                                                                      | The CI step fails on a build over budget and prints both numbers (all JavaScript, game code outside Phaser)                                                                                                                                                                     |
| 1    | `game-dev`    | F9, plus one kind per summon move (W1 review code #1): a summon helper that spawns 2 of one given kind under the "fewer than 4 active" check. The Lava Monster, Queen and Storm King summons call it with their one kind                                                                                                                                         | `src/game/bosses.ts`, its unit test                                                                                                                                                             | Unit tests: every boss's move order, and one summon move adds at most 2 enemies even when `BOSS_SUMMONS` lists two kinds. Boss journeys pass                                                                                                                                    |
| 2    | `game-dev`    | F8, F10, F12, F13, one commit each                                                                                                                                                                                                                                                                                                                               | As in their rows above                                                                                                                                                                          | As in their rows above                                                                                                                                                                                                                                                          |
| 3    | `game-dev`    | F7. The architect updates `docs/spec/controls.md` in the same step                                                                                                                                                                                                                                                                                               | As in its row above                                                                                                                                                                             | As in its row above                                                                                                                                                                                                                                                             |
| 4    | `test-writer` | F11, F14, and summon journeys for the Lava Monster, the Evil Pirate Queen and the Storm King (W1 review tests #8): each sees its `summon` move log entry and its helpers appear, never more than 2 per move                                                                                                                                                      | `tests/e2e/reef.spec.ts`, `tests/e2e/serve-dist.mjs`, `tests/e2e/production.spec.ts`, the boss journeys' spec files                                                                             | The journeys and the production check themselves, on all three shards                                                                                                                                                                                                           |
| 5    | `game-dev`    | F1, F2 and F3 together (commits may be separate, but no push where `pnpm test` fails). F1 includes the spec sync drift: `COMMON_POWERS.forest` to `['blue', 'pink']` and `BOSS_NAMES.forest` to `'THE BABOON KING'`. The Ant's blurb already says "the forest" and stays. F3's Chimps and Fairies call the step 1 helper with `BOSS_SUMMONS.baboon[0]` and `[1]` | `src/constants.ts`, `src/constants.test.ts`, `src/game/level.ts`, `src/game/level.test.ts`, `src/game/enemies.ts`, `src/game/bosses.ts`, its unit test, `src/art.ts`, `src/scenes/GameScene.ts` | F1 to F3 rows above, plus the W1b tests: `worldEnemyKinds('forest')` covered by `WORLD_ART.forest`, no key in two worlds, forest art under 300,000 px, no `fairy` or `boulder` key reused. A unit test that a Chimps move adds only chimps and a Fairies move only evil fairies |
| 6    | `game-dev`    | F4. The README rows also fix the Desert hazards to "Lava pits, lakes, cacti", the spec's wording                                                                                                                                                                                                                                                                 | As in its row above                                                                                                                                                                             | As in its row above                                                                                                                                                                                                                                                             |
| 7    | `test-writer` | F5, plus a Baboon King journey that sees a Chimps move then a Fairies move, each adding at most 2 of its own kind. The Empress journey checks `expectArt(page, worldKeys('forest'))`. `SHARED_ART_PIXELS` still passes                                                                                                                                           | `tests/e2e/`                                                                                                                                                                                    | The journeys themselves, on all three shards. Report the shard times (ADR 0011)                                                                                                                                                                                                 |
| 8    | `game-dev`    | W3 on desktop Chromium at 4x throttle, from the `world art` log entry, Coral Reef to Mossvine Wilds and a Mossvine save continued from the Title. Also the bundle numbers from W2                                                                                                                                                                                | None                                                                                                                                                                                            | Figures in the PR description. Over 100 ms goes back to the architect (world card, ADR 0013 decision 4)                                                                                                                                                                         |
| 9    | `qa-tester`   | F6, plus W3 on a real mid-range phone (W1 review perf #1)                                                                                                                                                                                                                                                                                                        | None (report only)                                                                                                                                                                              | Written report with the phone's draw time                                                                                                                                                                                                                                       |
| 10   | main session  | `/review`, architect triage, `/spec-sync`. The IP Australia register search (see below). The architect sets the Mossvine Wilds status in game-design.md to built and updates the `codebase-overview` skill if the structure changed                                                                                                                              | `docs/`                                                                                                                                                                                         | Fix list closed, spec sync clean                                                                                                                                                                                                                                                |

The `add-map` checklist maps onto these steps: its steps 1 and 2 are done (the design is written
and every hero keeps two strong and two weak maps), step 3 is step 5 here, step 4 is steps 5 and
7, step 5 is step 6 and step 10.

On touch nothing changes. Steps 7 and 9 cover it: the touch run to the totem, fire ants readable
under the pads, branch warnings and walking against the bark with the joystick.

Before the merge, as for Driftlight: an IP Australia register search for "Mossvine Wilds",
"Mossvine", "Baboon King" and "The Baboon King". Merging to `main` puts the world on the live
site, so "before release" means before the merge. The enemy names are plain words for real
plants, animals and hazards and need no search.

The user decided on 2026-12-20:

1. Pink passes through boulders (confirmed).
2. The nine hangman hints in game-design.md are approved as written.
3. The merge waits only for CI and `/review`, like Coral Reef. Step 9 (real devices) does not
   block it and stays open on docs/STATUS.md after the merge.
4. A web and IP Australia search for the four names runs before the merge (step 10). Its results
   go in game-design.md (Names), and the user decides whether to keep the names.

### Sugarplum Peaks

| #   | Agent         | Task                                                                                                                                                                                                                                 | Files                                                                                      | Test                                                                                                      |
| --- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| S1  | `game-dev`    | `MAP_ORDER` (after `forest`), `MAP_NAMES.candy` and `MAP_TITLES.candy` to Sugarplum Peaks, `BOSS_NAMES`, `COMMON_POWERS`, `POWER_DESC`, boss bar colour. Spawn tables, features (caramel pits, candy canes, cream shooters) and seed | `src/constants.ts`, `src/game/level.ts`, `src/game/level.test.ts`, `src/constants.test.ts` | Level guarantees for all five levels, feature counts, blocker height, seed, no "Candyland" left in `src/` |
| S2  | `game-dev`    | Enemies: whipped cream shooter, falling gumball (bounce and roll), reindeer, marshmallow monster, candy cane statue, evil elf, gingerbread mini, their spawn cases and art                                                           | `src/game/enemies.ts`, `src/scenes/GameScene.ts`, `src/art.ts`                             | Unit tests for gumball removal (pops, pit, blocker) where the logic is pure. Dev texture check passes     |
| S3  | `game-dev`    | The Gingerbread Nutcracker (`'nutcracker'`): move queue, run with the "CAN'T CATCH ME!" text, crack (jaw and walnut shells), hop, rain, both summons, theme. Check the 26-character name fits the boss bar and banner on a phone     | `src/game/bosses.ts`, `src/scenes/GameScene.ts`, `src/art.ts`                              | Unit test of the move order. Journey: beat the boss on easy                                               |
| S4  | `game-dev`    | Hangman words and hints, the `boing` sound, candy log points, README rows                                                                                                                                                            | `src/puzzles.ts`, `src/sfx.ts`, `src/log.ts`, `README.md`                                  | Hangman word test. Log entries unit test                                                                  |
| S5  | `test-writer` | Move the Victory journeys to the Gingerbread Nutcracker. Add a journey for the Baboon King to Sugarplum Peaks level 1 and one on touch for a level 1 run                                                                             | `tests/e2e/`                                                                               | The journeys themselves                                                                                   |
| S6  | `qa-tester`   | Real-device check on an iPad and a phone: gumball warnings visible beside the touch pads, the Nutcracker's run can be jumped with a tap                                                                                              | None (report only)                                                                         | Written report                                                                                            |

File names in the Files column are the expected ones. If the reef build has moved boss or enemy
data to other files, the builder follows the code and says so in the PR.
