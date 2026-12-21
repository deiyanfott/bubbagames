import { describe, expect, it, vi } from 'vitest';
import { GRAVITY } from '../constants';

// Phaser needs a browser. The boss module the helpers import only extends a sprite class at load.
vi.mock('phaser', () => ({
  default: { Physics: { Arcade: { Sprite: vi.fn() } }, TintModes: { FILL: 1, MULTIPLY: 0 } },
}));

const {
  GUMBALL_BOUNCE_KEEP,
  GUMBALL_PIT_Y,
  GUMBALL_POP_MS,
  bouncedSpeed,
  creamLob,
  gumballBounced,
  gumballRemoval,
  peppermintLob,
  reindeerHeading,
} = await import('./candy');

/** Physics steps at 60 per second that last just over `ms`. */
const stepsFor = (ms: number) => Math.floor((ms * 60) / 1000) + 1;

describe('gumball bounce', () => {
  it('keeps 55 percent of the speed at each bounce, twice', () => {
    const first = bouncedSpeed(1000);
    const second = bouncedSpeed(first);

    expect(GUMBALL_BOUNCE_KEEP).toBe(0.55);
    expect(first).toBeCloseTo(550, 5);
    expect(second).toBeCloseTo(302.5, 5);
  });

  it('counts a bounce when a falling ball starts to rise, and nothing else', () => {
    expect(gumballBounced(600, -330)).toBe(true);
    expect(gumballBounced(600, 700)).toBe(false);
    expect(gumballBounced(-300, -200)).toBe(false);
    expect(gumballBounced(0, -10)).toBe(false);
  });
});

describe('gumball removal', () => {
  it('pops 1200 ms of physics steps after the second bounce, not before', () => {
    expect(gumballRemoval(2, stepsFor(GUMBALL_POP_MS) - 2, false, 300)).toBeNull();
    expect(gumballRemoval(2, stepsFor(GUMBALL_POP_MS), false, 300)).toBe('popped');
  });

  it('does not pop on a ball that has bounced once', () => {
    expect(gumballRemoval(1, 10_000, false, 300)).toBeNull();
    expect(gumballRemoval(0, 10_000, false, 300)).toBeNull();
  });

  it('removes a ball that sinks into the caramel', () => {
    expect(gumballRemoval(0, 0, false, GUMBALL_PIT_Y)).toBeNull();
    expect(gumballRemoval(0, 0, false, GUMBALL_PIT_Y + 1)).toBe('pit');
  });

  it('removes a ball that touches a blocker, before the pit or the pop', () => {
    expect(gumballRemoval(0, 0, true, 300)).toBe('blocker');
    expect(gumballRemoval(2, 10_000, true, GUMBALL_PIT_Y + 50)).toBe('blocker');
  });

  it('reports the pit when the ball sinks as its timer runs out', () => {
    expect(gumballRemoval(2, 10_000, false, GUMBALL_PIT_Y + 50)).toBe('pit');
  });
});

describe('reindeer heading', () => {
  it('keeps charging while there is floor ahead', () => {
    expect(reindeerHeading(1, true)).toBe(1);
    expect(reindeerHeading(-1, true)).toBe(-1);
  });

  it('turns back at a pit edge', () => {
    expect(reindeerHeading(1, false)).toBe(-1);
    expect(reindeerHeading(-1, false)).toBe(1);
  });
});

describe('lobs', () => {
  /** Where a lob lands: x travelled over the flight, and the time it takes to fall back. */
  const flightOf = (vy: number) => (-2 * vy) / GRAVITY;

  it('lands the cream blob at the hero, and the elf peppermint too', () => {
    for (const dx of [-400, -120, 90, 380]) {
      for (const lob of [creamLob(dx, 1), peppermintLob(dx, 1)]) {
        expect(lob.vx * flightOf(lob.vy)).toBeCloseTo(dx, 5);
      }
    }
  });

  it('throws toward the hero', () => {
    expect(Math.sign(creamLob(-300, 1).vx)).toBe(-1);
    expect(Math.sign(peppermintLob(300, 1).vx)).toBe(1);
  });

  it('gives a hero close by an arc and not a flat shot', () => {
    expect(creamLob(10, 1).vy).toBeLessThan(0);
    expect(peppermintLob(0, 1).vy).toBeLessThan(0);
  });

  it('is a lower lob for the cream blob than the peppermint', () => {
    expect(creamLob(200, 1).vy).toBeGreaterThan(peppermintLob(200, 1).vy);
  });

  it('flies faster on a harder difficulty', () => {
    expect(Math.abs(creamLob(400, 1.5).vx)).toBeGreaterThan(Math.abs(creamLob(400, 1).vx));
  });
});
