// Progress is kept in the browser's localStorage on this device only.
// Nothing personal is stored and nothing leaves the device.
import { CHARACTERS, DIFFICULTIES, LEVELS_PER_MAP, MAP_ORDER } from './constants';
import type { CharId, Difficulty, MapId } from './constants';

export interface Progress {
  map: MapId;
  level: number;
  character: CharId;
  difficulty: Difficulty;
}

const KEY = 'bubbagames.biomebound.v1';

const isMapId = (v: unknown): v is MapId => MAP_ORDER.some((m) => m === v);
const isCharId = (v: unknown): v is CharId => CHARACTERS.some((c) => c.id === v);
const isDifficulty = (v: unknown): v is Difficulty =>
  typeof v === 'string' && Object.hasOwn(DIFFICULTIES, v);
const isLevel = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= LEVELS_PER_MAP;

export function loadProgress(): Progress | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const p: unknown = JSON.parse(raw);
    // Only accept known values, so edited or corrupted storage can't break the game.
    if (typeof p !== 'object' || p === null) return null;
    const { map, level, character, difficulty } = p as Record<string, unknown>;
    if (!isMapId(map) || !isLevel(level) || !isCharId(character)) return null;
    return { map, level, character, difficulty: isDifficulty(difficulty) ? difficulty : 'normal' };
  } catch {
    return null;
  }
}

export function saveProgress(p: Progress) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable (private mode etc.) - play on without saving */
  }
}

export function clearProgress() {
  try {
    window.localStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}
