import { describe, expect, it } from 'vitest';
import {
  GRAVITY,
  DIFFICULTIES,
  GROUND_Y,
  JELLY_BEAT_MS,
  JELLY_FLOOR_GAP_PX,
  JELLY_HALF_HEIGHT_PX,
  JELLY_PULSE_MS,
  JELLY_SPAWN_Y,
  PULL_DEAD_ZONE_PX,
  SEA_SURFACE_Y,
  SWIM_LANE_FLOOR_GAP,
  SWIM_LANE_MIN_Y,
  charById,
  jumpPx,
  speedPx,
} from '../constants';
import {
  isFullyUnderwater,
  jellyPulsesAtBeat,
  jellyVelocityY,
  pullDir,
  sinkCap,
  strokeSpeed,
  swimGravityY,
  swimLaneY,
  swimSpeed,
} from './swim';

describe('swim speed', () => {
  it('uses the hero swim stat when it has one, in lakes and in the reef', () => {
    expect(swimSpeed(charById('mermaid'), 'coral')).toBe(375);
    expect(swimSpeed(charById('penguin'), 'coral')).toBe(330);
    expect(swimSpeed(charById('penguin'), 'desert')).toBe(330);
  });

  it('slows other heroes to 70% of land speed in the reef and 55% in a lake', () => {
    expect(swimSpeed(charById('santa'), 'coral')).toBeCloseTo(168);
    expect(swimSpeed(charById('fairy'), 'coral')).toBeCloseTo(231);
    expect(swimSpeed(charById('ant'), 'coral')).toBeCloseTo(199.5);
    expect(swimSpeed(charById('santa'), 'desert')).toBeCloseTo(speedPx(2) * 0.55);
  });

  it('keeps the reef swim of every hero faster than a lake swim', () => {
    for (const c of ['ant', 'fairy', 'elfvis', 'santa'] as const)
      expect(swimSpeed(charById(c), 'coral')).toBeGreaterThan(swimSpeed(charById(c), 'desert'));
  });
});

describe('strokes', () => {
  it('is always the plain stroke in the reef, even right at the top', () => {
    expect(strokeSpeed('coral', true, jumpPx(5))).toBe(-330);
    expect(strokeSpeed('coral', false, jumpPx(5))).toBe(-330);
  });

  it('leaps out of a lake near its surface and strokes below it', () => {
    expect(strokeSpeed('desert', true, 600)).toBe(-570);
    expect(strokeSpeed('desert', false, 600)).toBe(-330);
  });
});

describe('sinking', () => {
  it('cancels 75% of gravity in calm water and sinks at most 170 px/s', () => {
    expect(GRAVITY + swimGravityY(false)).toBe(375);
    expect(sinkCap(false)).toBe(170);
  });

  it('doubles net gravity and lifts the sink cap to 280 px/s in an undertow surge', () => {
    expect(GRAVITY + swimGravityY(true)).toBe(750);
    expect(sinkCap(true)).toBe(280);
  });
});

describe('where swimming applies', () => {
  it('is everywhere in the reef only', () => {
    expect(isFullyUnderwater('coral')).toBe(true);
    for (const m of ['desert', 'tundra', 'cloud', 'forest', 'candy'] as const)
      expect(isFullyUnderwater(m)).toBe(false);
  });

  it('keeps swimming enemy spawns between the HUD and the floor', () => {
    expect(swimLaneY(0)).toBe(SWIM_LANE_MIN_Y);
    expect(swimLaneY(1000)).toBe(GROUND_Y - SWIM_LANE_FLOOR_GAP);
    expect(swimLaneY(250)).toBe(250);
  });
});

describe('box jellyfish', () => {
  const heroY = GROUND_Y - 60;
  const STEP = 16;

  /** Steps the jelly as the enemy does: one pulse decision per beat, kept for the whole pulse. */
  function simulate(enemySpeed: number, ms: number, onBeat?: (start: number, end: number) => void) {
    const beatMs = JELLY_BEAT_MS / enemySpeed;
    let y = JELLY_SPAWN_Y;
    let beat = -1;
    let pulse = false;
    let beatStartY = y;
    let nearAt = -1;
    let minY = y;
    let maxYAfterNear = -Infinity;
    let minYAfterNear = Infinity;
    let lowestTop = Infinity;
    for (let t = 0; t < ms; t += STEP) {
      const b = Math.floor(t / beatMs);
      if (b !== beat) {
        if (t > 0) onBeat?.(beatStartY, y);
        beat = b;
        beatStartY = y;
        pulse = jellyPulsesAtBeat(y, heroY);
      }
      const pulsing = pulse && t % beatMs < JELLY_PULSE_MS;
      y += (jellyVelocityY(y, heroY, pulsing, enemySpeed) * STEP) / 1000;
      minY = Math.min(minY, y);
      lowestTop = Math.min(lowestTop, y - JELLY_HALF_HEIGHT_PX);
      if (nearAt < 0 && Math.abs(y - heroY) < 40) nearAt = t;
      if (nearAt >= 0) {
        maxYAfterNear = Math.max(maxYAfterNear, y);
        minYAfterNear = Math.min(minYAfterNear, y);
      }
    }
    return { nearAt, maxYAfterNear, minYAfterNear, lowestTop };
  }

  for (const [name, diff] of Object.entries(DIFFICULTIES)) {
    describe(name, () => {
      const speed = diff.enemySpeed;

      it('sinks on every beat that starts above the hero', () => {
        let checked = 0;
        simulate(speed, 15000, (start, end) => {
          if (start < heroY - 50) {
            expect(end).toBeGreaterThan(start);
            checked++;
          }
        });
        expect(checked).toBeGreaterThan(0);
      });

      it('reaches the hero within 15 s and then stays within 60 px above it', () => {
        const r = simulate(speed, 30000);
        expect(r.nearAt).toBeGreaterThanOrEqual(0);
        expect(r.nearAt).toBeLessThan(15000);
        expect(r.maxYAfterNear).toBeLessThanOrEqual(heroY + 1);
        expect(r.minYAfterNear).toBeGreaterThanOrEqual(heroY - 60);
      });

      it('never lifts its top above the sea surface or its spawn height', () => {
        // The spawn height (y 110) puts the top a little above the surface line, as designed.
        const limit = Math.min(SEA_SURFACE_Y, JELLY_SPAWN_Y - JELLY_HALF_HEIGHT_PX);
        expect(simulate(speed, 30000).lowestTop).toBeGreaterThanOrEqual(limit);
      });
    });
  }

  it('rises toward a hero 100 px above it', () => {
    const y = heroY + 100 > GROUND_Y - JELLY_FLOOR_GAP_PX ? heroY : heroY + 100;
    expect(jellyPulsesAtBeat(y, heroY)).toBe(true);
    expect(jellyVelocityY(y, heroY, true, 1)).toBeLessThan(0);
  });

  it('holds its depth when level with the hero and not pulsing', () => {
    expect(jellyVelocityY(heroY, heroY, false, 1)).toBe(0);
  });

  it('does not pulse when above the hero and sinks, scaled by enemy speed', () => {
    expect(jellyPulsesAtBeat(heroY - 80, heroY)).toBe(false);
    expect(jellyVelocityY(heroY - 80, heroY, false, 1.5)).toBeCloseTo(60);
  });

  it('stops sinking within the floor gap', () => {
    const y = GROUND_Y - JELLY_FLOOR_GAP_PX + 1;
    expect(jellyVelocityY(y, y + 50, false, 1)).toBe(0);
  });

  it('does not pulse into the sea surface', () => {
    expect(jellyVelocityY(SEA_SURFACE_Y + JELLY_HALF_HEIGHT_PX, 300, true, 1)).toBe(0);
  });
});

describe('Empress pull direction', () => {
  it('pushes right for a hero to her left and left for a hero to her right', () => {
    expect(pullDir(1000, 600)).toBe(1);
    expect(pullDir(1000, 1400)).toBe(-1);
  });

  it('pushes neither way within the dead zone', () => {
    expect(pullDir(1000, 1000)).toBe(0);
    expect(pullDir(1000, 1000 + PULL_DEAD_ZONE_PX)).toBe(0);
    expect(pullDir(1000, 1000 - PULL_DEAD_ZONE_PX)).toBe(0);
    expect(pullDir(1000, 1000 + PULL_DEAD_ZONE_PX + 1)).toBe(-1);
  });
});
