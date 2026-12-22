// King Karrot's rules (docs/spec/game-design.md, King Karrot), kept apart from Phaser so unit
// tests reach them. His moves are played by `Boss` in bosses.ts.
import {
  DIFFICULTIES,
  GROUND_Y,
  HP_MAX,
  MAP_ORDER,
  W,
  type Difficulty,
  type MapId,
} from '../constants';
import { log } from '../log';
import type { BossKind, BossMove } from './bosses';
import { WORLD_BOSS, type Plat } from './level';

/** How long the reveal's first banner shows before his name, in ms. */
export const REVEAL_MS = 1400;

/** A world boss, which King Karrot's arena brings back as a mini boss. */
export type PastBoss = Exclude<BossKind, 'karrot'>;

const HARD_BOSS_HP = DIFFICULTIES.hard.bossHp;
/** His health: 150 on hard. His arena is always hard. */
export const KING_HP = Math.round(150 * HARD_BOSS_HP);
/** A mini boss's health. */
export const MINI_HP = Math.round(20 * HARD_BOSS_HP);
/** The share of each hit that gets through his passive damage reduction. */
export const KING_DAMAGE_SHARE = 0.75;
/** He calls a mini boss when his health first falls to each of these percentages. */
export const KING_PHASE_PERCENTS: readonly number[] = [85, 70, 55, 40, 25, 10];

/** The health that starts phase `index` (0 to 5), rounded up. */
export function phaseThreshold(maxHp: number, index: number): number {
  return Math.ceil((maxHp * KING_PHASE_PERCENTS[index]) / 100);
}

/**
 * One hit on King Karrot. The damage is reduced, and a hit that would take him past the next
 * phase threshold stops at it, so a strong hit can't skip a phase. `phasesStarted` is how many
 * phases have begun. `startsPhase` says this hit begins the next one.
 */
export function hitKing(
  hp: number,
  amount: number,
  maxHp: number,
  phasesStarted: number,
): { hp: number; startsPhase: boolean } {
  const left = hp - amount * KING_DAMAGE_SHARE;
  if (phasesStarted >= KING_PHASE_PERCENTS.length) return { hp: left, startsPhase: false };
  const threshold = phaseThreshold(maxHp, phasesStarted);
  if (left > threshold) return { hp: left, startsPhase: false };
  return { hp: threshold, startsPhase: true };
}

/** True for the one hit that first takes him below half health, which places the full heal. */
export function crossesHalf(before: number, after: number, maxHp: number): boolean {
  return before >= maxHp / 2 && after < maxHp / 2;
}

/**
 * The mini bosses in phase order: the bosses of the worlds in the order they were first cleared.
 * A real King Karrot fight has all six cleared. The dev URL can start one with fewer, so the
 * rest follow in map order.
 */
export function miniOrder(cleared: readonly MapId[]): PastBoss[] {
  const maps = new Set([...cleared, ...MAP_ORDER]);
  // `cleared` only holds worlds (save.ts), and no world's boss is King Karrot.
  return [...maps].map((map) => WORLD_BOSS[map] as PastBoss);
}

/** The world a mini boss comes from, for its name and bar colour. */
export function bossWorld(boss: BossKind): MapId {
  return MAP_ORDER.find((map) => WORLD_BOSS[map] === boss) ?? 'king';
}

/** The two moves each mini boss keeps, in order. */
export const MINI_QUEUES: Readonly<Record<PastBoss, readonly BossMove[]>> = {
  lavaboss: ['throw', 'walk'],
  queen: ['dash', 'shoot'],
  stormking: ['drift', 'bolts'],
  empress: ['drift', 'pulse'],
  baboon: ['toss', 'pound'],
  nutcracker: ['run', 'crack'],
};

/** What a mini boss's shot keys start with, which sets them apart from King Karrot's own. */
export const MINI_SHOT_PREFIX = 'mini_';

/**
 * True for a shot King Karrot's body stops: any mini boss's shot, shielded or not. His own shots
 * leave him freely.
 */
export function stopsAtKing(shotKey: string): boolean {
  return shotKey.startsWith(MINI_SHOT_PREFIX);
}

/** Orbs in the mini Driftlight Empress's pulse. */
export const MINI_PULSE_ORBS = 6;

/**
 * How many shots a move fires. A mini boss fires half the full count, rounded up, and never
 * rages.
 */
export function shotCount(full: number, raged: number, rage: boolean, mini: boolean): number {
  if (mini) return Math.ceil(full / 2);
  return rage ? raged : full;
}

/** The x a mini boss appears at: by the wall farther from the hero. */
export function farWallX(heroX: number): number {
  const inset = 100;
  return heroX < W / 2 ? W - inset : inset;
}

/** Where the roots burst: one at the hero's x and the rest anywhere, 3 or 5 in rage. */
export function rootXs(rage: boolean, heroX: number, random: () => number = Math.random): number[] {
  const count = rage ? 5 : 3;
  const xs = [heroX];
  for (let i = 1; i < count; i++) xs.push(60 + random() * (W - 120));
  return xs;
}

/** How long root `i`'s ground warning lasts before it bursts, in ms. */
export function rootWarnMs(i: number): number {
  return 800 + i * 150;
}

/** True when a rainbow goes on the shelf as the mini boss of this phase (1 to 6) appears. */
export function placesRainbow(phase: number, rainbowWaiting: boolean): boolean {
  return phase % 2 === 0 && !rainbowWaiting;
}

/** Health a small heal restores: three segments. */
export const SMALL_HEAL_HP = 6;

/**
 * The hero's health after a heal pickup, or null at a full bar, where the pickup stays for
 * later.
 */
export function healedHp(kind: 'heal' | 'fullheal', hp: number): number | null {
  if (hp >= HP_MAX) return null;
  return kind === 'fullheal' ? HP_MAX : Math.min(HP_MAX, hp + SMALL_HEAL_HP);
}

/** What the arena's item timer can place. */
export type ArenaItem = 'heal' | 'fullheal' | 'rainbow';

/** When the item timer first places something, in ms of game time from the start of the arena. */
export const TIMED_ITEM_FIRST_MS = 8000;
/** The shortest gap between two timed items, in ms. */
export const TIMED_ITEM_GAP_MIN_MS = 8000;
/** The longest gap between two timed items, in ms. */
export const TIMED_ITEM_GAP_MAX_MS = 12000;
/** The timer places nothing while this many items or more are waiting. */
export const TIMED_ITEM_MAX_WAITING = 3;
/** How often each kind is picked, as shares of 100. */
export const TIMED_ITEM_SHARES: Readonly<Record<ArenaItem, number>> = {
  heal: 65,
  rainbow: 20,
  fullheal: 15,
};

/** A random gap before the next timed item, in ms. */
export function timedGapMs(random: () => number = Math.random): number {
  return TIMED_ITEM_GAP_MIN_MS + random() * (TIMED_ITEM_GAP_MAX_MS - TIMED_ITEM_GAP_MIN_MS);
}

/**
 * The kind of item the timer places, or null when enough are waiting already. With
 * `rainbowBlocked` (one is waiting or running on the hero) only the two heals are picked from.
 */
export function timedItemKind(
  waiting: number,
  rainbowBlocked: boolean,
  random: () => number = Math.random,
): ArenaItem | null {
  if (waiting >= TIMED_ITEM_MAX_WAITING) return null;
  const { heal, rainbow, fullheal } = TIMED_ITEM_SHARES;
  const rainbowShare = rainbowBlocked ? 0 : rainbow;
  const roll = random() * (heal + rainbowShare + fullheal);
  if (roll < heal) return 'heal';
  return roll < heal + rainbowShare ? 'rainbow' : 'fullheal';
}

/** How far a waiting item's centre sits above its floor or shelf. */
const ITEM_RISE_PX = 19;
/** Half the width of the widest power-up, so an item never hangs off a shelf end. */
const ITEM_HALF_PX = 18;
/** Least sideways distance between two items on one surface, so neither hides the other. */
export const ITEM_GAP_PX = 40;
/** An item is not placed this close to the hero, sideways and up or down, so it isn't taken by accident. */
export const HERO_GAP_X_PX = 60;
export const HERO_GAP_Y_PX = 55;
/**
 * How far floor items stay from each side edge. Further out are the touch pads and the places
 * King Karrot and his mini bosses rest.
 */
export const FLOOR_EDGE_PX = 220;

interface Point {
  readonly x: number;
  readonly y: number;
}

/** A stretch of x, from `from` up to `to`. */
type Span = readonly [from: number, to: number];

/** `spans` with everything closer than `gap` to `x` cut out. */
function cut(spans: readonly Span[], x: number, gap: number): Span[] {
  return spans.flatMap(([from, to]): Span[] => {
    const parts: Span[] = [
      [from, Math.min(to, x - gap)],
      [Math.max(from, x + gap), to],
    ];
    return parts.filter(([a, b]) => b > a);
  });
}

const length = (spans: readonly Span[]) => spans.reduce((sum, [a, b]) => sum + b - a, 0);

/** The x that lies `at` px along the spans, laid end to end. */
function along(spans: readonly Span[], at: number): number {
  let left = at;
  for (const [from, to] of spans.slice(0, -1)) {
    if (left < to - from) return from + left;
    left -= to - from;
  }
  return spans[spans.length - 1][0] + left;
}

/**
 * Where the next rainbow or heal appears in the arena: a random surface that has room (the floor
 * or one of the two low side shelves), then a random x on it, clear of the hero and of the
 * `waiting` items. The top shelf is left out, because the hero with the lowest jump and speed can
 * only just reach it. A fight can leave up to 11 items waiting. Where they leave no spot
 * `ITEM_GAP_PX` clear, half that gap is used, which always has room for them, so none is hidden
 * under another. Ignoring the items altogether only makes sure a spot always comes back.
 */
export function arenaItemSpot(
  plats: readonly Plat[],
  hero: Point,
  waiting: readonly Point[],
  random: () => number = Math.random,
): Point {
  const lowestShelfY = Math.max(...plats.map((p) => p.y));
  const surfaces = [
    { y: GROUND_Y, span: [FLOOR_EDGE_PX, W - FLOOR_EDGE_PX] as Span },
    ...plats
      .filter((p) => p.y === lowestShelfY)
      .map((p) => ({ y: p.y, span: [p.x + ITEM_HALF_PX, p.x + p.w - ITEM_HALF_PX] as Span })),
  ];
  const clearOfHero = surfaces.map(({ y: top, span }) => {
    const y = top - ITEM_RISE_PX;
    const near = Math.abs(hero.y - y) < HERO_GAP_Y_PX;
    return { y, free: near ? cut([span], hero.x, HERO_GAP_X_PX) : [span] };
  });
  const openAt = (gap: number) =>
    clearOfHero
      .map(({ y, free }) => ({
        y,
        free: waiting.filter((w) => w.y === y).reduce((spans, w) => cut(spans, w.x, gap), free),
      }))
      .filter((s) => s.free.length > 0);
  let choices = openAt(ITEM_GAP_PX);
  if (choices.length === 0) choices = openAt(ITEM_GAP_PX / 2);
  if (choices.length === 0) choices = openAt(0);
  const { y, free } = choices[Math.floor(random() * choices.length)];
  return { x: along(free, random() * length(free)), y };
}

/** The `king` log points (docs/spec/game-design.md, King Karrot, Log points). Game state only. */
export const kingLog = {
  difficulty(chosen: Difficulty, used: Difficulty) {
    log.info('king', 'arena difficulty', { chosen, used });
  },
  phaseStart(phase: number, mini: PastBoss, hp: number) {
    log.info('king', 'phase start', { phase, mini, hp });
  },
  /** A hit cut short at a phase threshold. Recorded at debug level only. */
  clamp(asked: number, taken: number, threshold: number) {
    if (log.on('debug')) log.debug('king', 'threshold clamp', { asked, taken, threshold });
  },
  shield(on: boolean, phase: number, miniAlive: boolean) {
    log.info('king', on ? 'shield on' : 'shield off', { phase, miniAlive });
  },
  healPicked(kind: 'heal' | 'fullheal', before: number, after: number) {
    log.info('king', 'heal picked up', { kind, before, after });
  },
  healPassed(kind: 'heal' | 'fullheal', hp: number) {
    log.info('king', 'heal passed', { kind, hp, result: 'full' });
  },
  rainbowPlaced(phase: number, ms: number, x: number, y: number) {
    log.info('king', 'rainbow placed', { phase, ms, x, y });
  },
  rainbowEnded(phase: number, ms: number) {
    log.info('king', 'rainbow ended', { phase, ms });
  },
  timedItemPlaced(kind: ArenaItem, phase: number, x: number, y: number) {
    log.info('king', 'timed item placed', { kind, phase, x, y });
  },
  miniDefeated(kind: BossKind, x: number, y: number) {
    log.info('king', 'mini defeated', { kind, heal: 'dropped', healX: x, healY: y });
  },
};
