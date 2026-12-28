# Game design

Source of truth for how Biomebound plays. The code follows this file (`src/constants.ts`,
`src/puzzles.ts` and the rule files in `src/game/`). `/spec-sync` reports differences. Changes to
rules need the user's approval.

## Overview

A single-player side-scroller in the style of classic run-and-gun arcade games, with chunky pixel
art drawn in code. The player picks a hero to keep from world to world, chooses which world to play on
map select, fights through each world's five levels, solves a puzzle to open each level's gate,
and beats a boss at the end of every world. After the sixth world is cleared, a hidden final boss,
King Karrot, waits (see Map select and King Karrot, ADR 0014).

## Health, lives and checkpoints

| Rule              | Value                                                                                      |
| ----------------- | ------------------------------------------------------------------------------------------ |
| Life bar          | 7 segments (`HP_MAX` 14, one segment is `HIT` 2). Refilled every level                     |
| Lives             | 3                                                                                          |
| Checkpoint        | One, at about 45% of every normal level                                                    |
| Losing a life     | Back to the checkpoint (or level start) with a full bar                                    |
| Losing every life | Game over. Try again restarts level 1 of the **current** world (the arena for King Karrot) |
| Wrong puzzle      | One segment (`HIT`) per mistake, taken when it is solved, never the last hp or a life      |

The life bar was 10 segments (`HP_MAX` 20) until 2026-12-17, when the user changed it to 7 for every
world and level. Hazards still cost three hits (user, 2026-12-17).

### Damage

Each enemy hit or enemy shot costs hit points by how the hero fares on the current world:
1 hp on a strong world, 2 hp (`HIT`) on a normal one and 3 hp on a weak one. A hazard (lava, a pit,
a trench, broken ice, falling off the world) costs three hits' worth: 3, 6 or 9 hp, then puts
the hero back on the last safe ground. Difficulty never changes damage (see Difficulty), so these
numbers are the same on easy, normal and hard.

A boss beaten while the hero is dying (a shot still in flight, for example) counts as a win, for
every boss (user, 2026-12-22). The lost life stays deducted, but the hero doesn't respawn and Game
Over doesn't show, even when it was the last life. The boss end runs on as usual, and the next
world or arena starts with 3 lives as always.

### Paused time

Time spent paused, in a puzzle, in the gold switch or with the tab hidden doesn't count towards
anything timed, in every world: power-ups, invulnerability, cooldowns, boss moves and the arena's
items (user, 2026-12-22). A wait on a menu doesn't count either, so a boss's entrance always plays
in full however long the player stayed on the menu before it (`src/game/clock.ts`).

| Hero on this world | Per enemy hit      | Enemy hits to lose a life | Per hazard | Hazards to lose a life |
| ------------------ | ------------------ | ------------------------- | ---------- | ---------------------- |
| Strong             | 1 hp (½ segment)   | 14 (was 20)               | 3 hp       | 5 (was 7)              |
| Normal             | 2 hp (1 segment)   | 7 (was 10)                | 6 hp       | 3 (was 4)              |
| Weak               | 3 hp (1½ segments) | 5 (was 7)                 | 9 hp       | 2 (was 3)              |

A weak hero has one segment (2 hp) left after four hits, and the fifth ends the life. Half
segments already show on the bar (a half-filled segment), so no number needs rounding.

### Slow devices

The rules of play hold down to 10 frames a second (100 ms a frame, all work included, ADR 0018). Below that the game
still runs, but nothing is promised. One known exception at that limit: the short grace for a jump just after a ledge
is gone.

On slow frames a running boss can pass the place where his run normally stops, but his centre stays at least one tile
(48 px) from the wall.

### Life bar drawing

The HUD draws `HP_MAX / HIT` segments (7), never a fixed count. Each segment is 28 by 13 pixels
on a 32-pixel pitch from x 66, so the bar keeps about its old width inside the 300-pixel HUD
panel. A segment with 1 hp left is drawn half full. The bar, half segment included, turns amber at 2
segments (4 hp) or fewer, which keeps the old warning point of about 30% of the bar (it was 6 hp of
20).

## Worlds

Each world has five normal levels, then a boss arena (level 6). Levels get longer, enemies come
faster and more are allowed on screen as the level number goes up.

The Order column is the order of the cards on map select and of `MAP_ORDER`. With map select (ADR
0014, built in PR A) the player picks any world in any order, and the "leads to X level 1" lines
in the world sections below describe the old fixed order only.

Released means merged to `main`, which builds and deploys on every merge
(docs/spec/deployment.md): Coral Reef in #21, Mossvine Wilds in #32 and Sugarplum Peaks in #39.

| Order | World           | Status   | Enemies                                                                                                            | Obstacles                                 | Boss                       |
| ----- | --------------- | -------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | -------------------------- |
| 1     | Desert          | Released | Scorpion, vulture, whirlwind, sandworm, imp (levels 4, 5)                                                          | Lava pits, lakes, cacti                   | The Lava Monster           |
| 2     | Tundra          | Released | Bear, snowman, icicle, yeti (levels 2 to 5), deckhand (levels 4, 5)                                                | Freezing water, cracking ice, seals       | The Evil Pirate Queen      |
| 3     | Cloud Palace    | Released | Harpy, thundercloud, wind sprite, gargoyle (levels 2 to 5), storm imp (levels 4, 5)                                | Sky gaps, vanishing clouds, wind, statues | The Storm King             |
| 4     | Coral Reef      | Released | Crab, shark, box jellyfish and electric eel (levels 4, 5)                                                          | Trenches, undertow, seaweed, sea urchins  | The Driftlight Empress     |
| 5     | Mossvine Wilds  | Released | Venus flytrap, falling branch, fire ant, mosquito, chimpanzee and evil fairy (levels 4, 5)                         | Ravines, boulders                         | The Baboon King            |
| 6     | Sugarplum Peaks | Released | Whipped cream shooter, falling gumball, reindeer, marshmallow monster, evil elf and gingerbread mini (levels 4, 5) | Caramel pits, peppermint canes            | The Gingerbread Nutcracker |

Level guarantees, tested in `src/game/level.test.ts` for every released world and level:

- The floor is covered exactly once (ground, pits, lakes and cracked ice, no gaps or overlaps).
- Checkpoint, puzzle totem, gate and exit come in that order, each on solid ground.
- No pit is wider than 3 tiles, so every hero can jump it.
- There is a high platform for the placed power-ups.
- Cloud Palace wind and Coral Reef undertow always push toward a two-tile gap. Respawn points are
  never saved inside wind or undertow.
- Coral Reef rules are listed under Coral Reef below.
- Mossvine Wilds boulders and Sugarplum Peaks peppermint canes are lower than the lowest jump of
  any hero, so every hero can jump them without the pink power-up (ADR 0012).
- Mossvine Wilds and Sugarplum Peaks interleave their feature types like the Cloud Palace, so each
  listed type appears at least once on every level.

### Boss speech

Five world bosses and King Karrot say a short random line now and then (user, 2026-12-24). It is for
character only and never a warning. The lines live in `src/game/speech.ts`.

| Boss               | Speaks on | Lines                                                                                                                                         |
| ------------------ | --------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Lava Monster       | `walk`    | "I RUN HOT TODAY", "MIND THE PUDDLES", "WHO BROUGHT THE ICE?", "MY BELLY IS BUBBLING", "I SNEEZE SPARKS"                                      |
| Evil Pirate Queen  | `shoot`   | "MY HAT OUTRANKS YOU", "THIS SNOW IS MY LOOT", "YOU OWE ME A SHIP", "MY PARROT AIMS BETTER", "POLISH MY CANNONS"                              |
| Storm King         | `drift`   | "MY CROWN CRACKLES", "FORECAST: ME", "YOU FORGOT A RAINCOAT", "I KEEP HAIL IN MY SOCKS", "CLOUDS BOW TO ME"                                   |
| Driftlight Empress | `drift`   | "I GLOW, YOU SINK", "KEEP OFF MY TENTACLES", "THE TIDE WORKS FOR ME", "BOW, LITTLE BUBBLE", "MY GOWN STINGS"                                  |
| Baboon King        | `toss`    | "THAT IS MY BRANCH", "WHO ATE MY FIGS?", "THE TREES VOTED FOR ME", "BRUSH MY MANE FIRST", "NO SHOES ON MY MOSS"                               |
| King Karrot        | `volley`  | "I HAVE DEEP ROOTS", "YOU WOKE MY GARDEN", "BOW TO THE TOP LEAF", "NO RABBITS ALLOWED", "MY CAPE IS FRESH LETTUCE", "SOUP IS NOT ON THE MENU" |

- A line can show when the speaking move starts, at least 6 s after the last one began. The same line
  never comes twice in a row. The Baboon King's first line waits until 2500 ms into the fight, after
  the banner. The Storm King, the Driftlight Empress and King Karrot may speak while their banner is
  still up, because their lines don't overlap it (user, 2026-12-25).
- It shows for up to 1600 ms, above the boss and moving with him, in white. It goes early when the
  move ends, the boss is stunned or beaten, King Karrot starts a phase, or the hero loses a life.
  After a lost life the boss stays quiet for 6 s.
- It is drawn behind the hero and shots, and in front of the boss so that all of it can be read. It
  can cover an enemy or a pickup that crosses it for a moment. Ground warnings are far below it. It
  stays clear of the HUD and the touch controls.
- Mini bosses say no random lines.
- The Gingerbread Nutcracker has no random lines. His "CAN'T CATCH ME!" is the warning for his run,
  in yellow, and his mini keeps it. A defeat ends it at once.
- Lines are original, and none shortens a boss's name.

## Heroes

The player keeps one hero from world to world. In the six worlds the gold power-up is the only way to
switch (see Power-ups). Before every attempt at King Karrot the player can choose again (see King
Karrot, Hero select before the fight). Each hero is strong in exactly two worlds and weak in exactly
two.

The new game hero select says "You keep this hero from world to world. A gold power-up lets you
switch." It doesn't mention the later choice, because nothing may hint at King Karrot that early.

| Hero    | Speed | Jump | Attack | Attack move                   | Special move                   | Special cooldown | Strong in                     | Weak in                      |
| ------- | ----- | ---- | ------ | ----------------------------- | ------------------------------ | ---------------- | ----------------------------- | ---------------------------- |
| Ant     | 3     | 2    | 4      | Mandible bite (close range)   | Burrow: dodge underground      | 4 s              | Desert, Mossvine Wilds        | Tundra, Coral Reef           |
| Penguin | 2     | 2    | 3      | Fish throw                    | Belly-slide charge             | 2.5 s            | Tundra, Coral Reef            | Desert, Mossvine Wilds       |
| Fairy   | 4     | 5    | 2      | Wand sparkle (long range)     | Hover in the air               | 3 s              | Cloud Palace, Sugarplum Peaks | Coral Reef, Tundra           |
| Elfvis  | 3     | 3    | 3      | Guitar soundwave (short cone) | Hip shake: stun nearby enemies | 5 s              | Mossvine Wilds, Tundra        | Cloud Palace, Desert         |
| Santa   | 2     | 2    | 5      | Gift bomb (lobbed)            | Sleigh dash                    | 3.5 s            | Tundra, Sugarplum Peaks       | Cloud Palace, Mossvine Wilds |
| Mermaid | 2     | 3    | 3      | Bubble shot                   | Tidal wave across the screen   | 8 s              | Tundra, Coral Reef            | Desert, Sugarplum Peaks      |

Penguin has speed 5 on ice and speed 4 in water (`waterSpeed` 4, 330 px/s, from the Coral Reef
release, user 2026-12-17). It applies in the Coral Reef and in the Desert lakes, and the select
screen shows "Speed in water: 4" as it does for the Mermaid. The README hero notes say the same.
Mermaid has speed 5 in water (`waterSpeed` 5). Elfvis is an original rock-and-roll elf,
not based on any real person.

The Fairy can also double jump: one second jump in the air, at 85% of her jump speed, until she
lands again. It is not her special, so it has no cooldown. It doesn't apply underwater.

## Power-ups

| Power-up | Lasts | Effect                                                                                                                                                                    |
| -------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pink     | 10 s  | Pass through blockers (seals in the Tundra, statues in the Cloud Palace, seaweed in the Coral Reef, boulders in Mossvine Wilds, peppermint canes in Sugarplum Peaks)      |
| Blue     | 10 s  | Resist the elements (lava in the Desert, lightning in the Cloud Palace, stings and shocks in the Coral Reef, falling things in Mossvine Wilds, sweets in Sugarplum Peaks) |
| Gold     | Once  | Offers a hero switch. A Yes/No prompt comes first, and NO keeps the hero                                                                                                  |
| Rainbow  | 30 s  | Invincible, and passes through the same blockers as pink                                                                                                                  |

Placement: a starter common power-up on level 1, gold on levels 2 and 4, rainbow on levels 3 and
5, a common power-up just after each checkpoint, a reward for each solved puzzle, and rare drops
from enemies. A beaten enemy drops one of the world's common power-ups 10% of the time, gold 2% and
rainbow 0.7%. A power-up dropped by a beaten enemy disappears after 12 s if nobody picks it up.
The puzzle reward drops beside the totem: one of the world's common power-ups 70%
of the time, gold 20% and rainbow 10%. Common power-ups by
world: Desert blue, Tundra pink, Cloud Palace pink and blue, Coral Reef blue and pink (blue first,
so the boss arena places blue). The Coral Reef effects are under Coral Reef, Power-ups. Mossvine
Wilds and Sugarplum Peaks also use blue and pink, blue first. Their effects are under each
world's Power-ups section.

Each world's boss arena places one common power-up on its top shelf: the first in the world's
list (`COMMON_POWERS` in `src/constants.ts`). That is pink in the Tundra and the Cloud Palace, and
blue in the other four worlds.

King Karrot's arena is the exception: it places only the two heal power-ups and the silver orb, which
appear nowhere else, and rainbow, which lasts 10 s there and 30 s in the six worlds (see King Karrot,
Power-ups).

## Puzzles

A puzzle totem guards each normal level's gate. Types cycle by level: riddle, brain teaser,
hangman, riddle, brain teaser. Riddles and teasers have four options with one correct answer.
Hangman allows six wrong guesses before a new word. Puzzles are written for children.

A wrong riddle or teaser answer, or six wrong letters in hangman, is one mistake. "-1 HIT" shows
straight away, but the life bar changes only when the puzzle is solved: it then loses one segment
(`HIT`, 2 hp) per mistake in one go, and never drops below 1 hp.

## Difficulty

Difficulty changes only enemy spawn rate, enemies on screen, enemy speed and boss health.

| Difficulty | Spawn rate | Enemies on screen | Enemy speed | Boss health |
| ---------- | ---------- | ----------------- | ----------- | ----------- |
| Easy       | x0.6       | x0.7              | x0.75       | x0.75       |
| Normal     | x1         | x1                | x1          | x1          |
| Hard       | x1.45      | x1.4              | x1.25       | x1.3        |

Difficulty is chosen on the Title before NEW GAME or CONTINUE and applies to the six worlds. The
Title starts with the saved difficulty. CONTINUE uses the difficulty shown on the Title, so a
player can change it before CONTINUE without losing their cleared worlds, and the new value is
saved at the next level start (user, 2026-12-22). King Karrot's arena always uses Hard, whatever
the player chose, and its HUD shows HARD. The chosen difficulty stays saved for the worlds.

## Map select

Status: built in PR A (`feat/map-select`, PR #41, ADR 0014). The sixth clear leads to King Karrot
(PR B, `feat/carrot-king`). Decided by the user on 2026-12-21: map select comes after hero select,
clearing a world returns to it with that world marked cleared, cleared worlds
can be replayed, and progress keeps a list of cleared worlds. King Karrot never appears on it.

The screen shows the six worlds as cards in a 3 by 2 grid in `MAP_ORDER`. Each card has the
world's name, a swatch in a colour chosen for that world (`MAP_SWATCH`, not taken from its sky), a
CLEARED badge when cleared and STRONG or WEAK when the chosen hero is strong or weak there. Menus
draw only shared and menu world art (ADR 0013), so the cards use colour and text, not world art. The
difficulty shows as text. Picking a card starts that world's level 1. Controls are in
docs/spec/controls.md (Map select).

Rules, accepted by the user on 2026-12-21:

| Rule                      | Decided                                                                                                                                                                                      |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Difficulty                | Stays on the Title. Map select shows it but doesn't change it. CONTINUE uses the one shown on the Title (user, 2026-12-22)                                                                   |
| Lives                     | Each world started from map select starts with 3 lives. The score carries from a boss win into the next world picked on map select. Every Game Over choice resets it to 0 (user, 2026-12-22) |
| After a world boss        | The world joins the cleared list (once, in the order first cleared), the save moves to map select, map select opens                                                                          |
| Sixth world cleared       | The save moves to King Karrot, then hero select opens, then his arena, whichever world was the sixth (user, 2026-12-21 and 2026-12-23). No map select                                        |
| Replaying a cleared world | Allowed. Beating its boss again changes nothing in the list                                                                                                                                  |
| CONTINUE                  | A level in progress resumes that level. A save on map select opens map select. Both use the difficulty shown on the Title. A King Karrot save opens hero select, then his arena              |
| Game Over on a world      | TRY AGAIN (that world's level 1), MAP SELECT, BACK TO TITLE                                                                                                                                  |
| Back from map select      | To hero select during a new game, to the Title otherwise                                                                                                                                     |
| Existing saves            | Migrated once: every world before the saved one in the old order counts as cleared (privacy.md)                                                                                              |

## Saving

Progress is saved when each level starts, when a world boss is beaten and when Game Over MAP
SELECT is chosen. It holds the hero, the difficulty, the list of cleared worlds and the position:
a world and level in progress, King Karrot's arena, or "on map select" (ADR 0014). The cleared list
also travels between scenes in memory, so a visit with blocked storage still reaches King Karrot
and Victory. Beating King Karrot erases the save. CONTINUE on the title screen resumes as Map
select says. See docs/spec/privacy.md for exactly what is stored.

## Coral Reef (world 4)

Status: released 2026-12-19 (PR #21). Every merge to `main` deploys (docs/spec/deployment.md).
The user reported on 2026-12-20 that the reef plays fine on a real device. The trademark search for
"Driftlight" was done before the merge (see Names).
Designed 2026-12-17 from the user's list of enemies, hazards and boss. The user answered the open
proposals the same day (blue, the Penguin's swim speed, hazard damage and the boss name). The
underwater approach is ADR 0009. The reef builds on the 7-segment life bar (Health, lives and
checkpoints), which merged first.

The Coral Reef comes after the Cloud Palace in `MAP_ORDER`. Beating the Storm King leads to
Coral Reef level 1, and beating the Driftlight Empress leads to Mossvine Wilds level 1 (the old fixed order, see
Worlds).
Strong heroes: Penguin and Mermaid. Weak heroes: Ant and Fairy. Every hero stays at two strong
and two weak worlds.

### Underwater movement

Every Coral Reef level and its boss arena are fully underwater. The hero is always swimming and
uses the same rules as the Desert lakes (`inWater` in `src/scenes/GameScene.ts`), with three
differences: there is no surface to leap out of, the swim speed factor is higher, and respawn
points can be saved.

| Rule           | In the Coral Reef                                                                                  |
| -------------- | -------------------------------------------------------------------------------------------------- |
| Gravity        | The lake setting: gravity cut by 75% (net 375 px/s² down). Sinking is capped at 170 px/s           |
| Jump           | A swim stroke. Each press sets the vertical speed to -330 px/s (a rise of about 145 px)            |
| Leap out       | None. The lake "jump out at the surface" boost never applies, because there is no surface to leave |
| Releasing jump | Changes nothing (as in lakes)                                                                      |
| Sea surface    | y 96, just below the HUD panel. The hero can't swim above it                                       |
| Swim speed     | `waterSpeed` if the hero has one, otherwise land speed x0.7 (lakes stay at x0.55)                  |
| Floor          | The sea floor is the normal ground at `GROUND_Y`. Coral shelves are one-way platforms              |
| Trenches       | Gaps in the floor (the reef's pits). Their bottom is a hazard (see Obstacles)                      |
| Respawn point  | Saved when the hero stands on the floor or a shelf, outside undertow                               |
| Attacks        | As on land. Projectiles keep their land behaviour. The Mermaid's faster bubble (180 ms) applies    |
| Specials       | As on land. The Fairy's double jump doesn't apply (strokes replace it). Her hover holds her still  |

Swim speeds that follow (`speedPx(stat)` is 150 + 45 x stat):

| Hero    | Land speed | Reef swim speed           |
| ------- | ---------- | ------------------------- |
| Ant     | 285 px/s   | 199.5 px/s (about 200)    |
| Penguin | 240 px/s   | 330 px/s (`waterSpeed` 4) |
| Fairy   | 330 px/s   | 231 px/s                  |
| Elfvis  | 285 px/s   | 199.5 px/s (about 200)    |
| Santa   | 240 px/s   | 168 px/s                  |
| Mermaid | 240 px/s   | 375 px/s (`waterSpeed` 5) |

Controls: on the keyboard each press of Jump (Space or Up) is one stroke. On touch each tap on
the open screen is one stroke, and the joystick swims left and right. Nothing new needs a held
input on either device.

### Enemies

Spawned by the level's spawn table, like the other worlds. Swimming enemies are removed when
they are more than 1100 px from the camera centre.

Difficulty and reef enemy timings (decided in the 2026-12-18 review triage, ADR 0009):

- Speeds (every px/s figure below) are multiplied by the difficulty's enemy speed.
- Cooldowns, rests and the time between actions are divided by it: the shark's rest and the gap
  between charges, and the box jellyfish's beat.
- A new shark waits 800 to 2000 ms, at random and on every difficulty, before its first tail flick.
- Warnings keep their length on every difficulty, so a telegraph never gets shorter: the shark's
  tail flick (350 ms) and the eel's lurk (700 ms).
- Action lengths keep their length too: the crab's 1200 ms and 500 ms scuttles, the shark's
  1100 ms charge and the jellyfish's 350 ms pulse. A faster enemy covers more ground in the same
  time.
- Sea urchins are obstacles, not enemies. Their cycle is the same on every difficulty.

The constants in `src/game/enemies.ts` carry a comment that states this rule.

| Enemy         | Levels       | hp  | Contact      | Score | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Spawns                                                                                                                                                        |
| ------------- | ------------ | --- | ------------ | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Crab          | 1 to 5       | 3   | 1 hit        | 100   | Walks the sea floor (gravity, solid). Scuttles sideways: 1200 ms toward the hero at 110 px/s, then 500 ms back at 110 px/s, so it closes in slowly. Turns back instead of walking into a trench                                                                                                                                                                                                                                                                                                                                                                                | Off-screen edge on solid floor, 65% ahead of the hero (the default ground spawn)                                                                              |
| Shark         | 1 to 5       | 5   | 1 hit        | 200   | No gravity. Cruises toward the hero at 80 px/s and keeps its lane. When the hero is level with it (within 40 px vertically) and within 420 px, it stops and flicks its tail for 350 ms (warning), then charges at 480 px/s for 1100 ms, then rests 800 ms. 2500 ms between charges. Dodge by swimming up or down                                                                                                                                                                                                                                                               | Off-screen edge, 65% ahead, at the hero's height ±60 px, kept between y 136 and `GROUND_Y` - 30. It may spawn over a trench (no gravity, so it can't fall in) |
| Box jellyfish | 4 and 5 only | 2   | 1 hit, sting | 150   | No gravity. Drifts toward the hero at 40 px/s. While its centre is above the hero's centre it sinks at 40 px/s and doesn't pulse. At the start of each 1400 ms beat, if its centre is level with or below the hero's, it pulses upward (vertical speed -120 px/s for 350 ms) and then holds its depth until it is above the hero again. So it sinks from its spawn to the hero's height on every difficulty, then bobs between the hero's height and about 50 px above it. Its top never goes above `SEA_SURFACE_Y` and it stays 60 px above the floor. Blue resists its sting | 250 to 600 px ahead of the hero, at y 110 (`JELLY_SPAWN_Y`), and sinks into view                                                                              |
| Electric eel  | 4 and 5 only | 2   | 1 hit, zap   | 150   | Lurks at the screen edge for 700 ms, glowing and crackling (warning, can be hit), then darts straight across at 460 px/s at that height. Blue resists its zap. Also the Driftlight Empress's minion                                                                                                                                                                                                                                                                                                                                                                            | Just inside a screen edge (either side), at the hero's height, kept between y 136 and `GROUND_Y` - 30                                                         |

### Obstacles

| Obstacle   | From level | Rule                                                                                                                                                                                                                                                                                                                                                                                                           |
| ---------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Trench     | 1          | A gap in the floor, 2 to 3 tiles wide, stored as a pit. Stinging anemones line the bottom at `PIT_SURFACE`. Touching them is a hazard hit, then the hero goes back to the last safe ground. Sinking is slow, so a few strokes carry the hero across. Half get a shelf above, like pits                                                                                                                         |
| Seaweed    | 1          | A blocker, built like seals and statues (immovable, not pushable, no gravity, pinned to the floor, can't be hurt). About 4 tiles (190 px) tall, so the hero swims over it with two strokes. Harmless to touch: it only blocks. Pink lets the hero pass through. Sways (2 frames, 500 ms)                                                                                                                       |
| Sea urchin | 1          | A static hazard on the floor, like the cactus (can't be hurt). Spikes in for 2400 ms (harmless, it wobbles for the last 400 ms as a warning), spikes out for 1400 ms (1 hit on contact, hitbox about 1.5 times wider and taller). Each urchin starts at a random point in the cycle                                                                                                                            |
| Undertow   | 2          | A 5-tile stretch before a 2-tile trench, stored in `winds` like Cloud Palace wind and on the same timer (3600 ms cycle, surging for 1800 ms, faint warning 500 ms before). During a surge it pushes the hero 190 px/s toward the trench and drags down: net gravity doubles to 750 px/s² and the sink cap rises to 280 px/s. Quick strokes keep the hero up. Drawn as sand and bubble streaks low in the water |

Seaweed and urchins take the placed-obstacle slots (`deco` and `deco2`). A coral shelf goes above
60% of those slots (at 125 or 230 px), as elsewhere. There are no lakes and no cracked ice in
the reef.

### Levels

Lengths, spawn intervals and enemies on screen follow the shared tables, so the reef matches the
other worlds. Puzzles keep cycling riddle, brain teaser, hangman.

| Level | Tiles | Spawn every | Max on screen | Spawn weights                                    | Trenches | Undertow | Seaweed | Urchins | Puzzle  |
| ----- | ----- | ----------- | ------------- | ------------------------------------------------ | -------- | -------- | ------- | ------- | ------- |
| 1     | 74    | 2600 ms     | 4             | crab 4, shark 1                                  | 1        | 0        | 1       | 2       | Riddle  |
| 2     | 86    | 2200 ms     | 5             | crab 3, shark 2                                  | 2        | 1        | 2       | 2       | Teaser  |
| 3     | 98    | 1900 ms     | 6             | crab 3, shark 3                                  | 2        | 2        | 2       | 3       | Hangman |
| 4     | 110   | 1650 ms     | 7             | crab 3, shark 3, box jellyfish 2, electric eel 1 | 3        | 2        | 3       | 3       | Riddle  |
| 5     | 122   | 1450 ms     | 8             | crab 3, shark 3, box jellyfish 3, electric eel 2 | 3        | 3        | 3       | 4       | Teaser  |

The trench count doesn't include the trench that ends each undertow. The counts are what the
generator asks for. Like the Cloud Palace, it interleaves the feature types, so at least one of
each listed type appears if space runs out. The reef gets its own seed (4000 + level x 37), so its
layouts don't mirror the Tundra and Cloud Palace, which share a seed today.

### Boss: the Driftlight Empress

A crowned jellyfish who rules the reef, with electric eels as her minions. Renamed from "the
Jellyfish Queen" on 2026-12-17 (see Names). In code: `BOSS_NAMES.coral` is
`'THE DRIFTLIGHT EMPRESS'`, her `BossKind` id is `'empress'` (`'queen'` is already the Tundra's
Evil Pirate Queen) and her textures are `empress_0` and `empress_1`, because `Boss` picks its
texture as `<bossKind>_<frame>`.

The arena is the standard one-screen arena (flat floor, three coral shelves, a common power-up on
the top shelf, which is blue in the reef), fully underwater with the same swim rules. Health is 60
times the difficulty's boss health (45, 60, 78).

She floats like the Storm King: no gravity, hovering at `GROUND_Y` - 190 with a 10 px bob, kept
between x 100 and `W` - 100. Every hero can swim up to her, so she doesn't rely on a swoop to be
reachable. Touching her stings (1 hit). Her moves repeat in this order after a 1600 ms intro:
drift, pulse, sting, pull, drift, summon, pulse, sting.

| Move   | Rule                                                                                                                                                                                                                                                                       |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Drift  | Follows the hero's x at up to 140 px/s for 1500 ms                                                                                                                                                                                                                         |
| Pulse  | Glows for 700 ms (warning), then sends a ring of 8 shock orbs at even angles, 240 px/s, no gravity, 1 hit each. Ends 1600 ms after it starts                                                                                                                               |
| Sting  | Sinks to `GROUND_Y` - 80 in 450 ms, drifts toward the hero at 80 px/s with her tentacles trailing until 2300 ms, rises back in 450 ms. Ends at 2800 ms                                                                                                                     |
| Pull   | Draws water in: a boss current toward her at 260 px/s for 1800 ms (the Storm King's boss wind, pointed at her). The direction follows her and the hero every frame, so a hero who passes under her is pulled back. Within 16 px of her x there is no push. Ends at 2000 ms |
| Summon | Two electric eels lurk at the left and right edges at the hero's height, if fewer than 4 enemies are active. Ends at 900 ms                                                                                                                                                |

Below half health she moves 1.3 times faster (as every boss does) and the pulse sends 12 orbs.
Her boss bar is cyan (`0x2ce8f5`). Blue resists her stings and shock orbs. Her body (hitbox) is
100 by 130 px at offset (16, 8), centred on her 132 by 144 texture.

### Power-ups

Decided by the user on 2026-12-17.

- Pink: pass through seaweed.
- Blue: resist stings and shocks. No damage from box jellyfish and electric eels on contact
  (including her eel minions), or from the Driftlight Empress's stings and shock orbs. It doesn't
  help against crabs, sharks, urchins, undertow or trenches.
- `COMMON_POWERS.coral` is `['blue', 'pink']`, so the starter on level 1 is pink and the boss
  arena places blue, the useful one against the Empress.

"Resist the undertow" was the other option for blue. Stings and shocks match blue's lightning
effect in the Cloud Palace and help in the boss fight.

### Art and sound

All drawn in code in `src/art.ts`, at the same sizes as the Cloud Palace's textures.

| Texture keys                                    | What                                                                |
| ----------------------------------------------- | ------------------------------------------------------------------- |
| `reef_top`, `reef_fill`                         | Sea floor: sand with coral bits on top, darker sand below           |
| `trench`                                        | Dark water with anemones at the bottom (pit texture, animated)      |
| `plat_coral`                                    | Coral shelf                                                         |
| `bg_coral_sky`, `bg_coral_far`, `bg_coral_near` | Deep blue with light rays, distant reef shapes, near coral and kelp |
| `exit_coral`                                    | A sunken stone arch (`door()` helper)                               |
| `crab_0`, `crab_1`                              | Walking frames                                                      |
| `shark_0`, `shark_1`                            | Swimming, and the tail flick before a charge                        |
| `boxjelly_0`, `boxjelly_1`                      | Bell open and closed                                                |
| `eel_0`, `eel_1`                                | Swimming, and glowing (lurk warning)                                |
| `urchin_0`, `urchin_1`                          | Spikes in, spikes out                                               |
| `seaweed_0`, `seaweed_1`                        | Swaying                                                             |
| `empress_0`, `empress_1`                        | The boss, drawn at `PX` x 2 like the Storm King                     |
| `shock`                                         | The Empress's shock orb                                             |

Theme in `GameScene.ts`: top `reef_top`, fill `reef_fill`, pit `trench`, platform `plat_coral`,
sky `#0b3d6b`. The boss, `empress`, is set in `WORLD_BOSS` (`src/game/level.ts`).
Undertow streaks are drawn with graphics, like wind. The eel minions are the level eel. A
full-screen water wash (a rectangle at alpha 0.2, depth 7) sits over the backgrounds and the
level, under the HUD (depth 100) and banners (depth 110).

The Empress's art is original: a tall glowing bell with a small crown of light, long trailing
tentacles and soft drifting light motes around her (the "driftlight"). It must not borrow from
the Thorium mod's Queen Jellyfish, Ni no Kuni II's Jelly Queen or SpongeBob's King Jellyfish
(see Names).

Sound reuses the existing effects, plus one new `zap` (Web Audio, made in code) for the eel's lurk
and the Empress's pulse.

Shared art (heroes, power-ups, HUD and other art that more than one world or a menu shows) is drawn
at boot. Each world's own art (enemies, boss, tiles, exit and three 960 by 540 background layers) is
drawn when the world starts and removed when it ends (`useWorldArt` in `src/art.ts`, ADR 0012
decision 5, ADR 0013). The three layers take about 6.2 MB of GPU texture plus 6.2 MB of source
canvas. A level holds only its own world's art. The Title, the new-game hero select and map select,
the Controls screen and Victory hold Desert and Tundra. Map select on every other visit
(after a boss win, or from CONTINUE or Game Over) and the hero select before King Karrot hold only
Desert (ADR 0014). Game Over shows the world the hero was in.
The Controls screen uses the Desert sky (the user's decision on 2026-12-19). Textures are registered
with `textures.create`, which keeps no extra copy of the pixels, and a removed texture's canvas is
zeroed so the browser frees it straight away. Before this, every world's backgrounds stayed in
memory, about 50 MB with four worlds. Measured for the backgrounds alone (ADR 0013, B1 results): a
level holds 1,555,200 background px instead of 6,220,800, about 2.13M px of textures in all instead
of about 6.8M. Boot plus the Title's art takes 61 ms instead of 347 ms with 4x CPU throttling, and a
world's backgrounds draw in 4 to 19 ms. Each new world adds a fixed, small cost (ADR 0013).

New hangman words for the shared list: CORAL, SHELL, CRAB, SHARK, TURTLE, STARFISH, SEAHORSE,
OCTOPUS, BUBBLE. Each with a short hint written for children.

### Names

The descriptive names were checked from general knowledge only. The boss name also had a web
search and an IP Australia trademark search (2026-12-18), as its entry says:

- Coral Reef, crab, shark, box jellyfish, electric eel, sea urchin, seaweed, trench and undertow
  are plain descriptive words for real places, animals and hazards. Many games use them as
  generic level or enemy names. "Undertow" is also the title of a 2007 Xbox Live game, but here
  it names a hazard inside the game, not a product.
- The Driftlight Empress (the boss, renamed 2026-12-17). The first name, "the Jellyfish Queen",
  was dropped after the coordinator's web check found close matches: "Queen Jellyfish" is an
  ocean boss in the Thorium mod for Terraria that also summons jellyfish, Ni no Kuni II has a
  "Jelly Queen", and the SpongeBob SquarePants games have "King Jellyfish". The user chose "The
  Driftlight Empress" in their place. Her look and moves must not borrow from those three
  characters. A web search on 2026-12-18 found nothing for "Driftlight Empress". For
  "Driftlight" alone it found a small free experimental browser game on itch.io and a US
  trademark DRIFTLIGHT (reg. 3737541) for LED lights that mark fishing nets and lobster traps
  (class 9), which is not games. A quick search of IP Australia's trademark register the same
  day found no mark for DRIFTLIGHT or DRIFT LIGHT. The user decided on 2026-12-18 to keep the
  name.

## Mossvine Wilds (world 5)

Status: released, merged to `main` as PR #32 (every merge to `main` deploys). The real-device
check (F6) stays open in docs/STATUS.md. The trademark search was done before the merge (see
Names). Designed 2026-12-18 from the user's list of enemies, hazards and boss. The
user chose the boss (the Baboon King), his helpers (chimpanzees and evil fairies, in turns), the
enemies and the blue power-up. Pink was confirmed by the user on 2026-12-20 (see Power-ups).
Decisions shared with Sugarplum Peaks are in ADR 0012. The world was first called Forest Grove.
The user renamed it on 2026-12-18 because a Steam game has that title (see Names). The `MapId`
stays `'forest'`.

Mossvine Wilds was built in its own PR (`feat/mossvine-wilds`, merged as #32) after the background
memory change in ADR 0012 (task B1). The Coral Reef it follows merged on 2026-12-19. It comes after
the Coral Reef in `MAP_ORDER`. Beating the Driftlight Empress leads to Mossvine Wilds level 1, and
beating the Baboon King leads to Sugarplum Peaks level 1 (the old fixed order, see Worlds).
Strong heroes: Ant and Elfvis. Weak heroes: Penguin and Santa. These are the existing lists.

### Terrain and movement

Ordinary land levels with the normal walking and jumping rules. No water, no wind or undertow and
no cracked ice, so nothing new to learn on either input mode.

| Part      | In Mossvine Wilds                                                                                                                                                                                                          |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Floor     | Grass and roots on top (`forest_top`), dark soil below (`forest_fill`)                                                                                                                                                     |
| Ravines   | The forest's pits: gaps 2 to 3 tiles wide with a bed of bramble thorns at `PIT_SURFACE`. Touching the thorns is a hazard hit, then the hero goes back to the last safe ground. Half get a branch platform above, like pits |
| Platforms | Tree branches (`plat_forest`), one-way like every other platform                                                                                                                                                           |
| Canopy    | Leaves along the top of the background, where falling branches start. Art only, it doesn't block anything                                                                                                                  |

### Enemies

Speeds are multiplied by the difficulty's enemy speed and cooldowns are divided by it, as
elsewhere. Flying enemies are removed when they are more than 1100 px from the camera centre.
A new chimpanzee or evil fairy waits 800 to 2000 ms, at random and on every difficulty, before its
first crouch or flash.

| Enemy          | Levels       | hp            | Contact               | Score | Behaviour                                                                                                                                                                                                                                                                                                                                                                                    | Spawns                                                                                                                                                                                                                       |
| -------------- | ------------ | ------------- | --------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Venus flytrap  | 1 to 5       | 4             | 1 hit, only on a snap | 150   | Rooted to the floor (no gravity, immovable) but not a blocker like a seal: the hero walks through it. Turns to face the hero. When the hero is within 110 px across and 80 px up or down, it opens wide for 350 ms (warning), then snaps for 250 ms with a hitbox that reaches 36 px toward the hero, then rests closed for 1400 ms. Harmless to touch when it isn't snapping. Can be killed | Placed by the level generator (`deco2` slots), not by the spawn table                                                                                                                                                        |
| Falling branch | 1 to 5       | Can't be hurt | 1 hit                 | 0     | The icicle rule (ADR 0012): appears in the canopy, shakes for 700 ms while leaves drop below it (warning), then falls with gravity and breaks on the first floor or platform it meets. Wide and flat (body about 72 by 18 px), so the hero dodges sideways, not by jumping. Over a ravine it falls through and is removed below the world                                                    | At y 30, above the hero's position about 0.45 s ahead (hero x + velocity x 0.45, then -40 to +80 px at random), like the icicle                                                                                              |
| Fire ant       | 1 to 5       | 1             | 1 hit                 | 40    | Gravity, solid. Runs toward the hero at 160 px/s and turns back instead of running into a ravine. Body at least 27 px tall (the scorpion's height), so every hero's attack that hits a scorpion also hits an ant                                                                                                                                                                             | A group (ADR 0012): 2 ants on levels 1 and 2, 3 from level 3, in a line 30 px apart, from one off-screen edge on solid floor (65% ahead). Each ant counts toward the level's enemies on screen, and the group shrinks to fit |
| Mosquito       | 1 to 5       | 1             | 1 hit                 | 80    | No gravity. Hovers about 140 px from the hero, 60 px above the hero's height, with a 20 px wobble. After 2000 ms of hovering it glows and whines for 300 ms (warning), then darts at where the hero was at 360 px/s for 500 ms, then backs off for 400 ms and hovers again                                                                                                                   | Off-screen edge, 65% ahead, between y 140 and 260                                                                                                                                                                            |
| Chimpanzee     | 4 and 5 only | 4             | 1 hit                 | 150   | Gravity, solid. Runs toward the hero at 140 px/s. On the ground within 220 px of the hero it crouches for 300 ms (warning) and leaps at the hero (190 px/s across, -480 px/s up). The next crouch comes 1600 ms after a leap at the earliest. Also a Baboon King helper                                                                                                                      | Off-screen edge on solid floor, 65% ahead (the default ground spawn)                                                                                                                                                         |
| Evil fairy     | 4 and 5 only | 2             | 1 hit                 | 150   | No gravity. Flies to a point about 220 px from the hero (on her side) at `GROUND_Y` - 180, drifting at up to 90 px/s. She flashes for 400 ms (warning), then fires one thorn bolt at the hero, 300 px/s, no gravity, 1 hit. The next flash comes 2400 ms after a bolt. Also a Baboon King helper                                                                                             | Off-screen edge, 65% ahead, between y 150 and 230                                                                                                                                                                            |

### Obstacles

| Obstacle | From level | Rule                                                                                                                                                                                                                                                                                                                         |
| -------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ravine   | 1          | A pit 2 to 3 tiles wide with bramble thorns at the bottom (see Terrain). The level's hazard, worth three hits like every hazard                                                                                                                                                                                              |
| Boulder  | 1          | A big, still boulder, built and behaving exactly like the Cloud Palace statue (a blocker: immovable, not pushable, no gravity, pinned to the floor, can't be hurt, the statue's contact rule). Body about 60 by 60 px, wider than a statue and lower than every hero's lowest jump (136 px). Pink lets the hero pass through |

Boulders take the `deco` slots and flytraps the `deco2` slots. A branch platform goes above 60%
of those slots (at 125 or 230 px), as elsewhere.

### Levels

Lengths, spawn intervals and enemies on screen follow the shared tables. Puzzles keep cycling
riddle, brain teaser, hangman.

| Level | Tiles | Spawn every | Max on screen | Spawn weights                                                 | Ravines | Boulders | Flytraps | Puzzle  |
| ----- | ----- | ----------- | ------------- | ------------------------------------------------------------- | ------- | -------- | -------- | ------- |
| 1     | 74    | 2600 ms     | 4             | fire ants 3, mosquito 1, branch 2                             | 1       | 1        | 2        | Riddle  |
| 2     | 86    | 2200 ms     | 5             | fire ants 3, mosquito 2, branch 2                             | 2       | 2        | 2        | Teaser  |
| 3     | 98    | 1900 ms     | 6             | fire ants 3, mosquito 3, branch 3                             | 2       | 2        | 3        | Hangman |
| 4     | 110   | 1650 ms     | 7             | fire ants 3, mosquito 3, branch 3, chimpanzee 2, evil fairy 1 | 3       | 3        | 3        | Riddle  |
| 5     | 122   | 1450 ms     | 8             | fire ants 3, mosquito 3, branch 4, chimpanzee 2, evil fairy 2 | 3       | 3        | 4        | Teaser  |

In formulas: ravines and boulders are `ceil((level + 1) / 2)`, flytraps `1 + ceil(level / 2)`.
"Fire ants" is one spawn table entry that spawns a group. The generator interleaves the feature
types like the Cloud Palace. Mossvine Wilds gets its own seed, 5000 + level x 37.

### Boss: the Baboon King

A big, bossy baboon who rules the grove, with chimpanzees and evil fairies as helpers. The user
chose the name and the baboon design on 2026-12-18. In code: `BOSS_NAMES.forest` is
`'THE BABOON KING'`, his `BossKind` id is `'baboon'` and his textures are `baboon_0` and
`baboon_1`.

The arena is the standard one-screen arena (flat floor, three branch shelves, a common power-up
on the top shelf, which is blue in the forest). Health is 60 times the difficulty's boss health
(45, 60, 78).

Baboons live and fight on the ground, so he is a ground boss like the Evil Pirate Queen (gravity,
kept between x `T` and `W` - `T`). Touching him is 1 hit. His moves repeat in this order after a
1600 ms intro: toss, bark, chimps, pound, drum, toss, bark, fairies, pound.

| Move    | Rule                                                                                                                                                                                                                                                                                                                        |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toss    | Lobs 3 rocks at the hero (5 below half health), 420 ms apart, the way the Lava Monster throws. Each breaks on the floor. 1 hit each. Ends about 1020 ms after the last (one more gap, then 600 ms)                                                                                                                          |
| Bark    | Throws his head back and bares his teeth for 500 ms (warning), then barks: sound rings spread from his mouth and a boss wind pushes the hero away from him at 260 px/s for 1200 ms (the Storm King's boss wind, pointed away). The bark does no damage itself but pushes toward the walls. Walk against it. Ends at 1900 ms |
| Pound   | Jumps at the hero like the Evil Pirate Queen's jump. On landing, a small camera shake and two dust shockwaves (`quake`, about 36 px tall) run along the floor from where he landed, one each way, at 340 px/s, removed at the walls. 1 hit each. Jump over them. Ends on landing plus 600 ms, or at 3000 ms                 |
| Drum    | Slaps the ground with both hands for 600 ms (leaves fall from the canopy, warning), then branches fall at 3 x positions (5 below half health), one at the hero's x, each with a ground warning of 800 ms plus 160 ms per branch. 1 hit each. Ends at 2000 ms                                                                |
| Chimps  | Two chimpanzees at x 40 and `W` - 40 on the floor, if fewer than 4 enemies are active. Ends at 900 ms                                                                                                                                                                                                                       |
| Fairies | Two evil fairies at x 40 and `W` - 40, at `GROUND_Y` - 200, if fewer than 4 enemies are active. Ends at 900 ms                                                                                                                                                                                                              |

Drum timing: every ground warning starts at the slap, not after its 600 ms. Each branch is
dropped from above the screen so that it reaches the floor as its own ground warning ends. The
drop delay is worked out from the fall speed, `GRAVITY` and `GROUND_Y`, not tuned by hand. No
branch falls once he is defeated.

The two summon moves alternate the helpers, which is how "in turns" works (ADR 0012). Below half
health he moves 1.3 times faster, as every boss does. His boss bar is leaf green (`0x63c74d`).

The table gives the toss on Normal. The gap between rocks is divided by the difficulty's enemy
speed, and by 1.3 again below half health. On Hard that is 336 ms, then about 258 ms. The 600 ms
doesn't scale, so on Hard the toss ends 936 ms after the last rock, then about 858 ms.

### Power-ups

Blue decided by the user on 2026-12-18. Pink follows every other world and was confirmed by the
user on 2026-12-20.

- Pink: pass through boulders.
- Blue: resist falling things. No damage from falling branches, the Baboon King's rocks or the
  branches from his drum, whether they land on the hero or the hero walks into them. It doesn't help against fire ants, mosquitoes, flytraps, chimpanzees,
  evil fairies, shockwaves or ravines.
- `COMMON_POWERS.forest` becomes `['blue', 'pink']`, so the starter on level 1 is pink and the boss
  arena places blue, the useful one against the Baboon King.

### Art and sound

All drawn in code in `src/art.ts`, at the same sizes as the other worlds.

| Texture keys                                       | What                                                                                   |
| -------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `forest_top`, `forest_fill`                        | Grass and roots on top, dark soil below                                                |
| `ravine`                                           | A dark gap with brambles at the bottom (pit texture)                                   |
| `plat_forest`                                      | A tree branch with a few leaves                                                        |
| `bg_forest_sky`, `bg_forest_far`, `bg_forest_near` | Pale green sky through the canopy, distant tree trunks, near ferns and trunks          |
| `exit_forest`                                      | A door in a hollow tree trunk (`door()` helper)                                        |
| `flytrap_0`, `flytrap_1`                           | Closed, and open wide (warning and snap)                                               |
| `branch_0`, `branch_1`                             | Still, and shaking                                                                     |
| `fireant_0`, `fireant_1`                           | Running frames                                                                         |
| `mosquito_0`, `mosquito_1`                         | Wings up and down. Frame 1 is also the glow before a dart                              |
| `boulder_0`, `boulder_1`                           | Two nearly identical frames (a moss shimmer), because enemies need both                |
| `chimp_0`, `chimp_1`                               | Running, and crouched to leap                                                          |
| `evilfairy_0`, `evilfairy_1`                       | Wings up and down                                                                      |
| `baboon_0`, `baboon_1`                             | The boss, drawn at `PX` x 2 like the Storm King. Frame 1 is the open-mouthed bark      |
| `rock`, `quake`, `thornbolt`, `branchfall`         | His rock, the shockwave, the evil fairy's bolt, and a falling branch shot for his drum |

Theme in `GameScene.ts`: top `forest_top`, fill `forest_fill`, pit `ravine`, platform
`plat_forest`, sky `#7fbf9a`, boss bar `0x63c74d`. The boss, `baboon`, is set in `WORLD_BOSS`
(`src/game/level.ts`).

Sound reuses the existing effects, plus two new ones (Web Audio, made in code): `buzz` for the
mosquito's warning and `bark` for the Baboon King's bark.

The art must be original:

- The Baboon King is a big olive-brown baboon with a long dog-like muzzle, a thick shoulder mane,
  a crown woven from twigs and leaves and a cape of large leaves. He must not look like Rafiki
  from The Lion King (no red and blue face, no staff or gourds, no white beard, no wise-elder
  pose), like the mandrill bosses of known games (no bright red and blue face colouring at all),
  like King Louie from The Jungle Book, or like Donkey Kong (no tie, no barrels, no chest
  beating). Nothing from any Sun Wukong design either (no golden circlet, no staff, no cloud).
- The flytrap looks like a real Venus flytrap (two green hinged lobes with bristles, pink inside,
  rooted in soil). It must not look like Nintendo's Piranha Plant (red head with white spots,
  pipes) or Audrey II from Little Shop of Horrors (lips, talking).
- The evil fairy has dark violet moth wings and a thorn crown, so she can't be mistaken for the
  Fairy hero. Nothing from Tinker Bell, Navi or Maleficent.
- Chimpanzees wear nothing (no cap or shirt like Diddy Kong).

New hangman words for the shared list, each with a short hint written for children: ACORN,
BRANCH, MUSHROOM, SQUIRREL, MONKEY, BANANA, BEETLE, PINECONE, FERN. Hints, approved by the user
on 2026-12-20: "An oak tree's seed", "The arm of a tree", "It grows on the forest floor and has a
cap", "A tree climber with a fluffy tail", "It swings through the trees", "A long yellow fruit",
"A bug with a hard shiny shell", "A woody cone from a pine tree", "A green plant with feathery
leaves".

### Log points (ADR 0010)

New log category `forest`. Game coordinates only, never finger positions.

| Point                                                                                      | Level               | Records                                             | Why                                                                  |
| ------------------------------------------------------------------------------------------ | ------------------- | --------------------------------------------------- | -------------------------------------------------------------------- |
| Fire ant group spawned                                                                     | Verbose             | Ants asked for, ants spawned, active, cap           | A group spawn is new and must never go over the level's cap          |
| Falling branch spawned                                                                     | Verbose             | x, over solid ground or not                         | Dodging reports, and branches over ravines                           |
| Flytrap snap                                                                               | Verbose             | Hit or not, hero burrowing, dashing or invulnerable | The Ant's burrow and Santa's dash must dodge a snap like any contact |
| Hero inside a blocker when the last of pink and rainbow ends (shared with Sugarplum Peaks) | Warn, once per life | Blocker kind, hero x and blocker x                  | Boulders are wider than statues, so a hero can be left inside one    |
| Baboon King bark push start and end                                                        | Verbose             | Hero x, hero against a wall or not                  | The push plus a shockwave near a wall is the likeliest unfair hit    |

The existing boss rows cover the rest: every move change (`chimps` and `fairies` show which helper
came) and summons skipped at the enemy cap.

### Controls on keyboard and touch

Nothing new. Dodging a falling branch is moving sideways (arrows or A and D, or the joystick).
Walking against the Baboon King's bark is holding a direction (arrow or A and D, or the
joystick), and his shockwaves are jumped with Jump or a tap. Fire ants come in low from the
screen edges, right where the joystick and the ATTACK and SPECIAL buttons sit on touch, so their
art needs a bright outline that reads through the translucent pads. The real-device check covers
it.

### Names

The descriptive names were checked from general knowledge only. The world and boss names also
had a web search (2026-12-18 and 2026-12-20) and an IP Australia trademark search (2026-12-20),
as their entries say:

- Mossvine Wilds (the world, chosen by the user 2026-12-18). The web search on 2026-12-18 found
  no game or product named Mossvine. Similar but different names exist: Mossvale (an RPG on
  Steam), Mossmire and Mossroot. The web search on 2026-12-20 found a US mark MOSSVINE (serial
  77433324, reg. 3520382) for plant goods (class 31), owned by Natural Pack, Inc., which is no
  longer live and is not games. "Mossvine" is also a plant in Brandon Sanderson's Cosmere books.
  It found no game or product named Mossvine or Mossvine Wilds. A quick search of IP Australia's
  trademark register the same day found no mark for MOSSVINE or MOSSVINE WILDS. The user decided
  on 2026-12-20 to keep the name.
- Names rejected on 2026-12-18, for the record:
  - Forest Grove, the first name: a 2023 detective game on Steam (Miga Games, published by
    Blowfish Studios) has that title.
  - Forest Labyrinth: several games have that name, including a 2D platformer on itch.io and a
    2026 puzzle game by Widgilt.
  - Labyrinth Forest: no exact match, but "Labyrinth" is a strong Jim Henson film brand with a
    Goblin King, too close with the Baboon King.
  - Tanglebark Wilds: too close to TANGLEWOOD, a registered 2018 Mega Drive platformer.
  - Junglevine Wilds: considered. A "JUNGLEVINE" mark exists only for yarns and fabrics, but a
    small browser game called "Jungle Vine Quest" is similar.
- The Baboon King (chosen by the user 2026-12-18, in place of "The Monkey King", which many
  films, shows and games use for Sun Wukong). The web search found no game or product with that
  name. BABOON is a live US trademark for computer game software (Project Noah Publishers), so
  the boss name is never shortened to "Baboon" anywhere players see it. The web search on
  2026-12-20 found no trademark for "Baboon King". The nearest use is a minor character called
  "Baboon King" (Hero 071) in the Hero108 cartoon franchise. A quick search of IP Australia's
  trademark register the same day found no mark for BABOON KING or THE BABOON KING. The user
  decided on 2026-12-20 to keep the name.
- Venus flytrap, falling branch, fire ant, mosquito, boulder, chimpanzee, evil fairy and ravine
  are plain words for real plants, animals and hazards.

The `MapId` stays `'forest'` and the log category stays `forest`. They are internal and never
shown to players. Players see `MAP_NAMES.forest` (`'MOSSVINE WILDS'`) and `MAP_TITLES.forest`
(`'Mossvine Wilds'`) in `src/constants.ts`.

## Sugarplum Peaks (world 6)

Status: designed 2026-12-18 from the user's list of enemies, hazards and boss. Released,
merged to `main` as PR #39 (every merge to `main` deploys). The real-device check (S6) stays open
in docs/STATUS.md. The
user chose the name (replacing "Candyland", because "Candyland" and "Candy Land" are registered
Hasbro trademarks), the boss (the Gingerbread Nutcracker), his helpers (gingerbread minis and
evil elves, in turns), the enemies and both power-ups (pink confirmed 2026-12-19). Decisions shared with Mossvine Wilds are in ADR 0012.

The `MapId` stays `'candy'` in code. It is never shown to players and changing it would touch the
save validation for no gain. `MAP_NAMES.candy` is `'SUGARPLUM PEAKS'` and `MAP_TITLES.candy`
`'Sugarplum Peaks'`.

Sugarplum Peaks was built in its own PR (`feat/sugarplum-peaks`, merged as #39) after Mossvine
Wilds. It comes after Mossvine Wilds in `MAP_ORDER`. Beating the Gingerbread Nutcracker led to
Victory in the old fixed order. Now it leads to map select, or to King Karrot when it is the sixth
clear.
Strong heroes: Fairy and Santa. Weak hero: the Mermaid. These are the existing lists. Only one
hero is weak here, which is fine because each hero still has two strong and two weak worlds.

### Terrain and movement

Ordinary land levels with the normal walking and jumping rules. No water, wind or cracked ice.

| Part         | In Sugarplum Peaks                                                                                                                                                                                                              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Floor        | Frosting with sprinkles on top (`candy_top`), layered biscuit and cake below (`candy_fill`)                                                                                                                                     |
| Caramel pits | The world's pits: gaps 2 to 3 tiles wide filled with bubbling hot caramel at `PIT_SURFACE` (animated, like lava). Touching it is a hazard hit, then the hero goes back to the last safe ground. Half get a wafer platform above |
| Platforms    | Wafers (`plat_candy`), one-way like every other platform                                                                                                                                                                        |

### Enemies

Speeds and cooldowns follow the difficulty as elsewhere. A new cream shooter, reindeer, marshmallow
monster, evil elf or gingerbread mini waits 800 to 2000 ms, at random and on every difficulty, before
its first attack or hop.

| Enemy                 | Levels       | hp            | Contact | Score | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Spawns                                                                                                            |
| --------------------- | ------------ | ------------- | ------- | ----- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Whipped cream shooter | 1 to 5       | 3             | 1 hit   | 120   | A piping-bag turret that stands still (gravity, solid) and turns to face the hero. When the hero is within 520 px, every 2400 ms it fires two cream blobs 250 ms apart in a low lob toward the hero. 1 hit each, the blob splats on the floor                                                                                                                                                                                                                                                  | Placed by the level generator (`deco2` slots) and from the spawn table at the edge ahead, like the Tundra snowman |
| Falling gumball       | 1 to 5       | Can't be hurt | 1 hit   | 0     | The icicle rule with a bounce (ADR 0012). A ground warning shows where it will land for 600 ms, then it drops straight down from above the screen with gravity, so it lands on its warning. From its first bounce it rolls 120 px/s toward where the hero was when it spawned, and it bounces twice (each bounce keeps 55% of its speed). It pops after the second bounce plus 1200 ms, on hitting a blocker, or falls into a caramel pit and is removed below the world. Random colour (tint) | Landing x is the hero's position about 0.45 s ahead (like the icicle), dropped from y -20                         |
| Reindeer              | 1 to 5       | 5             | 1 hit   | 200   | Gravity, solid. Walks toward the hero at 70 px/s. When the hero is level with it (within 80 px vertically) and within 360 px, it paws the ground for 450 ms (warning) and charges at 420 px/s for 1000 ms, then rests 800 ms. 2600 ms between charges. Turns back at a caramel pit edge instead of walking or charging in (walking decided by the user, 2026-12-21)                                                                                                                            | Off-screen edge on solid floor, 65% ahead (the default ground spawn)                                              |
| Marshmallow monster   | 1 to 5       | 9             | 1 hit   | 300   | Big and puffy (body about 54 by 63 px), gravity, solid. Walks toward the hero at 40 px/s. Within 260 px, every 2800 ms it squats for 400 ms (warning) and hops at the hero (180 px/s across, -480 px/s up). Squashes for a frame when hit (art only)                                                                                                                                                                                                                                           | Off-screen edge on solid floor, 65% ahead                                                                         |
| Evil elf              | 4 and 5 only | 2             | 1 hit   | 100   | Gravity, solid. Runs toward the hero at 130 px/s. Within 420 px, every 2000 ms it stops for 300 ms and lobs a peppermint at the hero. 1 hit. Also a Gingerbread Nutcracker helper                                                                                                                                                                                                                                                                                                              | Off-screen edge on solid floor, 65% ahead                                                                         |
| Gingerbread mini      | 4 and 5 only | 1             | 1 hit   | 60    | Small (body at least 27 px tall, like the fire ant), gravity, solid. Hops toward the hero every 800 ms (180 px/s across, -400 px/s up), like the imp. Also a Gingerbread Nutcracker helper                                                                                                                                                                                                                                                                                                     | Off-screen edge on solid floor, 65% ahead                                                                         |

### Obstacles

| Obstacle        | From level | Rule                                                                                                                                                                                                                                                                                                                   |
| --------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Caramel pit     | 1          | A pit 2 to 3 tiles wide with hot caramel at the bottom (see Terrain). The level's hazard, worth three hits like every hazard                                                                                                                                                                                           |
| Peppermint cane | 1          | A tall striped candy cane standing on the floor, built and behaving exactly like the Cloud Palace statue (a blocker: immovable, not pushable, no gravity, pinned to the floor, can't be hurt, the statue's contact rule). Body about 36 by 66 px, lower than every hero's lowest jump. Pink lets the hero pass through |

Peppermint canes take the `deco` slots and whipped cream shooters the `deco2` slots. A wafer
platform goes above 60% of those slots (at 125 or 230 px), as elsewhere.

### Levels

| Level | Tiles | Spawn every | Max on screen | Spawn weights                                                                         | Caramel pits | Peppermint canes | Cream shooters placed | Puzzle  |
| ----- | ----- | ----------- | ------------- | ------------------------------------------------------------------------------------- | ------------ | ---------------- | --------------------- | ------- |
| 1     | 74    | 2600 ms     | 4             | reindeer 3, gumball 2, cream shooter 1, marshmallow 1                                 | 1            | 1                | 1                     | Riddle  |
| 2     | 86    | 2200 ms     | 5             | reindeer 3, gumball 2, cream shooter 2, marshmallow 1                                 | 2            | 2                | 1                     | Teaser  |
| 3     | 98    | 1900 ms     | 6             | reindeer 3, gumball 3, cream shooter 2, marshmallow 2                                 | 2            | 2                | 2                     | Hangman |
| 4     | 110   | 1650 ms     | 7             | reindeer 3, gumball 3, cream shooter 2, marshmallow 2, evil elf 1, gingerbread mini 1 | 3            | 3                | 2                     | Riddle  |
| 5     | 122   | 1450 ms     | 8             | reindeer 3, gumball 4, cream shooter 2, marshmallow 3, evil elf 2, gingerbread mini 2 | 3            | 3                | 3                     | Teaser  |

In formulas: caramel pits and peppermint canes are `ceil((level + 1) / 2)`, placed cream shooters
`ceil(level / 2)`. The generator interleaves the feature types like the Cloud Palace. Sugarplum
Peaks gets its own seed, 6000 + level x 37.

### Boss: the Gingerbread Nutcracker

The runaway gingerbread man of the folk tale, baked as a giant nutcracker soldier, with
gingerbread minis and evil elves as helpers. The user chose the name and the nutcracker design on
2026-12-18. In code: `BOSS_NAMES.candy` is `'THE GINGERBREAD NUTCRACKER'`, his `BossKind` id is
`'nutcracker'` and his textures are `nutcracker_0` and `nutcracker_1`. The name is 26 characters,
the longest boss name so far, so the builder checks it fits the boss bar label and the banner on
a phone.

The arena is the standard one-screen arena (flat floor, three wafer shelves, a common power-up on
the top shelf, which is blue here). Health is 60 times the difficulty's boss health (45, 60, 78).

He is a ground boss like the Evil Pirate Queen (gravity, kept between x `T` and `W` - `T`).
Touching him is 1 hit. His moves repeat in this order after a 1600 ms intro: run, crack, minis,
hop, rain, run, crack, elves, hop. He keeps the folk tale's "CAN'T CATCH ME!" on his run, because
underneath the uniform he is still the gingerbread man who runs away.

| Move  | Rule                                                                                                                                                                                                                                                                                                                      |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Run   | "CAN'T CATCH ME!" shows above him for 900 ms (text drawn by the game, from the public domain folk tale). He crouches for 450 ms facing the far wall (warning), then sprints at 680 px/s to the far side, like the Evil Pirate Queen's dash. Stops at x 110 or `W` - 110, or at 2500 ms. Jump over him or stand on a shelf |
| Crack | Clacks his hinged jaw 3 times (5 below half health), 400 ms apart, and spits a hard walnut shell at the hero on each clack, lobbed the way the Lava Monster throws. 1 hit each. Ends 600 ms after the last                                                                                                                |
| Hop   | Jumps at the hero like the Evil Pirate Queen's jump, stiff-legged like a wooden soldier, and lands with a small camera shake. Ends on landing, or at 3000 ms                                                                                                                                                              |
| Rain  | Gumballs fall at 4 x positions (6 below half health), one at the hero's x, each with a ground warning of 900 ms plus 150 ms per gumball. They pop on the floor without bouncing. 1 hit each. Ends at 1900 ms                                                                                                              |
| Minis | Two gingerbread minis at x 40 and `W` - 40 on the floor, if fewer than 4 enemies are active. Ends at 900 ms                                                                                                                                                                                                               |
| Elves | Two evil elves at x 40 and `W` - 40 on the floor, if fewer than 4 enemies are active. Ends at 900 ms                                                                                                                                                                                                                      |

The two summon moves alternate the helpers (ADR 0012). Below half health he moves 1.3 times
faster, as every boss does. His boss bar is candy pink (`0xf6757a`).

The table gives the gap between clacks on Normal. It is divided by the difficulty's enemy speed, and
by 1.3 again below half health. On Hard that is 320 ms, then about 246 ms.

### Power-ups

Blue decided by the user on 2026-12-18. Pink follows every other world, confirmed by the user on
2026-12-19.

- Pink: pass through peppermint canes.
- Blue: resist sweets. No damage from falling gumballs, whipped cream blobs, the evil elves'
  peppermints, or the Gingerbread Nutcracker's walnut shells (the "crumbs" of the first draft)
  and gumball rain. It doesn't help against reindeer, marshmallow monsters, gingerbread minis,
  touching the Nutcracker or caramel pits.
- `COMMON_POWERS.candy` becomes `['blue', 'pink']`, so the starter on level 1 is pink and the boss
  arena places blue.
- `POWER_DESC.candy` is `{ pink: 'Pass through peppermint canes', blue: 'Gain sweets resistance' }`
  (the user's wording, 2026-12-19). The word "candy" stays off screen (see Names).

### Art and sound

All drawn in code in `src/art.ts`, at the same sizes as the other worlds.

| Texture keys                                    | What                                                                                                             |
| ----------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `candy_top`, `candy_fill`                       | Frosting with sprinkles on top, layered biscuit and cake below                                                   |
| `caramel`                                       | Bubbling hot caramel (pit texture, animated)                                                                     |
| `plat_candy`                                    | A wafer                                                                                                          |
| `bg_candy_sky`, `bg_candy_far`, `bg_candy_near` | Pink sky with candyfloss clouds, distant frosted peaks with plum-purple tops, near cupcake hills and wafer trees |
| `exit_candy`                                    | A gingerbread archway (`door()` helper)                                                                          |
| `candycane_0`, `candycane_1`                    | Two nearly identical frames (a glint on the stripes)                                                             |
| `creamshooter_0`, `creamshooter_1`              | The shooter idle, and squeezing                                                                                  |
| `gumball_0`, `gumball_1`                        | Rolling frames (white highlight in two places), tinted per gumball                                               |
| `reindeer_0`, `reindeer_1`                      | Walking, and pawing the ground                                                                                   |
| `marshmallow_0`, `marshmallow_1`                | Walking, and squashed (squat and hit)                                                                            |
| `evilelf_0`, `evilelf_1`                        | Running, and throwing                                                                                            |
| `gingermini_0`, `gingermini_1`                  | Standing, and mid-hop                                                                                            |
| `nutcracker_0`, `nutcracker_1`                  | The boss, drawn at `PX` x 2 like the Storm King. Frame 1 has his jaw open                                        |
| `creamblob`, `walnut`, `peppermint`             | Shots. The rain reuses `gumball_0`                                                                               |

Theme in `GameScene.ts`: top `candy_top`, fill `candy_fill`, pit `caramel`, platform `plat_candy`,
sky `#f7d6e4`, boss bar `0xf6757a`. The boss, `nutcracker`, is set in `WORLD_BOSS`
(`src/game/level.ts`).

Sound reuses the existing effects, plus one new `boing` (Web Audio, made in code) for gumball
bounces and the marshmallow monster's hop.

The art must be original:

- The world must not look like the Candy Land board game: no rainbow path of coloured squares, no
  gumdrop mountains, and none of its place or character names (Lollipop Woods, Peppermint Forest,
  Gumdrop Mountains, Molasses Swamp, King Kandy, Lord Licorice, Gloppy and the rest). Nothing from
  Candy Crush either.
- The Gingerbread Nutcracker is a tall gingerbread man shaped like a toy nutcracker soldier: a
  tall gingerbread shako with an icing plume, a jacket piped in red and white icing, peppermint
  swirl buttons, a liquorice belt, stiff wooden-soldier legs and a square hinged jaw that drops
  open (frame 1). The Nutcracker story (Hoffmann, 1816) and the ballet (1892) are public domain,
  but modern versions are not: nothing from Disney's The Nutcracker and the Four Realms, Barbie
  in the Nutcracker, The Nutcracker Prince (1990) or other film and stage productions, and no
  copy of a branded nutcracker figure (Steinbach and similar makers) or of a commercial
  gingerbread nutcracker decoration (Kurt Adler and similar). No gumdrop buttons and no
  plain icing smile, which are Gingy's look in Shrek.
- The marshmallow monster is one big, square, toasted marshmallow (pastel pink with a browned top)
  on stubby legs, with a frown. It must not resemble the Michelin Man (Bibendum: stacked white
  rings) or the Stay Puft Marshmallow Man (sailor cap, collar and ribbon, rounded stacked body),
  and not Marshmallow, the snow giant in Disney's Frozen.
- Reindeer are brown with plain dark noses, never a red or glowing nose (Rudolph), and have no
  names.
- Evil elves wear dark green and purple with pointy hats. No red suit with a white collar (Elf on
  the Shelf), and nothing like Elfvis, the hero.
- Gingerbread minis are small plain gingerbread figures. Players see them called "gingerbread
  minis" (README), not "minions", to stay clear of Illumination's Minions.
- The whipped cream shooter is a piping bag on a stand, not an aerosol can (no brand look).

New hangman words for the shared list, each with a short hint written for children: COOKIE,
CUPCAKE, TOFFEE, CARAMEL, SPRINKLE, LOLLIPOP, PUDDING, PRETZEL, REINDEER. Their hints: "A sweet
biscuit to dunk in milk", "A small cake in a paper cup", "A chewy golden sweet", "Sticky golden
sauce made from sugar", "One tiny coloured bit on top of a cake", "A sweet on a stick", "A soft
dessert you eat with a spoon", "A twisty snack with salt on it", "It pulls a sleigh".

### Log points (ADR 0010)

New log category `candy`. Game coordinates only, never finger positions.

| Point                                                        | Level                  | Records                                                    | Why                                                                 |
| ------------------------------------------------------------ | ---------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------- |
| Gumball removed                                              | Verbose                | Reason (popped, pit, blocker), bounces                     | Bouncing and rolling are new enemy physics                          |
| Gumball still alive after 5 s                                | Warn, once per gumball | x, y, velocity (5 s counted in physics steps)              | A gumball stuck rolling against a wall or wedged on a platform edge |
| Reindeer charge stopped at a pit edge                        | Verbose                | Turned back or fell                                        | Charging enemies near caramel pits                                  |
| Hero inside a blocker when the last of pink and rainbow ends | Warn, once per life    | Blocker kind, hero x and blocker x                         | Shared with Mossvine Wilds                                          |
| Gingerbread Nutcracker run end                               | Info                   | End x, reason (wall or time), hero pinned at a wall or not | A hero squeezed between him and a wall is the likeliest unfair hit  |

The run end logs under the `boss` category as `nutcracker run end`, next to the other boss move
entries, not under `candy`. A run cut short by the defeat logs the reason `defeat`.

The existing boss rows cover every move change (`minis` and `elves` show which helper came) and
summons skipped at the enemy cap.

### Controls on keyboard and touch

Nothing new. Gumballs and branches are dodged by moving sideways, and the Nutcracker's run by
jumping or standing on a shelf, on the keyboard and with the joystick and a tap. Gumball ground
warnings near the screen corners can sit under the touch pads, so the warning must also show
above the pads (a marker high enough to be seen). The real-device check covers it.

### Names

The descriptive names were checked from general knowledge only. The world and boss names also
had a web search (2026-12-18 and 2026-12-21) and an IP Australia trademark search (2026-12-21),
as their entries say:

- Sugarplum Peaks (the world, chosen by the user 2026-12-18 in place of "Candyland"). "Sugar plum"
  is an old word for a sweet and the Sugar Plum Fairy comes from the public domain Nutcracker
  ballet. The web search found no game or product with that name. The nearest is a real
  mountain, Sugarplum Spire in Canada. The web search on 2026-12-21 found no game called
  Sugarplum Peaks. The nearest are Sugarplum Chronicles (a 2017 board game) and Sugarplum Summit
  (a free itch.io game). It found no mark for SUGAR PLUM PEAKS. SUGAR PLUM marks exist, one of
  them in US class 41. A quick search of IP Australia's trademark register the same day returned
  no results for SUGARPLUM PEAKS or SUGAR PLUM PEAKS. SUGARPLUM alone has two live marks, neither
  for games or toys: 1351528 SUGARPLUM FANTASIES (S. C. Johnson, class 4) and 1806938 SUGARPLUM
  (Single Origin, class 30). The user decided on 2026-12-21 to keep the name.
- "Candy" is never part of a name players see. King (Candy Crush) has registered CANDY for video
  games and has sent notices to other games. The internal `MapId` `'candy'` and the log category
  `candy` are fine because players never see them.
- The Gingerbread Nutcracker (chosen by the user 2026-12-18). The gingerbread man and "you can't
  catch me" come from a public domain folk tale (printed in 1875), and the Nutcracker from
  Hoffmann's 1816 story and the 1892 ballet. The web search found that "gingerbread nutcracker"
  is a common description for Christmas decorations (for example Kurt Adler's gingerbread
  nutcracker figures), not a brand, and no game uses it. The boss design must not copy those
  decorations. The web search on 2026-12-21 found no game or boss called Gingerbread Nutcracker.
  Related US marks: NUTCRACKER, registered for online computer games, a pending NUTCRACKER!
  MAGICAL and an expired GINGERBREAD GAME. The boss name is never shortened to "Nutcracker"
  anywhere players see it. A quick search of IP Australia's trademark register the same day
  returned no results for GINGERBREAD NUTCRACKER or THE GINGERBREAD NUTCRACKER. NUTCRACKER alone
  has four live marks, none for games or toys: 1960915 (ALDI Foods, class 30), 2199953 and
  2200002 (Medici Therapeutics, pharmaceutical, classes 1, 5, 9, 35, 42 and 44) and 2254634
  HOODY'S (Nutcracker Brands, class 29). The user decided on 2026-12-21 to keep the name.
- Whipped cream shooter, gumball, reindeer, marshmallow monster, evil elf, gingerbread mini,
  candy cane and caramel pit are plain descriptive words. "Gumball" is also the name of a Cartoon
  Network show character, and "Marshmallow" names Frozen's snow giant, but here they name a sweet
  and a kind of enemy.

## King Karrot (final boss)

Status: merged in PR #42 (ADR 0014, PR B). The real-device check (B7) is open. Hero select before the
fight is merged in PR #44 (ADR 0014, amendment 11). Named King Karrot by the user on
2026-12-21 (see Names).
Decided by the user on 2026-12-21: King Karrot appears after the sixth world boss is
beaten, instead of Victory. His map is a boss arena only. It is always hard, with no easy, normal
or hard choice. He has no weaknesses and passive damage reduction. His arena has heal power-ups,
partial and full, that appear on no other map, a shorter rainbow and, since 2026-12-28, a silver orb for
double attack damage. His minions are the bosses of the cleared worlds, one at a time in phases, each a smaller and weaker version with a few of its
moves. Victory comes after he is beaten. He is never on map select. The only hint before he appears is
that a last fight is coming, never who. The hero select before the fight says so, and so does the
Title's CONTINUE row if the player leaves that screen (user, 2026-12-23).

The user beat him from start to finish with the Fairy on a dev build on 2026-12-22 and accepted how
the fight feels. It has not been played on a real phone or tablet yet (B7). The power-up rules
changed after the user's play sessions (ADR 0014, Amendments). Further tuning needs the user's yes.

The name is always written in full, "KING KARROT" on screen and King Karrot in docs, never
shortened to "KING" or "KARROT" anywhere players see it.

In code: `MapId` `'king'` (not in `MAP_ORDER`), `FINAL_MAP`, `BossKind` `'karrot'`, textures
`karrot_0` and `karrot_1`, log category `king`. These ids are internal and never shown. Players see
`BOSS_NAMES.king` (`'KING KARROT'`) on the banners and the boss bar, and `MAP_NAMES.king` (`'LAST
FIGHT'`) as the stage name in the arena's HUD and on the Title's CONTINUE row, for example "CONTINUE
(LAST FIGHT, FAIRY)". It was `'FINAL BOSS'` until 2026-12-23. The user changed it because the row can
now show before the player has met him.

### Hero select before the fight

Decided by the user on 2026-12-23, because his arena has no gold power-up. Hero select opens before
every attempt: after the sixth world boss, after TRY AGAIN in his arena and on CONTINUE from a save
at King Karrot.

| Rule          | On this screen                                                                                                                             |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Selected hero | The current one, marked (NOW), so one press or tap keeps it                                                                                |
| Text          | "ONE LAST FIGHT. CHOOSE YOUR HERO". Never King Karrot's name, picture or arena art. The backdrop is the Desert, as on a new game           |
| Hero details  | "No hero is strong or weak in this fight." in place of the strong and weak worlds, which don't count in the arena                          |
| Save          | Already at King Karrot with the current hero when the screen opens, so closing the tab loses nothing. The new hero is saved at arena start |
| Back          | To the Title. The save stays at King Karrot with the current hero, and CONTINUE opens this screen again                                    |
| Carried over  | The score after the sixth boss, otherwise 0. Always 3 lives and a full bar. Changing hero changes none of this                             |
| Stray input   | A key held since before the screen opened does nothing, and no hero can be confirmed for the first 500 ms                                  |

On this screen only, three heroes have their own description (user, 2026-12-23), because their usual
ones are about worlds or water. Ant: "Strong bite, but has to get close." Penguin: "Slow on foot, but
charges in fast." Mermaid: "Slow on foot, but her wave crosses the screen." The other three keep
theirs. The "Speed on ice" and "Speed in water" notes are left out.

A confirm in the first 500 ms does nothing and the next one works. The time is about the same on a slow
device, also just after the page loads (ADR 0014, amendment 12).

All the exact strings are in ADR 0014 (Hero select before the final fight).

### Reveal

After the sixth world boss's "DEFEATED!" banner (3400 ms) and the hero select above, King Karrot's
arena starts. Its banner reads "SOMETHING STIRS BELOW..." for 1400 ms, then "KING KARROT" for 1400 ms. He rises
out of the soil during a 2000 ms intro. Until it ends he can't be hurt or stunned and touching him
does nothing. The intro plays in full after any wait on a menu (Paused time).

### Arena

The standard one-screen arena: a flat floor, three shelves, no pits, so there are no hazards. Dry
land, normal walking and jumping. The hero starts with 3 lives and a full bar.

| Rule             | In King Karrot's arena                                                                                             |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| Difficulty       | Always `DIFFICULTIES.hard`, whatever the player chose. The HUD shows HARD. The chosen one stays saved              |
| Strong and weak  | None. Every hero takes `HIT` (2 hp) per enemy hit, as on a normal world. No hero lists `'king'`                    |
| Power-ups        | The two heals, and rainbow and silver for 10 s each. No pink, blue or gold is placed or dropped, so no hero switch |
| Health           | 150 x hard's 1.3 = 195 hp (a world boss on hard has 78)                                                            |
| Damage reduction | Every hit on King Karrot does 75% of its damage (25% passive reduction). Mini bosses take full damage              |
| Contact          | Touching King Karrot or a mini boss is 1 hit                                                                       |
| Rage             | Below 50% health he moves 1.3 times faster, as every boss does. Mini bosses never rage                             |

"No weaknesses" also means no power-up resists any of his attacks.

### Moves

A ground boss like the Evil Pirate Queen (gravity, kept between x `T` and `W` - `T`). His moves
repeat in this order after the intro: volley, roots, charge, stomp, volley, roots, stomp. Moves
whose end depends on movement (charge, stomp) count physics steps (ADR 0012, Sugarplum Peaks plan
rules).

The table gives base values. The arena is always hard, so in play every speed is multiplied by
1.25, and by 1.3 again in rage. The volley's gaps are divided by the same numbers. Warnings and
action lengths don't scale.

| In play        | Base     | Hard     | Hard and rage |
| -------------- | -------- | -------- | ------------- |
| Charge speed   | 600 px/s | 750 px/s | 975 px/s      |
| Soil shockwave | 320 px/s | 400 px/s | 520 px/s      |
| Volley gap     | 400 ms   | 320 ms   | about 246 ms  |

| Move   | Rule                                                                                                                                                                                                                                                                                  |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Volley | Lobs 3 baby carrots at the hero (5 in rage), 400 ms apart, the way the Lava Monster throws. Each breaks on the floor. 1 hit each. Ends 600 ms after the last                                                                                                                          |
| Roots  | His leaf crown shakes for 600 ms (warning), then roots burst from the floor at 3 x positions (5 in rage), one at the hero's x. Each has a ground warning of 800 ms plus 150 ms per root, then stands for 600 ms (texture 72 px tall, hitbox 24 by 70 px). 1 hit each. Ends at 2200 ms |
| Charge | Lowers his leafy top facing the far wall for 450 ms (warning), then charges at 600 px/s like the Evil Pirate Queen's dash. Stops at x 110 or `W` - 110, or at 2500 ms. Jump over him or stand on a shelf                                                                              |
| Stomp  | Jumps at the hero like the Evil Pirate Queen's jump. On landing a small camera shake and two soil shockwaves, about 36 px tall, run along the floor each way at 320 px/s. 1 hit each. Ends on landing plus 600 ms, or at 3000 ms                                                      |

### Minion phases

Six phases, one per cleared world, in the order the player first cleared them (the saved
`cleared` list). King Karrot summons the next mini boss when his health first falls to 85%, 70%, 55%,
40%, 25% and 10% (166, 137, 108, 78, 49 and 20 hp, rounded up). A hit that would take him past the
next threshold stops at it, so one strong hit can't skip a phase.

At a threshold he stops his move (its end is logged), a 900 ms summon follows, and the mini boss
appears at the wall farther from the hero with a puff (`poof`). Floating minis (the Storm King and
the Driftlight Empress) appear at `GROUND_Y` - 190 as their full versions do. While the mini boss
is alive King Karrot is **shielded**: a glowing ring of carrot leaves around him, hits on him do no
damage and he only lobs one carrot every 3000 ms. When the mini boss is beaten the shield drops
and his queue goes on from where it stopped.

King Karrot's body stops a mini boss's shots, as it stops the hero's, shielded or not. The shot
breaks on him, does him no damage and doesn't change his shield. His own shots leave him freely.

Each mini boss is its world boss's art at half size (drawn at `PX`, not `PX` x 2), with half the
body size. It has 20 x 1.3 = 26 hp, uses its world boss's speeds and timings, never rages, never
summons, and keeps two moves, in this order:

| Mini boss              | Moves kept   | Changes from the full move                         |
| ---------------------- | ------------ | -------------------------------------------------- |
| Lava Monster           | throw, walk  | Throws half as many lava balls, rounded up         |
| Evil Pirate Queen      | dash, shoot  | Shoots half as many bullets, rounded up            |
| Storm King             | drift, bolts | Half as many bolts, rounded up. No wind or hail    |
| Driftlight Empress     | drift, pulse | The pulse sends 6 orbs. No pull, which needs water |
| Baboon King            | toss, pound  | Tosses 2 rocks. Pound keeps its two shockwaves     |
| Gingerbread Nutcracker | run, crack   | Cracks 2 shells. The run keeps "CAN'T CATCH ME!"   |

The moves left out change the whole screen (wind, pull, bark, rain, drum, hail, erupt) or summon,
which would stack too much on top of King Karrot. Its boss bar shows the world boss's full name
with its own bar colour, under King Karrot's bar.

Mini bosses say no random lines, and King Karrot says none while he calls one or is shielded (see
Boss speech). The mini Gingerbread Nutcracker keeps his shout.

### Power-ups

Only the two heals and rainbow (user, 2026-12-21) and the silver orb (user, 2026-12-28) appear in the
arena. Only this arena places the heals and the silver orb. A unit test checks that no world level,
puzzle reward or enemy drop ever gives one.

| Power-up   | Texture       | Effect                                       | Brought by an event                                           | Timer odds |
| ---------- | ------------- | -------------------------------------------- | ------------------------------------------------------------- | ---------- |
| Small heal | `pw_heal`     | Restores 6 hp (3 segments), capped at 14     | Each beaten mini boss (six in all). One also starts the fight | 65%        |
| Full heal  | `pw_fullheal` | Refills the bar to `HP_MAX` (14)             | King Karrot first falls below 50% (once)                      | 15%        |
| Rainbow    | `pw_rainbow`  | Invincible for **10 s** (30 s in the worlds) | The mini bosses of phases 2, 4 and 6 appear                   | 20%        |
| Silver     | `pw_silver`   | Normal attacks do double damage for **10 s** | The mini bosses of phases 1, 3 and 5 appear                   | Never      |

**One at a time.** Only one power-up waits in the arena at any moment. It disappears 10 s after it
appears and blinks for its last 3 s. At a full bar the hero passes through a heal and it stays
where it is, but its 10 s run on, so a heal can't be saved for later.

**Where.** Every item appears at a random spot. A surface is picked first, each with the same
chance: the floor (x 220 to 740) or one of the two low side shelves (x 114 to 222 and 738 to 846).
Then a random x on it. The item's centre is 19 px above its surface, at y 377 on the floor and 242 on
a shelf. It never appears within 60 px across and 55 px up or down of the hero. The top shelf is
never used, because Santa and the Penguin can barely reach it. The side shelves need a held jump. A
quick tap isn't enough.

**The timer.** The first timed item comes 8 s after the arena starts, or when the starting heal is
gone if that is later. If an event item has the slot then, the first timed item comes as soon as the
slot and the queue are empty. After that, the next one comes 4 to 8 s (random) after the last item goes,
whether it was picked up or ran out. While a rainbow is running on the hero the timer picks only
between the two heals, by the same weights (65 to 15). A phase rainbow still comes. A running silver orb
changes nothing here.

**Event items.** The mini boss heals, the full heal below 50%, the phase rainbows and the silver orbs are
event items:

- An event item replaces a waiting starting or timed item and gets its own 10 s.
- A full heal is never replaced, whether an event or the timer brought it.
- An event item never replaces another event item.
- An event item that can't take the slot queues. The queue empties in order, one item each time the
  slot is free, and goes before the timer. A queued item's 10 s start when it appears.

So a mini boss beaten while its phase's rainbow or silver orb still waits brings its heal after that orb goes.
With nothing else ahead, that is at most 10 s later. An item that was already waiting or queued, such as a full
heal from the timer, can add up to 10 s of its own.

A waiting item, the timer and the queue carry on when the hero loses a life. They run on game time,
so a pause doesn't count (Paused time).

A small heal is a green orb with a white leaf. A full heal is a golden orb with a white heart and a
sparkle. Neither uses a red cross on white, which is a protected emblem.

Rainbow's length is a lookup by map in `src/constants.ts` (`powerMs`), 10 s for `'king'` and 30 s
for the worlds. It protects against everything that hurts, King Karrot and the mini bosses
included, as rainbow does everywhere. The silver orb uses the same 10 s.

**Silver orb.** While it runs, every normal attack (ATTACK) does double damage, to King Karrot, his mini
bosses and anything else it hits. His damage reduction and phase thresholds still apply. Specials (the
Mermaid's tidal wave, Elfvis's hip shake) and contact damage (the Penguin's slide, Santa's dash, touching a boss
with rainbow) don't change. The damage is settled when the attack is thrown, so a shot in the air when the
orb ends still does double, and one thrown before the pickup doesn't. It can run together with a rainbow.
A second silver orb starts the 10 s again and never adds up. It keeps running when the hero loses a life, as
a rainbow does, and TRY AGAIN clears it.

The orb is silver with two dark chevrons pointing up, so its shape tells it apart as well as its colour. While it
runs, the hero has a silver ring, which blinks for the last 2 s, the attacks are drawn in solid silver and the
HUD counts down `SILVER`.

### Losing, Game Over, CONTINUE and Victory

- Losing a life: back to the arena start with a full bar, as in every boss arena. King Karrot
  keeps his health, phase and shield. A mini boss on the field stays with its health (the respawn
  clear must not remove it). Shots are cleared, and shots, bolts and roots that were lined up don't
  fire. The waiting item, the timer and the queue carry on.
- Game Over: TRY AGAIN opens hero select, then restarts the arena from the start (King Karrot at full health, phase one, 3
  lives, score 0). The item, timer and queue are cleared and the fight starts with its small heal
  again. BACK TO TITLE keeps his save. There is no MAP SELECT here.
- CONTINUE with a King Karrot save opens hero select, then starts the arena from the start. Pause,
  then quit to title, keeps the save.
- Beating him: "KING KARROT\nDEFEATED!" as for every boss, then Victory. The item, timer and queue
  are cleared as he falls. The save is erased (user, 2026-12-21). It counts as a win even if the
  hero is dying (Damage).

### Art and sound

All drawn in code in `src/art.ts`, in `WORLD_ART.king`, under the 300,000 px per-world budget
(ADR 0013). The minis and their shots get King Karrot's own keys, so no texture has two owners (ADR
0014 decision 5).

| Texture keys                                   | What                                                                                     |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `king_top`, `king_fill`                        | Tilled garden soil with small sprouts on top, dark soil and roots below                  |
| `plat_king`                                    | A wooden crate shelf                                                                     |
| `bg_king_sky`, `bg_king_far`, `bg_king_near`   | Dusk purple sky, a far walled vegetable garden, near giant leaves and a throne of crates |
| `karrot_0`, `karrot_1`                         | King Karrot, at `PX` x 2. Frame 1 is the crown shake and charge pose                     |
| `mini_<kind>_0`, `mini_<kind>_1`               | Six mini bosses from the world bosses' pixel maps at `PX`                                |
| `babycarrot`, `root`, `soilwave`, `leafshield` | His shots, the root, the stomp shockwave and the shield ring                             |
| `mini_lavaball` and the other `mini_` shots    | The minis' shots, from the world shots' pixel maps                                       |
| `pw_heal`, `pw_fullheal`                       | The two heals                                                                            |
| `pw_silver`                                    | The silver orb, with two dark chevrons                                                   |

Theme: sky `#3b2a4f`, boss bar carrot orange `0xf77622`. Sound reuses the existing effects, plus a
new `heal` chime (Web Audio, made in code).

King Karrot's art must be original: a tall, stern carrot with small dark eyes, a crown woven from
his own carrot leaves, a short cape of lettuce leaves and stubby root feet. Nothing from Plants
vs. Zombies (its carrot plants), VeggieTales, DC's Captain Carrot, the Carrot King of Carrot
Kingdom (Atari 2600, see Names) or other known vegetable characters.

### Log points (ADR 0010)

New log category `king`. Game state only.

The names below are the messages in code (`kingLog` in `src/game/king.ts`).

| Message                   | Level   | Records                                                                                                | Why                                         |
| ------------------------- | ------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------- |
| `arena difficulty`        | Info    | `chosen`, `used` (always `hard`)                                                                       | Shows the arena ignored the chosen tier     |
| `phase start`             | Info    | `phase` 1 to 6, `mini` (boss kind), `hp` (King Karrot's)                                               | Phase order and thresholds                  |
| `threshold clamp`         | Verbose | `asked`, `taken`, `threshold`                                                                          | A hit that would skip a phase               |
| `shield on`, `shield off` | Info    | `phase`, `miniAlive`                                                                                   | A shield stuck on would make him unbeatable |
| `item placed`             | Info    | `kind`, `source` (`start`, `mini`, `half`, `phase` or `timed`), `phase` (0 before the first), `x`, `y` | What appeared, why and where                |
| `item queued`             | Info    | `kind`, `source`                                                                                       | An event item waits its turn                |
| `item gone`               | Info    | `kind`, `reason` (`expired` or `replaced`)                                                             | The 10 s life and the replacing rule        |
| `heal picked up`          | Info    | `kind`, `before`, `after` (hp)                                                                         | The amounts                                 |
| `heal passed`             | Info    | `kind`, `hp`, `result` `full`. Once per pass, not per frame                                            | The full-bar rule                           |
| `rainbow placed`          | Info    | `phase`, `ms`, `x`, `y`. Follows its `item placed`                                                     | The arena's own length                      |
| `rainbow ended`           | Info    | `phase`, `ms`                                                                                          | The 10 s rule applies only here             |
| `silver ended`            | Info    | `phase`, `ms`                                                                                          | The same 10 s for the silver orb            |
| `mini defeated`           | Info    | `kind`, `heal` (`placed` or `queued`)                                                                  | Each phase ends                             |

A pickup also logs `power-up` under `level`, as in every world. The existing boss rows cover every
move change (with `mini` true for a mini boss) and the defeat. `move stopped` under `boss` marks a
move cut short by a phase.

### Controls on keyboard and touch

Nothing new in the fight: move, jump, attack (with aim up) and special, on the keyboard and on
touch. Heals, the rainbow and the silver orb are picked up by walking or jumping into them. The two side shelves
need a held jump: hold Jump on the keyboard, or hold the tap on touch. A quick tap isn't enough. No
item appears on the top shelf. Map select controls are in docs/spec/controls.md.

### Names

- King Karrot (the boss). The user chose it on 2026-12-21 after the searches below. A web search
  found no game, character or mark named "King Karrot". IP Australia quick search on 2026-12-21:
  "King Karrot" 0 results. "Karrot" 7 results: the registered word marks are KARROT TOPS (class 16) and PURPLE KARROT (classes 35 and 41), and the rest are owner-name matches (Karrot
  Entertainment Limited, maker of Sarah & Duck and MaeBee) or lapsed marks. None is for games or
  toys. The name is never shortened to "Karrot" on screen.
- The Carrot King, the user's first name, was dropped on 2026-12-21. It is an existing game
  character, the villain of Carrot Kingdom (Atari 2600, Mao Mao Media, 2021, per MobyGames and TV
  Tropes). The US marks CARROT KING (serials 73203416 and 73609237, class 31, fresh carrots) are
  both cancelled. IP Australia quick search the same day: "Carrot King" 2 results, both
  owner-name matches (Carrot Kings Myalup Pty Ltd, THE CROOKED CARROT, classes 29, 30, 41 and
  43), 0 trade mark word matches.
- Carrot, root, mini boss and heal are plain words. The mini bosses keep their world bosses'
  names, which were searched with their worlds.
