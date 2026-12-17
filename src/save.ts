// Progress is kept in the browser's localStorage on this device only.
// Nothing personal is stored and nothing leaves the device.
import { CHARACTERS, DIFFICULTIES, LEVELS_PER_MAP, MAP_ORDER } from './constants';
import { errorName, log } from './log';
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

/** Logs which check a stored save failed (never the stored text) and returns null. */
function reject(check: string): null {
  log.warn('save', 'rejected', { check });
  return null;
}

/** Reads the saved progress, or null when there is none or it fails a check. */
export function loadProgress(): Progress | null {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch (e) {
    // Blocked storage looks the same as "no save", so the log is the only place it shows.
    log.warn('save', 'storage blocked', { op: 'read', name: errorName(e) });
    return null;
  }
  if (!raw) return null;
  let p: unknown;
  try {
    p = JSON.parse(raw);
  } catch {
    return reject('json');
  }
  // Only accept known values, so edited or corrupted storage can't break the game.
  if (typeof p !== 'object' || p === null) return reject('shape');
  const { map, level, character, difficulty } = p as Record<string, unknown>;
  if (!isMapId(map)) return reject('map');
  if (!isLevel(level)) return reject('level');
  if (!isCharId(character)) return reject('character');
  return { map, level, character, difficulty: isDifficulty(difficulty) ? difficulty : 'normal' };
}

/** Saves the progress. Blocked storage is logged and the game plays on without saving. */
export function saveProgress(p: Progress) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(p));
    log.info('save', 'saved', { map: p.map, level: p.level });
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'write', name: errorName(e) });
  }
}

/** Erases the saved progress. */
export function clearProgress() {
  try {
    window.localStorage.removeItem(KEY);
    log.info('save', 'cleared');
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'remove', name: errorName(e) });
  }
}
