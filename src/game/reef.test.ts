import { describe, expect, it } from 'vitest';
import { buildLevel } from './level';
import {
  CRAB_BACK_MS,
  CRAB_FORWARD_MS,
  CRAB_LOOKAHEAD_PX,
  URCHIN_IN_MS,
  URCHIN_OUT_MS,
  URCHIN_WARN_MS,
  crabHeading,
  urchinCycle,
} from './reef';

describe('urchinCycle', () => {
  it('is quiet early in the in phase', () => {
    expect(urchinCycle(0, 0)).toEqual({ out: false, warn: false });
  });

  it('wobbles during the last warning window before the spikes come out', () => {
    expect(urchinCycle(URCHIN_IN_MS - URCHIN_WARN_MS, 0)).toEqual({ out: false, warn: true });
    expect(urchinCycle(URCHIN_IN_MS - 1, 0)).toEqual({ out: false, warn: true });
  });

  it('is out, without a warning, for the out phase', () => {
    expect(urchinCycle(URCHIN_IN_MS, 0)).toEqual({ out: true, warn: false });
    expect(urchinCycle(URCHIN_IN_MS + URCHIN_OUT_MS - 1, 0)).toEqual({ out: true, warn: false });
  });

  it('repeats every full cycle and shifts with the phase offset', () => {
    const cycle = URCHIN_IN_MS + URCHIN_OUT_MS;
    expect(urchinCycle(cycle + URCHIN_IN_MS, 0).out).toBe(true);
    expect(urchinCycle(0, URCHIN_IN_MS).out).toBe(true);
  });
});

describe('crabHeading', () => {
  // A real level with its floor cut down to one stretch, so both edges are known.
  const def = { ...buildLevel('coral', 1), segs: [{ x: 0, w: 1000 }] };
  const middle = 500;
  const heading = (t: number, toward: number, x = middle) => crabHeading(t, 0, toward, def, x);

  it('walks toward the hero, then back, then toward again', () => {
    expect(heading(100, 1)).toBe(1);
    expect(heading(CRAB_FORWARD_MS, 1)).toBe(-1);
    expect(heading(CRAB_FORWARD_MS + CRAB_BACK_MS, 1)).toBe(1);
    expect(heading(100, -1)).toBe(-1);
  });

  it('times from stateAt', () => {
    expect(crabHeading(5000 + CRAB_FORWARD_MS, 5000, 1, def, middle)).toBe(-1);
  });

  it('turns round when a trench is ahead', () => {
    const edge = 1000 - CRAB_LOOKAHEAD_PX;

    expect(heading(100, 1, edge - 1)).toBe(1);
    expect(heading(100, 1, edge)).toBe(-1);
    // Backing away from a hero on its left, it would walk right, into the trench.
    expect(heading(CRAB_FORWARD_MS, -1, edge)).toBe(-1);
  });
});
