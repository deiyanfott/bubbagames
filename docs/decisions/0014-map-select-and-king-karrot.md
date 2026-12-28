# 0014 Map select, cleared maps and King Karrot

Status: accepted (2026-12-21). The user asked for both features on 2026-12-21, answered four
clarifying questions and accepted the proposed defaults the same day, with default 4 changed
(rainbow only, 5 s, in his arena). The end boss is named King Karrot (user, 2026-12-21). The
user's first name, "The Carrot King", was dropped because an existing game character has it
(game-design.md, King Karrot, Names). The file name and the branch `feat/carrot-king` keep the
first title. Amended 2026-12-22 after B1 to B4 were built and the
user played the fight, and on 2026-12-23, 2026-12-27 and 2026-12-28 (see Amendments). Where a decision below differs from an amendment, the amendment holds.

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
proposal of none): besides the two heals (decision 7), only the rainbow power-up appears
(and a silver orb since amendment 13), and there it lasts **5 seconds** (10 since amendment 5). The
short time applies only to King Karrot's map. Everywhere else rainbow keeps its 30 s. Pink, blue and gold never appear or drop there, so
there is no hero switch. Where and when items appear is in amendments 2 to 6 and 13.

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

## Amendments (2026-12-22, all decided or accepted by the user)

The exact rules are in game-design.md (King Karrot, Power-ups, and Health, lives and checkpoints).

1. **The arena HUD shows HARD.** The HUD names the difficulty being played, not the chosen one.
   Before, nothing said which to show.
2. **Random spots.** Every heal and rainbow appears at a random spot on the floor or one of the two
   low side shelves. Before: the starting and full heals on the top shelf, the rainbow on the
   middle shelf and a mini boss's heal where it fell. The top shelf is out because Santa and the
   Penguin can barely reach it. The side shelves need a held jump, a quick tap isn't enough.
3. **A timer as well as events.** The user asked for more power-ups after playing the fight three
   times. The first timed item comes at 8 s, or when the starting heal is gone if later, then 4 to
   8 s after the last item goes. Odds: small heal 65%, rainbow 20%, full heal 15%, and no timed
   rainbow while one is active. Before: events only. The timing and odds were proposed defaults, and
   the user accepted them after play.
4. **One item at a time, for 10 s.** An item disappears 10 s after it appears and blinks for its
   last 3 s. Before: heals stayed until picked up, so they were never wasted. Now they can't be
   saved for later. The user set both limits together with the 10 s rainbow.
5. **Rainbow lasts 10 s in the arena.** Before: 5 s (default 4). The user first asked for
   30 s, then chose 10 before playing it, because more rainbows at 30 s each could make the fight
   too easy. The six worlds keep 30 s.
6. **What replaces what.** An event item (mini boss heal, full heal below 50%, phase rainbow)
   replaces a waiting starting or timed item, except a full heal, which is never replaced. An event
   item never replaces another event item. It queues, in order. With one slot, the
   next phase's rainbow would otherwise wipe out the heal just earned from a mini boss.
7. **King Karrot's body stops mini boss shots,** as it stops the hero's, with no damage to him and
   no effect on his shield. Before: they flew through him.
8. **A boss beaten while the hero is dying is a win,** for every boss. The life stays deducted.
   Before, nothing in the spec said which came first, the win or the death.
9. **Paused time doesn't count** towards power-ups or other timed effects, in every world, and a
   wait on a menu no longer skips a boss's entrance. Before: deadlines were kept against the page's
   clock, which runs on through a pause (`src/game/clock.ts`).
10. **The fight's feel is accepted.** The user beat him from start to finish with the Fairy on a dev
    build. It has not been played on a real phone or tablet yet (B7).

11. **Hero select before every attempt at King Karrot** (2026-12-23). The arena has no gold power-up,
    so the player had no last chance to pick the hero they fight best with. Design and build plan:
    Hero select before the final fight, below. It changes decision 3 and the CONTINUE and TRY AGAIN
    rules in decision 2.

12. **The confirm delay no longer stretches after a page load** (2026-12-27, ADR 0017). At 66 ms a frame,
    CONTINUE straight after a load, it takes 448 to 457 ms (three runs). Before: 1991 ms in the C1 and C2
    results, and 2169 to 2180 ms measured again without the fix. Phaser's cap on the first 120 frames,
    given there as the cause, is gone. Journeys must still not depend on frame rate.

13. **A silver orb, only in the arena** (2026-12-28). Asked for by the user. Normal attacks do double damage
    for 10 s, the same length as rainbow there. Specials and contact damage don't change. It comes as the
    mini bosses of phases 1, 3 and 5 appear, as an event item, so the timer's odds stay as they are. Before: only
    the two heals and rainbow (default 4). Considered: a share of the timer, which cuts either the heals or the
    timed rainbows and can leave a fight with no silver. Also considered: x1.5, which is hard to notice (the Fairy
    needs 18 hits on a mini boss instead of 26, and 13 at x2), and x3, which makes the mini bosses too short.
    The cost: a mini boss's heal can wait up to 10 s behind an unclaimed orb, and longer when other items are
    already ahead of it. The orb can also replace a waiting starting heal, timed small heal or timed rainbow.
    The phase rainbows already work that way.

As built, with no change to a decision: hard and rage scaling take his charge from a base of 600
px/s to 750 px/s, and 975 px/s in rage. The root's texture is 72 px tall, because art pixels are 3 px, and
its hitbox is the planned 70 px.

## Build plan

Two PRs, in this order, each from `main` after the one before merges. Each step's acceptance
check passes before the next starts, and `pnpm typecheck`, `pnpm lint` and `pnpm test` pass after
every step. No coverage threshold may go down. The rules carried over in ADR 0012 (Sugarplum
Peaks build plan) apply: moves whose end depends on movement count physics steps, journeys wait
on log entries with `polling: 'raf'`, and time limits are at least 4x the 60 fps game time.

PR A, `feat/map-select`, makes the game playable in any order. In PR A alone the sixth clear still
went to Victory. PR B, `feat/carrot-king`, adds King Karrot and moves Victory behind him. Steps B1
to B4 are built (2026-12-22). Their rows keep the original brief, which the amendments change. Splitting keeps each review small, and main is releasable after PR A.

### PR A: map select and the version 2 save

| Step | Agent         | Task                                                                                                                                                                                                                                                                                                                                                                                     | Files                                                                                                           | Acceptance check                                                                                                                                                                                                                                                                                |
| ---- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1   | `game-dev`    | Save v2 (decision 1): `Progress` with `cleared` and nullable `map` and `level`, the v2 checks, migration from v1, Reset Progress removes both keys, `save migrated` log entry. Pure helpers `addCleared(cleared, map)` and `allCleared(cleared)`                                                                                                                                         | `src/save.ts`, `src/save.test.ts`                                                                               | Unit tests: every v2 check falls back as privacy.md says, v1 migration for each of the six maps (Desert gives `[]`, Sugarplum gives five), an invalid v1 is removed, v2 wins over v1, `cleared` with an unknown id, a duplicate or `'king'` falls back to `[]`, no stored text in any log entry |
| A2   | `game-dev`    | `MapSelectScene`: grid, CLEARED, STRONG and WEAK marks, difficulty text, keyboard (controls.md) and touch (tap to pick, tap again to start). Hero Select goes to it. Boss end writes the save and opens it, or Victory after the sixth clear (until PR B). CONTINUE and Game Over as in decision 2. Lives reset per world                                                                | `src/scenes/MapSelectScene.ts` (new), `src/scenes/MenuScenes.ts`, `src/scenes/GameScene.ts`, `src/main.ts`      | Existing unit tests pass. The scene logs `scene` `map select` with the chosen map. Dev texture check passes on map select (menu worlds only)                                                                                                                                                    |
| A3   | `test-writer` | Journeys in `tests/e2e/map-select.spec.ts`: new game to map select by keyboard and start Coral Reef, the touch version, a boss win returns to map select with CLEARED and the save list, replay a cleared world, CONTINUE from a map-select save and from a level save, v1 save migrated on CONTINUE, Game Over MAP SELECT. Update every boss-to-next-world journey to expect map select | `tests/e2e/map-select.spec.ts`, `tests/e2e/touch-map-select.spec.ts`, existing specs that expect the next world | Passes with `--repeat-each=3`. Fails once by hand with the migration off, then reverts. New journeys add at most 2 minutes across the shards. Report shard times                                                                                                                                |
| A4   | `game-dev`    | README (how to play, maps no longer in order, the one-line hint "Clear every world to find out what waits at the end.") and the bundle number from `pnpm check:bundle`                                                                                                                                                                                                                   | `README.md`, `scripts/` budget file only if over                                                                | Figures in the PR description                                                                                                                                                                                                                                                                   |
| A5   | main session  | `/review`, architect triage, `/spec-sync`. The architect updates `codebase-overview`. The main session updates the `game-rules` and `privacy-rules` skills (maps in any order, the v2 save)                                                                                                                                                                                              | `docs/`, `.claude/skills/`                                                                                      | Fix list closed, spec sync clean                                                                                                                                                                                                                                                                |

### PR B: King Karrot

| Step | Agent         | Task                                                                                                                                                                                                                                                                                                                                                                                                           | Files                                                                                                                                                                                                                               | Acceptance check                                                                                                                                                                                                                                                                                                                                           |
| ---- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B0   | main session  | Done 2026-12-21: web and IP Australia searches, the user chose King Karrot (game-design.md, Names)                                                                                                                                                                                                                                                                                                             | `docs/`                                                                                                                                                                                                                             | Decision recorded                                                                                                                                                                                                                                                                                                                                          |
| B1   | `game-dev`    | `'king'` in `MapId`, `FINAL_MAP`, entries in every map table, `BOSS_NAMES.king` `'KING KARROT'`, theme, flat arena with three shelves and no pits, hard forced in the arena, `damagePerHit` gives `HIT` there, rainbow lasts 5 s on this map only. Save accepts a King Karrot position (decision 1). Boss end goes to his arena after the sixth clear. Dev URL `?map=king` (level forced to 6, dev build only) | `src/constants.ts`, `src/constants.test.ts`, `src/game/level.ts`, `src/game/level.test.ts`, `src/game/health.ts`, its test, `src/save.ts`, `src/save.test.ts`, `src/scenes/GameScene.ts`, `src/scenes/MenuScenes.ts`                | Unit tests: no hero lists `'king'` as strong or weak, the arena has no pits and three shelves, `MAP_ORDER` has no `'king'`, a King Karrot save without all six cleared fails its check, the arena's difficulty is hard for each chosen difficulty, rainbow lasts 5000 ms in the arena and 30000 ms on every world                                          |
| B2   | `game-dev`    | `WORLD_ART.king`: backgrounds, tiles, shelves, King Karrot's frames, `mini_<kind>` frames from the existing boss pixel maps at `PX`, shots, `pw_heal` and `pw_fullheal` (decision 5)                                                                                                                                                                                                                           | `src/art.ts`, `src/art.test.ts`                                                                                                                                                                                                     | W1b tests pass for `'king'`: under 300,000 px, no key shared with another world, every mini and shot key resident                                                                                                                                                                                                                                          |
| B3   | `game-dev`    | King Karrot: `BossKind` `'karrot'`, queue and moves, damage reduction, phase thresholds with the clamp, shield, mini bosses (`BossKind` reuse with a `mini` flag or a `MiniBoss` class, builder's choice, said in the PR) with their two moves each, heal and rainbow placement and pickup rules. Pure helpers in a new `src/game/king.ts`                                                                     | `src/game/king.ts`, `src/game/king.test.ts`, `src/game/bosses.ts`, `src/game/bosses.test.ts`, `src/constants.ts`, `src/game/level.ts`, `src/art.ts`, `src/scenes/GameScene.ts`                                                      | Unit tests: reduced damage (a 10 hp hit takes 7.5), the clamp stops at each threshold, phase order follows `cleared`, a mini queue holds only its two moves, heal adds 6 hp capped at 14, full heal sets 14, no heal at full hp, no world level or drop table gives a heal, the arena places no pink, blue or gold and only the rainbows in game-design.md |
| B4   | `game-dev`    | Reveal banner, the `heal` sound, `king` log points (game-design.md)                                                                                                                                                                                                                                                                                                                                            | `src/sfx.ts`, `src/log.ts`, `src/scenes/GameScene.ts`                                                                                                                                                                               | Log entries unit test. A phone-landscape screenshot shows "KING KARROT" whole on the boss bar and the banner                                                                                                                                                                                                                                               |
| B5   | `test-writer` | Rebalance the shards first. Then the journeys listed under B5 journeys below. Phases are reached by setting his health through `window.__game`, never by a long fight                                                                                                                                                                                                                                          | `tests/e2e/king.spec.ts`, `tests/e2e/king-helpers.ts`, `tests/e2e/touch-king.spec.ts`, `tests/e2e/menus.spec.ts`, `tests/e2e/candy.spec.ts`, `tests/e2e/world-art.spec.ts`, `tests/e2e/touch-menus.spec.ts`, `tests/e2e/helpers.ts` | Passes with `--repeat-each=3`. Each fails once by hand, then reverts: no reduction, no clamp, rainbow at 30 s in the arena, no item expiry, mini shots passing through him. New journeys add at most 3 minutes across the shards. If the slowest shard passes 15 minutes, back to the architect (a fifth shard is a user decision)                         |
| B6   | `game-dev`    | W3 figures at 4x throttle: sixth boss to King Karrot's arena draw time, his world pixels, shared peak. `pnpm check:bundle --write`                                                                                                                                                                                                                                                                             | `scripts/` budget file only                                                                                                                                                                                                         | Draw under 100 ms, shared peak under `SHARED_ART_PIXELS`, game code growth at most 25 kB gzip (ADR 0013 decision 6). Figures in the PR description                                                                                                                                                                                                         |
| B7   | `qa-tester`   | Real-device check on an iPad and a phone: map select taps, the King Karrot fight on touch, heal and rainbow pickups on the side shelves reachable with a held tap, mini boss shots readable beside the pads (the 12 by 9 px `mini_bullet` most of all), shots a mini boss fires from inside King Karrot not looking like a failed move                                                                         | None (report only)                                                                                                                                                                                                                  | Written report. Does not block the merge (decided, as for Mossvine and Sugarplum)                                                                                                                                                                                                                                                                          |
| B8   | main session  | `/review` with `pen-tester` in the container (the save format changed), architect triage, `/spec-sync`, skills as in A5                                                                                                                                                                                                                                                                                        | `docs/`, `.claude/skills/`                                                                                                                                                                                                          | Fix list closed, spec sync clean                                                                                                                                                                                                                                                                                                                           |

### B5 journeys

For `test-writer`. Numbers and log messages are in game-design.md (King Karrot). Item spots, timed
kinds and gaps are random, so read them from the `king` log entries and never assume one.

New, in `king.spec.ts` unless a file is named:

1. The sixth clear on a world other than candy, chosen difficulty easy, opens King Karrot and not
   Victory. The log shows `arena difficulty` with `used` `hard`, the HUD shows HARD and the save
   holds `'king'`, level 6, still on easy.
2. Phases follow the cleared order (use a list that isn't `MAP_ORDER`), with King Karrot shielded
   while the mini boss lives. A hit past a threshold stops at it, and a hit does 75%.
3. A beaten mini boss brings a small heal at a random spot (`source` `mini`), `placed` or
   `queued`. The small heal gives 6 hp capped at 14, the full heal gives 14, and at a full bar the
   hero passes through.
4. One-item slot: the starting heal expires at 10 s and a timed item follows at once, with never
   more than one pickup in the scene. An event item replaces a timed small heal (`item gone`,
   `replaced`). A mini boss beaten while its phase's rainbow waits queues its heal, which appears
   when the rainbow goes. The full set of slot rules stays in the unit tests.
5. A rainbow picked up in the arena ends after 10 s of game time, with a pause in the middle that
   doesn't count.
6. A mini boss's shot breaks on King Karrot: his health and shield don't change.
7. A boss beaten while the hero is dying counts as a win. Once with a world boss (map select, world
   cleared) and once with King Karrot (Victory), each on the last life, so Game Over would show if
   the rule broke.
8. The entrance plays in full after a wait on a menu longer than the 2000 ms intro (the journey
   waits 3 s): King Karrot is still in his intro just after the arena starts and his first move
   comes after 2000 ms.
9. Game Over TRY AGAIN restarts the arena at full health with a fresh starting heal and nothing
   queued. No MAP SELECT is offered.
10. CONTINUE from his save starts the arena.
11. His defeat shows Victory and erases the save.
12. Touch, in `touch-king.spec.ts`: one phase played with the pads, and a side-shelf item reached
    with a held tap.
13. Added in the review (K5): a lost life keeps his health, phase and shield, the mini boss's health
    and the waiting item, and the respawn drops the roots lined up before it.

Four existing journeys expect Victory straight after the sixth clear and must go through King Karrot
now: `menus.spec.ts:228`, `candy.spec.ts:918`, `world-art.spec.ts:228` and
`touch-menus.spec.ts:278`. The candy one can end at King Karrot's arena. The other three can start
from a King Karrot save. Journey 11 and the `menus.spec.ts` one are now merged into
`world-art.spec.ts` to save CI time.

Limits: at most 3 extra CI minutes across the shards, and a fifth shard is the user's decision. The
plan was to rebalance the shards first. CI times showed no need to (B5 and B6 results).

Journeys must not depend on frame rate. `delayedCall` counts Phaser's smoothed frame delta, while
boss moves use the frame timestamp, so at low frame rates the two drift apart and a test can't
assume which ends first. A journey that did failed on CI and was redesigned (fed03d4). Set
`E2E_FRAME_MS` (`tests/e2e/helpers.ts`, for example 66 for about 15 fps) to check one.

### B5 and B6 results

B5: the twelve journeys are built and the full local suite passes (219 passed, 5 skipped). Each of
the breaks in the B5 row made its journey fail. The shards were not rebalanced. On CI, after the
review fixes (run 51206768743, no retries), shards 1 to 4 took 8.1, 8.5, 8.6 and 9.7 min, against
9.7, 8.7, 8.7 and 8.5 on PR #41. The king and touch-king specs take 2.43 of the 3 min allowed. Look
again if a shard passes 12 min on two runs in a row.

B6 (2026-12-23, desktop Chrome, 4x CPU throttle, dev server):

| Figure                                      | Result                                    | Limit      |
| ------------------------------------------- | ----------------------------------------- | ---------- |
| Sixth boss to King Karrot's arena, art draw | 28 ms (27 to 30, 10 runs)                 | 100 ms     |
| King Karrot's world art                     | 144,648 px                                | 300,000 px |
| Shared art peak on the screens checked      | 266,568 px                                | 283,258 px |
| Game code growth over both PRs, gzip        | 7.76 kB (57.01 to 64.77 kB)               | 25 kB      |
| Mean CPU a frame                            | 0.46 ms, against 0.50 ms for a world boss | None       |

The bundle budget is now 519 kB in total and 72 kB of game code. The gold switch screen counts up
to 471,425 px of shared textures, mostly text. It did so before both PRs, and what to do about it is
an open question in docs/STATUS.md.

### Hero select before the final fight (amendment 11)

PR C, `feat/final-hero-select`, from `main` after PR #42.

Decided by the user on 2026-12-23: hero select opens before every attempt, which means after the
sixth world boss, after TRY AGAIN in his arena and on CONTINUE from a save at King Karrot. The
current hero is already selected. The screen hints at a last fight and never names or shows him.

| Option                                         | For                                                              | Against                                                                                  |
| ---------------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| A third `SelectScene` mode, `'final'` (chosen) | Reuses the cards, stats, keyboard and touch code. No save change | Each `sw` (switch mode) check needs reading again, because "not new" now means two modes |
| A new scene                                    | `SelectScene` stays as it is                                     | Copies about 200 lines of cards and input                                                |
| A gold power-up in the arena                   | No menu change                                                   | Not before the fight, and undoes default 4 (only heals and rainbow there)                |

Design, with where each answer comes from:

- **Scene data.** `SelectData` gains mode `'final'`, with `current`, `difficulty`, `cleared` and an
  optional `score`. Choosing a hero starts `Game` with `FINAL_MAP`, `BOSS_LEVEL` and those values.
  `finishSwitch` and the gold Yes/No stay for `'switch'` only.
- **Save after the sixth boss.** The boss end in `GameScene.ts` now writes the save itself, before
  the screen opens: `map` `'king'`, `level` 6, all six worlds and the current hero. Until now the
  arena start wrote it. Closing the tab on the screen loses nothing, and CONTINUE comes back to the
  screen. The new hero is saved when the arena starts (`GameScene.create`), as at any level start.
  The save shape doesn't change, so there is no migration and the inventory in privacy.md stays as
  it is.
- **Back.** Esc and BACK always go to the Title, from all three entry points, and write nothing. The
  save stays at King Karrot with the old hero. After the sixth boss this drops the carried score,
  which is never saved, as leaving map select does.
- **What carries over is unchanged.** After the sixth boss the score carries. After TRY AGAIN and
  CONTINUE it is 0. Lives (3) and the life bar (14) start full each time (`GameScene.init`),
  whichever hero is chosen.
- **Changing hero is safe.** `GameScene.init` takes the hero from scene data and resets every hero
  timer. The special cooldown is set when the player is built, hero art is shared, and Victory reads
  the hero from the arena. Nothing else remembers the hero who beat the sixth boss.
- **Backdrop.** Desert, and only Desert's art is in memory, as on map select after a boss win. The
  first build kept both `MENU_WORLDS`, which cost a Tundra draw on every retry and about 12 MB (PR
  #44 review, perf #1). Leaving to the Title draws Tundra then. His art is drawn only when the arena
  starts.
- **Title row.** `MAP_NAMES.king` is `LAST FIGHT`, no longer `FINAL BOSS` (user, 2026-12-23). A player
  who leaves the screen on the first visit sees it on CONTINUE before meeting him, so it repeats the
  hint and says no more. The arena's HUD shows it too.
- **Stray input.** The screen follows a fight, and Space is both jump and confirm, so a player still
  jumping could skip the choice. Two guards: a press that is the browser's key repeat is ignored, so
  a key held since before any menu opened does nothing (`menuKey` in `src/scenes/MenuScenes.ts`, and
  checks in Pause and Controls, where held arrows still scroll). And in `'final'` mode a hero can't be
  confirmed, by key or tap, for the first 500 ms (`FINAL_CONFIRM_DELAY_MS` in `src/scenes/MenuScenes.ts`, a scene timer that sets `confirmReady`).
  Moving and going back work at once. The delay was longer on a slow device
  just after a page load (C1 and C2 results), until amendment 12.
- **Dev URL.** `?map=king&char=fairy` still goes straight to the arena, because `BootScene` starts
  `Game` itself.
- **Log.** `boss end` gives `next` `'Select'` for the sixth clear. New `scene` entries:
  `final select open` (`hero`) and `final hero` (`hero`, `kept` true or false). privacy.md already
  allows these values.

Text, at the sizes used today. The font is monospaced at 0.6 of its size, so widths are worked out,
not measured. All fit 960 px, and the title clears the touch BACK button, which ends at x 157.

| Where                                         | Text                                                                       | Width  |
| --------------------------------------------- | -------------------------------------------------------------------------- | ------ |
| Title, 30 px                                  | `ONE LAST FIGHT. CHOOSE YOUR HERO`                                         | 576 px |
| Subtitle, 14 px                               | `You start with a full life bar and full lives. Take your time.`           | 521 px |
| Hint, keyboard, 14 px                         | `LEFT / RIGHT to choose    ENTER to start    ESC to go to the title`       | 563 px |
| Hint, touch, 14 px                            | `Tap the highlighted hero to start, or tap another to pick it`             | 504 px |
| Hero details, in place of Strong in / Weak in | `No hero is strong or weak in this fight.`                                 | 384 px |
| Ant's description, 16 px                      | `Strong bite, but has to get close.`                                       | 326 px |
| Penguin's description, 16 px                  | `Slow on foot, but charges in fast.`                                       | 326 px |
| Mermaid's description, 16 px                  | `Slow on foot, but her wave crosses the screen.`                           | 442 px |
| Current hero's card                           | Name plus ` (NOW)`, as in the gold switch                                  | 125 px |
| New game subtitle, 14 px                      | `You keep this hero from world to world. A gold power-up lets you switch.` | 605 px |

The strong and weak worlds are left out because they don't count in the arena, so showing them would
steer the choice wrongly. For the same reason Ant, Penguin and Mermaid get their own descriptions on
this screen only (user, 2026-12-23): their usual ones are about worlds or water, and the arena has no
water. The other three heroes keep theirs, and the "Speed on ice" and "Speed in water" notes are left
out here. Other screens don't change. The new game subtitle replaces "You keep this hero for the whole
game (a gold power-up lets you switch).", which is no longer fully true.

| Step | Agent         | Task                                                                                                                                                                       | Files                                                                                                                                    | Acceptance check                                                                                                                                                                                                                                           |
| ---- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1   | `game-dev`    | The design and text above: `'final'` mode, the save at the sixth boss end, the three entry points, both input guards, log entries, and the README line on keeping one hero | `src/scenes/MenuScenes.ts`, `src/scenes/GameScene.ts`, `README.md`                                                                       | `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm check:bundle` (after a build) pass with the budget unchanged. Screenshots at 960 by 540 and phone landscape show no text cut off or overlapping. New game, gold switch and `?map=king` work as before |
| C2   | `test-writer` | The journeys below                                                                                                                                                         | `tests/e2e/king.spec.ts`, `tests/e2e/candy.spec.ts`, `tests/e2e/touch-king.spec.ts`, `tests/e2e/helpers.ts`, `tests/e2e/king-helpers.ts` | Passes with `--repeat-each=3` and at `E2E_FRAME_MS=66`. Each fails once by hand, then reverts: no save at the boss end, no repeat check, no confirm delay. At most 1 extra CI minute across the shards                                                     |
| C3   | main session  | `/review`, architect triage, `/spec-sync`, skills (`game-rules` rules 1 and 10, `codebase-overview`)                                                                       | `docs/`, `.claude/skills/`                                                                                                               | Fix list closed, spec sync clean                                                                                                                                                                                                                           |

Journeys for C2. No unit test breaks, and none is needed: the change is in scenes, and `afterBoss`,
`gameOverChoices` and `src/save.ts` stay as they are. Four existing journeys break or need more, and
two are new. The list is as built after the PR #44 review fixes (step H2):

1. `king.spec.ts`, the sixth clear: hold Right and Space, with key repeats, from before the screen
   opens until after the confirm delay. It opens with the current hero selected and stays open, and
   the save is already at `'king'`, level 6. Each of the six heroes shows its description for this
   screen, and no text matches `KARROT`, `CARROT`, `KING` or `BOSS` as a whole word. Only Desert's
   art is in memory. Reload, change the difficulty on the Title, and CONTINUE comes back to the
   screen. Pick another hero, and the arena and the save have that hero and the new difficulty, with
   the arena still on hard.
2. `candy.spec.ts`, the sixth clear by a real attack: a fresh Space sent in the screen's `create`
   event doesn't confirm. Then Enter keeps the hero, and the arena has the same hero, 3 lives and
   the carried score. Its `holdUntil` now waits for the `final select open` log entry, not for map
   `'king'`.
3. `king.spec.ts`, CONTINUE: with another hero highlighted, Esc goes to the Title with the save
   unchanged. CONTINUE again, then Enter, starts the arena with the entrance in full.
4. `king.spec.ts`, Game Over TRY AGAIN: the screen opens, another hero is picked, and the arena
   restarts with that hero, 3 lives, a full bar and score 0. The save keeps the cleared order and the
   difficulty, here and in the candy journey.
5. New, `touch-king.spec.ts`, landscape only: CONTINUE by tap, targets at least `TAP_MIN`, tap another
   hero (only picks), and BACK to the Title writes nothing. CONTINUE again with the screen's clock
   stopped, and a tap on the current hero does nothing. Once the clock has run, one tap on that hero
   starts the arena.
6. New, `king.spec.ts`: the sixth clear with storage blocked still reaches the arena, with the chosen
   hero and all six worlds cleared.

`menus.spec.ts` also checks the held key rule on the gold prompt, Pause and Controls, and that Enter
and Space in one frame don't use up a gold switch.

Journeys wait for `confirmReady` before confirming, never for a fixed time. The other King Karrot
journeys start from the dev URL and don't change.

Budgets: no new art, and well under 1 kB gzip of game code expected, against 7.23 kB of room (64.77
of 72 kB).

C1 and C2 results (2026-12-23): C1 is built in 8a84beb and C2 in 0c4af2b. The hero descriptions above
were approved after both. All related specs passed with no retries, and unit coverage is 100%. The
king and candy specs take about 12 s longer locally (2.9 to 3.1 min).

After the review fixes (H1 in f123ed3 and 44a7b43, H2 in cc1dc86), the whole PR adds about 20 s of
journeys locally, inside the 1 minute limit, and game code is 65.24 of 72 kB. Shard 1 took 14.2 min on
run 51221315524, before the fixes and with no retries. That is over the 12 min mark in the B5 and B6
results. The PR adds only about 14 s to that shard locally, so a slow runner was likely. The next
full run, 51229432133, fits that: shard 1 took 9.4 min with all the new journeys (220 passed, 7
skipped, no retries).

The confirm delay, measured from the first visible frame until a hero can be confirmed:

| Case                                               | Delay        |
| -------------------------------------------------- | ------------ |
| 60 fps                                             | about 480 ms |
| 66 ms a frame, after the sixth boss                | about 465 ms |
| 66 ms a frame, CONTINUE straight after a page load | 1991 ms      |

The last one was long because Phaser counted about 16.7 ms a frame for the first 120 frames after a
load, however long each one took. It no longer is (amendment 12). Accepted: a confirm in that time does nothing and the next one
works.

### Input and budgets

On touch: map select is tap to pick and tap again to start, like hero select, with BACK as a tap
button. Heals, the rainbow and the silver orb are picked up by walking or jumping into them, with the
joystick and a tap, held for the side shelves. Nothing in the King Karrot fight needs a new input on either device.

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
