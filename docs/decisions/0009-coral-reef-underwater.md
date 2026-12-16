# 0009 Coral Reef levels are fully underwater on the lake swim rules

Status: proposed (2026-12-17), for the Coral Reef build on `feat/coral-reef`. The user answered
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
