import { describe, expect, it } from 'vitest';
import { ENEMY_TEX, type LevelDef } from './level';
import { stepLeavesFloor, turnsAtEdge } from './step-guard';

/**
 * Floor from 0 to 500, a pit from 500 to 600, and floor from 600 to 1000. The cast is safe because
 * `solidAt` reads only `segs`.
 */
const def = {
  segs: [
    { x: 0, w: 500 },
    { x: 600, w: 400 },
  ],
} as LevelDef;

/** Moves exactly 10 px in one physics step (1/60 s). */
const TEN_PX_A_STEP = 600;

describe('turnsAtEdge', () => {
  it('is true for the crab, the fire ant and the reindeer, and for no other enemy', () => {
    const turning = Object.keys(ENEMY_TEX).filter(turnsAtEdge).sort();

    expect(turning).toEqual(['crab', 'fireant', 'reindeer']);
  });
});

describe('stepLeavesFloor', () => {
  it('stops a move to the right whose next step ends over the pit', () => {
    expect(stepLeavesFloor(def, 495, TEN_PX_A_STEP)).toBe(true);
  });

  it('stops a move to the left whose next step ends over the pit', () => {
    expect(stepLeavesFloor(def, 605, -TEN_PX_A_STEP)).toBe(true);
  });

  it('allows a step that still ends on the floor before the pit', () => {
    expect(stepLeavesFloor(def, 485, TEN_PX_A_STEP)).toBe(false);
    expect(stepLeavesFloor(def, 615, -TEN_PX_A_STEP)).toBe(false);
  });

  it('counts the first pixel of the pit as pit and the first pixel after it as floor', () => {
    expect(stepLeavesFloor(def, 490, TEN_PX_A_STEP)).toBe(true);
    expect(stepLeavesFloor(def, 610, -TEN_PX_A_STEP)).toBe(false);
  });

  it('allows a move away from the edge on both sides of the pit', () => {
    expect(stepLeavesFloor(def, 499, -TEN_PX_A_STEP)).toBe(false);
    expect(stepLeavesFloor(def, 601, TEN_PX_A_STEP)).toBe(false);
  });

  it('leaves an enemy that stands still at the edge alone', () => {
    expect(stepLeavesFloor(def, 499, 0)).toBe(false);
  });

  it('does not hold an enemy that is already over the pit', () => {
    expect(stepLeavesFloor(def, 550, TEN_PX_A_STEP)).toBe(false);
    expect(stepLeavesFloor(def, 550, -TEN_PX_A_STEP)).toBe(false);
  });
});
