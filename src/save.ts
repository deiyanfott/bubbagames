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

const KEY = 'bubbagames.desertTundraRun.v1';

export function loadProgress(): Progress | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<Progress> | null;
    // Only accept known values, so edited or corrupted storage can't break the game.
    if (!p || typeof p !== 'object') return null;
    if (!MAP_ORDER.includes(p.map as MapId)) return null;
    if (!Number.isInteger(p.level) || (p.level as number) < 1 || (p.level as number) > LEVELS_PER_MAP) return null;
    if (!CHARACTERS.some((c) => c.id === p.character)) return null;
    const difficulty = (p.difficulty && p.difficulty in DIFFICULTIES ? p.difficulty : 'normal') as Difficulty;
    return { map: p.map as MapId, level: p.level as number, character: p.character as CharId, difficulty };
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
