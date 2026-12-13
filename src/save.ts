// Progress is kept in the browser's localStorage on this device only.
// Nothing personal is stored and nothing leaves the device.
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
    const p = JSON.parse(raw) as Progress;
    if (!p || !p.map || !p.level || !p.character) return null;
    return p;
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
