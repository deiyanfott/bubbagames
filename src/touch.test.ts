import { describe, expect, it, vi } from 'vitest';
import {
  JOY_AIM,
  JOY_DEAD_ZONE,
  TAP_MIN,
  TapTracker,
  clampKnob,
  isCancelEvent,
  joystickActions,
  otherFingerDown,
  specialProgress,
} from './touch';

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

    expect(t.release(1, 'touchcancel')).toBe(false);
    expect(t.isPressed()).toBe(false);
  });

  it('taps normally after a cancelled touch', () => {
    const t = new TapTracker();
    t.press(1);
    t.release(1, 'pointercancel');

    t.press(1);

    expect(t.release(1, 'touchend')).toBe(true);
  });

  it('recognises both cancel event types and nothing else', () => {
    expect(isCancelEvent('touchcancel')).toBe(true);
    expect(isCancelEvent('pointercancel')).toBe(true);
    expect(isCancelEvent('touchend')).toBe(false);
    expect(isCancelEvent('pointerup')).toBe(false);
    expect(isCancelEvent(undefined)).toBe(false);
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
