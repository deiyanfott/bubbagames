import { describe, expect, it } from 'vitest';
import {
  BOSS_LEVEL,
  CHARACTERS,
  COMMON_POWERS,
  LEVELS_PER_MAP,
  MAP_ORDER,
  NORMAL_LEVELS,
  charById,
  jumpPx,
  powerDesc,
  speedPx,
} from './constants';
import type { CharId } from './constants';

describe('heroes', () => {
  it('has six heroes with unique ids', () => {
    const ids = CHARACTERS.map((c) => c.id);
    expect(ids).toHaveLength(6);
    expect(new Set(ids).size).toBe(6);
  });

  it.each(CHARACTERS.map((c) => [c.id, c] as const))(
    '%s is strong in 2 maps and weak in 2, never both',
    (_id, c) => {
      expect(c.strong).toHaveLength(2);
      expect(c.weak).toHaveLength(2);
      expect(c.strong.filter((m) => c.weak.includes(m))).toEqual([]);
    },
  );

  it.each(CHARACTERS.map((c) => [c.id, c] as const))('%s has stats from 1 to 5', (_id, c) => {
    for (const stat of [c.speed, c.jump, c.attack]) {
      expect(stat).toBeGreaterThanOrEqual(1);
      expect(stat).toBeLessThanOrEqual(5);
    }
  });

  it('finds a hero by id', () => {
    expect(charById('santa').name).toBe('SANTA');
  });

  it('explains an unknown hero id instead of returning nothing', () => {
    expect(() => charById('dragon' as CharId)).toThrow('Unknown hero id: dragon');
  });
});

describe('levels and maps', () => {
  it('has five normal levels then the boss', () => {
    expect(NORMAL_LEVELS).toBe(5);
    expect(BOSS_LEVEL).toBe(6);
    expect(LEVELS_PER_MAP).toBe(BOSS_LEVEL);
  });

  it('plays the released maps in order: Desert, Tundra, Cloud Palace', () => {
    expect(MAP_ORDER).toEqual(['desert', 'tundra', 'cloud']);
  });

  it('gives every map at least one common power-up', () => {
    for (const powers of Object.values(COMMON_POWERS)) expect(powers.length).toBeGreaterThan(0);
  });
});

describe('power-up descriptions', () => {
  it('uses the map-specific wording where there is one', () => {
    expect(powerDesc('blue', 'desert')).toBe('Resist lava');
    expect(powerDesc('pink', 'cloud')).toBe('Pass through statues');
  });

  it('falls back to the general wording', () => {
    expect(powerDesc('rainbow', 'desert')).toBe('Invincible');
    expect(powerDesc('pink', 'coral')).toBe('Pass through blockers');
  });
});

describe('movement stats', () => {
  it('turns higher stats into faster running and higher jumps', () => {
    expect(speedPx(5)).toBeGreaterThan(speedPx(1));
    expect(jumpPx(5)).toBeGreaterThan(jumpPx(1));
  });
});
