// How much a hit costs, by how the hero fares on the current world
// (docs/spec/game-design.md, Damage). Kept out of GameScene so the rules can be unit tested.
import { HAZARD_HITS, HIT, HP_MAX, type CharDef, type MapId } from '../constants';

/** Hit points one enemy hit or enemy shot costs: 1 on a strong world, 3 on a weak one, else 2. */
export function damagePerHit(hero: Pick<CharDef, 'strong' | 'weak'>, map: MapId): number {
  if (hero.strong.includes(map)) return 1;
  if (hero.weak.includes(map)) return 3;
  return HIT;
}

/** Hit points a hazard (lava, a pit, broken ice, falling off the world) costs. */
export function hazardDamage(hero: Pick<CharDef, 'strong' | 'weak'>, map: MapId): number {
  return HAZARD_HITS * damagePerHit(hero, map);
}

/** How many hits of `damage` points a full life bar takes before the life is lost. */
export function hitsToLoseLife(damage: number): number {
  return Math.ceil(HP_MAX / damage);
}
