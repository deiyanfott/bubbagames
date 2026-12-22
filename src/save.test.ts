import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { log } from './log';
import type { LogEntry } from './log';
import { MAP_ORDER } from './constants';
import { addCleared, allCleared, clearProgress, loadProgress, saveProgress } from './save';
import type { Progress } from './save';
import { MemoryStorage } from './test-support/memory-storage';

const KEY = 'bubbagames.biomebound.v2';
const KEY_V1 = 'bubbagames.biomebound.v1';
let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('window', { localStorage: storage });
});

const valid: Progress = {
  character: 'penguin',
  difficulty: 'hard',
  cleared: ['desert'],
  map: 'tundra',
  level: 3,
};
const stored = (over: Record<string, unknown> = {}) => JSON.stringify({ v: 2, ...valid, ...over });
const v1 = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ map: 'tundra', level: 3, character: 'penguin', difficulty: 'hard', ...over });

describe('saveProgress and loadProgress', () => {
  it('returns null when nothing is saved', () => {
    expect(loadProgress()).toBeNull();
  });

  it('round-trips a valid save', () => {
    saveProgress(valid);

    expect(loadProgress()).toEqual(valid);
  });

  it('round-trips a save on map select', () => {
    const onSelect: Progress = { ...valid, map: null, level: null };
    saveProgress(onSelect);

    expect(loadProgress()).toEqual(onSelect);
  });

  it('stores only the version, hero, difficulty, cleared list and position', () => {
    saveProgress(valid);

    const raw = JSON.parse(storage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    expect(Object.keys(raw).sort()).toEqual([
      'character',
      'cleared',
      'difficulty',
      'level',
      'map',
      'v',
    ]);
    expect(raw.v).toBe(2);
    expect(storage.getItem(KEY_V1)).toBeNull();
  });

  it('clears the save', () => {
    saveProgress(valid);

    clearProgress();

    expect(loadProgress()).toBeNull();
  });

  it('clears both keys', () => {
    storage.setItem(KEY, stored());
    storage.setItem(KEY_V1, v1());

    clearProgress();

    expect(storage.getItem(KEY)).toBeNull();
    expect(storage.getItem(KEY_V1)).toBeNull();
  });
});

describe('addCleared and allCleared', () => {
  it('adds a world once, in the order first cleared, without changing the input', () => {
    const list = ['coral' as const];

    expect(addCleared(list, 'desert')).toEqual(['coral', 'desert']);
    expect(addCleared(['coral', 'desert'], 'coral')).toEqual(['coral', 'desert']);
    expect(list).toEqual(['coral']);
  });

  it('is true only when every world is cleared', () => {
    expect(allCleared([])).toBe(false);
    expect(allCleared(MAP_ORDER.slice(1))).toBe(false);
    expect(allCleared([...MAP_ORDER].reverse())).toBe(true);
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
    ['an array', '[]'],
    ['no version', JSON.stringify({ ...valid })],
    ['version 1', stored({ v: 1 })],
    ['version as text', stored({ v: '2' })],
    ['an unknown hero', stored({ character: 'dragon' })],
    ['an empty value', ''],
  ])('rejects %s', (_name, value) => {
    expect(load(value)).toBeNull();
  });

  it('falls back to normal difficulty when the difficulty is unknown', () => {
    expect(load(stored({ difficulty: 'nightmare' }))?.difficulty).toBe('normal');
  });

  it('does not accept inherited object keys as a difficulty', () => {
    expect(load(stored({ difficulty: 'toString' }))?.difficulty).toBe('normal');
  });

  it.each([
    ['not an array', 'desert'],
    ['too long', [...MAP_ORDER, 'desert']],
    ['an unknown id', ['desert', 'moon']],
    ['a duplicate', ['desert', 'desert']],
    ['king', ['desert', 'king']],
    ['a non-string', ['desert', 3]],
  ])('falls back to an empty cleared list when it is %s', (_name, cleared) => {
    expect(load(stored({ cleared }))?.cleared).toEqual([]);
  });

  it('accepts all six worlds in any order', () => {
    const all = [...MAP_ORDER].reverse();

    expect(load(stored({ cleared: all }))?.cleared).toEqual(all);
  });

  it.each([
    ['an unknown map', { map: 'moon', level: 3 }],
    ['King Karrot with worlds left', { map: 'king', level: 6 }],
    ['level 0', { level: 0 }],
    ['a level past the boss', { level: 7 }],
    ['a fractional level', { level: 2.5 }],
    ['a level as text', { level: '3' }],
    ['a map with a null level', { level: null }],
    ['a level with a null map', { map: null }],
    ['no position', { map: undefined, level: undefined }],
  ])('falls back to map select for %s', (_name, over) => {
    const p = load(stored(over));

    expect(p).toMatchObject({ map: null, level: null, character: 'penguin' });
    expect(p?.cleared).toEqual(['desert']);
  });

  it("accepts King Karrot's arena once all six worlds are cleared", () => {
    const king = { map: 'king', level: 6, cleared: [...MAP_ORDER].reverse() };

    expect(load(stored(king))).toMatchObject(king);
  });

  it.each([
    ['five worlds cleared', { level: 6, cleared: MAP_ORDER.slice(1) }],
    ['a normal level', { level: 3, cleared: [...MAP_ORDER] }],
    ['a null level', { level: null, cleared: [...MAP_ORDER] }],
    ['a cleared list that holds him', { level: 6, cleared: [...MAP_ORDER.slice(1), 'king'] }],
  ])('rejects a King Karrot position with %s', (_name, over) => {
    expect(load(stored({ map: 'king', ...over }))).toMatchObject({ map: null, level: null });
  });

  it('accepts the boss level of each world', () => {
    for (const map of MAP_ORDER)
      expect(load(stored({ map, level: 6 }))).toMatchObject({ map, level: 6 });
  });
});

describe('migration from version 1', () => {
  it.each(MAP_ORDER.map((m, i) => [m, i] as const))(
    'moves a %s save with %i cleared worlds before it',
    (map, count) => {
      storage.setItem(KEY_V1, v1({ map }));

      const p = loadProgress();

      expect(p).toEqual({ ...valid, map, cleared: MAP_ORDER.slice(0, count) });
      expect(storage.getItem(KEY_V1)).toBeNull();
      expect(JSON.parse(storage.getItem(KEY) ?? '{}')).toMatchObject({ v: 2, map, level: 3 });
    },
  );

  it('gives an empty list for Desert and five worlds for Sugarplum Peaks', () => {
    storage.setItem(KEY_V1, v1({ map: 'desert' }));
    expect(loadProgress()?.cleared).toEqual([]);
    clearProgress();
    storage.setItem(KEY_V1, v1({ map: 'candy' }));
    expect(loadProgress()?.cleared).toHaveLength(5);
  });

  it('falls back to normal difficulty for an unknown v1 difficulty', () => {
    storage.setItem(KEY_V1, v1({ difficulty: 'nightmare' }));

    expect(loadProgress()?.difficulty).toBe('normal');
  });

  it.each([
    ['not JSON', '{oops'],
    ['an array', '[]'],
    ['an unknown map', v1({ map: 'moon' })],
    ['a bad level', v1({ level: 9 })],
    ['an unknown hero', v1({ character: 'dragon' })],
    ['an empty value', ''],
  ])('removes an invalid v1 save (%s) and writes no v2 save', (_name, value) => {
    storage.setItem(KEY_V1, value);

    expect(loadProgress()).toBeNull();
    expect(storage.getItem(KEY_V1)).toBeNull();
    expect(storage.getItem(KEY)).toBeNull();
  });

  it('uses v2 when both keys exist and removes v1', () => {
    storage.setItem(KEY, stored({ map: 'cloud' }));
    storage.setItem(KEY_V1, v1({ map: 'coral' }));

    expect(loadProgress()?.map).toBe('cloud');
    expect(storage.getItem(KEY_V1)).toBeNull();
  });

  it('treats an invalid v2 save as no save and does not read v1', () => {
    storage.setItem(KEY, '{oops');
    storage.setItem(KEY_V1, v1());

    expect(loadProgress()).toBeNull();
    expect(storage.getItem(KEY_V1)).toBeNull();
  });

  it('migrates only once: v1 is gone after the first load and the second load logs nothing', () => {
    log.clear();
    storage.setItem(KEY_V1, v1());
    const first = loadProgress();
    expect(storage.getItem(KEY_V1)).toBeNull();
    const migrations = () =>
      log.entries().filter((e) => e.cat === 'save' && e.msg === 'migrated').length;
    expect(migrations()).toBe(1);

    const second = loadProgress();

    expect(second).toEqual(first);
    expect(migrations()).toBe(1);
    log.clear();
  });

  it('still returns the save, keeps v1 and logs a blocked write when the write of v2 is blocked', () => {
    log.clear();
    storage.setItem(KEY_V1, v1());
    const setItem = vi.spyOn(storage, 'setItem').mockImplementation(() => {
      throw new Error('full');
    });

    expect(loadProgress()).toMatchObject({ map: 'tundra', level: 3 });

    expect(storage.getItem(KEY_V1)).not.toBeNull();
    expect(log.entries().filter((e) => e.cat === 'save' && e.msg === 'storage blocked')).toEqual([
      expect.objectContaining({ data: { op: 'write', name: 'Error' } }),
    ]);
    setItem.mockRestore();
    log.clear();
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
    ['version', JSON.stringify({ ...valid })],
    ['character', stored({ character: 'dragon' })],
  ])('logs the %s check as a warning when it rejects %s', (check, value) => {
    storage.setItem(KEY, value);

    expect(loadProgress()).toBeNull();

    expect(saveEntries()).toEqual([
      expect.objectContaining({ level: 'warn', msg: 'rejected', data: { check } }),
    ]);
  });

  it('still returns the v2 save when removing the leftover v1 key is blocked', () => {
    storage.setItem(KEY, stored({ map: 'cloud' }));
    storage.setItem(KEY_V1, v1());
    vi.spyOn(storage, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(loadProgress()).toMatchObject({ map: 'cloud' });

    expect(saveEntries()).toEqual([
      expect.objectContaining({
        level: 'warn',
        msg: 'storage blocked',
        data: { op: 'remove', name: 'Error' },
      }),
    ]);
  });

  it('names the remove operation when migration cannot remove the v1 key', () => {
    storage.setItem(KEY_V1, v1());
    vi.spyOn(storage, 'removeItem').mockImplementation(() => {
      throw new Error('blocked');
    });

    expect(loadProgress()).toMatchObject({ map: 'tundra', level: 3 });

    expect(saveEntries()).toEqual([
      expect.objectContaining({ msg: 'migrated' }),
      expect.objectContaining({ msg: 'storage blocked', data: { op: 'remove', name: 'Error' } }),
    ]);
  });

  it('logs nothing for an empty store or a valid save', () => {
    loadProgress();
    storage.setItem(KEY, stored());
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
      expect(removeItem).toHaveBeenCalledWith(KEY_V1);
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
    storage.setItem(KEY, JSON.stringify({ ...valid, v: 1, map: 'secret' }));
    clearProgress();

    const cleared = saveEntries().filter((e) => e.msg === 'cleared');
    expect(cleared).toHaveLength(2);
    for (const e of cleared) expect(e.data).toBeUndefined();
  });

  it('never puts stored text in an entry, whichever check rejects it', () => {
    log.setThreshold('debug');
    const values = [
      'secret{broken',
      stored({ character: 'secret' }),
      stored({ v: 'secret' }),
      JSON.stringify('secret'),
    ];

    for (const value of values) {
      storage.setItem(KEY, value);
      loadProgress();
    }
    for (const value of ['secret{broken', v1({ map: 'secret' }), v1({ level: 'secret' })]) {
      storage.setItem(KEY_V1, value);
      loadProgress();
    }
    storage.setItem(KEY_V1, v1({ map: 'cloud', character: 'secret' }));
    storage.removeItem(KEY);
    loadProgress();

    expect(saveEntries()).toHaveLength(values.length + 4);
    expect(JSON.stringify(log.entries())).not.toContain('secret');
  });

  it('logs the migration with the versions and the number of cleared worlds only', () => {
    storage.setItem(KEY_V1, v1({ map: 'coral' }));

    loadProgress();

    expect(saveEntries()).toEqual([
      expect.objectContaining({
        level: 'info',
        msg: 'migrated',
        data: { from: 1, to: 2, cleared: 3 },
      }),
    ]);
  });

  it('logs select and level 0 when a map-select save is cleared', () => {
    saveProgress({ ...valid, map: null, level: null });
    clearProgress();

    expect(saveEntries().at(-1)?.data).toEqual({ map: 'select', level: 0 });
  });

  it('logs select and level 0 on map select', () => {
    saveProgress({ ...valid, map: null, level: null });

    expect(saveEntries()[0]?.data).toEqual({ map: 'select', level: 0 });
  });
});
