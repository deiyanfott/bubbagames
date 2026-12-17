import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Records the tones played, so tests can check sound without real audio hardware. */
class FakeAudioContext {
  static played: number[] = [];
  static created = 0;
  static resumed = 0;
  state = 'running';
  currentTime = 0;
  destination = {};
  constructor() {
    FakeAudioContext.created++;
  }
  resume() {
    FakeAudioContext.resumed++;
    this.state = 'running';
    return Promise.resolve();
  }
  createOscillator() {
    const param = {
      setValueAtTime: (v: number) => FakeAudioContext.played.push(v),
      exponentialRampToValueAtTime: vi.fn(),
    };
    return {
      type: 'square',
      frequency: param,
      connect: (n: unknown) => n,
      start: vi.fn(),
      stop: vi.fn(),
    };
  }
  createGain() {
    const node = {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: (n: unknown) => n,
    };
    return node;
  }
}

// sfx keeps one AudioContext per page, so each test loads a fresh copy of the module.
async function loadSfx() {
  vi.resetModules();
  return (await import('./sfx')).sfx;
}

beforeEach(() => {
  FakeAudioContext.played = [];
  FakeAudioContext.created = 0;
  FakeAudioContext.resumed = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('sfx', () => {
  it('plays a tone through the Web Audio API', async () => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const sfx = await loadSfx();

    sfx.jump();

    expect(FakeAudioContext.played).toContain(300);
  });

  it('makes a sound for every game event', async () => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const sfx = await loadSfx();
    const events = Object.entries(sfx).filter(
      ([name]) => name !== 'toggleMute' && name !== 'isMuted',
    );

    for (const [name, play] of events) {
      FakeAudioContext.played = [];
      play();
      vi.runAllTimers();
      expect(FakeAudioContext.played.length, name).toBeGreaterThan(0);
    }
  });

  it('plays multi-note jingles over time', async () => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const sfx = await loadSfx();

    sfx.win();
    vi.runAllTimers();

    expect(FakeAudioContext.played).toEqual(expect.arrayContaining([523, 659, 784, 1046]));
  });

  it('creates one audio context and reuses it', async () => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const sfx = await loadSfx();

    sfx.jump();
    sfx.attack();

    expect(FakeAudioContext.created).toBe(1);
  });

  it('uses the prefixed constructor on older Safari', async () => {
    vi.stubGlobal('window', { webkitAudioContext: FakeAudioContext });
    const sfx = await loadSfx();

    sfx.select();

    expect(FakeAudioContext.played).toContain(880);
  });

  it('resumes audio the browser started suspended', async () => {
    // Browsers start audio suspended until the player interacts, so the first sound resumes it.
    class SuspendedAudioContext extends FakeAudioContext {
      override state = 'suspended';
    }
    vi.stubGlobal('window', { AudioContext: SuspendedAudioContext });
    const sfx = await loadSfx();

    sfx.jump();

    expect(FakeAudioContext.resumed).toBe(1);
    expect(FakeAudioContext.played).toContain(300);
  });

  it('stays silent, without errors, when the browser has no Web Audio', async () => {
    vi.stubGlobal('window', {});
    const sfx = await loadSfx();

    expect(() => {
      sfx.boom();
    }).not.toThrow();
  });

  it('plays nothing while muted, and toggling twice turns sound back on', async () => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const sfx = await loadSfx();

    sfx.toggleMute();
    sfx.hit();
    expect(sfx.isMuted()).toBe(true);
    expect(FakeAudioContext.played).toHaveLength(0);

    sfx.toggleMute();
    sfx.hit();
    expect(sfx.isMuted()).toBe(false);
    expect(FakeAudioContext.played).toContain(160);
  });
});

describe('sfx diagnostics', () => {
  it('logs the audio state each time the browser changes it', async () => {
    // iOS interrupts audio on a home-screen swipe, which is when the touch bug clears.
    const made: WatchedContext[] = [];
    class WatchedContext extends FakeAudioContext {
      onstatechange: (() => void) | null = null;
      constructor() {
        super();
        made.push(this);
      }
    }
    vi.stubGlobal('window', { AudioContext: WatchedContext });
    const sfx = await loadSfx();
    const { log } = await import('./log');
    log.clear();

    sfx.jump();
    made[0].state = 'interrupted';
    made[0].onstatechange?.();

    const states = log
      .entries()
      .filter((e) => e.msg === 'state')
      .map((e) => e.data?.state);
    expect(states).toEqual(['interrupted']);
    expect(log.entries().some((e) => e.msg === 'context created')).toBe(true);
  });

  it('logs a failed context once and stays silent', async () => {
    const BrokenContext = function () {
      const err = new Error('blocked');
      err.name = 'NotAllowedError';
      throw err;
    };
    vi.stubGlobal('window', { AudioContext: BrokenContext });
    const sfx = await loadSfx();
    const { log } = await import('./log');
    log.clear();

    sfx.jump();
    sfx.attack();

    const failures = log.entries().filter((e) => e.msg === 'construction failed');
    expect(failures).toHaveLength(1);
    expect(failures[0].data).toEqual({ name: 'NotAllowedError' });
  });

  it('warns when resume is rejected and still plays on', async () => {
    class RefusedContext extends FakeAudioContext {
      override state = 'suspended';
      override resume() {
        const err = new Error('refused');
        err.name = 'InvalidStateError';
        return Promise.reject(err);
      }
    }
    vi.stubGlobal('window', { AudioContext: RefusedContext });
    const sfx = await loadSfx();
    const { log } = await import('./log');
    log.clear();

    sfx.jump();
    await vi.advanceTimersByTimeAsync(0);

    const warn = log.entries().find((e) => e.msg === 'resume rejected');
    expect(warn?.level).toBe('warn');
    expect(warn?.data).toEqual({ name: 'InvalidStateError' });
    expect(FakeAudioContext.played).toContain(300);
  });

  it('reports the audio state, or none before any sound', async () => {
    vi.stubGlobal('window', { AudioContext: FakeAudioContext });
    const sfx = await loadSfx();
    const { audioState } = await import('./sfx');

    expect(audioState()).toBe('none');
    sfx.jump();
    expect(audioState()).toBe('running');
  });
});
