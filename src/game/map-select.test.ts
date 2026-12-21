import { describe, expect, it } from 'vitest';
import { MAP_ORDER } from '../constants';
import { firstOpenIndex, gameOverChoices, moveCard } from './map-select';

describe('firstOpenIndex', () => {
  it('starts on the first world when nothing is cleared', () => {
    expect(firstOpenIndex([])).toBe(0);
  });
  it('skips cleared worlds in any order', () => {
    expect(firstOpenIndex(['tundra', 'desert'])).toBe(MAP_ORDER.indexOf('cloud'));
    expect(firstOpenIndex(['desert', 'cloud'])).toBe(MAP_ORDER.indexOf('tundra'));
  });
  it('falls back to the first card when every world is cleared', () => {
    expect(firstOpenIndex(MAP_ORDER)).toBe(0);
  });
});

describe('moveCard', () => {
  it('wraps left and right inside a row', () => {
    expect(moveCard(0, 'left')).toBe(2);
    expect(moveCard(2, 'right')).toBe(0);
    expect(moveCard(3, 'left')).toBe(5);
    expect(moveCard(5, 'right')).toBe(3);
  });
  it('swaps rows up and down, keeping the column', () => {
    expect(moveCard(1, 'down')).toBe(4);
    expect(moveCard(4, 'down')).toBe(1);
    expect(moveCard(4, 'up')).toBe(1);
    expect(moveCard(0, 'up')).toBe(3);
  });
  it('always lands on a real card', () => {
    for (let i = 0; i < MAP_ORDER.length; i++)
      for (const m of ['left', 'right', 'up', 'down'] as const) {
        const n = moveCard(i, m);
        expect(n).toBeGreaterThanOrEqual(0);
        expect(n).toBeLessThan(MAP_ORDER.length);
      }
  });
});

describe('gameOverChoices', () => {
  it('offers map select on every world', () => {
    for (const m of MAP_ORDER) expect(gameOverChoices(m)).toEqual(['again', 'select', 'title']);
  });
  it('leaves map select out of the King Karrot arena', () => {
    expect(gameOverChoices('king')).toEqual(['again', 'title']);
  });
});
