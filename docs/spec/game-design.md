# Game design

Source of truth for how Biomebound plays. The code follows this file (`src/constants.ts`,
`src/game/level.ts`, `src/puzzles.ts`). `/spec-sync` reports differences. Changes to rules need
the user's approval.

## Overview

A single-player side-scroller in the style of classic run-and-gun arcade games, with chunky pixel
art drawn in code. The player picks one hero for the whole game, fights through each world's five
levels, solves a puzzle to open each level's gate, and beats a boss at the end of every world.

## Health, lives and checkpoints

| Rule              | Value                                                                       |
| ----------------- | --------------------------------------------------------------------------- |
| Life bar          | 7 segments (`HP_MAX` 14, one segment is `HIT` 2). Refilled every level      |
| Lives             | 3                                                                           |
| Checkpoint        | One, at about 45% of every normal level                                     |
| Losing a life     | Back to the checkpoint (or level start) with a full bar                     |
| Losing every life | Game over. Try again restarts level 1 of the **current** world              |
| Wrong puzzle      | Costs one segment (`HIT` 2 hp) per mistake, never the last hp, never a life |

The life bar was 10 segments (`HP_MAX` 20) until 2026-12-17, when the user changed it to 7 for every
world and level. Hazards still cost three hits (user, 2026-12-17).

### Damage

Each enemy hit or enemy shot costs hit points by how the hero fares on the current world:
1 hp on a strong world, 2 hp (`HIT`) on a normal one and 3 hp on a weak one. A hazard (lava, a pit,
a trench, broken ice, falling off the world) costs three hits' worth: 3, 6 or 9 hp, then puts
the hero back on the last safe ground. Difficulty never changes damage (see Difficulty), so these
numbers are the same on easy, normal and hard.

| Hero on this world | Per enemy hit      | Enemy hits to lose a life | Per hazard | Hazards to lose a life |
| ------------------ | ------------------ | ------------------------- | ---------- | ---------------------- |
| Strong             | 1 hp (½ segment)   | 14 (was 20)               | 3 hp       | 5 (was 7)              |
| Normal             | 2 hp (1 segment)   | 7 (was 10)                | 6 hp       | 3 (was 4)              |
| Weak               | 3 hp (1½ segments) | 5 (was 7)                 | 9 hp       | 2 (was 3)              |

A weak hero has one segment (2 hp) left after four hits, and the fifth ends the life. Half
segments already show on the bar (a half-filled segment), so no number needs rounding.

### Life bar drawing

The HUD draws `HP_MAX / HIT` segments (7), never a fixed count. Each segment is 28 by 13 pixels
on a 32-pixel pitch from x 66, so the bar keeps about its old width inside the 300-pixel HUD
panel. A segment with 1 hp left is drawn half full. The bar, half segment included, turns amber at 2
segments (4 hp) or fewer, which keeps the old warning point of about 30% of the bar (it was 6 hp of
20).

## Worlds

Each world has five normal levels, then a boss arena (level 6). Levels get longer, enemies come
faster and more are allowed on screen as the level number goes up.

| Order | World        | Status   | Enemies                                                | Obstacles                                | Boss                   |
| ----- | ------------ | -------- | ------------------------------------------------------ | ---------------------------------------- | ---------------------- |
| 1     | Desert       | Released | Scorpion, vulture, whirlwind, sandworm, imp            | Lava pits, lakes, cacti                  | The Lava Monster       |
| 2     | Tundra       | Released | Bear, snowman, icicle, yeti, deckhand                  | Pits, cracked ice, seals                 | The Evil Pirate Queen  |
| 3     | Cloud Palace | Released | Harpy, thundercloud, wind sprite, gargoyle, storm imp  | Sky gaps, wind, statues                  | The Storm King         |
| 4     | Coral Reef   | Released | Crab, shark, box jellyfish, electric eel (levels 4, 5) | Trenches, undertow, seaweed, sea urchins | The Driftlight Empress |
| 5     | Forest Grove | Planned  | To design                                              | To design                                | To design              |
| 6     | Candyland    | Planned  | To design                                              | To design                                | To design              |

Level guarantees, tested in `src/game/level.test.ts` for every released world and level:

- The floor is covered exactly once (ground, pits, lakes and cracked ice, no gaps or overlaps).
- Checkpoint, puzzle totem, gate and exit come in that order, each on solid ground.
- No pit is wider than 3 tiles, so every hero can jump it.
- There is a high platform for the placed power-ups.
- Cloud Palace wind and Coral Reef undertow always push toward a two-tile gap. Respawn points are
  never saved inside wind or undertow.
- Coral Reef rules are listed under Coral Reef below.

## Heroes

One hero for the whole game. The gold power-up is the only way to switch (see Power-ups). Each
hero is strong in exactly two worlds and weak in exactly two.

| Hero    | Speed | Jump | Attack | Attack move                   | Special move                   | Special cooldown | Strong in               | Weak in                    |
| ------- | ----- | ---- | ------ | ----------------------------- | ------------------------------ | ---------------- | ----------------------- | -------------------------- |
| Ant     | 3     | 2    | 4      | Mandible bite (close range)   | Burrow: dodge underground      | 4 s              | Desert, Forest Grove    | Tundra, Coral Reef         |
| Penguin | 2     | 2    | 3      | Fish throw                    | Belly-slide charge             | 2.5 s            | Tundra, Coral Reef      | Desert, Forest Grove       |
| Fairy   | 4     | 5    | 2      | Wand sparkle (long range)     | Hover in the air               | 3 s              | Cloud Palace, Candyland | Coral Reef, Tundra         |
| Elfvis  | 3     | 3    | 3      | Guitar soundwave (short cone) | Hip shake: stun nearby enemies | 5 s              | Forest Grove, Tundra    | Cloud Palace, Desert       |
| Santa   | 2     | 2    | 5      | Gift bomb (lobbed)            | Sleigh dash                    | 3.5 s            | Tundra, Candyland       | Cloud Palace, Forest Grove |
| Mermaid | 2     | 3    | 3      | Bubble shot                   | Tidal wave across the screen   | 8 s              | Tundra, Coral Reef      | Desert, Candyland          |

Penguin has speed 5 on ice and speed 4 in water (`waterSpeed` 4, 330 px/s, from the Coral Reef
release, user 2026-12-17). It applies in the Coral Reef and in the Desert lakes, and the select
screen shows "Speed in water: 4" as it does for the Mermaid. The README hero notes say the same.
Mermaid has speed 5 in water (`waterSpeed` 5). Elfvis is an original rock-and-roll elf,
not based on any real person.

## Power-ups

| Power-up | Lasts | Effect                                                                                                       |
| -------- | ----- | ------------------------------------------------------------------------------------------------------------ |
| Pink     | 10 s  | Pass through blockers (seals in the Tundra, statues in the Cloud Palace, seaweed in the Coral Reef)          |
| Blue     | 10 s  | Resist the elements (lava in the Desert, lightning in the Cloud Palace, stings and shocks in the Coral Reef) |
| Gold     | Once  | Offers a hero switch. A Yes/No prompt comes first, and NO keeps the hero                                     |
| Rainbow  | 30 s  | Invincible                                                                                                   |

Placement: a starter common power-up on level 1, gold on levels 2 and 4, rainbow on levels 3 and
5, a common power-up just after each checkpoint, and rare drops from enemies. Common power-ups by
world: Desert blue, Tundra pink, Cloud Palace pink and blue, Coral Reef blue and pink (blue first,
so the boss arena places blue). The Coral Reef effects are under Coral Reef, Power-ups.

## Puzzles

A puzzle totem guards each normal level's gate. Types cycle by level: riddle, brain teaser,
hangman, riddle, brain teaser. Riddles and teasers have four options with one correct answer.
Hangman allows six wrong guesses before a new word. Puzzles are written for children.

## Difficulty

Difficulty changes only enemy spawn rate, enemies on screen, enemy speed and boss health.

| Difficulty | Spawn rate | Enemies on screen | Enemy speed | Boss health |
| ---------- | ---------- | ----------------- | ----------- | ----------- |
| Easy       | x0.6       | x0.7              | x0.75       | x0.75       |
| Normal     | x1         | x1                | x1          | x1          |
| Hard       | x1.45      | x1.4              | x1.25       | x1.3        |

## Saving

Progress (world, level, hero, difficulty) is saved when each level starts. Continue on the title
screen resumes from the start of the saved level. See docs/spec/privacy.md for exactly what is stored.

## Coral Reef (world 4)

Status: released when `feat/coral-reef` merges, because every merge to `main` deploys
(docs/spec/deployment.md). The real-device swim playtest stays open after the merge in
docs/STATUS.md. The trademark search for "Driftlight" was done before the merge (see Names).
Designed 2026-12-17 from the user's list of enemies, hazards and boss. The user answered the open
proposals the same day (blue, the Penguin's swim speed, hazard damage and the boss name). The
underwater approach is ADR 0009. The reef builds on the 7-segment life bar (Health, lives and
checkpoints), which merged first.

The Coral Reef comes after the Cloud Palace in `MAP_ORDER`. Beating the Storm King now leads to
Coral Reef level 1, and beating the Driftlight Empress leads to Victory until Forest Grove is
built.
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
crack `crack_top` (unused, the reef has no cracked ice), sky `#0b3d6b`, boss `empress`.
Undertow streaks are drawn with graphics, like wind. The eel minions are the level eel. A
full-screen water wash (a rectangle at alpha 0.2, depth 7) sits over the backgrounds and the
level, under the HUD (depth 100) and banners (depth 110).

The Empress's art is original: a tall glowing bell with a small crown of light, long trailing
tentacles and soft drifting light motes around her (the "driftlight"). It must not borrow from
the Thorium mod's Queen Jellyfish, Ni no Kuni II's Jelly Queen or SpongeBob's King Jellyfish
(see Names).

Sound reuses the existing effects, plus one new `zap` (Web Audio, made in code) for the eel's lurk
and the Empress's pulse.

Every texture is drawn at boot. Each world adds about 12.4 MB of memory, mostly its three
960 by 540 backgrounds: about 6.2 MB of GPU texture plus 6.2 MB for the source canvas, which
`textures.addCanvas` keeps alive. With the reef the game holds about 50 MB (perf review,
2026-12-18). That is fine on the iPad and current phones, so the reef ships without a change.
Before Forest Grove, which would take it to about 62 MB and Candyland to about 75 MB, draw only
the current world's backgrounds and remove the others on a world change (docs/STATUS.md).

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
