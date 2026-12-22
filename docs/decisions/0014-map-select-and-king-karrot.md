# 0014 Map select, cleared maps and King Karrot

Status: accepted (2026-12-21). The user asked for both features on 2026-12-21, answered four
clarifying questions and accepted the proposed defaults the same day, with default 4 changed
(rainbow only, 5 s, in his arena). The end boss is named King Karrot (user, 2026-12-21). The
user's first name, "The Carrot King", was dropped because an existing game character has it
(game-design.md, King Karrot, Names). The file name and the branch `feat/carrot-king` keep the
first title.

## Context

Today the six worlds play in a fixed order (`MAP_ORDER` in `src/constants.ts`). Beating a boss
starts level 1 of the next world, and beating the Gingerbread Nutcracker, the last one, shows
Victory (`GameScene.ts`, boss end). The save (`bubbagames.biomebound.v1`) holds one position:
map, level, hero id and difficulty. Difficulty is chosen on the Title before NEW GAME, and the
new-game hero Select starts Desert level 1.

The user's request, verbatim: "let us make an end game boss level. this will get unlocked when all
6 maps have been cleared. the end game boss will be called the carrot king. his minions will be
all the bosses of the cleared maps. his map has no easy/normal/hard tiers. it will always be hard.
he has no weaknesses and he has passive damage reduction. his level will contain power ups that
either heal partially or fully. this power up is only for his map. we also want the capability of
letting the player choose which map to clear first. so after character selection will be a map
selection. the end game boss map should not appear in the map selection. it will be sort of an
easter egg suprise."

The user's answers to the clarifying questions (2026-12-21):

1. Reveal: beating the last of the six map bosses goes straight into King Karrot instead of
   Victory. Victory comes after he is beaten.
2. His map: a boss arena only, with the heal power-ups.
3. Minions: one at a time, in phases. As his health drops he summons each past boss in turn as a
   smaller, weaker version with a few of its moves.
4. Map select: clearing a map returns to map select with it marked cleared. Cleared maps can be
   replayed. Progress keeps a list of cleared maps.

Privacy check (docs/spec/privacy.md): both features stay in the browser. The only new stored
data is the list of cleared map ids, which is game state and identifies no one. No account,
server, network request or third-party code is needed.

## Decisions

The user accepted defaults 1 to 3 and 5 to 11 as proposed on 2026-12-21, and default 4 as changed
in decision 4. The defaults are numbered as in the architect's report of that day:

1. Save v2 and the migration (decision 1).
2. Difficulty on the Title, 3 lives per world (decision 2).
3. CONTINUE and Game Over (decision 2).
4. Power-ups in the arena (decision 4, changed by the user).
5. Health 195 and 25% damage reduction (game-design.md, King Karrot).
6. Phase thresholds and the shield (decision 6).
7. Mini boss order and moves (decision 5, game-design.md).
8. His moves (game-design.md).
9. Heal amounts and placement (decision 7, game-design.md).
10. Losing a life and Game Over in the arena (game-design.md).
11. The save erased after Victory (decision 3), a one-line README hint, and no QUIT TO MAP SELECT
    in Pause.

### 1. The save becomes version 2 under a new key, migrated once from version 1

The save gains the cleared list and a way to say "between maps, on map select". Stored shape:

```json
{
  "v": 2,
  "character": "santa",
  "difficulty": "normal",
  "cleared": ["coral", "desert"],
  "map": "tundra",
  "level": 3
}
```

`map` and `level` are both set while a level is in progress, or both `null` when the player is on
map select. `map` may be `'king'` only with `level` 6 and all six worlds in `cleared`. `cleared`
holds each world at most once, in the order first cleared, and never `'king'`.

| Option                                                       | For                                                                                            | Against                                                                                                        |
| ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| New key `bubbagames.biomebound.v2`, migrate v1 once (chosen) | The key name says the shape. Old builds open in another tab never read a shape they don't know | Two keys exist for one load during migration. Reset Progress must remove both                                  |
| Same v1 key, `cleared` optional                              | No migration code                                                                              | A v1 save with no list is ambiguous (old save or tampered). An old tab writing v1 would drop the list silently |
| Same key with a `v` field only                               | One key                                                                                        | The key name `.v1` then lies about its content                                                                 |

Migration (decided): on load, if there is no valid v2 save and the v1 key holds a valid v1 save,
the old fixed order says every world before the saved one was cleared. So `cleared` is the
`MAP_ORDER` worlds before the saved map, in that order, and the position stays the saved map and
level. The v2 save is written and the v1 key removed. A v1 save that fails a check is removed and
the player has no save, as today. A v1 Desert save migrates with an empty list. If both keys
exist, v2 wins and v1 is removed.

### 2. Map select comes after hero select, and King Karrot is never on it

Flow: Title (difficulty stays on the Title, as today) to NEW GAME to hero Select to map select to
the chosen world's level 1. Map select shows the six worlds as cards in a 3 by 2 grid in
`MAP_ORDER`, each with its name, its sky colour as a swatch (menus may draw only shared and menu
world art, ADR 0013), a CLEARED badge when cleared, and STRONG or WEAK when the chosen hero is
strong or weak there. King Karrot has no card and no hint on the screen.

| Option                                             | For                                                               | Against                                                                                  |
| -------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A new `MapSelect` scene after hero select (chosen) | What the user asked for. One screen to return to after each clear | A new scene, keyboard and touch layouts, and every boss-to-next-world journey changes    |
| A world row on the Title next to difficulty        | No new scene                                                      | Before hero select, against the user's order. Nowhere to show cleared marks between maps |
| Keep the fixed order, let the player skip ahead    | Small change                                                      | Not a choice of which map to clear first                                                 |

Decided (user, 2026-12-21):

- Difficulty stays on the Title and is not shown as a choice on map select. Map select shows it
  as text ("NORMAL"). A run keeps its difficulty unless the player changes it on the Title before
  CONTINUE (user, 2026-12-22, map select review question 1). The Title starts with the saved
  difficulty, so ignoring a visible change would look like a bug. The new difficulty is saved at
  the next level start.
- A world started from map select starts with 3 lives and the score so far. Lives no longer carry
  from one world to the next, because the next world is now a choice. The score carries from a
  boss win into the next world picked on map select. Every Game Over choice resets it to 0 (user,
  2026-12-22, map select review question 2). The score is never saved, so CONTINUE starts at 0.
- After a world boss is beaten the save is written with `map` and `level` `null` and the world
  added to `cleared`, then map select opens.
- CONTINUE on the Title: a save with a level in progress resumes that level (as today). A save on
  map select opens map select with the saved hero and list. Both use the difficulty shown on the
  Title (amended 2026-12-22, see the first point). A King Karrot save starts his arena.
- Game Over on a world offers TRY AGAIN (level 1 of that world, as today), MAP SELECT and BACK TO
  TITLE. In King Karrot's arena it offers TRY AGAIN (the arena again) and BACK TO TITLE.
- Esc or BACK on map select goes to hero select during a new game, and to the Title otherwise.
- Pause gets no QUIT TO MAP SELECT. Game Over and the Title cover it.

### 3. The sixth clear goes straight to King Karrot

When a world boss is beaten and `cleared` then holds all six worlds, the save is written with
`map` `'king'`, `level` 6, and King Karrot's arena starts after the usual "DEFEATED!" banner, with
a reveal banner instead of the level banner. Replaying a cleared world can't trigger him, because
with all six cleared the save points at his arena until he is beaten. Beating him shows Victory
and erases the save, as beating the last boss does today (decided).

### 4. King Karrot's arena is its own map id, always on hard

`MapId` gains `'king'` (internal, never shown). `MAP_ORDER` stays the six selectable worlds, so
map select, the cleared list check and migration read it and King Karrot never shows. A new
`FINAL_MAP` constant names his map. Every `Record<MapId, ...>` table must then have an entry for
it, which the compiler checks.

| Option                              | For                                                                                   | Against                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `'king'` in `MapId` (chosen)        | Reuses the level, theme, art lifecycle and save paths. The compiler finds every table | Each table needs an entry, some of them placeholders (spawn tables, puzzles) |
| A separate `ArenaId` type and scene | Nothing in the world code changes                                                     | Duplicates the boss, HUD, death and respawn code in GameScene                |

In the arena the game uses `DIFFICULTIES.hard` whatever the player chose. The chosen difficulty
stays in the save for later worlds. No hero is strong or weak there: every enemy hit costs `HIT`
(2 hp). The arena is flat with no pits, so there are no hazards.

Power-ups in the arena (default 4, decided by the user on 2026-12-21, changed from the first
proposal of none): besides the two heals (decision 7), only the rainbow power-up appears, and
there it lasts **5 seconds**. The 5 s applies only to King Karrot's map. Everywhere else rainbow
keeps its 30 s. Pink, blue and gold never appear or drop there, so there is no hero switch. Where
rainbow spawns is the architect's proposal in game-design.md (King Karrot, Power-ups).

### 5. Minions are smaller copies of the past bosses with their own art keys

Each phase brings one mini boss, in the order the player cleared the worlds. A mini boss is the
world boss's pixel map drawn at half size, with two of its moves and no summons.

| Option                                                                              | For                                                                            | Against                                                                              |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ |
| King Karrot's world draw makes `mini_<kind>_0`, `_1` and its own shot keys (chosen) | One world resident in the arena, as ADR 0013 wants. No texture gets two owners | The same pixel maps are drawn twice in a session. A small cost, once per arena start |
| Move the six bosses and their shots to shared art                                   | Draw once                                                                      | About 230,000 px more shared art, far over `SHARED_ART_PIXELS` (283,258)             |
| Make all six worlds resident in the arena                                           | No new keys                                                                    | Six worlds' backgrounds, about 37 MB, which ADR 0012 decision 5 was written to stop  |

The world draws already build each boss from a pixel map function. The builder calls the same
function at `PX` instead of `PX` x 2 under the new keys. King Karrot's art (his own, six minis,
shots, tiles, backgrounds, heals) must stay under the 300,000 px per-world budget.

### 6. Phases are health thresholds, and King Karrot is shielded while a mini boss fights

Decided: King Karrot summons a mini boss when his health first falls to 85%, 70%, 55%, 40%, 25%
and 10%. A hit that would take him past the next threshold stops at it, so one strong hit can't
skip a phase. While a mini boss is alive he is shielded (hits do no damage) and only lobs one
carrot every 3000 ms. When the mini boss is beaten the shield drops and his move queue goes on.

| Option                                   | For                                                   | Against                                                        |
| ---------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------- |
| Thresholds and a shield (chosen)         | Every mini boss is fought. Clear phases, easy to test | New shield state and threshold clamp                           |
| Thresholds, he keeps fighting unshielded | Less code                                             | Two bosses at full pace on hard. A player can ignore the minis |
| Summons on a timer                       | Like the other bosses' summon moves                   | Not "as his health drops". Phases could overlap                |

### 7. Two heal power-ups, only in King Karrot's arena

`pw_heal` (partial) and `pw_fullheal` (full) are new power-up kinds that only his arena places. A
unit test checks no other world's levels or drops ever give one. Amounts and placement are in
game-design.md (King Karrot, Power-ups).

## Build plan

Two PRs, in this order, each from `main` after the one before merges. Each step's acceptance
check passes before the next starts, and `pnpm typecheck`, `pnpm lint` and `pnpm test` pass after
every step. No coverage threshold may go down. The rules carried over in ADR 0012 (Sugarplum
Peaks build plan) apply: moves whose end depends on movement count physics steps, journeys wait
on log entries with `polling: 'raf'`, and time limits are at least 4x the 60 fps game time.

PR A, `feat/map-select`, makes the game playable in any order with the sixth clear going to
Victory. It carries these docs. PR B, `feat/carrot-king`, adds King Karrot and moves Victory
behind him. Splitting keeps each review small, and main is releasable after PR A.

### PR A: map select and the version 2 save

| Step | Agent         | Task                                                                                                                                                                                                                                                                                                                                                                                     | Files                                                                                                           | Acceptance check                                                                                                                                                                                                                                                                                |
| ---- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1   | `game-dev`    | Save v2 (decision 1): `Progress` with `cleared` and nullable `map` and `level`, the v2 checks, migration from v1, Reset Progress removes both keys, `save migrated` log entry. Pure helpers `addCleared(cleared, map)` and `allCleared(cleared)`                                                                                                                                         | `src/save.ts`, `src/save.test.ts`                                                                               | Unit tests: every v2 check falls back as privacy.md says, v1 migration for each of the six maps (Desert gives `[]`, Sugarplum gives five), an invalid v1 is removed, v2 wins over v1, `cleared` with an unknown id, a duplicate or `'king'` falls back to `[]`, no stored text in any log entry |
| A2   | `game-dev`    | `MapSelectScene`: grid, CLEARED, STRONG and WEAK marks, difficulty text, keyboard (controls.md) and touch (tap to pick, tap again to start). Hero Select goes to it. Boss end writes the save and opens it, or Victory after the sixth clear (until PR B). CONTINUE and Game Over as in decision 2. Lives reset per world                                                                | `src/scenes/MapSelectScene.ts` (new), `src/scenes/MenuScenes.ts`, `src/scenes/GameScene.ts`, `src/main.ts`      | Existing unit tests pass. The scene logs `scene` `map select` with the chosen map. Dev texture check passes on map select (menu worlds only)                                                                                                                                                    |
| A3   | `test-writer` | Journeys in `tests/e2e/map-select.spec.ts`: new game to map select by keyboard and start Coral Reef, the touch version, a boss win returns to map select with CLEARED and the save list, replay a cleared world, CONTINUE from a map-select save and from a level save, v1 save migrated on CONTINUE, Game Over MAP SELECT. Update every boss-to-next-world journey to expect map select | `tests/e2e/map-select.spec.ts`, `tests/e2e/touch-map-select.spec.ts`, existing specs that expect the next world | Passes with `--repeat-each=3`. Fails once by hand with the migration off, then reverts. New journeys add at most 2 minutes across the shards. Report shard times                                                                                                                                |
| A4   | `game-dev`    | README (how to play, maps no longer in order, the one-line hint "Clear every world to find out what waits at the end.") and the bundle number from `pnpm check:bundle`                                                                                                                                                                                                                   | `README.md`, `scripts/` budget file only if over                                                                | Figures in the PR description                                                                                                                                                                                                                                                                   |
| A5   | main session  | `/review`, architect triage, `/spec-sync`. The architect updates `codebase-overview`. The main session updates the `game-rules` and `privacy-rules` skills (maps in any order, the v2 save)                                                                                                                                                                                              | `docs/`, `.claude/skills/`                                                                                      | Fix list closed, spec sync clean                                                                                                                                                                                                                                                                |

### PR B: King Karrot

| Step | Agent         | Task                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Files                                                                                                                                                                                                                | Acceptance check                                                                                                                                                                                                                                                                                                                                           |
| ---- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B0   | main session  | Done 2026-12-21: web and IP Australia searches, the user chose King Karrot (game-design.md, Names)                                                                                                                                                                                                                                                                                                                                                                                                                                             | `docs/`                                                                                                                                                                                                              | Decision recorded                                                                                                                                                                                                                                                                                                                                          |
| B1   | `game-dev`    | `'king'` in `MapId`, `FINAL_MAP`, entries in every map table, `BOSS_NAMES.king` `'KING KARROT'`, theme, flat arena with three shelves and no pits, hard forced in the arena, `damagePerHit` gives `HIT` there, rainbow lasts 5 s on this map only. Save accepts a King Karrot position (decision 1). Boss end goes to his arena after the sixth clear. Dev URL `?map=king` (level forced to 6, dev build only)                                                                                                                                 | `src/constants.ts`, `src/constants.test.ts`, `src/game/level.ts`, `src/game/level.test.ts`, `src/game/health.ts`, its test, `src/save.ts`, `src/save.test.ts`, `src/scenes/GameScene.ts`, `src/scenes/MenuScenes.ts` | Unit tests: no hero lists `'king'` as strong or weak, the arena has no pits and three shelves, `MAP_ORDER` has no `'king'`, a King Karrot save without all six cleared fails its check, the arena's difficulty is hard for each chosen difficulty, rainbow lasts 5000 ms in the arena and 30000 ms on every world                                          |
| B2   | `game-dev`    | `WORLD_ART.king`: backgrounds, tiles, shelves, King Karrot's frames, `mini_<kind>` frames from the existing boss pixel maps at `PX`, shots, `pw_heal` and `pw_fullheal` (decision 5)                                                                                                                                                                                                                                                                                                                                                           | `src/art.ts`, `src/art.test.ts`                                                                                                                                                                                      | W1b tests pass for `'king'`: under 300,000 px, no key shared with another world, every mini and shot key resident                                                                                                                                                                                                                                          |
| B3   | `game-dev`    | King Karrot: `BossKind` `'karrot'`, queue and moves, damage reduction, phase thresholds with the clamp, shield, mini bosses (`BossKind` reuse with a `mini` flag or a `MiniBoss` class, builder's choice, said in the PR) with their two moves each, heal and rainbow placement and pickup rules. Pure helpers in a new `src/game/king.ts`                                                                                                                                                                                                     | `src/game/king.ts`, `src/game/king.test.ts`, `src/game/bosses.ts`, `src/game/bosses.test.ts`, `src/scenes/GameScene.ts`                                                                                              | Unit tests: reduced damage (a 10 hp hit takes 7.5), the clamp stops at each threshold, phase order follows `cleared`, a mini queue holds only its two moves, heal adds 6 hp capped at 14, full heal sets 14, no heal at full hp, no world level or drop table gives a heal, the arena places no pink, blue or gold and only the rainbows in game-design.md |
| B4   | `game-dev`    | Reveal banner, the `heal` sound, `king` log points (game-design.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `src/sfx.ts`, `src/log.ts`, `src/scenes/GameScene.ts`                                                                                                                                                                | Log entries unit test. A phone-landscape screenshot shows "KING KARROT" whole on the boss bar and the banner                                                                                                                                                                                                                                               |
| B5   | `test-writer` | Journeys in `tests/e2e/king.spec.ts`: the sixth clear opens King Karrot (not Victory) on easy and the arena logs hard, phases in cleared order with him shielded, a mini defeat drops a heal, both heal amounts and the full-hp rule, a rainbow in the arena ends after 5 s, damage reduction, Game Over TRY AGAIN restarts the arena, CONTINUE from his save, his defeat shows Victory and erases the save. Victory journeys move here. One touch run of a phase. Phases are reached with a dev hook that sets his health, never a long fight | `tests/e2e/king.spec.ts`, `tests/e2e/touch-king.spec.ts`, `tests/e2e/menus.spec.ts`, `tests/e2e/helpers.ts`                                                                                                          | Passes with `--repeat-each=3`. Each fails once by hand, then reverts: no reduction, no clamp, heal outside the arena, rainbow at 30 s in the arena. New journeys add at most 3 minutes across the shards. If the slowest shard passes 15 minutes, back to the architect (a fifth shard is a user decision)                                                 |
| B6   | `game-dev`    | W3 figures at 4x throttle: sixth boss to King Karrot's arena draw time, his world pixels, shared peak. `pnpm check:bundle --write`                                                                                                                                                                                                                                                                                                                                                                                                             | `scripts/` budget file only                                                                                                                                                                                          | Draw under 100 ms, shared peak under `SHARED_ART_PIXELS`, game code growth at most 25 kB gzip (ADR 0013 decision 6). Figures in the PR description                                                                                                                                                                                                         |
| B7   | `qa-tester`   | Real-device check on an iPad and a phone: map select taps, the King Karrot fight on touch, heal and rainbow pickups on shelves reachable with a tap jump, mini boss shots readable beside the pads                                                                                                                                                                                                                                                                                                                                             | None (report only)                                                                                                                                                                                                   | Written report. Does not block the merge (decided, as for Mossvine and Sugarplum)                                                                                                                                                                                                                                                                          |
| B8   | main session  | `/review` with `pen-tester` in the container (the save format changed), architect triage, `/spec-sync`, skills as in A5                                                                                                                                                                                                                                                                                                                                                                                                                        | `docs/`, `.claude/skills/`                                                                                                                                                                                           | Fix list closed, spec sync clean                                                                                                                                                                                                                                                                                                                           |

On touch: map select is tap to pick and tap again to start, like hero select, with BACK as a tap
button. Heals and the rainbow are picked up by walking or jumping into them, with the joystick and
a tap. Nothing in the King Karrot fight needs a new input on either device.

Budgets: CI time at most 2 minutes for PR A and 3 for PR B across the four shards. Bundle at most
25 kB gzip of game code for both PRs together. King Karrot's art under 300,000 px, the arena draw
under 100 ms, and shared art unchanged.

## Consequences

- The fixed world order ends. The "leads to X level 1" lines in each world's spec section now
  describe the old order only, and map select replaces them.
- Every journey that walks from a boss into the next world changes in PR A.
- The save format is the first to need a migration. Future save changes follow the same pattern:
  a new key, a one-time migration, the old key removed.
- Rainbow's length now depends on the map. The duration moves into a lookup by map in
  `src/constants.ts` rather than one constant.
