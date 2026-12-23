import { describe, expect, it } from 'vitest';
import { CHARACTERS, HAZARD_HITS, HIT, HP_MAX, type MapId } from '../constants';
import { damagePerHit, hazardDamage, lifeBar } from './health';

const hero = (strong: MapId[], weak: MapId[]) => ({ strong, weak });
const strongOnDesert = hero(['desert'], ['tundra']);

/** Hits of `damage` points a full bar takes before the life is lost. */
const hitsToLoseLife = (damage: number) => Math.ceil(HP_MAX / damage);
/** `n` copies of one segment fill. */
const segs = (n: number, fill: string): string[] => Array.from({ length: n }, () => fill);

describe('damage per hit', () => {
  it('costs 1 on a strong world, 2 on a normal one and 3 on a weak one', () => {
    expect(damagePerHit(strongOnDesert, 'desert')).toBe(1);
    expect(damagePerHit(strongOnDesert, 'cloud')).toBe(2);
    expect(damagePerHit(strongOnDesert, 'tundra')).toBe(3);
  });

  it('makes a hazard cost three hits', () => {
    expect(hazardDamage(strongOnDesert, 'desert')).toBe(3);
    expect(hazardDamage(strongOnDesert, 'cloud')).toBe(6);
    expect(hazardDamage(strongOnDesert, 'tundra')).toBe(9);
  });

  it('gives every hero a strong and a weak world that change the damage', () => {
    for (const c of CHARACTERS) {
      expect(damagePerHit(c, c.strong[0])).toBe(1);
      expect(damagePerHit(c, c.weak[0])).toBe(3);
    }
  });
});

// The table in docs/spec/game-design.md, Damage.
describe('hits to lose a life', () => {
  it.each([
    ['strong', 'desert', 14, 5],
    ['normal', 'cloud', 7, 3],
    ['weak', 'tundra', 5, 2],
  ] as const)('on a %s world: %i enemy hits or %i hazards', (_kind, map, hits, hazards) => {
    expect(hitsToLoseLife(damagePerHit(strongOnDesert, map))).toBe(hits);
    expect(hitsToLoseLife(hazardDamage(strongOnDesert, map))).toBe(hazards);
    expect(HAZARD_HITS).toBe(3);
  });
});

describe('the life bar', () => {
  const fills = (hp: number) => lifeBar(hp).map((s) => s.fill);
  const isLow = (hp: number) => lifeBar(hp).every((s) => s.low);

  it('draws 7 full segments on a full bar', () => {
    expect(fills(HP_MAX)).toEqual(segs(7, 'full'));
    expect(isLow(HP_MAX)).toBe(false);
  });

  it('draws a half segment for an odd number of hit points', () => {
    expect(fills(13)).toEqual([...segs(6, 'full'), 'half']);
    expect(fills(1)).toEqual(['half', ...segs(6, 'empty')]);
  });

  it('stays red at 5 hit points and turns amber, half segment included, at 4 or fewer', () => {
    expect(isLow(5)).toBe(false);
    expect(isLow(4)).toBe(true);
    expect(isLow(1)).toBe(true);
  });

  it('draws an empty bar at 0 or below, and a full one above the maximum', () => {
    expect(fills(0)).toEqual(segs(7, 'empty'));
    expect(fills(-5)).toEqual(segs(7, 'empty'));
    expect(fills(99)).toEqual(segs(7, 'full'));
  });

  it('returns the same array for the same hit points, so the HUD allocates nothing per frame', () => {
    expect(lifeBar(9)).toBe(lifeBar(9));
  });
});

describe("damage in King Karrot's arena", () => {
  it.each(CHARACTERS)('costs $name a normal hit', (hero) => {
    expect(damagePerHit(hero, 'king')).toBe(HIT);
  });
});
