// Player-configurable key bindings. Saved in this browser's localStorage only.
import Phaser from 'phaser';
import { touch } from './touch';

export type Action = 'left' | 'right' | 'jump' | 'attack' | 'aim' | 'special' | 'pause' | 'mute';

export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'left', label: 'Move left' },
  { id: 'right', label: 'Move right' },
  { id: 'jump', label: 'Jump / swim' },
  { id: 'attack', label: 'Attack (hold)' },
  { id: 'aim', label: 'Aim up (hold)' },
  { id: 'special', label: 'Special move' },
  { id: 'pause', label: 'Pause' },
  { id: 'mute', label: 'Sound on/off' },
];

const K = Phaser.Input.Keyboard.KeyCodes;

/** Two key slots per action; null = empty slot. */
export type Bindings = Record<Action, [number | null, number | null]>;

export const DEFAULT_BINDINGS: Bindings = {
  left: [K.LEFT, K.A],
  right: [K.RIGHT, K.D],
  jump: [K.SPACE, K.UP],
  attack: [K.Q, null],
  aim: [K.W, null],
  special: [K.E, null],
  pause: [K.P, null],
  mute: [K.N, null],
};

/** Keys players can't bind: Esc is always back/pause, and these would break the browser or page. */
export const RESERVED: number[] = [K.ESC, K.TAB, K.F5, K.F11, K.F12];

const STORE = 'bubbagames.controls.v1';
const NAMES: Record<number, string> = Object.fromEntries(
  Object.entries(K).map(([name, code]) => [code, name]),
);
const PRETTY: Record<string, string> = {
  LEFT: '←',
  RIGHT: '→',
  UP: '↑',
  DOWN: '↓',
  SPACE: 'SPACE',
  SHIFT: 'SHIFT',
  CTRL: 'CTRL',
  ALT: 'ALT',
  ENTER: 'ENTER',
  BACKSPACE: 'BKSP',
  CAPS_LOCK: 'CAPS',
  SEMICOLON: ';',
  COMMA: ',',
  PERIOD: '.',
  FORWARD_SLASH: '/',
  BACK_SLASH: '\\',
  OPEN_BRACKET: '[',
  CLOSED_BRACKET: ']',
  QUOTES: "'",
  BACKTICK: '`',
  MINUS: '-',
  PLUS: '=',
};

export function keyName(code: number | null): string {
  if (code === null) return '-';
  const n = NAMES[code] ?? `KEY ${code}`;
  if (PRETTY[n]) return PRETTY[n];
  const digit = /^(?:NUMPAD_)?(ZERO|ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE)$/.exec(n);
  if (digit)
    return String(
      ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'].indexOf(
        digit[1],
      ),
    );
  return n.replace(/_/g, ' ');
}

/** "← → / A D": both move directions, slot by slot. */
export function moveLabel(b: Bindings): string {
  return ([0, 1] as const)
    .map((s) =>
      [b.left[s], b.right[s]]
        .filter((k): k is number => k !== null)
        .map(keyName)
        .join(' '),
    )
    .filter(Boolean)
    .join(' / ');
}

/** "Q" or "SPACE / ↑" for on-screen hints. */
export function keysLabel(b: Bindings, a: Action): string {
  return b[a]
    .filter((k): k is number => k !== null)
    .map(keyName)
    .join(' / ');
}

const clone = (b: Bindings): Bindings => structuredClone(b);

export function loadBindings(): Bindings {
  try {
    const raw = window.localStorage.getItem(STORE);
    if (!raw) return clone(DEFAULT_BINDINGS);
    const saved = JSON.parse(raw) as Partial<Record<Action, unknown>>;
    const out = clone(DEFAULT_BINDINGS);
    for (const { id } of ACTIONS) {
      const v = saved[id];
      if (!Array.isArray(v) || v.length !== 2) continue;
      const slots = v.map((k) =>
        Number.isInteger(k) &&
        (k as number) > 0 &&
        (k as number) < 512 &&
        !RESERVED.includes(k as number)
          ? (k as number)
          : null,
      );
      if (slots.some((k) => k !== null)) out[id] = [slots[0], slots[1]];
    }
    return out;
  } catch {
    return clone(DEFAULT_BINDINGS);
  }
}

export function saveBindings(b: Bindings) {
  try {
    window.localStorage.setItem(STORE, JSON.stringify(b));
  } catch {
    /* storage unavailable: bindings last for this visit only */
  }
}

export function resetBindings(): Bindings {
  try {
    window.localStorage.removeItem(STORE);
  } catch {
    /* ignore */
  }
  return clone(DEFAULT_BINDINGS);
}

/**
 * Put `code` in one slot. If another action already uses that key, the two swap keys,
 * so no key ever does two things. Returns an error message instead when the change
 * would leave another action with no key at all.
 */
export function assignKey(b: Bindings, action: Action, slot: 0 | 1, code: number): string | null {
  if (RESERVED.includes(code)) return `${keyName(code)} can't be used`;
  const old = b[action][slot];
  // Check first, change second, so a refused change leaves everything as it was
  for (const { id, label } of ACTIONS) {
    if (id === action) continue;
    for (const s of [0, 1] as const) {
      if (b[id][s] === code && old === null && b[id][s === 0 ? 1 : 0] === null)
        return `${keyName(code)} is the only key for "${label}"`;
    }
  }
  for (const { id } of ACTIONS) {
    for (const s of [0, 1] as const) {
      if (b[id][s] === code && !(id === action && s === slot)) b[id][s] = old; // swap
    }
  }
  b[action][slot] = code;
  return null;
}

/** Clear one slot, unless it is the action's last key. */
export function clearKey(b: Bindings, action: Action, slot: 0 | 1): string | null {
  if (b[action][slot === 0 ? 1 : 0] === null) return 'Every action needs at least one key';
  b[action][slot] = null;
  return null;
}

/**
 * The scene's keyboard plugin. The game config keeps keyboard input on, so this only fails if
 * that setting is changed.
 */
export function keyboardOf(scene: Phaser.Scene): Phaser.Input.Keyboard.KeyboardPlugin {
  const kb = scene.input.keyboard;
  if (!kb) throw new Error('Keyboard input is turned off in the game config');
  return kb;
}

/** Live Phaser keys for one scene, grouped by action. */
export class ActionKeys {
  private keys: Record<Action, Phaser.Input.Keyboard.Key[]>;

  constructor(scene: Phaser.Scene, b: Bindings = loadBindings()) {
    const kb = keyboardOf(scene);
    this.keys = {} as Record<Action, Phaser.Input.Keyboard.Key[]>;
    for (const { id } of ACTIONS) {
      this.keys[id] = b[id].filter((k): k is number => k !== null).map((k) => kb.addKey(k, true));
    }
  }

  /** True while the action is held on the keyboard or the touch controls. */
  isDown(a: Action) {
    return this.keys[a].some((k) => k.isDown) || touch.isDown(a);
  }
  /**
   * True once per press, from the keyboard or the touch controls. Every source is read on each
   * call (no short-circuit), so a press on one source isn't left waiting for the next frame.
   */
  pressed(a: Action) {
    const key = this.keys[a].map((k) => Phaser.Input.Keyboard.JustDown(k)).some(Boolean);
    return touch.pressed(a) || key;
  }
  /** True once per release, read the same way as `pressed`. */
  released(a: Action) {
    const key = this.keys[a].map((k) => Phaser.Input.Keyboard.JustUp(k)).some(Boolean);
    return touch.released(a) || key;
  }
}
