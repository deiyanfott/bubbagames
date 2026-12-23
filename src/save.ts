// Progress is kept in the browser's localStorage on this device only.
// Nothing personal is stored and nothing leaves the device.
import {
  BOSS_LEVEL,
  CHARACTERS,
  DIFFICULTIES,
  FINAL_MAP,
  LEVELS_PER_MAP,
  MAP_ORDER,
} from './constants';
import { errorName, log } from './log';
import type { CharId, Difficulty, MapId } from './constants';

export interface Progress {
  character: CharId;
  difficulty: Difficulty;
  /** Worlds whose boss was beaten, each once, in the order first cleared. Never 'king'. */
  cleared: MapId[];
  /** The map in progress, or null on map select. Null together with `level`. */
  map: MapId | null;
  level: number | null;
}

const KEY = 'bubbagames.biomebound.v2';
// Version 1 held one position and no cleared list. Read once for migration, then removed.
const KEY_V1 = 'bubbagames.biomebound.v1';

const isMapId = (v: unknown): v is MapId => MAP_ORDER.some((m) => m === v);
const isCharId = (v: unknown): v is CharId => CHARACTERS.some((c) => c.id === v);
const isDifficulty = (v: unknown): v is Difficulty =>
  typeof v === 'string' && Object.hasOwn(DIFFICULTIES, v);
const isLevel = (v: unknown): v is number =>
  typeof v === 'number' && Number.isInteger(v) && v >= 1 && v <= LEVELS_PER_MAP;

/** Adds a world to a cleared list once, keeping the order first cleared. Returns a new list. */
export function addCleared(cleared: readonly MapId[], map: MapId): MapId[] {
  return cleared.includes(map) ? [...cleared] : [...cleared, map];
}

/** Whether every world in `MAP_ORDER` is cleared. */
export function allCleared(cleared: readonly MapId[]): boolean {
  return MAP_ORDER.every((m) => cleared.includes(m));
}

/** A cleared list must be an array of known, distinct worlds, else it is treated as empty. */
function checkedCleared(v: unknown): MapId[] {
  if (!Array.isArray(v) || v.length > MAP_ORDER.length) return [];
  const list: MapId[] = [];
  for (const item of v as unknown[]) {
    if (!isMapId(item) || list.includes(item)) return [];
    list.push(item);
  }
  return list;
}

/** Logs which check a stored save failed (never the stored text) and returns null. */
function reject(check: string): null {
  log.warn('save', 'rejected', { check });
  return null;
}

function parseJson(raw: string, fail: (check: string) => null): Record<string, unknown> | null {
  let p: unknown;
  try {
    p = JSON.parse(raw);
  } catch {
    return fail('json');
  }
  // Only accept known values, so edited or corrupted storage can't break the game.
  if (typeof p !== 'object' || p === null || Array.isArray(p)) return fail('shape');
  return p as Record<string, unknown>;
}

/** King Karrot's position counts only at his arena and with all six worlds cleared. */
const isKingPlace = (map: unknown, level: unknown, cleared: readonly MapId[]) =>
  map === FINAL_MAP && level === BOSS_LEVEL && allCleared(cleared);

/** Validates stored v2 text. `fail` is told which check failed, never the text itself. */
function parse(raw: string, fail: (check: string) => null): Progress | null {
  const p = parseJson(raw, fail);
  if (!p) return null;
  if (p.v !== 2) return fail('version');
  if (!isCharId(p.character)) return fail('character');
  const difficulty = isDifficulty(p.difficulty) ? p.difficulty : 'normal';
  const cleared = checkedCleared(p.cleared);
  // Anything but a valid world and level, or King Karrot's arena, means "on map select".
  let place: Pick<Progress, 'map' | 'level'> = { map: null, level: null };
  if (isMapId(p.map) && isLevel(p.level)) place = { map: p.map, level: p.level };
  else if (isKingPlace(p.map, p.level, cleared)) place = { map: FINAL_MAP, level: BOSS_LEVEL };
  return { character: p.character, difficulty, cleared, ...place };
}

/** Validates stored v1 text and gives the v2 save it migrates to. */
function parseV1(raw: string): Progress | null {
  const p = parseJson(raw, reject);
  if (!p) return null;
  const { map, level, character, difficulty } = p;
  if (!isMapId(map)) return reject('map');
  if (!isLevel(level)) return reject('level');
  if (!isCharId(character)) return reject('character');
  return {
    character,
    difficulty: isDifficulty(difficulty) ? difficulty : 'normal',
    // The old fixed order means every world before the saved one was cleared.
    cleared: MAP_ORDER.slice(0, MAP_ORDER.indexOf(map)),
    map,
    level,
  };
}

function toStored(p: Progress): string {
  return JSON.stringify({
    v: 2,
    character: p.character,
    difficulty: p.difficulty,
    cleared: p.cleared,
    map: p.map,
    level: p.level,
  });
}

/** Removes the v1 key. A blocked removal is logged and never costs the caller its save. */
function removeLeftoverV1(store: Storage) {
  try {
    store.removeItem(KEY_V1);
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'remove', name: errorName(e) });
  }
}

/** Moves a v1 save to v2, once. Returns the v2 save, or null when v1 is absent or invalid. */
function migrate(store: Storage): Progress | null {
  const raw = store.getItem(KEY_V1);
  if (raw === null) return null;
  const moved = raw ? parseV1(raw) : null;
  if (moved) {
    try {
      store.setItem(KEY, toStored(moved));
      log.info('save', 'migrated', { from: 1, to: 2, cleared: moved.cleared.length });
    } catch (e) {
      // The v1 key stays, so the next load tries again.
      log.warn('save', 'storage blocked', { op: 'write', name: errorName(e) });
      return moved;
    }
  }
  // An invalid v1 save is removed too, so the check is not repeated on every load.
  removeLeftoverV1(store);
  return moved;
}

/** Reads the saved progress, or null when there is none or it fails a check. */
export function loadProgress(): Progress | null {
  try {
    const store = window.localStorage;
    const raw = store.getItem(KEY);
    if (raw !== null) {
      // v2 wins. A leftover v1 key is removed.
      if (store.getItem(KEY_V1) !== null) removeLeftoverV1(store);
      return raw ? parse(raw, reject) : null;
    }
    return migrate(store);
  } catch (e) {
    // Blocked storage looks the same as "no save", so the log is the only place it shows.
    log.warn('save', 'storage blocked', { op: 'read', name: errorName(e) });
    return null;
  }
}

/** Saves the progress. Blocked storage is logged and the game plays on without saving. */
export function saveProgress(p: Progress) {
  try {
    window.localStorage.setItem(KEY, toStored(p));
    // Null (on map select) is not a log value, so it shows as 'select' and level 0.
    log.info('save', 'saved', { map: p.map ?? 'select', level: p.level ?? 0 });
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'write', name: errorName(e) });
  }
}

/** Erases the saved progress, both versions. */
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
    window.localStorage.removeItem(KEY_V1);
    log.info(
      'save',
      'cleared',
      before ? { map: before.map ?? 'select', level: before.level ?? 0 } : undefined,
    );
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'remove', name: errorName(e) });
  }
}
