import { describe, expect, it } from 'vitest';
import { CHARACTERS, HAZARD_HITS, HIT, HP_MAX, LIFE_SEGMENTS, LOW_HP } from '../constants';
import { damagePerHit, hazardDamage, hitsToLoseLife } from './health';

const hero = (strong: string[], weak: string[]) =>
  ({ strong, weak }) as Parameters<typeof damagePerHit>[0];
const strongOnDesert = hero(['desert'], ['tundra']);

describe('the life bar', () => {
  it('has 7 segments of one normal hit each', () => {
    expect(HP_MAX).toBe(14);
    expect(HIT).toBe(2);
    expect(LIFE_SEGMENTS).toBe(7);
  });

  it('turns amber at 2 segments', () => {
    expect(LOW_HP).toBe(4);
  });
});

describe('damage per hit', () => {
  it('costs 1 on a strong world, 2 on a normal one and 3 on a weak one', () => {
    expect(damagePerHit(strongOnDesert, 'desert')).toBe(1);
    expect(damagePerHit(strongOnDesert, 'cloud')).toBe(HIT);
    expect(damagePerHit(strongOnDesert, 'tundra')).toBe(3);
  });

  it('makes a hazard cost three hits', () => {
    expect(HAZARD_HITS).toBe(3);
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
    ['strong', 1, 14, 5],
    ['normal', 2, 7, 3],
    ['weak', 3, 5, 2],
  ])('on a %s world: %i hp a hit, %i hits or %i hazards', (_kind, perHit, hits, hazards) => {
    expect(hitsToLoseLife(perHit)).toBe(hits);
    expect(hitsToLoseLife(HAZARD_HITS * perHit)).toBe(hazards);
  });
});
