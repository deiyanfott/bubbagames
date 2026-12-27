import { describe, expect, it, vi } from 'vitest';
import {
  JOY_AIM,
  JOY_DEAD_ZONE,
  TAP_MIN,
  TapTracker,
  barControl,
  clampKnob,
  isBesideGame,
  joystickActions,
  otherFingerDown,
  specialProgress,
} from './touch';

interface Device {
  maxTouchPoints?: number;
  ontouchstart?: boolean;
  /** The primary pointer the browser reports: a finger (coarse), a mouse or trackpad (fine). */
  primary?: 'coarse' | 'fine' | 'none';
  /** Whether any input is a fine pointer: a stylus, a paired Pencil, a trackpad or a mouse. */
  anyFine?: boolean;
  search?: string;
}

/** Loads touch.ts fresh for a pretend device, since it detects the device once at load. */
async function loadFor(device: Device) {
  vi.resetModules();
  const primary = device.primary ?? 'none';
  const queries: Record<string, boolean> = {
    '(pointer: coarse)': primary === 'coarse',
    '(pointer: fine)': primary === 'fine',
    '(any-pointer: coarse)': primary === 'coarse' || (device.maxTouchPoints ?? 0) > 0,
    '(any-pointer: fine)': primary === 'fine' || (device.anyFine ?? false),
  };
  const win: Record<string, unknown> = {
    location: { search: device.search ?? '' },
    matchMedia: (q: string) => ({ matches: queries[q] ?? false }),
  };
  if (device.ontouchstart) win.ontouchstart = null;
  vi.stubGlobal('window', win);
  vi.stubGlobal('navigator', { maxTouchPoints: device.maxTouchPoints ?? 0 });
  return import('./touch');
}

// Pointer values per device kind follow Patrick Lauke's published results (ADR 0008).
describe('touch mode detection', () => {
  it('uses touch mode on a phone', async () => {
    expect((await loadFor({ maxTouchPoints: 5, primary: 'coarse' })).touchMode).toBe(true);
  });

  it('accepts older browsers that only report ontouchstart', async () => {
    expect((await loadFor({ ontouchstart: true, primary: 'coarse' })).touchMode).toBe(true);
  });

  it('uses touch mode on an iPad with an Apple Pencil, trackpad or mouse', async () => {
    // Each makes iPadOS report a fine pointer, while the primary pointer stays the finger.
    const iPad = { maxTouchPoints: 5, primary: 'coarse', anyFine: true } as const;

    expect((await loadFor(iPad)).touchMode).toBe(true);
  });

  it('uses touch mode on a phone with a built-in stylus', async () => {
    const galaxyNote = { maxTouchPoints: 10, primary: 'coarse', anyFine: true } as const;

    expect((await loadFor(galaxyNote)).touchMode).toBe(true);
  });

  it('uses touch mode on a Surface-style tablet without its keyboard cover', async () => {
    expect((await loadFor({ maxTouchPoints: 10, primary: 'coarse' })).touchMode).toBe(true);
  });

  it('keeps keyboard controls on a Surface with its Type Cover attached', async () => {
    const surface = { maxTouchPoints: 10, primary: 'fine', anyFine: true } as const;

    expect((await loadFor(surface)).touchMode).toBe(false);
  });

  it('keeps keyboard controls on a touchscreen laptop', async () => {
    expect((await loadFor({ maxTouchPoints: 10, primary: 'fine' })).touchMode).toBe(false);
  });

  it('keeps keyboard controls on a desktop with no touchscreen', async () => {
    expect((await loadFor({ primary: 'fine' })).touchMode).toBe(false);
  });

  it('keeps keyboard controls on a touchscreen that reports no primary pointer', async () => {
    // Pins "coarse", not "not fine": a rule written as !(pointer: fine) would pass this device.
    expect((await loadFor({ maxTouchPoints: 5, primary: 'none' })).touchMode).toBe(false);
  });

  it('keeps keyboard controls when a coarse pointer comes with no touchscreen', async () => {
    expect((await loadFor({ primary: 'coarse' })).touchMode).toBe(false);
  });

  it('lets the dev server force touch mode on or off with ?touch=1 and ?touch=0', async () => {
    expect((await loadFor({ primary: 'fine', search: '?touch=1' })).touchMode).toBe(true);
    expect(
      (await loadFor({ maxTouchPoints: 5, primary: 'coarse', search: '?touch=0' })).touchMode,
    ).toBe(false);
  });

  it('ignores ?touch= in production builds', async () => {
    vi.stubEnv('DEV', false);

    expect((await loadFor({ primary: 'fine', search: '?touch=1' })).touchMode).toBe(false);
  });

  it('is off when there is no browser window', async () => {
    vi.resetModules();
    vi.stubGlobal('window', undefined);

    expect((await import('./touch')).touchMode).toBe(false);
  });
});

describe('on-screen button state', () => {
  it('reports a held button as down until it is released', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5, primary: 'coarse' });

    touch.set('attack', true);
    expect(touch.isDown('attack')).toBe(true);

    touch.set('attack', false);
    expect(touch.isDown('attack')).toBe(false);
  });

  it('reports a press and a release once each', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5, primary: 'coarse' });

    touch.set('jump', true);
    expect(touch.pressed('jump')).toBe(true);
    expect(touch.pressed('jump')).toBe(false);

    touch.set('jump', false);
    expect(touch.released('jump')).toBe(true);
    expect(touch.released('jump')).toBe(false);
  });

  it('reports a press as unread until it is read or the frame ends, finger up or not', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5, primary: 'coarse' });

    touch.set('attack', true);
    touch.set('attack', false);
    expect(touch.isUnread('attack')).toBe(true);
    // The diagnostics show the fingers that are down, so this must not count the tap.
    expect(touch.isDown('attack')).toBe(false);
    touch.endFrame();
    expect(touch.isUnread('attack')).toBe(false);

    touch.set('jump', true);
    touch.pressed('jump');
    expect(touch.isUnread('jump')).toBe(false);
  });

  it('does not report a second press while the button stays held', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5, primary: 'coarse' });

    touch.set('special', true);
    touch.pressed('special');
    touch.set('special', true);

    expect(touch.pressed('special')).toBe(false);
  });

  it('ignores a release for a button that was not held', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5, primary: 'coarse' });

    touch.set('left', false);

    expect(touch.released('left')).toBe(false);
  });

  it('lets go of everything on reset, including presses not yet read', async () => {
    const { touch } = await loadFor({ maxTouchPoints: 5, primary: 'coarse' });
    touch.set('right', true);
    touch.set('aim', true);

    touch.reset();

    expect(touch.isDown('right')).toBe(false);
    expect(touch.pressed('aim')).toBe(false);
  });
});

describe('TapTracker', () => {
  it('counts a tap when the same finger goes down and up', () => {
    const t = new TapTracker();
    t.press(1);
    expect(t.isPressed()).toBe(true);
    expect(t.release(1)).toBe(true);
    expect(t.isPressed()).toBe(false);
  });

  it('ignores a finger that went down somewhere else', () => {
    const t = new TapTracker();
    expect(t.release(3)).toBe(false);
  });

  it('ignores a different finger lifting over the target', () => {
    const t = new TapTracker();
    t.press(1);
    expect(t.release(2)).toBe(false);
    expect(t.isPressed()).toBe(true);
  });

  it('forgets a finger that slid off the target', () => {
    const t = new TapTracker();
    t.press(1);
    t.cancel(1);
    expect(t.release(1)).toBe(false);
  });

  it('counts each finger once', () => {
    const t = new TapTracker();
    t.press(1);
    expect(t.release(1)).toBe(true);
    expect(t.release(1)).toBe(false);
  });
});

describe('TAP_MIN', () => {
  it('is 44 CSS px at the smallest supported phone scale', () => {
    const scale = Math.min(844 / 960, 390 / 540);
    expect(TAP_MIN * scale).toBeGreaterThanOrEqual(44);
  });
});

describe('joystickActions', () => {
  const R = 70;
  const at = (jx: number, jy: number) => joystickActions(jx * R, jy * R, R);

  it('does nothing inside the dead zone', () => {
    expect(at(0.29, 0)).toEqual({ left: false, right: false, aim: false });
    expect(at(-0.29, 0)).toEqual({ left: false, right: false, aim: false });
  });

  it('walks just past the dead zone', () => {
    expect(at(0.31, 0).right).toBe(true);
    expect(at(-0.31, 0).left).toBe(true);
  });

  it('aims only past the aim line', () => {
    expect(at(0, -0.54).aim).toBe(false);
    expect(at(0, -0.56).aim).toBe(true);
    expect(at(0, 0.9).aim).toBe(false);
  });

  it('walks and aims together on an up diagonal', () => {
    const d = Math.SQRT1_2;
    expect(at(d, -d)).toEqual({ left: false, right: true, aim: true });
  });

  it('uses the thresholds from JOY_DEAD_ZONE and JOY_AIM', () => {
    expect(JOY_DEAD_ZONE).toBe(0.3);
    expect(JOY_AIM).toBe(0.55);
  });
});

describe('clampKnob', () => {
  it('leaves a knob inside the circle alone', () => {
    expect(clampKnob(30, -40, 70)).toEqual({ dx: 30, dy: -40 });
  });

  it('pulls a knob outside the circle back to its edge, keeping the direction', () => {
    const k = clampKnob(300, -400, 70);
    expect(Math.hypot(k.dx, k.dy)).toBeCloseTo(70);
    expect(k.dx / k.dy).toBeCloseTo(-0.75);
  });
});

describe('specialProgress', () => {
  it('is 0 just after use', () => {
    expect(specialProgress(1000, 5000, 4000)).toBe(0);
  });

  it('is halfway at half the cooldown', () => {
    expect(specialProgress(3000, 5000, 4000)).toBe(0.5);
  });

  it('is 1 (ready) once the ready time is reached', () => {
    expect(specialProgress(5000, 5000, 4000)).toBe(1);
    expect(specialProgress(9000, 5000, 4000)).toBe(1);
  });

  it('clamps when the ready time is further off than one cooldown', () => {
    expect(specialProgress(0, 9000, 4000)).toBe(0);
  });

  it('is ready when there is no cooldown', () => {
    expect(specialProgress(0, 10, 0)).toBe(1);
  });
});

describe('TapTracker and cancelled touches', () => {
  it('does not tap when the system cancels the touch', () => {
    const t = new TapTracker();
    t.press(1);

    expect(t.release(1, true)).toBe(false);
    expect(t.isPressed()).toBe(false);
  });

  it('taps normally after a cancelled touch', () => {
    const t = new TapTracker();
    t.press(1);
    t.release(1, true);

    t.press(1);

    expect(t.release(1, false)).toBe(true);
  });
});

describe('otherFingerDown', () => {
  const pointer = (id: number, isDown: boolean) => ({ id, isDown });

  it('is false when only the tapping finger is involved', () => {
    expect(otherFingerDown([pointer(0, false), pointer(1, true)], 1)).toBe(false);
  });

  it('is true when another finger is still down', () => {
    expect(otherFingerDown([pointer(1, false), pointer(2, true)], 1)).toBe(true);
  });

  it('is false with no fingers down', () => {
    expect(otherFingerDown([pointer(0, false), pointer(1, false)], 1)).toBe(false);
  });
});

// The canvas is x 0 to 960 and y 0 to 540. The figures are the table in ADR 0016.
describe('isBesideGame', () => {
  it.each([
    [0, 0],
    [959.9, 539.9],
    [480, 270],
  ])('is false on the game at %d, %d', (x, y) => {
    expect(isBesideGame(x, y)).toBe(false);
  });

  it.each([
    ['left', -0.1, 270],
    ['right', 960, 270],
    ['above', 480, -0.1],
    ['below', 480, 540],
  ])('is true just %s of the game', (_side, x, y) => {
    expect(isBesideGame(x, y)).toBe(true);
  });
});

describe('barControl', () => {
  it.each([
    ['left of the game, low', -50, 500, 'joy'],
    ['left of the game, just under the joystick corner top', -50, 280.1, 'joy'],
    ['left of the game, at y 280', -50, 280, null],
    ['left of the game, high up', -50, 20, null],
    ['below the game, at the far left', 0, 560, 'joy'],
    ['below the game, just inside x 280', 279.9, 560, 'joy'],
    ['below the game, at x 280', 280, 560, null],
    ['below the game and left of it', -50, 600, 'joy'],
    ['below the game, just left of SPECIAL', 675.9, 560, null],
    ['below the game, where SPECIAL starts', 676, 560, 'special'],
    ['below the game, halfway between SPECIAL and ATTACK', 803, 560, 'special'],
    ['below the game, just past halfway', 803.1, 560, 'attack'],
    ['below the game, at the far right', 959, 560, 'attack'],
    ['below the game and right of it', 1000, 600, 'attack'],
    ['right of the game, just under y 280', 1000, 280.1, 'attack'],
    ['right of the game, at y 280', 1000, 280, null],
    ['right of the game, at y 82', 1000, 82, null],
    ['right of the game, just above y 82', 1000, 81.9, 'menu'],
    ['right of the game, level with the top', 960, 0, 'menu'],
    ['above the game, just right of x 878', 878.1, -20, 'menu'],
    ['above the game, at x 878', 878, -20, null],
    ['above the game and right of it', 1000, -20, 'menu'],
    ['above the game, in the middle', 480, -20, null],
    ['above the game and left of it', -50, -20, null],
  ])('%s belongs to %s', (_where, x, y, control) => {
    expect(barControl(x, y)).toBe(control);
  });

  it.each([
    ['the joystick', 120, 422],
    ['ATTACK', 868, 440],
    ['SPECIAL', 738, 474],
    ['the menu button', 922, 38],
    ['open sky', 480, 250],
  ])('gives nothing on the game, even on %s', (_name, x, y) => {
    expect(barControl(x, y)).toBeNull();
  });
});
