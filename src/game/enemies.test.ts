import { describe, expect, it, vi } from 'vitest';
import { jumpPx, GRAVITY } from '../constants';

// Phaser needs a browser. The enemy module only extends a sprite class at load time.
vi.mock('phaser', () => ({
  default: { Physics: { Arcade: { Sprite: vi.fn() } } },
}));

const { enemyBody, isBlocker } = await import('./enemies');

/** Peak height of the lowest jump of any hero (jump stat 2), about 136 px. */
const LOWEST_JUMP_PX = jumpPx(2) ** 2 / (2 * GRAVITY);

describe('blockers', () => {
  it('treats seals, statues, seaweed, boulders and candy canes as blockers, and others as not', () => {
    for (const kind of ['seal', 'statue', 'seaweed', 'boulder', 'candycane'])
      expect(isBlocker(kind)).toBe(true);
    for (const kind of ['flytrap', 'fireant', 'branch', 'chimp', 'gumball', 'creamshooter'])
      expect(isBlocker(kind)).toBe(false);
  });

  it.each(['seal', 'statue', 'boulder', 'candycane'] as const)(
    'the %s hitbox is lower than the lowest jump, so every hero can jump it',
    (kind) => {
      expect(enemyBody(kind)[1]).toBeLessThan(LOWEST_JUMP_PX);
    },
  );

  it('makes the boulder about 60 by 60 px and wider than the statue', () => {
    expect(enemyBody('boulder').slice(0, 2)).toEqual([60, 60]);
    expect(enemyBody('boulder')[0]).toBeGreaterThan(enemyBody('statue')[0]);
  });

  it('keeps every fire ant tall enough for any attack that hits a scorpion', () => {
    expect(enemyBody('fireant')[1]).toBeGreaterThanOrEqual(enemyBody('scorpion')[1]);
  });
});
