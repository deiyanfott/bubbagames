/**
 * Pure timing and physics rules for the Sugarplum Peaks enemies, kept apart from Phaser so tests
 * reach them. Timing rule (spec, Sugarplum Peaks, Enemies): speeds are multiplied by the
 * difficulty's enemy speed, cooldowns and rests are divided by it, and warnings and action lengths
 * never change. Anything that ends because of movement (a charge, a gumball's pop) counts physics
 * steps with `stepsTimedOut`, so a slow runner behaves like a fast one (ADR 0012).
 */
import { GRAVITY } from '../constants';
import { stepsTimedOut } from './steps';
import { PIT_SURFACE, solidAt, type LevelDef } from './level';

/** Falling gumball (spec): the ground warning lasts 600 ms, then it drops from y -20. */
export const GUMBALL_WARN_MS = 600;
export const GUMBALL_DROP_Y = -20;
/** Each bounce keeps this share of the speed. */
export const GUMBALL_BOUNCE_KEEP = 0.55;
export const GUMBALL_ROLL_SPEED = 120;
/** A gumball pops this long after its second bounce, counted in physics steps. */
export const GUMBALL_POP_MS = 1200;
/** A gumball still alive this long after it drops is logged as stuck (ADR 0010). */
export const GUMBALL_ALIVE_WARN_MS = 5000;
export const GUMBALL_BOUNCES_TO_POP = 2;
/** A gumball whose centre is this low has sunk into the caramel. */
export const GUMBALL_PIT_Y = PIT_SURFACE;

/**
 * The x a gumball lands on. It drops straight down from where it spawned, so this is the spawn x
 * the ground warning marks. Warning and drop both call it, so they can't disagree.
 */
export function gumballLandingX(spawnX: number): number {
  return spawnX;
}

/**
 * A gumball's horizontal speed in px/s. It falls straight down onto its warning, so it is 0 until
 * the first bounce, then it rolls at `GUMBALL_ROLL_SPEED` toward `dir` (-1 or 1), scaled by the
 * difficulty's enemy speed.
 */
export function gumballVelocityX(bounces: number, dir: number, enemySpeed: number): number {
  return bounces > 0 ? dir * GUMBALL_ROLL_SPEED * enemySpeed : 0;
}

export type GumballRemoval = 'blocker' | 'pit' | 'popped';

/** What a gumball's speed is after one bounce. */
export function bouncedSpeed(speed: number): number {
  return speed * GUMBALL_BOUNCE_KEEP;
}

/**
 * Did the gumball bounce this frame? It was falling the frame before and is rising now, which is
 * what a floor bounce does to the vertical speed. `prevVy` and `vy` are in px/s, down is positive.
 */
export function gumballBounced(prevVy: number, vy: number): boolean {
  return prevVy > 0 && vy < 0;
}

/**
 * Why a gumball is removed this frame, or null when it stays. `stepsSinceSecondBounce` counts
 * physics steps. A blocker beats the pit, and the pit beats the pop, so a ball that sinks into
 * caramel while its timer runs out is logged as the pit.
 */
export function gumballRemoval(
  bounces: number,
  stepsSinceSecondBounce: number,
  touchesBlocker: boolean,
  y: number,
): GumballRemoval | null {
  if (touchesBlocker) return 'blocker';
  if (y > GUMBALL_PIT_Y) return 'pit';
  if (bounces >= GUMBALL_BOUNCES_TO_POP && stepsTimedOut(stepsSinceSecondBounce, GUMBALL_POP_MS))
    return 'popped';
  return null;
}

/** Reindeer (spec): paws for 450 ms, charges for 1000 ms, rests 800 ms, 2600 ms between charges. */
export const REINDEER_WALK_SPEED = 70;
export const REINDEER_PAW_MS = 450;
export const REINDEER_CHARGE_SPEED = 420;
export const REINDEER_CHARGE_MS = 1000;
export const REINDEER_REST_MS = 800;
export const REINDEER_GAP_MS = 2600;
export const REINDEER_RANGE_PX = 360;
export const REINDEER_LEVEL_PX = 80;
/** How far past its centre a reindeer looks for floor (half its width plus a step). */
export const REINDEER_LOOKAHEAD_PX = 36;

/**
 * Is there floor `REINDEER_LOOKAHEAD_PX` ahead of a reindeer at `x` heading `dir` (-1 or 1)?
 * A plain call with no closure, because every reindeer asks it every frame.
 */
export function reindeerFloorAhead(def: LevelDef, x: number, dir: number): boolean {
  return solidAt(def, x + dir * REINDEER_LOOKAHEAD_PX);
}

/**
 * A reindeer's heading, -1 or 1, walking or charging. It turns back when there is no floor ahead,
 * so it never goes into a caramel pit.
 */
export function reindeerHeading(heading: number, floorAhead: boolean): number {
  return floorAhead ? heading : -heading;
}

/** Whipped cream shooter (spec): within 520 px, two blobs 250 ms apart every 2400 ms. */
export const CREAM_RANGE_PX = 520;
export const CREAM_GAP_MS = 2400;
export const CREAM_BLOB_GAP_MS = 250;
export const CREAM_SQUEEZE_MS = 200;
const CREAM_LOB_SPEED = 380;
const CREAM_LOB_MIN_FLIGHT_S = 0.35;

/** Evil elf (spec): runs at 130 px/s, stops for 300 ms, then lobs a peppermint. */
export const ELF_SPEED = 130;
export const ELF_RANGE_PX = 420;
export const ELF_GAP_MS = 2000;
export const ELF_THROW_MS = 300;
const PEPPERMINT_LOB_SPEED = 330;
const PEPPERMINT_LOB_MIN_FLIGHT_S = 0.5;

/** Marshmallow monster (spec): squats for 400 ms, then hops at the hero. */
export const MARSHMALLOW_WALK_SPEED = 40;
export const MARSHMALLOW_RANGE_PX = 260;
export const MARSHMALLOW_GAP_MS = 2800;
export const MARSHMALLOW_SQUAT_MS = 400;
export const MARSHMALLOW_HOP_SPEED = 180;
export const MARSHMALLOW_HOP_LIFT = 480;
/** The squashed frame shows this long after a hit (art only). */
export const MARSHMALLOW_SQUASH_MS = 100;

/** Gingerbread mini (spec): hops at the hero every 800 ms, like the imp. */
export const MINI_HOP_GAP_MS = 800;
export const MINI_HOP_SPEED = 180;
export const MINI_HOP_LIFT = 400;

/** Physics steps a hop must run before a touch of the floor counts as the landing. */
export const HOP_MIN_STEPS = 3;

/** A lob's launch speed in px/s, down is positive. */
export interface Lob {
  vx: number;
  vy: number;
}

/**
 * Launch speed of a lobbed shot that lands at the same height `dx` px away. The flight time
 * comes from `speedPxPerS`, but never drops under `minFlightS`, so a close hero still gets an
 * arc. With gravity `GRAVITY`, a flight of `t` seconds needs `vy = -GRAVITY / 2 * t`.
 */
export function lob(dx: number, speedPxPerS: number, minFlightS: number): Lob {
  const flight = Math.max(minFlightS, Math.abs(dx) / speedPxPerS);
  return { vx: dx / flight, vy: (-GRAVITY / 2) * flight };
}

/** The cream shooter's low lob toward a hero `dx` px away. `enemySpeed` is the difficulty's. */
export function creamLob(dx: number, enemySpeed: number): Lob {
  return lob(dx, CREAM_LOB_SPEED * enemySpeed, CREAM_LOB_MIN_FLIGHT_S);
}

/** The evil elf's peppermint lob toward a hero `dx` px away. */
export function peppermintLob(dx: number, enemySpeed: number): Lob {
  return lob(dx, PEPPERMINT_LOB_SPEED * enemySpeed, PEPPERMINT_LOB_MIN_FLIGHT_S);
}
