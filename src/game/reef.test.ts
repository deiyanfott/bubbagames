import { describe, expect, it } from 'vitest';
import {
  CRAB_BACK_MS,
  CRAB_FORWARD_MS,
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
  const open = () => true;

  it('walks toward the hero, then back, then toward again', () => {
    expect(crabHeading(100, 0, 1, open)).toBe(1);
    expect(crabHeading(CRAB_FORWARD_MS, 0, 1, open)).toBe(-1);
    expect(crabHeading(CRAB_FORWARD_MS + CRAB_BACK_MS, 0, 1, open)).toBe(1);
    expect(crabHeading(100, 0, -1, open)).toBe(-1);
  });

  it('times from stateAt', () => {
    expect(crabHeading(5000 + CRAB_FORWARD_MS, 5000, 1, open)).toBe(-1);
  });

  it('turns round when a trench is ahead', () => {
    expect(crabHeading(100, 0, 1, (h) => h < 0)).toBe(-1);
    expect(crabHeading(CRAB_FORWARD_MS, 0, 1, (h) => h > 0)).toBe(1);
  });
});
