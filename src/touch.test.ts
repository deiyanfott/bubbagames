import { describe, expect, it, vi } from 'vitest';

interface Device {
  maxTouchPoints?: number;
  ontouchstart?: boolean;
  finePointer?: boolean;
  search?: string;
}

/** Loads touch.ts fresh for a pretend device, since it detects the device once at load. */
async function loadFor(device: Device) {
  vi.resetModules();
  const win: Record<string, unknown> = {
    location: { search: device.search ?? '' },
    matchMedia: (q: string) => ({
      matches: q === '(any-pointer: fine)' && (device.finePointer ?? false),
    }),
  };
  if (device.ontouchstart) win.ontouchstart = null;
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', { maxTouchPoints: device.maxTouchPoints ?? 0 });
  return import('./touch');
}

describe('touch-only detection', () => {
  it('treats a phone (touch, no mouse or trackpad) as touch-only', async () => {
    expect((await loadFor({ maxTouchPoints: 5 })).touchOnly).toBe(true);
  });

  it('accepts older browsers that only report ontouchstart', async () => {
    expect((await loadFor({ ontouchstart: true })).touchOnly).toBe(true);
  });

  it('keeps keyboard controls on a touchscreen laptop with a trackpad', async () => {
    expect((await loadFor({ maxTouchPoints: 10, finePointer: true })).touchOnly).toBe(false);
  });

  it('keeps keyboard controls on a desktop with no touchscreen', async () => {
    expect((await loadFor({ finePointer: true })).touchOnly).toBe(false);
  });

  it('lets the dev server force touch mode on or off with ?touch=1 and ?touch=0', async () => {
    expect((await loadFor({ finePointer: true, search: '?touch=1' })).touchOnly).toBe(true);
    expect((await loadFor({ maxTouchPoints: 5, search: '?touch=0' })).touchOnly).toBe(false);
  });

  it('ignores ?touch= in production builds', async () => {
    vi.stubEnv('DEV', false);

    expect((await loadFor({ finePointer: true, search: '?touch=1' })).touchOnly).toBe(false);
  });

  it('is off when there is no browser window', async () => {
    vi.resetModules();
    vi.stubGlobal('window', undefined);

    expect((await import('./touch')).touchOnly).toBe(false);
  });
});

describe('on-screen button state', () => {
  it('reports a held button as down until it is released', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5 });

    touch.set('attack', true);
    expect(touch.isDown('attack')).toBe(true);

    touch.set('attack', false);
    expect(touch.isDown('attack')).toBe(false);
  });

  it('reports a press and a release once each', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5 });

    touch.set('jump', true);
    expect(touch.pressed('jump')).toBe(true);
    expect(touch.pressed('jump')).toBe(false);

    touch.set('jump', false);
    expect(touch.released('jump')).toBe(true);
    expect(touch.released('jump')).toBe(false);
  });

  it('does not report a second press while the button stays held', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5 });

    touch.set('special', true);
    touch.pressed('special');
    touch.set('special', true);

    expect(touch.pressed('special')).toBe(false);
  });

  it('ignores a release for a button that was not held', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5 });

    touch.set('left', false);

    expect(touch.released('left')).toBe(false);
  });

  it('lets go of everything on reset, including presses not yet read', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5 });
    touch.set('right', true);
    touch.set('aim', true);

    touch.reset();

    expect(touch.isDown('right')).toBe(false);
    expect(touch.pressed('aim')).toBe(false);
  });
});
