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
broken ice, falling off the world) costs three hits' worth: 3, 6 or 9 hp, then puts the
hero back on the last safe ground. Difficulty never changes damage (see Difficulty), so these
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

| Order | World        | Status   | Enemies                                               | Obstacles                | Boss                  |
| ----- | ------------ | -------- | ----------------------------------------------------- | ------------------------ | --------------------- |
| 1     | Desert       | Released | Scorpion, vulture, whirlwind, sandworm, imp           | Lava pits, lakes, cacti  | The Lava Monster      |
| 2     | Tundra       | Released | Bear, snowman, icicle, yeti, deckhand                 | Pits, cracked ice, seals | The Evil Pirate Queen |
| 3     | Cloud Palace | Released | Harpy, thundercloud, wind sprite, gargoyle, storm imp | Sky gaps, wind, statues  | The Storm King        |
| 4     | Coral Reef   | Planned  | To design (underwater, every hero swims)              | To design                | To design             |
| 5     | Forest Grove | Planned  | To design                                             | To design                | To design             |
| 6     | Candyland    | Planned  | To design                                             | To design                | To design             |

Level guarantees, tested in `src/game/level.test.ts` for every released world and level:

- The floor is covered exactly once (ground, pits, lakes and cracked ice, no gaps or overlaps).
- Checkpoint, puzzle totem, gate and exit come in that order, each on solid ground.
- No pit is wider than 3 tiles, so every hero can jump it.
- There is a high platform for the placed power-ups.
- Cloud Palace wind always blows toward a two-tile gap. Respawn points are never saved inside wind.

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

Penguin has speed 5 on ice. Mermaid has speed 5 in water. Elfvis is an original rock-and-roll elf,
not based on any real person.

## Power-ups

| Power-up | Lasts | Effect                                                                   |
| -------- | ----- | ------------------------------------------------------------------------ |
| Pink     | 10 s  | Pass through blockers (seals in the Tundra, statues in the Cloud Palace) |
| Blue     | 10 s  | Resist the elements (lava in the Desert, lightning in the Cloud Palace)  |
| Gold     | Once  | Offers a hero switch. A Yes/No prompt comes first, and NO keeps the hero |
| Rainbow  | 30 s  | Invincible                                                               |

Placement: a starter common power-up on level 1, gold on levels 2 and 4, rainbow on levels 3 and
5, a common power-up just after each checkpoint, and rare drops from enemies. Common power-ups by
world: Desert blue, Tundra pink, Cloud Palace pink and blue.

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
