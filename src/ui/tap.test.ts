import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Phaser needs a browser. tapZone reads only these event names, so a stand-in is enough.
vi.mock('phaser', () => ({
  default: {
    Input: {
      Events: {
        GAMEOBJECT_POINTER_DOWN: 'gameobjectdown',
        GAMEOBJECT_POINTER_OUT: 'gameobjectout',
        GAMEOBJECT_POINTER_UP: 'gameobjectup',
        POINTER_UP: 'pointerup',
      },
    },
    GameObjects: { Events: { DESTROY: 'destroy' } },
  },
}));

const { tapZone } = await import('./tap');
const { log } = await import('../log');

class Emitter {
  private handlers = new Map<string, ((...a: unknown[]) => void)[]>();
  on(ev: string, fn: (...a: unknown[]) => void) {
    this.handlers.set(ev, [...(this.handlers.get(ev) ?? []), fn]);
    return this;
  }
  once(ev: string, fn: (...a: unknown[]) => void) {
    return this.on(ev, fn);
  }
  off() {
    return this;
  }
  emit(ev: string, ...a: unknown[]) {
    for (const h of this.handlers.get(ev) ?? []) h(...a);
  }
}

function setUp(label?: string) {
  const zone = Object.assign(new Emitter(), { setInteractive: vi.fn() });
  const scene = { input: new Emitter(), add: { zone: () => zone } };
  const fn = vi.fn();
  tapZone(scene as never, 0, 0, 100, 40, fn, label === undefined ? {} : { label });
  return { zone, fn };
}

describe('tapZone', () => {
  beforeEach(() => {
    log.setThreshold('info');
    log.clear();
  });
  afterEach(() => {
    log.setThreshold('info');
    log.clear();
  });

  it('fires the tap on a down and up of the same finger, and logs nothing', () => {
    const { zone, fn } = setUp('PLAY');
    const p = { id: 1, wasCanceled: false };

    zone.emit('gameobjectdown', p);
    zone.emit('gameobjectup', p);

    expect(fn).toHaveBeenCalledWith(p);
    expect(log.entries()).toEqual([]);
  });

  it('logs a cancelled tap with the button label and does not fire the tap', () => {
    const { zone, fn } = setUp('PLAY');
    const p = { id: 1, wasCanceled: true };

    zone.emit('gameobjectdown', p);
    zone.emit('gameobjectup', p);

    expect(fn).not.toHaveBeenCalled();
    expect(log.entries()).toEqual([
      expect.objectContaining({
        level: 'info',
        cat: 'touchui',
        msg: 'tap cancelled',
        data: { label: 'PLAY' },
      }),
    ]);
  });

  it('labels a cancelled tap on an unnamed zone as zone', () => {
    const { zone } = setUp();

    zone.emit('gameobjectdown', { id: 1, wasCanceled: true });
    zone.emit('gameobjectup', { id: 1, wasCanceled: true });

    expect(log.entries()[0].data).toEqual({ label: 'zone' });
  });
});
