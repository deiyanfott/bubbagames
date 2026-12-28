import { describe, expect, it } from 'vitest';
import {
  BOSS_LEVEL,
  CHARACTERS,
  BOSS_NAMES,
  COMMON_POWERS,
  LEVELS_PER_MAP,
  MAP_NAMES,
  MAP_ORDER,
  FINAL_MAP,
  difficultyFor,
  powerMs,
  MAP_TITLES,
  NORMAL_LEVELS,
  SPECIAL_COOLDOWN_MS,
  charById,
  jumpPx,
  powerDesc,
  pulseOrbCount,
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

describe('special cooldowns', () => {
  it.each(CHARACTERS.map((c) => c.id))('%s has one positive cooldown', (id) => {
    expect(SPECIAL_COOLDOWN_MS[id]).toBeGreaterThan(0);
  });
});

describe('levels and maps', () => {
  it('has five normal levels then the boss', () => {
    expect(NORMAL_LEVELS).toBe(5);
    expect(BOSS_LEVEL).toBe(6);
    expect(LEVELS_PER_MAP).toBe(BOSS_LEVEL);
  });

  it('plays the released maps in order: Desert, Tundra, Cloud Palace, Coral Reef, Mossvine Wilds, Sugarplum Peaks', () => {
    expect(MAP_ORDER).toEqual(['desert', 'tundra', 'cloud', 'coral', 'forest', 'candy']);
  });

  it('gives every world at least one common power-up and King Karrot none', () => {
    for (const map of MAP_ORDER) expect(COMMON_POWERS[map].length, map).toBeGreaterThan(0);
    expect(COMMON_POWERS.king).toEqual([]);
  });
});

describe('power-up descriptions', () => {
  it('uses the map-specific wording where there is one', () => {
    expect(powerDesc('blue', 'desert')).toBe('Resist lava');
    expect(powerDesc('pink', 'cloud')).toBe('Pass through statues');
    expect(powerDesc('pink', 'coral')).toBe('Pass through seaweed');
    expect(powerDesc('blue', 'coral')).toBe('Resist stings and shocks');
  });

  it('falls back to the general wording', () => {
    expect(powerDesc('rainbow', 'desert')).toBe('Invincible');
    expect(powerDesc('pink', 'desert')).toBe('Pass through blockers');
  });
});

describe('movement stats', () => {
  it('turns higher stats into faster running and higher jumps', () => {
    expect(speedPx(5)).toBeGreaterThan(speedPx(1));
    expect(jumpPx(5)).toBeGreaterThan(jumpPx(1));
  });
});

describe('Coral Reef', () => {
  it('names the boss and starts with pink, then blue, with blue first in the list', () => {
    expect(BOSS_NAMES.coral).toBe('THE DRIFTLIGHT EMPRESS');
    expect(COMMON_POWERS.coral).toEqual(['blue', 'pink']);
  });

  it('gives the Penguin a swim speed of 4 and the Mermaid 5', () => {
    expect(charById('penguin').waterSpeed).toBe(4);
    expect(speedPx(charById('penguin').waterSpeed ?? 0)).toBe(330);
    expect(charById('mermaid').waterSpeed).toBe(5);
  });

  it('sends 8 shock orbs, or 12 below half health', () => {
    expect(pulseOrbCount(false)).toBe(8);
    expect(pulseOrbCount(true)).toBe(12);
  });
});

describe('Mossvine Wilds', () => {
  it('is the map id forest, named Mossvine Wilds, and comes after the Coral Reef', () => {
    expect(MAP_ORDER.at(-2)).toBe('forest');
    expect(MAP_NAMES.forest).toBe('MOSSVINE WILDS');
    expect(MAP_TITLES.forest).toBe('Mossvine Wilds');
  });

  it('names the boss and lists blue first, so pink is the level 1 starter and blue is in the arena', () => {
    expect(BOSS_NAMES.forest).toBe('THE BABOON KING');
    expect(COMMON_POWERS.forest).toEqual(['blue', 'pink']);
  });

  it('describes what pink and blue do there', () => {
    expect(powerDesc('pink', 'forest')).toBe('Pass through boulders');
    expect(powerDesc('blue', 'forest')).toBe('Resist falling things');
  });

  it('keeps the Ant and Elfvis strong and the Penguin and Santa weak there', () => {
    expect(charById('ant').strong).toContain('forest');
    expect(charById('elfvis').strong).toContain('forest');
    expect(charById('penguin').weak).toContain('forest');
    expect(charById('santa').weak).toContain('forest');
  });
});

describe('Sugarplum Peaks', () => {
  it('is the map id candy, named Sugarplum Peaks, and comes last after Mossvine Wilds', () => {
    expect(MAP_ORDER.at(-1)).toBe('candy');
    expect(MAP_NAMES.candy).toBe('SUGARPLUM PEAKS');
    expect(MAP_TITLES.candy).toBe('Sugarplum Peaks');
  });

  it('names the boss and lists blue first, so pink is the level 1 starter and blue is in the arena', () => {
    expect(BOSS_NAMES.candy).toBe('THE GINGERBREAD NUTCRACKER');
    expect(COMMON_POWERS.candy).toEqual(['blue', 'pink']);
  });

  it('describes what pink and blue do there', () => {
    expect(powerDesc('pink', 'candy')).toBe('Pass through peppermint canes');
    expect(powerDesc('blue', 'candy')).toBe('Gain sweets resistance');
  });

  it('never shows the word candy to players', () => {
    for (const text of [MAP_NAMES.candy, MAP_TITLES.candy, BOSS_NAMES.candy])
      expect(text.toLowerCase()).not.toContain('candy');
    expect(powerDesc('pink', 'candy').toLowerCase()).not.toContain('candy');
    expect(powerDesc('blue', 'candy').toLowerCase()).not.toContain('candy');
  });
});

describe("King Karrot's map", () => {
  const chosen = ['easy', 'normal', 'hard'] as const;

  it('is never in MAP_ORDER', () => {
    expect(FINAL_MAP).toBe('king');
    expect(MAP_ORDER).not.toContain(FINAL_MAP);
  });

  it('writes his name in full', () => {
    expect(BOSS_NAMES.king).toBe('KING KARROT');
  });

  it('titles his map Last Fight', () => {
    expect(MAP_TITLES.king).toBe('Last Fight');
  });

  it('makes no hero strong or weak', () => {
    for (const c of CHARACTERS) {
      expect(c.strong, c.id).not.toContain(FINAL_MAP);
      expect(c.weak, c.id).not.toContain(FINAL_MAP);
    }
  });

  it.each(chosen)('plays on hard when %s was chosen', (difficulty) => {
    expect(difficultyFor(FINAL_MAP, difficulty)).toBe('hard');
  });

  it.each(chosen)('leaves a world on %s', (difficulty) => {
    for (const map of MAP_ORDER) expect(difficultyFor(map, difficulty)).toBe(difficulty);
  });

  it('cuts rainbow to 10 seconds in his arena only', () => {
    expect(powerMs('rainbow', FINAL_MAP)).toBe(10000);
    for (const map of MAP_ORDER) expect(powerMs('rainbow', map), map).toBe(30000);
  });

  it('gives a silver orb the same length as rainbow in his arena', () => {
    expect(powerMs('silver', FINAL_MAP)).toBe(10000);
    expect(powerMs('silver', FINAL_MAP)).toBe(powerMs('rainbow', FINAL_MAP));
  });

  it('leaves the other power-ups at their usual length', () => {
    expect(powerMs('pink', FINAL_MAP)).toBe(10000);
    expect(powerMs('blue', 'desert')).toBe(10000);
  });
});
