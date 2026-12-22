// King Karrot's rules (docs/spec/game-design.md, King Karrot), kept apart from Phaser so unit
// tests reach them. His moves are played by `Boss` in bosses.ts.
import { DIFFICULTIES, HP_MAX, MAP_ORDER, W, type MapId } from '../constants';
import type { BossKind, BossMove } from './bosses';
import { WORLD_BOSS } from './level';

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
