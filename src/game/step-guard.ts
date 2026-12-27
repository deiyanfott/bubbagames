/**
 * Keeps a moving enemy on the floor between two looks, kept apart from Phaser so tests reach it.
 * Enemies decide once a drawn frame, but physics runs every 1/60 s step that fits in it. On a slow
 * frame an enemy that judged the floor ahead safe could run on past the edge (ADR 0018).
 */
import { solidAt, type LevelDef } from './level';
import { PHYSICS_STEP_MS } from './steps';

/** Walkers that turn back at a pit edge (spec, Enemies). The other walkers go in. */
export const turnsAtEdge = (k: string) => k === 'reindeer' || k === 'fireant' || k === 'crab';

/**
 * True when one more physics step at `velocityX` (px/s) takes a centre at `centreX` from the floor
 * to over a pit. False for one that is over a pit already, so an enemy that fell in keeps falling
 * and isn't held in the air.
 */
export function stepLeavesFloor(def: LevelDef, centreX: number, velocityX: number): boolean {
  const nextX = centreX + (velocityX * PHYSICS_STEP_MS) / 1000;
  return solidAt(def, centreX) && !solidAt(def, nextX);
}
