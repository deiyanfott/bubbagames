import { describe, expect, it } from 'vitest';
import { HP_MAX, MAP_ORDER, W, type MapId } from '../constants';
import {
  KING_HP,
  KING_PHASE_PERCENTS,
  MINI_HP,
  MINI_QUEUES,
  bossWorld,
  crossesHalf,
  farWallX,
  healedHp,
  hitKing,
  miniOrder,
  phaseThreshold,
  placesRainbow,
  rootWarnMs,
  rootXs,
  shotCount,
} from './king';

describe("King Karrot's health", () => {
  it('has 195 hp and his mini bosses 26', () => {
    expect([KING_HP, MINI_HP]).toEqual([195, 26]);
  });

  it('starts the phases at 166, 137, 108, 78, 49 and 20 hp', () => {
    const thresholds = KING_PHASE_PERCENTS.map((_, i) => phaseThreshold(KING_HP, i));

    expect(thresholds).toEqual([166, 137, 108, 78, 49, 20]);
  });

  it('takes 7.5 from a 10 hp hit', () => {
    expect(hitKing(195, 10, KING_HP, 0)).toEqual({ hp: 187.5, startsPhase: false });
  });

  it.each([0, 1, 2, 3, 4, 5])('stops a huge hit at the threshold of phase index %i', (i) => {
    const hit = hitKing(phaseThreshold(KING_HP, i) + 1, 999, KING_HP, i);

    expect(hit).toEqual({ hp: phaseThreshold(KING_HP, i), startsPhase: true });
  });

  it('starts a phase on a hit that lands exactly on its threshold', () => {
    expect(hitKing(172, 8, KING_HP, 0)).toEqual({ hp: 166, startsPhase: true });
  });

  it('can be beaten once all six phases have started', () => {
    const hit = hitKing(20, 999, KING_HP, 6);

    expect(hit.hp).toBeLessThanOrEqual(0);
    expect(hit.startsPhase).toBe(false);
  });

  it('crosses half health only once', () => {
    expect(crossesHalf(108, 97, KING_HP)).toBe(true);
    expect(crossesHalf(97, 90, KING_HP)).toBe(false);
    expect(crossesHalf(120, 108, KING_HP)).toBe(false);
  });
});

describe('mini bosses', () => {
  it('come in the order the worlds were cleared', () => {
    const cleared: MapId[] = ['candy', 'desert', 'coral', 'cloud', 'forest', 'tundra'];

    expect(miniOrder(cleared)).toEqual([
      'nutcracker',
      'lavaboss',
      'empress',
      'stormking',
      'baboon',
      'queen',
    ]);
  });

  it('fill in the rest in map order when the dev URL starts with fewer cleared', () => {
    expect(miniOrder(['coral'])).toEqual([
      'empress',
      'lavaboss',
      'queen',
      'stormking',
      'baboon',
      'nutcracker',
    ]);
  });

  it.each(MAP_ORDER)('know that the boss of %s comes from it', (map) => {
    expect(bossWorld(miniOrder([map])[0])).toBe(map);
  });

  it('give King Karrot his own world', () => {
    expect(bossWorld('karrot')).toBe('king');
  });

  it('keep only their two moves, in order', () => {
    expect(MINI_QUEUES).toEqual({
      lavaboss: ['throw', 'walk'],
      queen: ['dash', 'shoot'],
      stormking: ['drift', 'bolts'],
      empress: ['drift', 'pulse'],
      baboon: ['toss', 'pound'],
      nutcracker: ['run', 'crack'],
    });
  });

  it('fire half the full count, rounded up, even when a full boss would rage', () => {
    expect(shotCount(3, 5, true, true)).toBe(2);
    expect(shotCount(3, 5, true, false)).toBe(5);
    expect(shotCount(3, 5, false, false)).toBe(3);
  });

  it('appear by the wall farther from the hero', () => {
    expect(farWallX(W / 2 - 1)).toBe(W - 100);
    expect(farWallX(W / 2)).toBe(100);
  });
});

describe('roots', () => {
  it("bursts 3 roots, the first at the hero's x, and 5 in rage", () => {
    expect(rootXs(false, 300, () => 0.5)).toEqual([300, W / 2, W / 2]);
    expect(rootXs(true, 300)).toHaveLength(5);
  });

  it('warns for 800 ms plus 150 ms a root', () => {
    expect([0, 1, 4].map(rootWarnMs)).toEqual([800, 950, 1400]);
  });
});

describe('heals and rainbows', () => {
  it('adds 6 hp with a small heal, capped at a full bar', () => {
    expect(healedHp('heal', 4)).toBe(10);
    expect(healedHp('heal', 11)).toBe(HP_MAX);
  });

  it('refills the bar with a full heal', () => {
    expect(healedHp('fullheal', 1)).toBe(HP_MAX);
  });

  it.each(['heal', 'fullheal'] as const)('leaves a %s lying at a full bar', (kind) => {
    expect(healedHp(kind, HP_MAX)).toBeNull();
  });

  it('places a rainbow as the mini bosses of phases 2, 4 and 6 appear', () => {
    const phases = [1, 2, 3, 4, 5, 6].filter((phase) => placesRainbow(phase, false));

    expect(phases).toEqual([2, 4, 6]);
  });

  it('places no rainbow while one is waiting', () => {
    expect(placesRainbow(2, true)).toBe(false);
  });
});
