import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The log keeps its state at module level, so each test loads a fresh copy.
async function loadLog() {
  vi.resetModules();
  return import('./log');
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('DEV', true);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the ring buffer', () => {
  it('keeps the newest 400 entries, oldest first, after wrapping', async () => {
    const { log, LOG_CAPACITY } = await loadLog();
    log.setThreshold('debug');
    log.clear();

    for (let i = 0; i < LOG_CAPACITY + 25; i++) log.info('scene', `e${i}`);
    const msgs = log.entries().map((e) => e.msg);

    expect(msgs).toHaveLength(LOG_CAPACITY);
    expect(msgs[0]).toBe('e25');
    expect(msgs[LOG_CAPACITY - 1]).toBe(`e${LOG_CAPACITY + 24}`);
    expect(msgs).toEqual(Array.from({ length: LOG_CAPACITY }, (_, i) => `e${i + 25}`));
  });

  it('returns entries in order before it is full', async () => {
    const { log } = await loadLog();
    log.clear();

    log.info('scene', 'a');
    log.warn('life', 'b');

    expect(log.entries().map((e) => e.msg)).toEqual(['a', 'b']);
  });

  it('tail gives the newest entries, oldest first, before and after wrapping', async () => {
    const { log, LOG_CAPACITY } = await loadLog();
    log.clear();
    const tail = (n: number) => log.tail(n).map((e) => e.msg);

    for (let i = 0; i < 3; i++) log.info('scene', `e${i}`);
    expect(tail(2)).toEqual(['e1', 'e2']);
    expect(tail(10)).toEqual(['e0', 'e1', 'e2']);
    expect(tail(0)).toEqual([]);

    for (let i = 3; i < LOG_CAPACITY + 5; i++) log.info('scene', `e${i}`);
    expect(tail(2)).toEqual([`e${LOG_CAPACITY + 3}`, `e${LOG_CAPACITY + 4}`]);
    expect(tail(LOG_CAPACITY + 1)[0]).toBe('e5');
  });

  it('returns a copy, so a caller cannot change the log', async () => {
    const { log } = await loadLog();
    log.clear();
    log.info('scene', 'a');

    log.entries().pop();

    expect(log.entries()).toHaveLength(1);
  });

  it('clear empties the buffer and zeroes the counters', async () => {
    const { log } = await loadLog();
    log.info('scene', 'a');
    log.count('dom.touchstart');

    log.clear();

    expect(log.entries()).toEqual([]);
    expect(log.counter('dom.touchstart')).toBe(0);
  });

  it('stamps whole milliseconds since page load', async () => {
    const { log } = await loadLog();
    log.clear();
    vi.advanceTimersByTime(1234);

    log.info('scene', 'later');

    const t = log.entries()[0].tMs;
    expect(Number.isInteger(t)).toBe(true);
    expect(t).toBeGreaterThanOrEqual(1234);
  });
});

describe('thresholds', () => {
  const record = (log: Awaited<ReturnType<typeof loadLog>>['log']) => {
    log.clear();
    log.error('error', 'e');
    log.warn('error', 'w');
    log.info('error', 'i');
    log.debug('error', 'd');
    return log.entries().map((e) => e.msg);
  };

  it('off records nothing', async () => {
    const { log } = await loadLog();
    log.setThreshold('off');

    expect(record(log)).toEqual([]);
  });

  it('debug records everything', async () => {
    const { log } = await loadLog();
    log.setThreshold('debug');

    expect(record(log)).toEqual(['e', 'w', 'i', 'd']);
  });

  it.each([
    ['error', ['e']],
    ['warn', ['e', 'w']],
    ['info', ['e', 'w', 'i']],
  ] as const)('%s keeps only that level and above', async (level, expected) => {
    const { log } = await loadLog();
    log.setThreshold(level);

    expect(record(log)).toEqual(expected);
  });

  it('on() says whether a level would be recorded', async () => {
    const { log } = await loadLog();
    log.setThreshold('warn');

    expect([log.on('error'), log.on('warn'), log.on('info'), log.on('debug')]).toEqual([
      true,
      true,
      false,
      false,
    ]);
    expect(log.threshold()).toBe('warn');
  });

  it('starts at info in dev, debug with ?log=debug, and off in production', async () => {
    expect((await loadLog()).log.threshold()).toBe('info');

    vi.stubGlobal('window', { location: { search: '?log=debug' } });
    expect((await loadLog()).log.threshold()).toBe('debug');

    vi.stubGlobal('window', { location: { search: '?log=other' } });
    expect((await loadLog()).log.threshold()).toBe('info');

    vi.stubEnv('DEV', false);
    expect((await loadLog()).log.threshold()).toBe('off');
  });
});

describe('data limits', () => {
  it('cuts strings to 60 characters', async () => {
    const { log } = await loadLog();
    log.clear();

    log.info('error', 'long', { text: 'x'.repeat(100), short: 'ok' });

    expect(log.entries()[0].data).toEqual({ text: 'x'.repeat(60), short: 'ok' });
  });

  it('keeps at most 8 keys, the first ones', async () => {
    const { log } = await loadLog();
    log.clear();
    const data = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, i]));

    log.info('error', 'many', data);

    expect(Object.keys(log.entries()[0].data ?? {})).toEqual([
      'k0',
      'k1',
      'k2',
      'k3',
      'k4',
      'k5',
      'k6',
      'k7',
    ]);
  });

  it('copies data, so reusing the caller object changes nothing', async () => {
    const { log } = await loadLog();
    log.clear();
    const data: Record<string, number> = { n: 1 };

    log.info('scene', 'a', data);
    data.n = 2;

    expect(log.entries()[0].data).toEqual({ n: 1 });
  });

  it('leaves data undefined when none is given', async () => {
    const { log } = await loadLog();
    log.clear();

    log.info('scene', 'plain');

    expect(log.entries()[0].data).toBeUndefined();
  });
});

describe('counters', () => {
  it('count and report each counter separately', async () => {
    const { log } = await loadLog();
    log.clear();

    log.count('dom.touchstart');
    log.count('dom.touchstart');
    log.count('phaser.down');

    expect(log.counter('dom.touchstart')).toBe(2);
    expect(log.counter('phaser.down')).toBe(1);
    expect(log.counter('dom.touchend')).toBe(0);
  });

  it('do not count while the log is off', async () => {
    const { log } = await loadLog();
    log.setThreshold('off');

    log.count('dom.touchstart');

    expect(log.counter('dom.touchstart')).toBe(0);
  });
});

describe('console output', () => {
  const spies = () => ({
    error: vi.spyOn(console, 'error').mockImplementation(() => undefined),
    warn: vi.spyOn(console, 'warn').mockImplementation(() => undefined),
    info: vi.spyOn(console, 'info').mockImplementation(() => undefined),
    debug: vi.spyOn(console, 'debug').mockImplementation(() => undefined),
  });
  const all = async () => {
    const { log } = await loadLog();
    log.setThreshold('debug');
    log.error('error', 'e');
    log.warn('error', 'w', { n: 1 });
    log.info('scene', 'i');
    log.debug('pointer', 'd');
  };

  it('mirrors each level to its console method, prefixed with the category, in dev', async () => {
    const c = spies();

    await all();

    expect(c.error).toHaveBeenCalledWith('[error] e');
    expect(c.warn).toHaveBeenCalledWith('[error] w', { n: 1 });
    expect(c.info).toHaveBeenCalledWith('[scene] i');
    expect(c.debug).toHaveBeenCalledWith('[pointer] d');
  });

  it('prints nothing when DEV is false', async () => {
    vi.stubEnv('DEV', false);
    const c = spies();

    await all();

    for (const spy of Object.values(c)) expect(spy).not.toHaveBeenCalled();
  });
});

describe('the forest category', () => {
  it('records forest entries with game coordinates', async () => {
    const { log } = await loadLog();
    log.setThreshold('debug');
    log.clear();

    log.warn('forest', 'hero inside blocker', { kind: 'boulder', heroX: 10, blockerX: 12 });
    log.debug('forest', 'bark push start', { heroX: 5, wall: false });

    expect(log.entries().map((e) => [e.cat, e.msg])).toEqual([
      ['forest', 'hero inside blocker'],
      ['forest', 'bark push start'],
    ]);
  });
});

describe('the candy category', () => {
  it('records candy entries with game coordinates', async () => {
    const { log } = await loadLog();
    log.setThreshold('debug');
    log.clear();

    log.warn('candy', 'gumball alive', { x: 10, y: 20, vx: 0, vy: 0 });
    log.debug('candy', 'gumball removed', { reason: 'popped', bounces: 2 });
    log.debug('candy', 'reindeer pit edge', { outcome: 'turned', x: 5 });

    expect(log.entries().map((e) => [e.cat, e.msg])).toEqual([
      ['candy', 'gumball alive'],
      ['candy', 'gumball removed'],
      ['candy', 'reindeer pit edge'],
    ]);
  });
});

describe('errorName', () => {
  it('gives an error its name and anything else its type', async () => {
    const { errorName } = await loadLog();
    const e = new Error('detail we do not log');
    e.name = 'QuotaExceededError';

    expect(errorName(e)).toBe('QuotaExceededError');
    expect(errorName('text')).toBe('string');
    expect(errorName(undefined)).toBe('undefined');
  });
});

describe('storage and network', () => {
  it('touches none of them, however much is logged', async () => {
    const calls = {
      fetch: vi.fn(),
      xhr: vi.fn(),
      ws: vi.fn(),
      beacon: vi.fn(),
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
    };
    vi.stubGlobal('fetch', calls.fetch);
    vi.stubGlobal('XMLHttpRequest', calls.xhr);
    vi.stubGlobal('WebSocket', calls.ws);
    vi.stubGlobal('navigator', { sendBeacon: calls.beacon });
    const storage = {
      getItem: calls.getItem,
      setItem: calls.setItem,
      removeItem: calls.removeItem,
    };
    vi.stubGlobal('localStorage', storage);
    vi.stubGlobal('sessionStorage', storage);
    vi.stubGlobal('window', { location: { search: '' }, localStorage: storage });
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    const { log } = await loadLog();
    log.setThreshold('debug');

    for (let i = 0; i < 500; i++) {
      log.info('save', 'x', { a: 'b' });
      log.debug('dom', 'y');
      log.count('dom.touchend');
    }
    log.entries();
    log.clear();

    for (const fn of Object.values(calls)) expect(fn).not.toHaveBeenCalled();
  });
});
