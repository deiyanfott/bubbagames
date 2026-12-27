/**
 * Keeps a moving enemy on the floor and a running boss off the walls between two looks, kept apart
 * from Phaser so tests reach it. Both decide once a drawn frame, but physics runs every 1/60 s step
 * that fits in it. On a slow frame one that judged the way ahead safe could run on past the edge or
 * off the screen (ADR 0018).
 */
import { T, W } from '../constants';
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
  return solidAt(def, centreX) && !solidAt(def, afterStep(centreX, velocityX));
}

/** Boss moves that run across the arena and stop near the far wall (spec, Boss moves). */
export const runsToWall = (move: string) => move === 'dash' || move === 'run' || move === 'charge';

/**
 * True when one more physics step at `velocityX` (px/s) takes a boss's centre at `centreX` nearer
 * than one tile to the wall it moves towards. That is where King Karrot and the Nutcracker are put
 * back in each update. A boss who is too near a wall already may still move away from it.
 */
export function stepReachesWall(centreX: number, velocityX: number): boolean {
  const nextX = afterStep(centreX, velocityX);
  return velocityX < 0 ? nextX < T : velocityX > 0 && nextX > W - T;
}

/** Where a centre is after one physics step at `velocityX` (px/s). */
const afterStep = (centreX: number, velocityX: number) =>
  centreX + (velocityX * PHYSICS_STEP_MS) / 1000;
