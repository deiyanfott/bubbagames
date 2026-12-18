---
name: game-rules
description: The game's fixed rules (lives, hits, levels, heroes, power-ups, puzzles, saving, devices). Load when working on gameplay, levels, heroes, power-ups or puzzles.
user-invocable: false
---

# Game rules

Full detail: docs/spec/game-design.md. Change a rule there first, with the user's approval.

1. **One hero for the whole game.** Only the gold power-up lets the player switch, after a
   Yes/No prompt. NO keeps the current hero.
2. **Health:** a 7-segment life bar (`HP_MAX` 14, a normal hit is one segment), refilled at the
   start of every level. **3 lives.** A midpoint checkpoint in every normal level. Losing every
   life restarts level 1 of the **current** map.
3. **Maps:** five levels then a boss. Released in order: Desert, Tundra, Cloud Palace, Coral Reef. Planned:
   Mossvine Wilds, Sugarplum Peaks.
4. **Heroes:** six, each strong in exactly two maps and weak in exactly two.
5. **Power-ups:** pink and blue last 10 s and do something different on each map, gold is a
   one-time hero switch, rainbow is 30 s of invincibility.
6. **Puzzles** at the gate of every normal level, cycling riddle, brain teaser, hangman. A wrong
   answer costs one segment (`HIT`, on every world) but never the last hit point, so never a life.
7. **Difficulty:** easy, normal, hard change spawn rate, enemies on screen, enemy speed and boss
   health only.
8. **Saving:** only map, level, hero and difficulty, in this browser (see privacy-rules).
9. **Devices:** keyboard on laptops and desktops, touch controls on phones and tablets (ADR 0008),
   always landscape.
