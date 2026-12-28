import { describe, expect, it } from 'vitest';
import { COMMON_POWERS, MAP_ORDER } from '../constants';
import { ENEMY_DROPS, PUZZLE_REWARDS, rollDrop } from './drops';

/** Gives the listed values in turn, then fails, so a test shows how many rolls were used. */
const rolls = (...values: number[]) => {
  const left = [...values];
  return () => {
    const next = left.shift();
    if (next === undefined) throw new Error('More rolls than expected');
    return next;
  };
};

describe.each(MAP_ORDER)('drops on %s', (map) => {
  const commons = COMMON_POWERS[map];

  it.each([
    ['a beaten enemy', ENEMY_DROPS, 0.0999],
    ['a solved puzzle', PUZZLE_REWARDS, 0.6999],
  ] as const)('gives every common power-up of the world for %s', (_name, table, lastCommon) => {
    const given = commons.map((_, i) => rollDrop(map, table, rolls(0, i / commons.length)));

    expect(given).toEqual(commons);
    expect(rollDrop(map, table, rolls(lastCommon, 0.999999))).toBe(commons.at(-1));
  });

  it.each([
    [0.1, 'gold'],
    [0.1199, 'gold'],
    [0.12, 'rainbow'],
    [0.1269, 'rainbow'],
    [0.127, null],
    [0.999999, null],
  ])('a beaten enemy: roll %f gives %s', (roll, drop) => {
    expect(rollDrop(map, ENEMY_DROPS, rolls(roll))).toBe(drop);
  });

  it.each([
    [0.7, 'gold'],
    [0.8999, 'gold'],
    [0.9, 'rainbow'],
    [0.999999, 'rainbow'],
  ])('a solved puzzle: roll %f gives %s', (roll, drop) => {
    expect(rollDrop(map, PUZZLE_REWARDS, rolls(roll))).toBe(drop);
  });

  it('never gives a heal or a silver orb, which only King Karrot places', () => {
    for (const table of [ENEMY_DROPS, PUZZLE_REWARDS]) {
      for (let roll = 0; roll < 1; roll += 0.001) {
        const drop = rollDrop(map, table, () => roll);
        expect(['heal', 'fullheal', 'silver']).not.toContain(drop);
      }
    }
  });
});

it('drops no common power-up in the arena of King Karrot, which has none', () => {
  expect(rollDrop('king', ENEMY_DROPS, rolls(0))).toBeNull();
});
