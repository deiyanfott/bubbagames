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

/** Validates stored text. `fail` is told which check failed, never the text itself. */
function parse(raw: string, fail: (check: string) => null): Progress | null {
  let p: unknown;
  try {
    p = JSON.parse(raw);
  } catch {
    return fail('json');
  }
  // Only accept known values, so edited or corrupted storage can't break the game.
  if (typeof p !== 'object' || p === null) return fail('shape');
  const { map, level, character, difficulty } = p as Record<string, unknown>;
  if (!isMapId(map)) return fail('map');
  if (!isLevel(level)) return fail('level');
  if (!isCharId(character)) return fail('character');
  return { map, level, character, difficulty: isDifficulty(difficulty) ? difficulty : 'normal' };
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
  return parse(raw, reject);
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
  // Read first so the entry can say what was erased. Only validated fields are logged.
  // A failed read must not stop the removal, because clearing is what the player asked for.
  let before: Progress | null = null;
  try {
    const raw = window.localStorage.getItem(KEY);
    before = raw ? parse(raw, () => null) : null;
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'read', name: errorName(e) });
  }
  try {
    window.localStorage.removeItem(KEY);
    log.info('save', 'cleared', before ? { map: before.map, level: before.level } : undefined);
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'remove', name: errorName(e) });
  }
}
