// How much a hit costs, and how the life bar looks, by the rules in docs/spec/game-design.md
// (Damage, Life bar drawing). Kept out of GameScene so the rules can be unit tested.
import {
  HAZARD_HITS,
  HIT,
  HP_MAX,
  LIFE_SEGMENTS,
  LOW_HP,
  STRONG_HIT,
  WEAK_HIT,
  type CharDef,
  type MapId,
} from '../constants';

/** Hit points one enemy hit or enemy shot costs, by how the hero fares on this world. */
export function damagePerHit(hero: Pick<CharDef, 'strong' | 'weak'>, map: MapId): number {
  if (hero.strong.includes(map)) return STRONG_HIT;
  if (hero.weak.includes(map)) return WEAK_HIT;
  return HIT;
}

/** Hit points a hazard (lava, a pit, broken ice, falling off the world) costs. */
export function hazardDamage(hero: Pick<CharDef, 'strong' | 'weak'>, map: MapId): number {
  return HAZARD_HITS * damagePerHit(hero, map);
}

/** One segment of the HUD life bar. */
export interface LifeSegment {
  readonly fill: 'full' | 'half' | 'empty';
  /** Drawn amber instead of red, because the bar is at `LOW_HP` or below. */
  readonly low: boolean;
}

function buildBar(hp: number): readonly LifeSegment[] {
  const low = hp <= LOW_HP;
  return Array.from({ length: LIFE_SEGMENTS }, (_, i) => {
    const left = hp - i * HIT;
    const fill = left >= HIT ? 'full' : left > 0 ? 'half' : 'empty';
    return { fill, low };
  });
}

// Every bar the HUD can show, built once. The HUD redraws every frame, so it must not allocate.
const BARS = Array.from({ length: HP_MAX + 1 }, (_, hp) => buildBar(hp));

/** The life bar's segments for `hp` hit points, clamped to 0 to `HP_MAX`. The same array each call. */
export function lifeBar(hp: number): readonly LifeSegment[] {
  const i = Math.min(HP_MAX, Math.max(0, Math.round(hp)));
  // i is clamped to 0 to HP_MAX, and BARS has an entry for each of those.
  return BARS[i];
}
