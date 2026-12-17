import { describe, expect, it } from 'vitest';
import {
  GRAVITY,
  GROUND_Y,
  SWIM_LANE_FLOOR_GAP,
  SWIM_LANE_MIN_Y,
  charById,
  jumpPx,
  speedPx,
} from '../constants';
import {
  isFullyUnderwater,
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
