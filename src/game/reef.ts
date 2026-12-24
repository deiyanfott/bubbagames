/** Pure timing rules for the Coral Reef crab and urchin, kept apart from Phaser so tests reach them. */
import { solidAt, type LevelDef } from './level';

/** Urchin cycle (spec, Obstacles): spikes in for 2400 ms, the last 400 ms wobbling, then out for 1400 ms. */
export const URCHIN_IN_MS = 2400;
export const URCHIN_OUT_MS = 1400;
export const URCHIN_WARN_MS = 400;
/** Crab scuttle (spec, Enemies): toward the hero for 1200 ms, then back for 500 ms. */
export const CRAB_FORWARD_MS = 1200;
export const CRAB_BACK_MS = 500;
/** It looks this far ahead of its centre, a little past the claws, for the end of the floor. */
export const CRAB_LOOKAHEAD_PX = 30;

export interface UrchinPhase {
  /** Spikes are out, so the hitbox is large and the urchin hurts. */
  out: boolean;
  /** Spikes are in but about to come out, so the urchin wobbles. */
  warn: boolean;
}

/** Where an urchin is in its spike cycle at time `t`, given its random start offset `phase`. */
export function urchinCycle(t: number, phase: number): UrchinPhase {
  const at = (t + phase) % (URCHIN_IN_MS + URCHIN_OUT_MS);
  const out = at >= URCHIN_IN_MS;
  return { out, warn: !out && at >= URCHIN_IN_MS - URCHIN_WARN_MS };
}

/**
 * The crab's horizontal heading, -1 or 1. It walks toward the hero, then back, on a fixed timer
 * from `stateAt`. If there is no floor ahead of `x` on that heading (a trench), it turns round.
 */
export function crabHeading(
  t: number,
  stateAt: number,
  toward: number,
  def: LevelDef,
  x: number,
): number {
  const forward = (t - stateAt) % (CRAB_FORWARD_MS + CRAB_BACK_MS) < CRAB_FORWARD_MS;
  const heading = forward ? toward : -toward;
  return solidAt(def, x + heading * CRAB_LOOKAHEAD_PX) ? heading : -heading;
}
