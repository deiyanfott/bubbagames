import { beforeEach, describe, expect, it, vi } from 'vitest';
import { log } from './log';
import { setupLandscape } from './orientation';

/** A phone, the page and the game, with only the members setupLandscape uses. */
function device() {
  const classes = new Set<string>();
  const onWindow = new Map<string, () => void>();
  const frames: (() => void)[] = [];
  const screenSize = { innerWidth: 844, innerHeight: 390 };
  const refresh = vi.fn();

  vi.stubGlobal(
    'window',
    Object.assign(screenSize, {
      addEventListener: (name: string, fn: () => void) => onWindow.set(name, fn),
    }),
  );
  vi.stubGlobal('document', {
    body: {
      classList: {
        add: (c: string) => classes.add(c),
        contains: (c: string) => classes.has(c),
        toggle: (c: string, on: boolean) => (on ? classes.add(c) : classes.delete(c)),
      },
    },
    addEventListener: vi.fn(),
  });
  vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn));

  return {
    classes,
    frames,
    refresh,
    start() {
      setupLandscape({
        scale: { getParentBounds: () => false, refresh },
        canvas: { clientWidth: 693.4, clientHeight: 390 },
      } as never);
    },
    hold(way: 'upright' | 'sideways') {
      screenSize.innerWidth = way === 'upright' ? 390 : 844;
      screenSize.innerHeight = way === 'upright' ? 844 : 390;
    },
    fire(name: 'resize' | 'orientationchange') {
      onWindow.get(name)?.();
    },
    runFrames() {
      for (const fn of frames.splice(0)) fn();
    },
  };
}

const layouts = () =>
  log
    .entries()
    .filter((e) => e.msg === 'layout')
    .map((e) => e.data);

describe('setupLandscape, laying out after the screen changes', () => {
  let phone: ReturnType<typeof device>;

  beforeEach(() => {
    log.setThreshold('info');
    phone = device();
    phone.start();
    phone.runFrames();
    phone.refresh.mockClear();
    log.clear();
  });

  it('asks for one frame however many events arrive before it', () => {
    phone.hold('upright');

    for (let i = 0; i < 4; i++) {
      phone.fire('resize');
      phone.fire('orientationchange');
    }

    expect(phone.frames).toHaveLength(1);
    phone.runFrames();
    expect(phone.refresh).toHaveBeenCalledTimes(1);
    expect(layouts()).toHaveLength(1);
  });

  it('asks again for an event after the frame has run', () => {
    phone.fire('resize');
    phone.runFrames();

    phone.fire('resize');

    expect(phone.frames).toHaveLength(1);
    phone.runFrames();
    expect(phone.refresh).toHaveBeenCalledTimes(2);
  });

  it('turns the game at once when the device is held upright', () => {
    phone.hold('upright');

    phone.fire('orientationchange');

    expect(phone.classes.has('rotated')).toBe(true);
  });

  it('reads the orientation when the frame runs, not when it was asked for', () => {
    phone.hold('upright');
    phone.fire('resize');
    // Turned back before the frame, with no event of its own yet.
    phone.hold('sideways');

    phone.runFrames();

    expect(phone.classes.has('rotated')).toBe(false);
    expect(layouts()).toEqual([{ w: 844, h: 390, rotated: false, canvasW: 693, canvasH: 390 }]);
  });
});
