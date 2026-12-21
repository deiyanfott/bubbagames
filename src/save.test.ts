import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log } from './log';
import type { LogEntry } from './log';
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

  it('returns a Mossvine Wilds boss save unchanged', () => {
    const forestBoss: Progress = {
      map: 'forest',
      level: 6,
      character: 'elfvis',
      difficulty: 'normal',
    };

    expect(load(JSON.stringify(forestBoss))).toEqual(forestBoss);
  });

  it('returns a Sugarplum Peaks boss save unchanged', () => {
    const candyBoss: Progress = {
      map: 'candy',
      level: 6,
      character: 'fairy',
      difficulty: 'normal',
    };

    expect(load(JSON.stringify(candyBoss))).toEqual(candyBoss);
  });

  it('returns a Coral Reef boss save unchanged', () => {
    const reefBoss: Progress = {
      map: 'coral',
      level: 6,
      character: 'mermaid',
      difficulty: 'hard',
    };

    expect(load(JSON.stringify(reefBoss))).toEqual(reefBoss);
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

describe('save entries in the diagnostics log', () => {
  const saveEntries = (): LogEntry[] => log.entries().filter((e) => e.cat === 'save');

  beforeEach(() => {
    log.setThreshold('info');
    log.clear();
  });
  afterEach(() => {
    log.setThreshold('info');
    log.clear();
  });

  it.each([
    ['json', '{oops'],
    ['shape', '42'],
    ['shape', 'null'],
    ['map', JSON.stringify({ ...valid, map: 'moon' })],
    ['level', JSON.stringify({ ...valid, level: 9 })],
    ['character', JSON.stringify({ ...valid, character: 'dragon' })],
  ])('logs the %s check as a warning when it rejects %s', (check, value) => {
    storage.setItem(KEY, value);

    expect(loadProgress()).toBeNull();

    expect(saveEntries()).toEqual([
      expect.objectContaining({ level: 'warn', msg: 'rejected', data: { check } }),
    ]);
  });

  it('logs nothing for an empty store or a valid save', () => {
    loadProgress();
    storage.setItem(KEY, JSON.stringify(valid));
    loadProgress();

    expect(saveEntries()).toEqual([]);
  });

  it.each([
    ['read', () => loadProgress()],
    [
      'write',
      () => {
        saveProgress(valid);
      },
    ],
  ])('names the %s operation and the error when storage is blocked', (op, run) => {
    const error = new Error('Storage is blocked');
    error.name = 'SecurityError';
    const blocked = {
      getItem: () => {
        throw error;
      },
      setItem: () => {
        throw error;
      },
      removeItem: () => {
        throw error;
      },
    };
    vi.stubGlobal('window', { localStorage: blocked });

    run();

    expect(saveEntries()).toEqual([
      expect.objectContaining({
        level: 'warn',
        msg: 'storage blocked',
        data: { op, name: 'SecurityError' },
      }),
    ]);
  });

  describe('when clearing finds storage blocked', () => {
    const blockedError = () => {
      const error = new Error('Storage is blocked');
      error.name = 'SecurityError';
      return error;
    };

    it('logs a failed read as read and still tries to remove', () => {
      const removeItem = vi.fn();
      vi.stubGlobal('window', {
        localStorage: {
          getItem: () => {
            throw blockedError();
          },
          removeItem,
        },
      });

      clearProgress();

      expect(removeItem).toHaveBeenCalledWith(KEY);
      expect(saveEntries()).toEqual([
        expect.objectContaining({
          level: 'warn',
          msg: 'storage blocked',
          data: { op: 'read', name: 'SecurityError' },
        }),
        expect.objectContaining({ level: 'info', msg: 'cleared' }),
      ]);
    });

    it('logs a failed remove as remove', () => {
      vi.stubGlobal('window', {
        localStorage: {
          getItem: () => null,
          removeItem: () => {
            throw blockedError();
          },
        },
      });

      clearProgress();

      expect(saveEntries()).toEqual([
        expect.objectContaining({
          level: 'warn',
          msg: 'storage blocked',
          data: { op: 'remove', name: 'SecurityError' },
        }),
      ]);
    });
  });

  it('logs the map and level of a save, and that it was cleared', () => {
    saveProgress(valid);
    clearProgress();

    expect(saveEntries()).toEqual([
      expect.objectContaining({ level: 'info', msg: 'saved', data: { map: 'tundra', level: 3 } }),
      expect.objectContaining({
        level: 'info',
        msg: 'cleared',
        data: { map: 'tundra', level: 3 },
      }),
    ]);
  });

  it('records no map or level when a reset finds no save or an invalid one', () => {
    clearProgress();
    storage.setItem(KEY, JSON.stringify({ ...valid, map: 'secret', level: 2 }));
    clearProgress();

    const cleared = saveEntries().filter((e) => e.msg === 'cleared');
    expect(cleared).toHaveLength(2);
    for (const e of cleared) expect(e.data).toBeUndefined();
  });

  it('never puts stored text in an entry, whichever check rejects it', () => {
    log.setThreshold('debug');
    const values = [
      'secret{broken',
      JSON.stringify({ ...valid, map: 'secret' }),
      JSON.stringify({ ...valid, level: 'secret' }),
      JSON.stringify({ ...valid, character: 'secret' }),
      JSON.stringify('secret'),
    ];

    for (const value of values) {
      storage.setItem(KEY, value);
      loadProgress();
    }

    expect(saveEntries()).toHaveLength(values.length);
    expect(JSON.stringify(log.entries())).not.toContain('secret');
  });
});
