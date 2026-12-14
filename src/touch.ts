// Touch support: detects touch-only devices and holds the state of the on-screen buttons.
// The game reads this through ActionKeys, so touch and keyboard drive the same actions.
import type { Action } from './controls';

/**
 * True on phones and tablets with no mouse or trackpad. A device that also has a fine
 * pointer (a laptop with a touchscreen, an iPad with a trackpad) keeps keyboard controls.
 */
function detectTouchOnly(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.DEV) {
    const force = new URLSearchParams(window.location.search).get('touch');
    if (force === '1') return true;
    if (force === '0') return false;
  }
  const hasTouch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  const hasFinePointer = window.matchMedia('(any-pointer: fine)').matches;
  return hasTouch && !hasFinePointer;
}

export const touchOnly = detectTouchOnly();

/** On-screen buttons, pressed and released by the touch controls. */
class TouchState {
  private down = new Set<Action>();
  private justDown = new Set<Action>();
  private justUp = new Set<Action>();

  set(a: Action, on: boolean) {
    if (on && !this.down.has(a)) {
      this.down.add(a);
      this.justDown.add(a);
    }
    if (!on && this.down.has(a)) {
      this.down.delete(a);
      this.justUp.add(a);
    }
  }

  isDown(a: Action) {
    return this.down.has(a);
  }
  /** True once per press. */
  pressed(a: Action) {
    return this.justDown.delete(a);
  }
  /** True once per release. */
  released(a: Action) {
    return this.justUp.delete(a);
  }

  /** Let go of everything, e.g. when a scene starts or the game resumes. */
  reset() {
    this.down.clear();
    this.justDown.clear();
    this.justUp.clear();
  }
}

export const touch = new TouchState();
