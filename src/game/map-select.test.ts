import { describe, expect, it } from 'vitest';
import { MAP_ORDER } from '../constants';
import { afterBoss, firstOpenIndex, gameOverChoices, moveCard } from './map-select';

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
  it.each(MAP_ORDER)('offers try again, map select and the title on %s', (map) => {
    expect(gameOverChoices(map)).toEqual(['again', 'select', 'title']);
  });
  it("offers no map select in King Karrot's arena", () => {
    expect(gameOverChoices('king')).toEqual(['again', 'title']);
  });
});

describe('afterBoss', () => {
  it('returns to map select while a world is left', () => {
    expect(afterBoss('desert', MAP_ORDER.slice(0, 5))).toBe('select');
  });
  it('leads to King Karrot once all six are cleared', () => {
    expect(afterBoss('desert', [...MAP_ORDER].reverse())).toBe('king');
  });
  it('leads to Victory after King Karrot, whatever is cleared', () => {
    expect(afterBoss('king', MAP_ORDER)).toBe('victory');
    expect(afterBoss('king', [])).toBe('victory');
  });
});
