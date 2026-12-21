import { describe, expect, it } from 'vitest';
import { GRAVITY } from '../constants';
import { buildLevel } from './level';
import {
  GUMBALL_BOUNCE_KEEP,
  GUMBALL_PIT_Y,
  GUMBALL_POP_MS,
  GUMBALL_ROLL_SPEED,
  REINDEER_LOOKAHEAD_PX,
  bouncedSpeed,
  creamLob,
  gumballBounced,
  gumballLandingX,
  gumballVelocityX,
  gumballRemoval,
  peppermintLob,
  reindeerFloorAhead,
  reindeerHeading,
} from './candy';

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

describe('gumballLandingX', () => {
  it('lands on the x the warning marks, with no drift', () => {
    expect(gumballLandingX(417)).toBe(417);
  });
});

describe('gumballVelocityX', () => {
  it('stays 0 until the first bounce so the ball falls onto its warning', () => {
    expect(gumballVelocityX(0, 1, 1)).toBe(0);
    expect(gumballVelocityX(0, -1, 1.4)).toBe(0);
  });

  it('rolls toward its direction from the first bounce, scaled by the difficulty', () => {
    expect(gumballVelocityX(1, 1, 1)).toBe(GUMBALL_ROLL_SPEED);
    expect(gumballVelocityX(2, -1, 1.5)).toBe(-GUMBALL_ROLL_SPEED * 1.5);
  });
});

describe('reindeerFloorAhead', () => {
  const def = buildLevel('candy', 3);
  const pit = def.pits[0];
  const pitEnd = pit.x + pit.w;

  it('is true on floor and false once the lookahead reaches the left edge of a pit', () => {
    expect(reindeerFloorAhead(def, pit.x - REINDEER_LOOKAHEAD_PX - 1, 1)).toBe(true);
    expect(reindeerFloorAhead(def, pit.x - REINDEER_LOOKAHEAD_PX + 1, 1)).toBe(false);
  });

  it('is true on floor and false once the lookahead reaches the right edge of a pit', () => {
    expect(reindeerFloorAhead(def, pitEnd + REINDEER_LOOKAHEAD_PX + 1, -1)).toBe(true);
    expect(reindeerFloorAhead(def, pitEnd + REINDEER_LOOKAHEAD_PX - 1, -1)).toBe(false);
  });

  it('looks away from the pit when heading away from it', () => {
    expect(reindeerFloorAhead(def, pit.x - 5, -1)).toBe(true);
    expect(reindeerFloorAhead(def, pitEnd + 5, 1)).toBe(true);
  });

  it('turns a reindeer back at both edges through reindeerHeading', () => {
    const atLeft = pit.x - 10;
    const atRight = pitEnd + 10;

    expect(reindeerHeading(1, reindeerFloorAhead(def, atLeft, 1))).toBe(-1);
    expect(reindeerHeading(-1, reindeerFloorAhead(def, atRight, -1))).toBe(1);
  });
});
