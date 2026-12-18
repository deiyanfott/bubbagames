# 0009 Coral Reef levels are fully underwater on the lake swim rules

Status: accepted (2026-12-18), for the Coral Reef build on `feat/coral-reef`. The user answered
the reef questions the same day: blue resists stings and shocks, the Penguin swims at
`waterSpeed` 4, hazards keep costing three hits, and the boss is the Driftlight Empress
(docs/spec/game-design.md, Coral Reef). The 7-segment life bar ships first in its own PR.

## Decision

Every Coral Reef level and its boss arena are one body of water. The hero is always in the
existing lake swim mode (`inWater` in `src/scenes/GameScene.ts`), with three reef-only changes:

- No surface leap. In a lake, a stroke near the surface becomes a full jump out of the water. The
  reef has no surface to leave, so every stroke is the plain -330 px/s stroke, and a ceiling at
  y 96 keeps the hero below the HUD.
- Swim speed x0.7 of land speed for heroes without a `waterSpeed` (lakes stay x0.55). The
  Mermaid keeps `waterSpeed` 5 and the Penguin gets `waterSpeed` 4 (330 px/s, in the reef and the
  Desert lakes, user 2026-12-17). A lake is a few tiles. A reef level is all water, and x0.55
  would make Santa crawl at 132 px/s, slower than a crab.
- Respawn points are saved on the sea floor and on shelves. On land maps a point is never saved
  in water. In the reef that rule would mean no respawn point at all.

Pits become trenches with a hazard at the bottom, and Cloud Palace wind becomes undertow (same
data and timer, plus a downward drag during a surge). Both reuse existing level data (`pits`,
`winds`), so the level generator and its guarantees barely change.

## Options considered

| Option                                                             | For                                                                                                   | Against                                                                                                                                                      |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Lake swim rules everywhere (chosen)                                | Players already know it from the Desert lakes. Small code change. Same controls on keyboard and touch | Tapping for every stroke. Gravity still pulls down, so it is "heavy" swimming rather than free floating                                                      |
| Free swimming in all directions (joystick and arrows up and down)  | Feels most like swimming                                                                              | New input: the touch joystick only uses up for aiming, and Up is Jump on the keyboard. Every enemy and hazard would need retuning for a hero with no gravity |
| Hold Jump to keep rising (repeat a stroke every 250 ms while held) | Less tapping, kinder on phones                                                                        | A new held input while the iPad held-button bug (docs/STATUS.md) is open. Differs from lakes                                                                 |
| Land levels with many lakes                                        | No new rules                                                                                          | Not "every hero swims", which is how the reef was planned                                                                                                    |

## Consequences

- `inWater` is true for the whole level on the reef. The swim factor, the ceiling and the
  respawn rule are reef-only, so the Desert lakes don't change.
- The puzzle totem, checkpoint and exit sit on the floor. A hero swimming high above them must
  still trigger them, so their trigger zones cover the full water height on the reef.
- Hold-to-rise stays possible later if playtests show tapping is tiring. It would be a small
  change on top of this one.
- The swim numbers (x0.7, the 280 px/s undertow sink cap) are first guesses to tune in the
  real-device playtest.
- Santa swims at 168 px/s and a surge pushes at 190 px/s, so during a surge he can't hold his
  place or swim back against it (review 2026-12-18, code #4). The push goes toward the trench and
  strokes carry him over it, so it never softlocks. Accepted for the release. The playtest checks
  whether it feels unfair. If it does, the fix is a lower push or a higher swim factor, not a
  Santa-only rule.

## Addendum (2026-12-18): difficulty and reef enemy timings

The review found reef enemy timings scaled by difficulty in different ways (code #3). The spec
said only "speeds multiplied, cooldowns divided".

| Option                                                                | For                                                                               | Against                                                                                       |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Scale every timing by enemy speed                                     | One rule, everything faster on hard                                               | Warnings shrink on hard (the eel's 700 ms lurk becomes 560 ms), harsh for children on a phone |
| Scale nothing but speeds                                              | Simplest                                                                          | On hard, enemies move faster but don't act more often. Rests and gaps stay as long as on easy |
| Speeds and cooldowns scale, warnings and action lengths stay (chosen) | Telegraphs stay readable on every difficulty. Matches what the shark already does | Two kinds of timing to tell apart in code, so the constants need a comment                    |

Chosen: speeds are multiplied by the difficulty's enemy speed, cooldowns, rests and gaps between
actions are divided by it, and warnings and action lengths are the same on every difficulty
(docs/spec/game-design.md, Coral Reef, Enemies). Only the eel's lurk changes in code. The box
jellyfish also gets a new rule for when it pulses, so it reaches the hero's height on every
difficulty. The other worlds keep their current timings.
