---
name: game-rules
description: The game's fixed rules (lives, hits, levels, heroes, power-ups, puzzles, saving, devices). Load when working on gameplay, levels, heroes, power-ups or puzzles.
user-invocable: false
---

# Game rules

Full detail: docs/spec/game-design.md. Change a rule there first, with the user's approval.

1. **One hero from world to world.** The gold power-up lets the player switch, after a Yes/No
   prompt. NO keeps the current hero. The only other choice is before the final fight (rule 10).
2. **Health:** a 7-segment life bar (`HP_MAX` 14, a normal hit is one segment), refilled at the
   start of every level. **3 lives** for each world. A midpoint checkpoint in every normal level.
   Losing every life shows Game Over: TRY AGAIN (level 1 of the **current** map), MAP SELECT or
   BACK TO TITLE. Every choice resets the score to 0. A boss beaten while the hero is dying is
   still a win. Paused time never counts towards a timed effect.
3. **Maps:** six worlds, each five levels then a boss: Desert, Tundra, Cloud Palace, Coral Reef,
   Mossvine Wilds, Sugarplum Peaks. The player picks them in any order on map select (after hero
   select). A boss win returns to map select, and cleared worlds can be replayed.
4. **Heroes:** six, each strong in exactly two maps and weak in exactly two.
5. **Power-ups:** pink and blue last 10 s and do something different on each map, gold is a
   one-time hero switch, rainbow is 30 s of invincibility (10 s in King Karrot's arena) and also
   passes through blockers. King Karrot's arena alone has heals and a silver orb: 10 s of double
   damage for normal attacks, never for specials.
6. **Puzzles** at the gate of every normal level, cycling riddle, brain teaser, hangman. A wrong
   answer costs one segment (`HIT`, on every world) but never the last hit point, so never a life.
7. **Difficulty:** easy, normal, hard change spawn rate, enemies on screen, enemy speed and boss
   health only.
8. **Saving:** only hero, difficulty, the cleared worlds and the current map and level (none
   while on map select), in this browser (see privacy-rules).
9. **Devices:** keyboard on laptops and desktops, touch controls on phones and tablets (ADR 0008),
   always landscape.
10. **King Karrot, the secret final boss:** he comes after the sixth world boss. Hero select opens
    before every attempt (after the sixth boss, TRY AGAIN and CONTINUE), with the current hero
    already picked. Going back leads to the Title. Beating him shows Victory and erases the save.
    He is never on map select. Before the arena, the only hints are that hero select ("ONE LAST
    FIGHT") and `LAST FIGHT` on the Title's CONTINUE row, and neither names or shows him. His name is
    always shown whole. The arena is always hard, with no strong or weak heroes. Past bosses return
    one at a time as mini bosses, in the order the worlds were cleared, and shield him. Only small
    heals, full heals, rainbow and the silver orb appear there: one at a time, at a random spot,
    gone after 10 s. Each mini boss brings an orb, silver and rainbow in turns. Game Over there offers
    TRY AGAIN and BACK TO TITLE. The user accepted how the fight feels, so any tuning needs their yes
    (ADR 0014).
