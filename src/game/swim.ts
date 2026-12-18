// Underwater movement rules shared by Desert lakes and the Coral Reef (docs/spec/game-design.md,
// Underwater movement). The scene reads these so unit tests can reach the numbers.
import type { CharDef, MapId } from '../constants';
import {
  GRAVITY,
  GROUND_Y,
  JELLY_FLOOR_GAP_PX,
  JELLY_HALF_HEIGHT_PX,
  JELLY_PULSE_SPEED,
  JELLY_SINK_SPEED,
  LAKE_SWIM_FACTOR,
  PULL_DEAD_ZONE_PX,
  REEF_SWIM_FACTOR,
  SEA_SURFACE_Y,
  SWIM_BUOYANCY,
  SWIM_LANE_FLOOR_GAP,
  SWIM_LANE_MIN_Y,
  SWIM_SINK_MAX,
  SWIM_STROKE,
  UNDERTOW_NET_GRAVITY,
  UNDERTOW_SINK_MAX,
  speedPx,
} from '../constants';

/** True when every part of a level is water, so the hero swims from start to finish. */
export const isFullyUnderwater = (map: MapId): boolean => map === 'coral';

/** Horizontal swim speed in px/s. A hero with a `waterSpeed` uses it, others slow down on land speed. */
export function swimSpeed(hero: CharDef, map: MapId): number {
  if (hero.waterSpeed) return speedPx(hero.waterSpeed);
  return speedPx(hero.speed) * (isFullyUnderwater(map) ? REEF_SWIM_FACTOR : LAKE_SWIM_FACTOR);
}

/** The vertical speed one stroke sets, upward (negative). `jump` is the hero's `jumpPx`. */
export function strokeSpeed(map: MapId, nearLakeSurface: boolean, jump: number): number {
  // A lake stroke at the surface becomes a leap out of the water. The reef has no surface to leave.
  return nearLakeSurface && !isFullyUnderwater(map) ? -jump * 0.95 : -SWIM_STROKE;
}

/** Extra gravity the physics body gets in water: negative, to cancel part of world gravity. */
export function swimGravityY(surging: boolean): number {
  return surging ? UNDERTOW_NET_GRAVITY - GRAVITY : -GRAVITY * SWIM_BUOYANCY;
}

/** The fastest a swimmer may sink, in px/s. */
export function sinkCap(surging: boolean): number {
  return surging ? UNDERTOW_SINK_MAX : SWIM_SINK_MAX;
}

/** Keeps a swimming enemy's spawn height between the HUD and just above the floor. */
export function swimLaneY(y: number): number {
  return Math.min(Math.max(y, SWIM_LANE_MIN_Y), GROUND_Y - SWIM_LANE_FLOOR_GAP);
}

/** True when a box jellyfish should pulse at the start of a beat: its centre is level with or below the hero's. */
export const jellyPulsesAtBeat = (jellyY: number, heroY: number): boolean => jellyY >= heroY;

/**
 * Vertical speed of a box jellyfish in px/s. `pulsing` is the decision taken at the start of the
 * beat, so it can't flicker mid-pulse. Above the hero it sinks, otherwise it holds its depth.
 * Neither a pulse nor a sink takes it above the sea surface or within the floor gap.
 */
export function jellyVelocityY(
  jellyY: number,
  heroY: number,
  pulsing: boolean,
  enemySpeed: number,
): number {
  if (pulsing) {
    return jellyY - JELLY_HALF_HEIGHT_PX <= SEA_SURFACE_Y ? 0 : -JELLY_PULSE_SPEED * enemySpeed;
  }
  const sinking = jellyY < heroY && jellyY < GROUND_Y - JELLY_FLOOR_GAP_PX;
  return sinking ? JELLY_SINK_SPEED * enemySpeed : 0;
}

/** Which way the Empress's pull pushes the hero: 1 is right, -1 is left, 0 is directly under her. */
export function pullDir(bossX: number, heroX: number): number {
  const gap = bossX - heroX;
  return Math.abs(gap) <= PULL_DEAD_ZONE_PX ? 0 : Math.sign(gap);
}
