/** Which power-up a beaten enemy or a solved puzzle leaves, kept apart from Phaser so tests reach it. */
import { COMMON_POWERS, type MapId, type PowerId } from '../constants';

/** Upper bounds on one roll from 0 to 1, in this order. A roll past the last one drops nothing. */
interface DropTable {
  readonly common: number;
  readonly gold: number;
  readonly rainbow: number;
}

/** A beaten enemy (spec, Power-ups): a common power-up 10%, gold 2% and rainbow 0.7% of the time. */
export const ENEMY_DROPS: DropTable = { common: 0.1, gold: 0.12, rainbow: 0.127 };

/** A solved puzzle (spec, Power-ups): a common power-up 70%, gold 20% and rainbow 10% of the time. */
export const PUZZLE_REWARDS: DropTable = { common: 0.7, gold: 0.9, rainbow: 1 };

/**
 * Rolls one drop, or null for none. A map with no common power-ups, which is only King Karrot's
 * arena, gives null for a common roll. Its gold and rainbow rolls are never used, because no enemy
 * spawns there. `random` is replaced in tests.
 */
export function rollDrop(
  map: MapId,
  table: DropTable,
  random: () => number = Math.random,
): PowerId | null {
  const roll = random();
  if (roll < table.common) {
    const commons = COMMON_POWERS[map];
    return commons.length ? commons[Math.floor(random() * commons.length)] : null;
  }
  if (roll < table.gold) return 'gold';
  return roll < table.rainbow ? 'rainbow' : null;
}
