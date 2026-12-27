// Touch support: decides touch mode (ADR 0008) and holds the state of the on-screen buttons.
// The game reads this through ActionKeys, so touch and keyboard drive the same actions.
import { H, W } from './constants';
import type { Action } from './controls';

/** Reads the device once at load. See `touchMode` for the rule. */
function detectTouchMode(): boolean {
  if (typeof window === 'undefined') return false;
  if (import.meta.env.DEV) {
    const force = new URLSearchParams(window.location.search).get('touch');
    if (force === '1') return true;
    if (force === '0') return false;
  }
  const hasTouch = navigator.maxTouchPoints > 0 || 'ontouchstart' in window;
  // The primary pointer, not any pointer. iPadOS reports a fine pointer whenever an Apple Pencil
  // is expected (WebKit bug 212580), and stylus phones do too, but both keep a coarse primary
  // pointer. A touchscreen laptop's primary pointer is its trackpad or mouse, so it stays fine.
  const isPrimaryCoarse = window.matchMedia('(pointer: coarse)').matches;
  return hasTouch && isPrimaryCoarse;
}

/**
 * True in touch mode: phones and tablets, meaning a touchscreen whose primary pointer is a
 * finger, with or without a stylus, trackpad or keyboard case. Laptops and desktops, touchscreen
 * or not, keep keyboard controls (ADR 0008). Decided once when the page loads, so attaching or
 * removing a keyboard cover takes a reload. The keyboard still works in touch mode.
 */
export const touchMode = detectTouchMode();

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

  /** Whether a finger is on the button right now. The diagnostics show this. */
  isDown(a: Action) {
    return this.down.has(a);
  }
  /**
   * True from a press until `pressed` reads it or the frame ends, even if the finger is up again.
   * Without this a tap that fits between two slow frames would be lost (ADR 0018).
   */
  isUnread(a: Action) {
    return this.justDown.has(a);
  }
  /** True once per press. */
  pressed(a: Action) {
    return this.justDown.delete(a);
  }
  /** True once per release. */
  released(a: Action) {
    return this.justUp.delete(a);
  }

  /**
   * Forgets presses and releases nobody read this frame. GameScene skips reading the hero's
   * actions while the hero is dying or the level is done, so without this a jump tapped then
   * would still fire frames later on the next level.
   */
  endFrame() {
    this.justDown.clear();
    this.justUp.clear();
  }

  /** Let go of everything, e.g. when a scene starts or the game resumes. */
  reset() {
    this.down.clear();
    this.justDown.clear();
    this.justUp.clear();
  }
}

export const touch = new TouchState();

/** How far sideways, as a share of the joystick radius, the knob moves before the hero walks. */
export const JOY_DEAD_ZONE = 0.3;
/**
 * How far up, as a share of the radius, the knob moves before the hero aims upward. It is above
 * the dead zone so a thumb drifting up while walking doesn't aim by accident.
 */
export const JOY_AIM = 0.55;

/** Keeps the joystick knob inside the joystick's circle. Offsets are in game pixels. */
export function clampKnob(dx: number, dy: number, radius: number): { dx: number; dy: number } {
  const len = Math.hypot(dx, dy);
  if (len <= radius) return { dx, dy };
  return { dx: (dx / len) * radius, dy: (dy / len) * radius };
}

/** The actions a knob offset (game pixels from the centre, already clamped) stands for. */
export function joystickActions(
  dx: number,
  dy: number,
  radius: number,
): { left: boolean; right: boolean; aim: boolean } {
  const jx = dx / radius,
    jy = dy / radius;
  return { left: jx < -JOY_DEAD_ZONE, right: jx > JOY_DEAD_ZONE, aim: jy < -JOY_AIM };
}

/**
 * How far the special attack has recharged, from 0 just after use to 1 when it is ready.
 * `now` and `readyAt` are scene times in milliseconds.
 */
export function specialProgress(now: number, readyAt: number, cooldownMs: number): number {
  if (now >= readyAt || cooldownMs <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - (readyAt - now) / cooldownMs));
}

/**
 * Smallest touch target in game pixels. 44 CSS px is the accessibility minimum, and the smallest
 * landscape phone we support (844x390) draws the 960x540 game at a scale of about 0.72.
 */
export const TAP_MIN = 61;

/**
 * Tracks which fingers went down on a target. A tap only counts when the same finger goes down
 * and comes up on it, so a finger held during play and lifted over a new overlay does nothing.
 */
export class TapTracker {
  private readonly down = new Set<number>();

  press(pointerId: number) {
    this.down.add(pointerId);
  }

  /**
   * Returns true when this release completes a tap. A touch the system cancelled (an edge swipe,
   * palm rejection) reaches us from Phaser as an up, so pass its `wasCanceled` flag: that is not
   * a tap.
   */
  release(pointerId: number, wasCanceled = false): boolean {
    const wasDown = this.down.delete(pointerId);
    return wasDown && !wasCanceled;
  }

  cancel(pointerId: number) {
    this.down.delete(pointerId);
  }

  isPressed(): boolean {
    return this.down.size > 0;
  }
}

/**
 * Whether any finger other than `pointerId` is on the screen. Used to ignore a destructive tap
 * (YES on RESET PROGRESS) when a palm or second finger is down, which is more likely a slip.
 */
export function otherFingerDown(
  pointers: readonly { id: number; isDown: boolean }[],
  pointerId: number,
): boolean {
  return pointers.some((p) => p.isDown && p.id !== pointerId);
}

// The on-screen controls, in game pixels. TouchControls draws them there. Each has an extra reach
// around it, so a thumb that lands a little off still counts.
/** The joystick's centre, the radius of its base and the radius of its knob. */
export const JOY = { x: 120, y: H - 118, r: 70, knob: 30 };
/** The ATTACK button's centre and radius. */
export const ATTACK = { x: W - 92, y: H - 100, r: 52 };
/** The SPECIAL button's centre, radius and the radius of its cooldown ring. */
export const SPECIAL = { x: W - 222, y: H - 66, r: 40, ring: 50 };
/** The menu button's centre and radius. */
export const MENU_BUTTON = { x: W - 38, y: 38, r: 26 };

/** Extra reach around the menu button. */
export const MENU_REACH = 18;
/** Extra reach around ATTACK. */
export const ATTACK_REACH = 16;
/** Extra reach around SPECIAL's cooldown ring. */
export const SPECIAL_REACH = 12;
/** Extra reach around the joystick's base. */
export const JOY_REACH = 60;
/** The whole bottom-left corner also grabs the joystick, where a left thumb rests. */
export const JOY_CORNER = { maxX: 280, minY: H - 260 };

/** What a finger is on. A finger anywhere else on the game jumps. */
export type Control = 'joy' | 'attack' | 'special' | 'menu' | 'jump';

/** True for a position in the bars around the game, which a screen that isn't 16:9 leaves. */
export function isBesideGame(x: number, y: number): boolean {
  return x < 0 || y < 0 || x >= W || y >= H;
}

/**
 * The control that a finger landing in a bar belongs to, or null for nothing. The controls next to
 * a bar reach into it, and a bar never jumps (ADR 0016). A position on the game gives null.
 */
export function barControl(x: number, y: number): Exclude<Control, 'jump'> | null {
  const menuReach = MENU_BUTTON.r + MENU_REACH;
  const isAbove = y < 0,
    isBelow = y >= H,
    isLeft = x < 0,
    isRight = x >= W;
  if ((isAbove || isRight) && x > MENU_BUTTON.x - menuReach && y < MENU_BUTTON.y + menuReach)
    return 'menu';
  if ((isLeft || isBelow) && x < JOY_CORNER.maxX && y > JOY_CORNER.minY) return 'joy';
  if (isBelow) {
    // ATTACK and SPECIAL share the bar below, split halfway between them.
    if (x > (SPECIAL.x + ATTACK.x) / 2) return 'attack';
    return x >= SPECIAL.x - SPECIAL.ring - SPECIAL_REACH ? 'special' : null;
  }
  // The right bar's lower part is level with the joystick's corner on the other side.
  return isRight && y > JOY_CORNER.minY ? 'attack' : null;
}
