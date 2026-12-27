// Player-configurable key bindings. Saved in this browser's localStorage only.
import Phaser from 'phaser';
import { errorName, log } from './log';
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
  attack: [K.Q, K.SHIFT],
  aim: [K.W, null],
  special: [K.E, K.M],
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

// When the browser won't save or remove the bindings, this copy keeps the player's choice until the
// page is reloaded (docs/spec/controls.md). It covers failed writes and removals only, not a read
// that fails after a write worked. It is null while storage works, so a change made in another tab
// is still picked up.
let visitBindings: Bindings | null = null;

/** Logs why saved bindings were not used as they were. Key codes are never logged. */
function rejectBindings(reason: string) {
  log.warn('save', 'bindings reset', { reason });
}

/** Whether a value is a key code that can be bound: a whole number from 1 to 511. */
function isKeyCode(k: unknown): k is number {
  return typeof k === 'number' && Number.isInteger(k) && k > 0 && k < 512;
}

/**
 * The player's key bindings, or the defaults for anything missing or unusable. Returns a copy, and
 * the copy kept for this visit after a failed save or reset wins over storage.
 */
export function loadBindings(): Bindings {
  if (visitBindings) return clone(visitBindings);
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORE);
  } catch (e) {
    log.warn('save', 'storage blocked', { op: 'read', name: errorName(e) });
    return clone(DEFAULT_BINDINGS);
  }
  if (!raw) return clone(DEFAULT_BINDINGS);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    rejectBindings('json');
    return clone(DEFAULT_BINDINGS);
  }
  if (typeof parsed !== 'object' || parsed === null) {
    rejectBindings('shape');
    return clone(DEFAULT_BINDINGS);
  }
  // Every value is checked below before it is used.
  const saved = parsed as Partial<Record<Action, unknown>>;
  const out = clone(DEFAULT_BINDINGS);
  if (Object.keys(saved).some((k) => !ACTIONS.some((a) => a.id === k)))
    rejectBindings('unknown action');
  for (const { id } of ACTIONS) {
    const v = saved[id];
    if (!Array.isArray(v) || v.length !== 2) {
      if (v !== undefined) rejectBindings('shape');
      continue;
    }
    const slots = v.map((k) => {
      const ok = isKeyCode(k);
      if (ok && RESERVED.includes(k)) rejectBindings('reserved key');
      return ok && !RESERVED.includes(k) ? k : null;
    });
    if (slots.some((k) => k !== null)) out[id] = [slots[0], slots[1]];
  }
  // assignKey never puts a key in two slots. A repeat comes from an edited save, or from an action
  // that fell back to default keys which another action uses. Adding an action could cause the
  // second case, when its default key is one a player already uses.
  const codes = ACTIONS.flatMap((a) => out[a.id]).filter((k) => k !== null);
  if (new Set(codes).size !== codes.length) {
    rejectBindings('repeated key');
    return clone(DEFAULT_BINDINGS);
  }
  return out;
}

/**
 * Saves the bindings in this browser. If the browser won't save them, they still last until the page
 * is reloaded.
 */
export function saveBindings(b: Bindings) {
  try {
    window.localStorage.setItem(STORE, JSON.stringify(b));
    visitBindings = null;
  } catch (e) {
    visitBindings = clone(b);
    log.warn('save', 'storage blocked', { op: 'write', name: errorName(e) });
  }
}

/**
 * Removes the saved bindings and returns the defaults. If the browser won't remove them, the
 * defaults still last until the page is reloaded.
 */
export function resetBindings(): Bindings {
  try {
    window.localStorage.removeItem(STORE);
    visitBindings = null;
  } catch (e) {
    visitBindings = clone(DEFAULT_BINDINGS);
    log.warn('save', 'storage blocked', { op: 'remove', name: errorName(e) });
  }
  return clone(DEFAULT_BINDINGS);
}

/**
 * Put `code` in one slot. If another action already uses that key, the two swap keys,
 * so no key ever does two things. Returns an error message instead when the key can't be
 * used or the change would leave another action with no key at all.
 */
export function assignKey(b: Bindings, action: Action, slot: 0 | 1, code: number): string | null {
  // A browser can report 0 for a key it has no code for. The next load would drop it.
  if (!isKeyCode(code)) return "That key can't be used";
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
 * The key that quits to the title from the pause menu: the first of X, Backspace, Z, C and V that
 * is bound to neither pause nor sound, so one press never does two things there.
 */
export function pauseQuitKey(b: Bindings): number {
  const taken = [...b.pause, ...b.mute];
  // Pause and sound have four slots between them, so at least one of these five is always free.
  const [quitKey] = [K.X, K.BACKSPACE, K.Z, K.C, K.V].filter((k) => !taken.includes(k));
  return quitKey;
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

/**
 * Adds a key that is read with `JustDown`, for menus, prompts, pause and sound. A key held since
 * before the scene opened or resumed does nothing until it is pressed again.
 */
export function freshKey(scene: Phaser.Scene, code: number): Phaser.Input.Keyboard.Key {
  const key = keyboardOf(scene).addKey(code);
  // A new or reset Key object takes the browser's repeat of a held key for a first press. It is read
  // and thrown away as it arrives, which leaves no JustDown to fire later and keeps a real press
  // that is followed by repeats in the same frame.
  key.on('down', () => {
    if (key.originalEvent.repeat) Phaser.Input.Keyboard.JustDown(key);
  });
  return key;
}

/** Live Phaser keys for one scene, grouped by action. */
export class ActionKeys {
  private keys: Record<Action, Phaser.Input.Keyboard.Key[]>;

  /**
   * Actions whose key went down since the last update. Phaser forgets a press when the key comes up,
   * so without this a tap that fits between two slow frames would be lost (ADR 0018).
   */
  private readonly wentDown = new Set<Action>();

  constructor(scene: Phaser.Scene, b: Bindings = loadBindings()) {
    const kb = keyboardOf(scene);
    this.keys = {} as Record<Action, Phaser.Input.Keyboard.Key[]>;
    for (const { id } of ACTIONS) {
      // Held keys still count for play, but one press must not pause or mute a second time.
      const onePerPress = id === 'pause' || id === 'mute';
      this.keys[id] = b[id]
        .filter((k): k is number => k !== null)
        .map((k) => (onePerPress ? freshKey(scene, k) : kb.addKey(k, true)));
      if (onePerPress) continue;
      for (const key of this.keys[id]) key.on('down', () => this.wentDown.add(id));
    }
    // A tap that this update didn't read, while the hero is dying for example, must not count later.
    const forget = () => {
      this.wentDown.clear();
    };
    const { PAUSE, POST_UPDATE, SHUTDOWN } = Phaser.Scenes.Events;
    scene.events.on(POST_UPDATE, forget);
    // An overlay can open before the scene's update in the same frame, and that update still runs once.
    scene.events.on(PAUSE, forget);
    // The scene keeps its events when it starts again, and this object is replaced then.
    scene.events.once(SHUTDOWN, () => {
      scene.events.off(POST_UPDATE, forget);
      scene.events.off(PAUSE, forget);
    });
  }

  /**
   * True while the action is held on the keyboard or the touch controls, and for one update after a
   * tap too short to be seen as held. `pressed` uses such a tap up.
   */
  isDown(a: Action) {
    const key = this.keys[a].some((k) => k.isDown) || this.wentDown.has(a);
    return key || touch.isDown(a) || touch.isUnread(a);
  }
  /**
   * True once per press, from the keyboard or the touch controls. Every source is read on each
   * call (no short-circuit), so a press on one source isn't left waiting for the next frame.
   */
  pressed(a: Action) {
    const key = this.keys[a].map((k) => Phaser.Input.Keyboard.JustDown(k)).some(Boolean);
    const tap = this.wentDown.delete(a);
    return touch.pressed(a) || key || tap;
  }
  /** True once per release, read the same way as `pressed`. */
  released(a: Action) {
    const key = this.keys[a].map((k) => Phaser.Input.Keyboard.JustUp(k)).some(Boolean);
    return touch.released(a) || key;
  }
}
