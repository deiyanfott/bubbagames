/**
 * Pure timing and sizing rules for the Mossvine Wilds enemies, kept apart from Phaser so tests
 * reach them. Timing rule (spec, Mossvine Wilds, Enemies): speeds are multiplied by the
 * difficulty's enemy speed, rests and cooldowns are divided by it, and warnings and action
 * lengths never change. Nothing here reads a frame count, so a slow runner behaves the same.
 */
import { GROUND_Y } from '../constants';
import type { LevelDef } from './level';

/** Venus flytrap (spec): warns for 350 ms, snaps for 250 ms, then rests closed for 1400 ms. */
export const FLYTRAP_WARN_MS = 350;
export const FLYTRAP_SNAP_MS = 250;
export const FLYTRAP_REST_MS = 1400;
/** Flyers enter off-screen at a height between these y values (spec, Enemies table). */
export const MOSQUITO_SPAWN_Y: readonly [number, number] = [140, 260];
export const EVILFAIRY_SPAWN_Y: readonly [number, number] = [150, 230];
/** The hero is "near" within this many px across and this many px up or down. */
export const FLYTRAP_RANGE_X_PX = 110;
export const FLYTRAP_RANGE_Y_PX = 80;
/** How far the snap hitbox reaches toward the hero, past the plant's own body (px). */
export const FLYTRAP_REACH_PX = 36;

/** Is the hero close enough to set a flytrap off? `dx` and `dy` are signed distances in px. */
export function flytrapSees(dx: number, dy: number): boolean {
  return Math.abs(dx) <= FLYTRAP_RANGE_X_PX && Math.abs(dy) <= FLYTRAP_RANGE_Y_PX;
}

/**
 * The flytrap's next state. `ageMs` is the time spent in `state`.
 * `enemySpeed` is the difficulty's multiplier. It divides the `rest` time only.
 * The warning and the snap last the same on every difficulty.
 * Any other state waits for the hero to come near.
 */
export function flytrapNext(
  state: string,
  ageMs: number,
  heroNear: boolean,
  enemySpeed: number,
): 'idle' | 'warn' | 'snap' | 'rest' {
  switch (state) {
    case 'warn':
      return ageMs >= FLYTRAP_WARN_MS ? 'snap' : 'warn';
    case 'snap':
      return ageMs >= FLYTRAP_SNAP_MS ? 'rest' : 'snap';
    case 'rest':
      return ageMs >= FLYTRAP_REST_MS / enemySpeed ? 'idle' : 'rest';
    default:
      return heroNear ? 'warn' : 'idle';
  }
}

/** Ants in a fire ant group before the on-screen cap shrinks it: 2 on levels 1 and 2, then 3. */
export function fireAntGroupBase(level: number): number {
  return level <= 2 ? 2 : 3;
}

/**
 * How many ants one fire ant spawn adds. Every ant counts toward the level's enemy cap, so the
 * group shrinks to the room left. It is 0 only when the cap is already full.
 */
export function fireAntGroupSize(level: number, alive: number, cap: number): number {
  return Math.max(0, Math.min(fireAntGroupBase(level), cap - alive));
}

/** Gap between ants in a group (px, spec). */
export const FIRE_ANT_SPACING_PX = 30;

/**
 * A fire ant's heading, -1 or 1. It runs toward the hero and turns back if there is no floor
 * ahead on that heading, so it never runs into a ravine.
 */
export function antHeading(toward: number, floorAhead: boolean): number {
  return floorAhead ? toward : -toward;
}

/** Mosquito (spec): glows for 300 ms, darts for 500 ms, backs off for 400 ms, then hovers. */
export const MOSQUITO_HOVER_MS = 2000;
export const MOSQUITO_WARN_MS = 300;
export const MOSQUITO_DART_MS = 500;
export const MOSQUITO_BACK_MS = 400;

export type MosquitoPhase = 'hover' | 'warn' | 'dart' | 'back';

/**
 * Where a mosquito is in its cycle `ageMs` after it started. The cycle repeats. Only the hover
 * is divided by the enemy speed, because it is the cooldown between darts.
 */
export function mosquitoPhase(ageMs: number, enemySpeed: number): MosquitoPhase {
  const hover = MOSQUITO_HOVER_MS / enemySpeed;
  const cycle = hover + MOSQUITO_WARN_MS + MOSQUITO_DART_MS + MOSQUITO_BACK_MS;
  const at = ageMs % cycle;
  if (at < hover) return 'hover';
  if (at < hover + MOSQUITO_WARN_MS) return 'warn';
  if (at < hover + MOSQUITO_WARN_MS + MOSQUITO_DART_MS) return 'dart';
  return 'back';
}

/** Falling branch (spec): shakes for 700 ms before it falls. */
export const BRANCH_SHAKE_MS = 700;

/**
 * Has a falling branch met the floor or a platform? `prevBottom` and `bottom` are the bottom of
 * its body one update ago and now, so a fast fall can't skip a thin platform. Over a ravine
 * there is no floor and the branch falls on and is removed below the world (spec).
 */
export function branchLanded(
  def: Pick<LevelDef, 'segs' | 'plats'>,
  x: number,
  prevBottom: number,
  bottom: number,
): boolean {
  // Plain loops, because this runs every frame for a falling branch and `some` would build a closure.
  if (bottom >= GROUND_Y) {
    for (const s of def.segs) if (x >= s.x && x < s.x + s.w) return true;
  }
  for (const p of def.plats) {
    if (x >= p.x && x <= p.x + p.w && prevBottom <= p.y && bottom >= p.y) return true;
  }
  return false;
}

/**
 * Chimpanzee (spec): crouches for 300 ms, then leaps. The next crouch comes 1600 ms after a leap at
 * the earliest.
 */
export const CHIMP_CROUCH_MS = 300;
const CHIMP_LEAP_GAP_MS = 1600;
export const CHIMP_LEAP_RANGE_PX = 220;

/** The game time from which a chimpanzee that leaps at `leapAt` may crouch again. */
export function chimpNextCrouchAt(leapAt: number, enemySpeed: number): number {
  return leapAt + CHIMP_LEAP_GAP_MS / enemySpeed;
}

/** Evil fairy (spec): flashes for 400 ms, then fires. The next flash comes 2400 ms after a bolt. */
export const FAIRY_FLASH_MS = 400;
const FAIRY_GAP_MS = 2400;

/** The game time from which an evil fairy that fires at `boltAt` may flash again. */
export function fairyNextFlashAt(boltAt: number, enemySpeed: number): number {
  return boltAt + FAIRY_GAP_MS / enemySpeed;
}

/** A hero this close to the wall the bark pushes toward counts as against it (px). */
export const BARK_WALL_NEAR_PX = 60;

/** Is the hero close to the wall a bark pushes toward? `dir` is the push, 1 for right, -1 for left. */
export function barkAgainstWall(heroX: number, dir: number, worldLength: number): boolean {
  return dir > 0 ? worldLength - heroX <= BARK_WALL_NEAR_PX : heroX <= BARK_WALL_NEAR_PX;
}

/** A box by its edges, for the blocker check below. */
export interface Edges {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Do two boxes share any area? Boxes that only touch don't. */
export function boxesOverlap(a: Edges, b: Edges): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
