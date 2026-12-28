import { describe, expect, it } from 'vitest';
import { GROUND_Y } from '../constants';
import {
  BARK_WALL_NEAR_PX,
  FLYTRAP_REST_MS,
  FLYTRAP_SNAP_MS,
  FLYTRAP_WARN_MS,
  antHeading,
  barkAgainstWall,
  boxesOverlap,
  branchLanded,
  chimpNextCrouchAt,
  fairyNextFlashAt,
  fireAntGroupBase,
  fireAntGroupSize,
  flytrapNext,
  flytrapSees,
  mosquitoPhase,
} from './forest';

describe('flytrapSees', () => {
  it('sees a hero within 110 px across and 80 px up or down', () => {
    expect(flytrapSees(110, 80)).toBe(true);
    expect(flytrapSees(-110, -80)).toBe(true);
    expect(flytrapSees(111, 0)).toBe(false);
    expect(flytrapSees(0, 81)).toBe(false);
  });
});

describe('flytrapNext', () => {
  it('waits while the hero is away and warns when the hero comes near', () => {
    expect(flytrapNext('idle', 5000, false, 1)).toBe('idle');
    expect(flytrapNext('idle', 0, true, 1)).toBe('warn');
  });

  it('opens for 350 ms, snaps for 250 ms, then rests closed for 1400 ms', () => {
    expect(flytrapNext('warn', FLYTRAP_WARN_MS - 1, true, 1)).toBe('warn');
    expect(flytrapNext('warn', FLYTRAP_WARN_MS, true, 1)).toBe('snap');
    expect(flytrapNext('snap', FLYTRAP_SNAP_MS - 1, true, 1)).toBe('snap');
    expect(flytrapNext('snap', FLYTRAP_SNAP_MS, true, 1)).toBe('rest');
    expect(flytrapNext('rest', FLYTRAP_REST_MS - 1, true, 1)).toBe('rest');
    expect(flytrapNext('rest', FLYTRAP_REST_MS, true, 1)).toBe('idle');
  });

  it('keeps the warning and snap fixed and divides the rest by enemy speed', () => {
    expect(flytrapNext('warn', FLYTRAP_WARN_MS, true, 1.25)).toBe('snap');
    expect(flytrapNext('snap', FLYTRAP_SNAP_MS, true, 0.75)).toBe('rest');
    expect(flytrapNext('rest', FLYTRAP_REST_MS / 1.25, true, 1.25)).toBe('idle');
    expect(flytrapNext('rest', FLYTRAP_REST_MS / 0.75 - 1, true, 0.75)).toBe('rest');
  });

  it('still finishes the snap when the hero walks away mid-warning', () => {
    expect(flytrapNext('warn', FLYTRAP_WARN_MS, false, 1)).toBe('snap');
  });

  it('takes the same steps however long each update is, because it reads only ages', () => {
    // A runner at 15 fps updates every 67 ms, so a state can run well past its length.
    expect(flytrapNext('warn', 400, true, 1)).toBe('snap');
    expect(flytrapNext('snap', 300, true, 1)).toBe('rest');
  });
});

describe('fire ant groups', () => {
  it('has 2 ants on levels 1 and 2 and 3 from level 3', () => {
    expect([1, 2, 3, 4, 5].map(fireAntGroupBase)).toEqual([2, 2, 3, 3, 3]);
  });

  it('fills the group when there is room', () => {
    expect(fireAntGroupSize(1, 0, 4)).toBe(2);
    expect(fireAntGroupSize(5, 0, 8)).toBe(3);
  });

  it('shrinks the group so alive plus the group never passes the cap', () => {
    for (let level = 1; level <= 5; level++)
      for (let cap = 1; cap <= 12; cap++)
        for (let alive = 0; alive <= cap; alive++)
          expect(alive + fireAntGroupSize(level, alive, cap)).toBeLessThanOrEqual(cap);
    expect(fireAntGroupSize(5, 6, 8)).toBe(2);
    expect(fireAntGroupSize(5, 7, 8)).toBe(1);
  });

  it('adds none when the cap is already full', () => {
    expect(fireAntGroupSize(5, 8, 8)).toBe(0);
    expect(fireAntGroupSize(3, 9, 8)).toBe(0);
  });
});

describe('antHeading', () => {
  it('runs toward the hero when there is floor ahead', () => {
    expect(antHeading(1, true)).toBe(1);
    expect(antHeading(-1, true)).toBe(-1);
  });

  it('turns back when a ravine is ahead', () => {
    expect(antHeading(1, false)).toBe(-1);
    expect(antHeading(-1, false)).toBe(1);
  });
});

// The times in the next three blocks are the spec's own numbers (Mossvine Wilds, Enemies), not the
// game's constants, so a wrong constant fails.
describe('mosquitoPhase', () => {
  it.each([
    [0, 'hover'],
    [1999, 'hover'],
    [2000, 'warn'],
    [2299, 'warn'],
    [2300, 'dart'],
    [2799, 'dart'],
    [2800, 'back'],
    [3199, 'back'],
    [3200, 'hover'],
  ])('at %i ms on normal is in its %s phase', (ageMs, phase) => {
    expect(mosquitoPhase(ageMs, 1)).toBe(phase);
  });

  it.each([
    [1599, 'hover'],
    [1600, 'warn'],
    [1900, 'dart'],
    [2400, 'back'],
    [2800, 'hover'],
  ])(
    'divides only the hover by enemy speed: at %i ms on hard it is in its %s phase',
    (ageMs, phase) => {
      expect(mosquitoPhase(ageMs, 1.25)).toBe(phase);
    },
  );
});

describe('chimpNextCrouchAt', () => {
  it('waits 1600 ms after a leap, divided by enemy speed', () => {
    expect(chimpNextCrouchAt(5000, 1)).toBe(6600);
    expect(chimpNextCrouchAt(5000, 1.25)).toBe(6280);
  });
});

describe('fairyNextFlashAt', () => {
  it('waits 2400 ms after a bolt, divided by enemy speed', () => {
    expect(fairyNextFlashAt(5000, 1)).toBe(7400);
    expect(fairyNextFlashAt(5000, 1.25)).toBe(6920);
  });
});

describe('branchLanded', () => {
  const def = {
    segs: [{ x: 0, w: 300 }],
    plats: [{ x: 100, y: GROUND_Y - 125, w: 96 }],
  };

  it('breaks on the floor', () => {
    expect(branchLanded(def, 50, GROUND_Y - 30, GROUND_Y)).toBe(true);
    expect(branchLanded(def, 50, GROUND_Y - 60, GROUND_Y - 30)).toBe(false);
  });

  it('falls through a ravine, which has no floor', () => {
    expect(branchLanded(def, 400, GROUND_Y - 30, GROUND_Y + 40)).toBe(false);
  });

  it('breaks on a platform it crosses from above, even in one long step', () => {
    expect(branchLanded(def, 150, GROUND_Y - 200, GROUND_Y - 80)).toBe(true);
  });

  it('counts the left edge of the floor and not the right one', () => {
    const lands = [0, 299, 300].map((x) => branchLanded(def, x, GROUND_Y - 30, GROUND_Y));

    expect(lands).toEqual([true, true, false]);
  });

  it('counts both edges of a platform', () => {
    const lands = [99, 100, 196, 197].map((x) =>
      branchLanded(def, x, GROUND_Y - 200, GROUND_Y - 80),
    );

    expect(lands).toEqual([false, true, true, false]);
  });

  it('breaks on a platform over a ravine', () => {
    expect(branchLanded({ ...def, segs: [] }, 150, GROUND_Y - 200, GROUND_Y - 80)).toBe(true);
  });

  it('ignores a platform it is already below or beside', () => {
    expect(branchLanded(def, 150, GROUND_Y - 100, GROUND_Y - 60)).toBe(false);
    expect(branchLanded(def, 250, GROUND_Y - 200, GROUND_Y - 80)).toBe(false);
  });
});

describe('barkAgainstWall', () => {
  it('is true near the wall the push points at, false near the other one', () => {
    expect(barkAgainstWall(1000 - BARK_WALL_NEAR_PX, 1, 1000)).toBe(true);
    expect(barkAgainstWall(1000 - BARK_WALL_NEAR_PX - 1, 1, 1000)).toBe(false);
    expect(barkAgainstWall(BARK_WALL_NEAR_PX, -1, 1000)).toBe(true);
    expect(barkAgainstWall(BARK_WALL_NEAR_PX + 1, -1, 1000)).toBe(false);
    expect(barkAgainstWall(10, 1, 1000)).toBe(false);
  });
});

describe('boxesOverlap', () => {
  const box = { left: 0, right: 10, top: 0, bottom: 10 };
  it('is true when boxes share area and false when they only touch or are apart', () => {
    expect(boxesOverlap(box, { left: 5, right: 15, top: 5, bottom: 15 })).toBe(true);
    expect(boxesOverlap(box, { left: 10, right: 20, top: 0, bottom: 10 })).toBe(false);
    expect(boxesOverlap(box, { left: 0, right: 10, top: 20, bottom: 30 })).toBe(false);
  });
});
