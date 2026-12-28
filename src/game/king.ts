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
  type PowerId,
} from '../constants';
import { log } from '../log';
import type { BossKind, BossMove } from './bosses';
import { WORLD_BOSS, type Plat } from './level';

/** How long the reveal's first banner shows before his name, in ms. */
export const REVEAL_MS = 1400;

/** A world boss, which King Karrot's arena brings back as a mini boss. */
export type PastBoss = Exclude<BossKind, 'karrot'>;

const HARD_BOSS_HP = DIFFICULTIES.hard.bossHp;
/** His health: 150 before the hard multiplier, 195 with it. His arena is always hard. */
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

/**
 * True when a rainbow appears as the mini boss of this phase (1 to 6) does. The other phases bring
 * a silver orb.
 */
export function placesRainbow(phase: number): boolean {
  return phase % 2 === 0;
}

/** What a silver orb multiplies the damage of a normal attack by. */
const SILVER_ATTACK_MULT = 2;

/** The damage of a normal attack thrown now. Specials and contact damage never go through here. */
export function attackDamage(damage: number, silverActive: boolean): number {
  return silverActive ? damage * SILVER_ATTACK_MULT : damage;
}

/** Health a small heal restores: three segments. */
export const SMALL_HEAL_HP = 6;

/** The two power-ups that give health back. */
export type HealKind = 'heal' | 'fullheal';

/** Is this power-up a heal? */
export const isHeal = (kind: PowerId): kind is HealKind => kind === 'heal' || kind === 'fullheal';

/**
 * The hero's health after a heal pickup, or null at a full bar, where the pickup isn't used up. Its
 * time in the arena still runs on.
 */
export function healedHp(kind: HealKind, hp: number): number | null {
  if (hp >= HP_MAX) return null;
  return kind === 'fullheal' ? HP_MAX : Math.min(HP_MAX, hp + SMALL_HEAL_HP);
}

/** A power-up of King Karrot's arena. */
export type ArenaItem = HealKind | 'rainbow' | 'silver';

/** An item the timer can bring. Silver comes only with a phase. */
type TimedItem = Exclude<ArenaItem, 'silver'>;

/** What brought an item: the start of the fight, one of its events or the timer. */
export type ArenaSource = 'start' | 'mini' | 'half' | 'phase' | 'timed';

/** An item and what brought it. */
export interface ArenaEntry {
  readonly kind: ArenaItem;
  readonly source: ArenaSource;
}

/** True for a waiting item that a new one may not replace: a full heal or an event item. */
function isKept({ kind, source }: ArenaEntry): boolean {
  return kind === 'fullheal' || (source !== 'start' && source !== 'timed');
}

/** An item not picked up in this long, in ms of game time, disappears. */
export const ITEM_LIFE_MS = 10000;
/** An item blinks for this long before it disappears, in ms. */
export const ITEM_BLINK_MS = 3000;
/** The earliest the timer places something, in ms of game time from the start of the arena. */
export const TIMED_ITEM_FIRST_MS = 8000;
/** The shortest wait for a timed item after the last one has gone, in ms. */
export const TIMED_ITEM_GAP_MIN_MS = 4000;
/** The longest wait for a timed item after the last one has gone, in ms. */
export const TIMED_ITEM_GAP_MAX_MS = 8000;
/** How often the timer picks each kind, as shares of 100. */
export const TIMED_ITEM_SHARES: Readonly<Record<TimedItem, number>> = {
  heal: 65,
  rainbow: 20,
  fullheal: 15,
};

/** A random wait before the next timed item, in ms. */
export function timedGapMs(random: () => number = Math.random): number {
  return TIMED_ITEM_GAP_MIN_MS + random() * (TIMED_ITEM_GAP_MAX_MS - TIMED_ITEM_GAP_MIN_MS);
}

/**
 * The kind of item the timer places. With `rainbowActive` (one is running on the hero) only the
 * two heals are picked from.
 */
export function timedItemKind(
  rainbowActive: boolean,
  random: () => number = Math.random,
): TimedItem {
  const { heal, rainbow, fullheal } = TIMED_ITEM_SHARES;
  const rainbowShare = rainbowActive ? 0 : rainbow;
  const roll = random() * (heal + rainbowShare + fullheal);
  if (roll < heal) return 'heal';
  return roll < heal + rainbowShare ? 'rainbow' : 'fullheal';
}

/** A waiting item is hidden on every other beat of this length while it blinks, in ms. */
const ITEM_BLINK_BEAT_MS = 120;

/** Whether a waiting item with `msLeft` to live is drawn at game time `now`. */
export function itemShows(msLeft: number, now: number): boolean {
  return msLeft > ITEM_BLINK_MS || Math.floor(now / ITEM_BLINK_BEAT_MS) % 2 === 1;
}

/**
 * The arena's one power-up slot: what is waiting, what is queued behind it and when the timer
 * next fills it. Only one item waits at a time. Times are game time, so a pause doesn't count.
 * A new fight needs a new slot.
 */
export class ArenaSlot {
  private waiting: (ArenaEntry & { readonly expiresAt: number }) | undefined;
  private readonly queue: ArenaEntry[] = [];
  private timedAt: number;
  private timerStarted = false;

  constructor(
    startedAt: number,
    private readonly random: () => number = Math.random,
  ) {
    this.timedAt = startedAt + TIMED_ITEM_FIRST_MS;
  }

  /**
   * The starting heal or an event item. It replaces a waiting starting heal or timed item. It
   * queues behind a waiting event item or full heal, and behind anything already queued, so
   * nothing earned is lost and events keep their order.
   */
  bring(entry: ArenaEntry, now: number): { placed: boolean; replaced?: ArenaItem } {
    // The queue can hold items while the slot is empty, between a pickup and the next update.
    if (this.queue.length > 0 || (this.waiting && isKept(this.waiting))) {
      this.queue.push(entry);
      return { placed: false };
    }
    const replaced = this.waiting?.kind;
    this.place(entry, now);
    return { placed: true, replaced };
  }

  /** The waiting item was picked up or ran out of time. */
  empty(now: number) {
    this.waiting = undefined;
    if (this.timerStarted) this.timedAt = now + timedGapMs(this.random);
  }

  /**
   * Call once a frame. Removes an item whose time is up, then fills an empty slot from the queue
   * or, when it is due, from the timer.
   */
  update(now: number, rainbowActive: boolean): { expired?: ArenaItem; placed?: ArenaEntry } {
    let expired: ArenaItem | undefined;
    if (this.waiting && now >= this.waiting.expiresAt) {
      expired = this.waiting.kind;
      this.empty(now);
    }
    if (this.waiting) return { expired };
    let next = this.queue.shift();
    if (!next && now >= this.timedAt) {
      next = { kind: timedItemKind(rainbowActive, this.random), source: 'timed' };
      this.timerStarted = true;
    }
    if (next) this.place(next, now);
    return { expired, placed: next };
  }

  /** How long the waiting item has left, or 0 when none waits. */
  msLeft(now: number): number {
    return this.waiting ? this.waiting.expiresAt - now : 0;
  }

  private place(entry: ArenaEntry, now: number) {
    this.waiting = { ...entry, expiresAt: now + ITEM_LIFE_MS };
  }
}

/** How far a waiting item's centre sits above its floor or shelf. */
const ITEM_RISE_PX = 19;
/** Half the width of the widest power-up, so an item never hangs off a shelf end. */
const ITEM_HALF_PX = 18;
/** An item is not placed this close to the hero sideways, so it isn't taken by accident. */
export const HERO_GAP_X_PX = 60;
/** An item is not placed this close to the hero up or down, so it isn't taken by accident. */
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

/** `span` with everything closer than `gap` to `x` cut out. */
function cut([from, to]: Span, x: number, gap: number): Span[] {
  const parts: Span[] = [
    [from, Math.min(to, x - gap)],
    [Math.max(from, x + gap), to],
  ];
  return parts.filter(([a, b]) => b > a);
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
 * Where a power-up appears in the arena: a random surface (the floor or one of the two low
 * side shelves), then a random x on it, clear of the hero. The top shelf is left out, because the
 * hero with the lowest jump and speed can only just reach it. The hero is too narrow to block the
 * whole floor, so there is always a spot.
 */
export function arenaItemSpot(
  plats: readonly Plat[],
  hero: Point,
  random: () => number = Math.random,
): Point {
  const lowestShelfY = Math.max(...plats.map((p) => p.y));
  const surfaces = [
    { y: GROUND_Y, span: [FLOOR_EDGE_PX, W - FLOOR_EDGE_PX] as Span },
    ...plats
      .filter((p) => p.y === lowestShelfY)
      .map((p) => ({ y: p.y, span: [p.x + ITEM_HALF_PX, p.x + p.w - ITEM_HALF_PX] as Span })),
  ];
  const choices = surfaces
    .map(({ y: top, span }) => {
      const y = top - ITEM_RISE_PX;
      const near = Math.abs(hero.y - y) < HERO_GAP_Y_PX;
      return { y, free: near ? cut(span, hero.x, HERO_GAP_X_PX) : [span] };
    })
    .filter((s) => s.free.length > 0);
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
  healPicked(kind: HealKind, before: number, after: number) {
    log.info('king', 'heal picked up', { kind, before, after });
  },
  healPassed(kind: HealKind, hp: number) {
    log.info('king', 'heal passed', { kind, hp, result: 'full' });
  },
  rainbowPlaced(phase: number, ms: number, x: number, y: number) {
    log.info('king', 'rainbow placed', { phase, ms, x, y });
  },
  rainbowEnded(phase: number, ms: number) {
    log.info('king', 'rainbow ended', { phase, ms });
  },
  silverEnded(phase: number, ms: number) {
    log.info('king', 'silver ended', { phase, ms });
  },
  itemPlaced({ kind, source }: ArenaEntry, phase: number, x: number, y: number) {
    log.info('king', 'item placed', { kind, source, phase, x, y });
  },
  itemQueued({ kind, source }: ArenaEntry) {
    log.info('king', 'item queued', { kind, source });
  },
  itemGone(kind: ArenaItem, reason: 'expired' | 'replaced') {
    log.info('king', 'item gone', { kind, reason });
  },
  miniDefeated(kind: BossKind, heal: 'placed' | 'queued') {
    log.info('king', 'mini defeated', { kind, heal });
  },
};
