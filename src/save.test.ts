import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearProgress, loadProgress, saveProgress } from './save';
import type { Progress } from './save';
import { MemoryStorage } from './test-support/memory-storage';

const KEY = 'bubbagames.biomebound.v1';
let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('window', { localStorage: storage });
});

const valid: Progress = { map: 'tundra', level: 3, character: 'penguin', difficulty: 'hard' };

describe('saveProgress and loadProgress', () => {
  it('returns null when nothing is saved', () => {
    expect(loadProgress()).toBeNull();
  });

  it('round-trips a valid save', () => {
    saveProgress(valid);

    expect(loadProgress()).toEqual(valid);
  });

  it('stores only map, level, hero and difficulty', () => {
    saveProgress(valid);

    const stored = JSON.parse(storage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    expect(Object.keys(stored).sort()).toEqual(['character', 'difficulty', 'level', 'map']);
  });

  it('clears the save', () => {
    saveProgress(valid);

    clearProgress();

    expect(loadProgress()).toBeNull();
  });
});

describe('loadProgress with edited or corrupted storage', () => {
  const load = (value: string) => {
    storage.setItem(KEY, value);
    return loadProgress();
  };

  it.each([
    ['not JSON', '{oops'],
    ['JSON null', 'null'],
    ['a number', '42'],
    ['an unknown map', JSON.stringify({ ...valid, map: 'moon' })],
    ['a map not released yet', JSON.stringify({ ...valid, map: 'coral' })],
    ['level 0', JSON.stringify({ ...valid, level: 0 })],
    ['a level past the boss', JSON.stringify({ ...valid, level: 7 })],
    ['a fractional level', JSON.stringify({ ...valid, level: 2.5 })],
    ['a level as text', JSON.stringify({ ...valid, level: '3' })],
    ['an unknown hero', JSON.stringify({ ...valid, character: 'dragon' })],
  ])('rejects %s', (_name, value) => {
    expect(load(value)).toBeNull();
  });

  it('falls back to normal difficulty when the difficulty is unknown', () => {
    expect(load(JSON.stringify({ ...valid, difficulty: 'nightmare' }))?.difficulty).toBe('normal');
  });

  it('does not accept inherited object keys as a difficulty', () => {
    expect(load(JSON.stringify({ ...valid, difficulty: 'toString' }))?.difficulty).toBe('normal');
  });

  it('accepts the boss level', () => {
    expect(load(JSON.stringify({ ...valid, level: 6 }))?.level).toBe(6);
  });
});

describe('when the browser blocks storage', () => {
  beforeEach(() => {
    storage.failing = true;
  });

  it('loads nothing instead of crashing', () => {
    expect(loadProgress()).toBeNull();
  });

  it('saves and clears without throwing', () => {
    expect(() => {
      saveProgress(valid);
    }).not.toThrow();
    expect(() => {
      clearProgress();
    }).not.toThrow();
  });
});
