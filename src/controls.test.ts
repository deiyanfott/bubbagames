import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryStorage } from './test-support/memory-storage';

// Phaser needs a browser, so tests use its real key code table and a stand-in for the rest.
// JustDown and JustUp read flags on the fake keys, the way Phaser reads them on real ones.
vi.mock('phaser', async () => {
  const keyCodes = (await import('phaser-keycodes')).default;
  const consume = (flag: 'downOnce' | 'upOnce') => (key: Record<string, boolean>) => {
    const was = key[flag] ?? false;
    key[flag] = false;
    return was;
  };
  return {
    default: {
      Input: {
        Keyboard: { KeyCodes: keyCodes, JustDown: consume('downOnce'), JustUp: consume('upOnce') },
      },
      Scenes: { Events: { PAUSE: 'pause', POST_UPDATE: 'postupdate', SHUTDOWN: 'shutdown' } },
    },
  };
});

const {
  ActionKeys,
  ACTIONS,
  DEFAULT_BINDINGS,
  RESERVED,
  assignKey,
  clearKey,
  keyName,
  keyboardOf,
  keysLabel,
  loadBindings,
  moveLabel,
  pauseQuitKey,
  resetBindings,
  saveBindings,
} = await import('./controls');
const { default: KC } = await import('phaser-keycodes');
const { touch } = await import('./touch');

const STORE = 'bubbagames.controls.v1';
let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
  vi.stubGlobal('window', { localStorage: storage });
  // A successful reset drops the copy an earlier blocked-storage test left in memory.
  resetBindings();
});

const fresh = () => structuredClone(DEFAULT_BINDINGS);

describe('default bindings', () => {
  it('give every action at least one key', () => {
    for (const { id } of ACTIONS) {
      expect(
        DEFAULT_BINDINGS[id].some((k) => k !== null),
        id,
      ).toBe(true);
    }
  });

  it('never use the same key twice', () => {
    const keys = Object.values(DEFAULT_BINDINGS)
      .flat()
      .filter((k) => k !== null);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('match the published defaults: Q attacks, E special, W aims, Space and Up jump', () => {
    expect(DEFAULT_BINDINGS.attack[0]).toBe(KC.Q);
    expect(DEFAULT_BINDINGS.special[0]).toBe(KC.E);
    expect(DEFAULT_BINDINGS.aim[0]).toBe(KC.W);
    expect(DEFAULT_BINDINGS.jump).toEqual([KC.SPACE, KC.UP]);
  });
});

describe('keyName and labels', () => {
  it.each([
    [KC.LEFT, '←'],
    [KC.SPACE, 'SPACE'],
    [KC.BACKSPACE, 'BKSP'],
    [KC.Q, 'Q'],
    [KC.ONE, '1'],
    [KC.NUMPAD_SEVEN, '7'],
    [KC.PAGE_UP, 'PAGE UP'],
    [KC.SHIFT, 'SHIFT'],
    [KC.M, 'M'],
  ])('names key code %i as %s', (code, name) => {
    expect(keyName(code)).toBe(name);
  });

  it('shows an empty slot as a dash', () => {
    expect(keyName(null)).toBe('-');
  });

  it('falls back to the number for a code Phaser does not name', () => {
    expect(keyName(511)).toBe('KEY 511');
  });

  it('lists both keys for an action', () => {
    expect(keysLabel(DEFAULT_BINDINGS, 'jump')).toBe('SPACE / ↑');
  });

  it('pairs move keys slot by slot', () => {
    expect(moveLabel(DEFAULT_BINDINGS)).toBe('← → / A D');
  });

  it('leaves out an empty second slot in the move label', () => {
    const b = fresh();
    b.left[1] = null;
    b.right[1] = null;

    expect(moveLabel(b)).toBe('← →');
  });
});

describe('loadBindings', () => {
  it('returns the defaults when nothing is saved', () => {
    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
  });

  it('returns a copy, so changing it does not change the defaults', () => {
    const b = loadBindings();
    b.attack[0] = KC.F;

    expect(DEFAULT_BINDINGS.attack[0]).toBe(KC.Q);
  });

  it('defaults give attack a Shift slot and special an M slot', () => {
    expect(DEFAULT_BINDINGS.attack).toEqual([KC.Q, KC.SHIFT]);
    expect(DEFAULT_BINDINGS.special).toEqual([KC.E, KC.M]);
  });

  it('keeps a saved binding set own slots, with no default second key added', () => {
    storage.setItem(STORE, JSON.stringify({ attack: [KC.Q, null], special: [KC.E, null] }));

    const b = loadBindings();

    expect(b.attack).toEqual([KC.Q, null]);
    expect(b.special).toEqual([KC.E, null]);
  });

  it('loads saved bindings', () => {
    const b = fresh();
    b.attack = [KC.F, null];
    saveBindings(b);

    expect(loadBindings().attack).toEqual([KC.F, null]);
  });

  it('ignores reserved, out-of-range and non-integer codes', () => {
    storage.setItem(
      STORE,
      JSON.stringify({ attack: [KC.ESC, 2.5], special: [0, 600], jump: ['x', KC.J] }),
    );

    const b = loadBindings();

    expect(b.attack).toEqual(DEFAULT_BINDINGS.attack);
    expect(b.special).toEqual(DEFAULT_BINDINGS.special);
    expect(b.jump).toEqual([null, KC.J]);
  });

  it('ignores entries with the wrong shape', () => {
    storage.setItem(STORE, JSON.stringify({ attack: KC.F, special: [KC.F] }));

    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
  });

  it('falls back to the defaults on corrupted storage', () => {
    storage.setItem(STORE, '{broken');

    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
  });

  it('falls back to the defaults when storage is blocked', () => {
    storage.failing = true;

    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
  });

  // Each case also binds jump to J, so a load that only drops the repeat would still show it.
  it.each([
    ['twice on one action', { attack: [KC.F, KC.F], jump: [KC.J, null] }],
    ['on two actions', { attack: [KC.F, null], special: [KC.F, null], jump: [KC.J, null] }],
    ['on a saved action and a default one', { jump: [KC.J, null], attack: [KC.W, null] }],
  ])('gives all the defaults when a save holds one key %s', (_case, saved) => {
    const text = JSON.stringify(saved);
    storage.setItem(STORE, text);

    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
    // The stored copy stays until the player changes a key or resets.
    expect(storage.getItem(STORE)).toBe(text);
  });

  it('keeps a save in which two keys were swapped and a second slot is empty', () => {
    const b = fresh();
    assignKey(b, 'attack', 0, KC.E);
    clearKey(b, 'special', 1);
    saveBindings(b);

    expect(loadBindings()).toEqual(b);
  });
});

describe('saveBindings and resetBindings', () => {
  it('does not throw when storage is blocked', () => {
    storage.failing = true;

    expect(() => {
      saveBindings(fresh());
    }).not.toThrow();
    expect(resetBindings()).toEqual(DEFAULT_BINDINGS);
  });

  it('reset removes saved bindings and returns the defaults', () => {
    const b = fresh();
    b.attack = [KC.F, null];
    saveBindings(b);

    expect(resetBindings()).toEqual(DEFAULT_BINDINGS);
    expect(storage.getItem(STORE)).toBeNull();
  });
});

describe('assignKey', () => {
  it('puts a free key in the chosen slot', () => {
    const b = fresh();

    expect(assignKey(b, 'attack', 1, KC.F)).toBeNull();
    expect(b.attack).toEqual([KC.Q, KC.F]);
  });

  it('swaps keys when another action already uses the key', () => {
    const b = fresh();

    expect(assignKey(b, 'attack', 0, KC.E)).toBeNull();
    expect(b.attack[0]).toBe(KC.E);
    expect(b.special[0]).toBe(KC.Q);
  });

  it('refuses a change that would leave another action with no key, and changes nothing', () => {
    const b = fresh();
    b.attack[1] = null;
    const before = structuredClone(b);

    expect(assignKey(b, 'attack', 1, KC.P)).toBe('P is the only key for "Pause"');
    expect(b).toEqual(before);
  });

  it.each(RESERVED)('refuses reserved key code %i', (code) => {
    const b = fresh();

    expect(assignKey(b, 'attack', 0, code)).toMatch(/can't be used$/);
    expect(b.attack).toEqual(DEFAULT_BINDINGS.attack);
  });
});

describe('assignKey with a code that is not a key', () => {
  it.each([0, 512, 2.5])('refuses %s and changes nothing', (code) => {
    const b = fresh();

    expect(assignKey(b, 'attack', 0, code)).toBe("That key can't be used");
    expect(b).toEqual(DEFAULT_BINDINGS);
  });

  it.each([1, 511])('accepts %i, the edge of the range', (code) => {
    const b = fresh();

    expect(assignKey(b, 'attack', 0, code)).toBeNull();
    expect(b.attack[0]).toBe(code);
  });
});

describe('assignKey with keys in the second slot', () => {
  it('refuses to take the only key of an action held in its second slot', () => {
    const b = fresh();
    b.special = [null, KC.M];
    b.attack[1] = null;
    const before = structuredClone(b);

    expect(assignKey(b, 'attack', 1, KC.M)).toBe('M is the only key for "Special move"');
    expect(b).toEqual(before);
  });

  it('swaps the two slots of one action when a key moves to the other slot', () => {
    const b = fresh();

    expect(assignKey(b, 'attack', 0, KC.SHIFT)).toBeNull();
    expect(b.attack).toEqual([KC.SHIFT, KC.Q]);
  });
});

describe('Shift as the second attack key', () => {
  it('swaps with the key that already holds it, so Up moves to attack', () => {
    const b = fresh();

    expect(assignKey(b, 'jump', 1, KC.SHIFT)).toBeNull();
    expect(b.jump[1]).toBe(KC.SHIFT);
    expect(b.attack[1]).toBe(KC.UP);
  });

  it('lets the player clear Shift, because Q stays on attack', () => {
    const b = fresh();

    expect(clearKey(b, 'attack', 1)).toBeNull();
    expect(b.attack).toEqual([KC.Q, null]);
  });
});

describe('clearKey', () => {
  it('clears a slot when the action keeps another key', () => {
    const b = fresh();

    expect(clearKey(b, 'jump', 1)).toBeNull();
    expect(b.jump).toEqual([KC.SPACE, null]);
  });

  it("refuses to clear an action's last key", () => {
    const b = fresh();

    expect(clearKey(b, 'pause', 0)).toBe('Every action needs at least one key');
    expect(b.pause).toEqual(DEFAULT_BINDINGS.pause);
  });
});

describe('bindings while storage will not take a change', () => {
  const attackF = () => {
    const b = fresh();
    b.attack = [KC.F, null];
    return b;
  };
  const failOnly = (op: 'setItem' | 'removeItem') =>
    vi.spyOn(storage, op).mockImplementation(() => {
      throw new Error('blocked');
    });

  it('keeps a changed key for the next load when all storage is blocked', () => {
    storage.failing = true;

    saveBindings(attackF());

    expect(loadBindings().attack).toEqual([KC.F, null]);
  });

  it('gives the defaults on the load after a reset when all storage is blocked', () => {
    storage.failing = true;
    saveBindings(attackF());

    resetBindings();

    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
  });

  it('prefers the changed key to the older stored one when only writing fails', () => {
    saveBindings(attackF());
    failOnly('setItem');
    const attackG = fresh();
    attackG.attack = [KC.G, null];

    saveBindings(attackG);

    expect(loadBindings().attack).toEqual([KC.G, null]);
  });

  it('clears the changed key and the stored one on reset when only writing fails', () => {
    saveBindings(attackF());
    failOnly('setItem');
    saveBindings(attackF());

    resetBindings();

    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
    expect(storage.getItem(STORE)).toBeNull();
  });

  it('still gives the defaults after a reset when only removing fails', () => {
    saveBindings(attackF());
    failOnly('removeItem');

    resetBindings();

    expect(loadBindings()).toEqual(DEFAULT_BINDINGS);
  });

  it.each([
    [
      'save',
      () => {
        saveBindings(fresh());
      },
    ],
    ['reset', () => resetBindings()],
  ])('follows storage again after a later %s works, another tab included', (_name, write) => {
    storage.failing = true;
    saveBindings(attackF());
    storage.failing = false;

    write();
    storage.setItem(STORE, JSON.stringify({ attack: [KC.H, null] }));

    expect(loadBindings().attack).toEqual([KC.H, null]);
  });

  it('is not changed by editing the object that was saved or one that was loaded', () => {
    storage.failing = true;
    const saved = attackF();
    saveBindings(saved);

    saved.attack[0] = KC.G;
    loadBindings().attack[0] = KC.H;

    expect(loadBindings().attack).toEqual([KC.F, null]);
  });
});

describe('pauseQuitKey', () => {
  const taken = (pause: (number | null)[], mute: (number | null)[]) => {
    const b = fresh();
    b.pause = [pause[0] ?? null, pause[1] ?? null];
    b.mute = [mute[0] ?? null, mute[1] ?? null];
    return b;
  };

  it('is X with the default bindings', () => {
    expect(pauseQuitKey(fresh())).toBe(KC.X);
  });

  it.each([
    ['X is a pause key', [KC.X], [KC.N], KC.BACKSPACE],
    ['X is a sound key', [KC.P], [null, KC.X], KC.BACKSPACE],
    ['one action holds X and Backspace', [KC.X, KC.BACKSPACE], [KC.N], KC.Z],
    ['X and Backspace are split over pause and sound', [KC.BACKSPACE], [KC.X], KC.Z],
    ['X, Backspace, Z and C are taken', [KC.X, KC.BACKSPACE], [KC.Z, KC.C], KC.V],
  ])('moves to the next free key when %s', (_case, pause, mute, quitKey) => {
    expect(pauseQuitKey(taken(pause, mute))).toBe(quitKey);
  });

  it('ignores a key bound to another action, which the pause menu does not read', () => {
    const b = fresh();
    b.jump = [KC.X, null];

    expect(pauseQuitKey(b)).toBe(KC.X);
  });

  it('avoids pause keys that were saved before', () => {
    storage.setItem(STORE, JSON.stringify({ pause: [KC.X, KC.BACKSPACE] }));

    expect(pauseQuitKey(loadBindings())).toBe(KC.Z);
  });
});

/** A stand-in Phaser key with the flags and the 'down' event the code reads. */
class FakeKey {
  isDown = false;
  downOnce = false;
  upOnce = false;
  originalEvent = { repeat: false };
  private events = new EventEmitter();

  on(event: string, listener: () => void) {
    this.events.on(event, listener);
  }

  /** A browser keydown. Like Phaser, only the first one while the key is up counts as going down. */
  down(repeat = false) {
    this.originalEvent = { repeat };
    if (this.isDown) return;
    this.isDown = true;
    this.downOnce = true;
    this.upOnce = false;
    this.events.emit('down');
  }

  /** A browser keyup. Like Phaser, it drops a press nobody has read. */
  up() {
    this.isDown = false;
    this.downOnce = false;
    this.upOnce = true;
    this.events.emit('up');
  }
}

/** A stand-in scene whose keyboard hands out fake keys the tests can press. */
function fakeScene(withKeyboard = true) {
  const keys = new Map<number, FakeKey>();
  const keyboard = {
    addKey: (code: number) => {
      const key = keys.get(code) ?? new FakeKey();
      keys.set(code, key);
      return key;
    },
  };
  const events = new EventEmitter();
  const scene = { input: { keyboard: withKeyboard ? keyboard : null }, events };
  // The fake only has the members ActionKeys and keyboardOf use.
  return { scene: scene as unknown as Parameters<typeof keyboardOf>[0], keys, events };
}

describe('keyboardOf', () => {
  it('explains the problem when keyboard input is turned off', () => {
    expect(() => keyboardOf(fakeScene(false).scene)).toThrow('Keyboard input is turned off');
  });
});

describe('ActionKeys', () => {
  it('reports an action as held while any of its keys is down', () => {
    const { scene, keys } = fakeScene();
    const ctl = new ActionKeys(scene, fresh());

    const up = keys.get(KC.UP);
    if (up) up.isDown = true;

    expect(ctl.isDown('jump')).toBe(true);
    expect(ctl.isDown('attack')).toBe(false);
  });

  it('reports a press once, and reads every key so none stays pressed', () => {
    const { scene, keys } = fakeScene();
    const ctl = new ActionKeys(scene, fresh());
    const space = keys.get(KC.SPACE);
    const up = keys.get(KC.UP);
    if (space) space.downOnce = true;
    if (up) up.downOnce = true;

    expect(ctl.pressed('jump')).toBe(true);
    expect(ctl.pressed('jump')).toBe(false);
    expect(up?.downOnce).toBe(false);
  });

  it('reports a release once', () => {
    const { scene, keys } = fakeScene();
    const ctl = new ActionKeys(scene, fresh());
    const q = keys.get(KC.Q);
    if (q) q.upOnce = true;

    expect(ctl.released('attack')).toBe(true);
    expect(ctl.released('attack')).toBe(false);
  });

  it('uses saved bindings when none are given', () => {
    const b = fresh();
    b.attack = [KC.F, null];
    saveBindings(b);
    const { scene, keys } = fakeScene();

    new ActionKeys(scene);

    expect(keys.has(KC.F)).toBe(true);
    expect(keys.has(KC.Q)).toBe(false);
  });
});

describe('ActionKeys and a key held since before the scene started', () => {
  const press = (code: number) => {
    const { scene, keys } = fakeScene();
    const ctl = new ActionKeys(scene, fresh());
    const key = keys.get(code);
    if (!key) throw new Error(`No key ${code}`);
    return { ctl, key };
  };

  it.each([
    ['pause', KC.P],
    ['mute', KC.N],
  ] as const)('does not count the repeat of a held %s key as a press', (action, code) => {
    const { ctl, key } = press(code);

    key.down(true);

    expect(ctl.pressed(action)).toBe(false);
  });

  it.each([
    ['pause', KC.P],
    ['mute', KC.N],
  ] as const)('counts a new press of the %s key once, repeats and all', (action, code) => {
    const { ctl, key } = press(code);

    key.down();
    key.down(true);
    key.down(true);

    expect(ctl.pressed(action)).toBe(true);
    expect(ctl.pressed(action)).toBe(false);
  });

  it.each([
    ['pause', KC.P],
    ['mute', KC.N],
  ] as const)('counts the %s key again once it is let go and pressed', (action, code) => {
    const { ctl, key } = press(code);
    key.down(true);
    expect(ctl.pressed(action)).toBe(false);

    key.up();
    key.down();

    expect(ctl.pressed(action)).toBe(true);
    expect(ctl.pressed(action)).toBe(false);
  });

  it('still counts the repeat of a held jump key as a press', () => {
    const { ctl, key } = press(KC.SPACE);

    key.down(true);

    expect(ctl.pressed('jump')).toBe(true);
  });

  it.each([
    ['attack', KC.Q],
    ['left', KC.LEFT],
    ['right', KC.RIGHT],
  ] as const)('reads a repeating %s key as held', (action, code) => {
    const { ctl, key } = press(code);

    key.down(true);

    expect(ctl.isDown(action)).toBe(true);
  });
});

describe('ActionKeys and a key that goes down and up between two updates', () => {
  const tapped = (code: number) => {
    const { scene, keys, events } = fakeScene();
    const ctl = new ActionKeys(scene, fresh());
    const key = keys.get(code);
    if (!key) throw new Error(`No key ${code}`);
    key.down();
    key.up();
    return { ctl, key, events, endUpdate: () => events.emit('postupdate') };
  };

  it.each([
    ['jump', KC.SPACE],
    ['jump', KC.UP],
    ['special', KC.E],
  ] as const)('counts a %s tap on key %i once', (action, code) => {
    const { ctl } = tapped(code);

    expect(ctl.pressed(action)).toBe(true);
    expect(ctl.pressed(action)).toBe(false);
  });

  it('reports the release of the tap too, so a tapped jump stays low', () => {
    const { ctl } = tapped(KC.SPACE);

    expect(ctl.pressed('jump')).toBe(true);
    expect(ctl.released('jump')).toBe(true);
    expect(ctl.released('jump')).toBe(false);
  });

  it.each([
    ['attack', KC.Q],
    ['aim', KC.W],
    ['left', KC.LEFT],
    ['right', KC.RIGHT],
  ] as const)('holds %s for one update', (action, code) => {
    const { ctl, endUpdate } = tapped(code);

    expect(ctl.isDown(action)).toBe(true);
    endUpdate();
    expect(ctl.isDown(action)).toBe(false);
  });

  it('forgets a tap that the update did not read', () => {
    // A jump tapped while the hero is dying must not fire once play goes on.
    const { ctl, endUpdate } = tapped(KC.SPACE);

    endUpdate();

    expect(ctl.pressed('jump')).toBe(false);
  });

  it.each([
    ['jump', KC.SPACE],
    ['attack', KC.Q],
  ] as const)('forgets a tap of %s when an overlay pauses the scene', (action, code) => {
    // The scene still updates once after a puzzle has paused it in the same frame.
    const { ctl, events } = tapped(code);

    events.emit('pause');

    expect(ctl.isDown(action)).toBe(false);
    expect(ctl.pressed(action)).toBe(false);
  });

  it('counts a tap followed by a hold as a press that is still held', () => {
    const { ctl, key } = tapped(KC.SPACE);

    key.down();

    expect(ctl.pressed('jump')).toBe(true);
    expect(ctl.released('jump')).toBe(false);
  });

  it('does not count letting go of a held key as a press', () => {
    const { ctl, key, endUpdate } = tapped(KC.Q);
    endUpdate();
    key.down();
    endUpdate();

    key.up();

    expect(ctl.isDown('attack')).toBe(false);
    expect(ctl.pressed('attack')).toBe(false);
  });

  it('does not count a held key again after the update that read it', () => {
    const { ctl, key, endUpdate } = tapped(KC.SPACE);
    endUpdate();

    key.down();
    expect(ctl.pressed('jump')).toBe(true);
    endUpdate();
    key.down(true);

    expect(ctl.pressed('jump')).toBe(false);
    expect(ctl.isDown('jump')).toBe(true);
  });

  it.each([
    ['pause', KC.P],
    ['mute', KC.N],
  ] as const)('leaves a %s tap uncounted, as before', (action, code) => {
    const { ctl } = tapped(code);

    expect(ctl.pressed(action)).toBe(false);
  });

  it('stops listening when the scene shuts down', () => {
    const { events } = tapped(KC.SPACE);

    events.emit('shutdown');

    expect(events.listenerCount('postupdate')).toBe(0);
    expect(events.listenerCount('pause')).toBe(0);
  });
});

describe('ActionKeys with the touch controls', () => {
  beforeEach(() => {
    touch.reset();
  });

  it('holds an action from touch alone', () => {
    const ctl = new ActionKeys(fakeScene().scene, fresh());
    touch.set('right', true);
    expect(ctl.isDown('right')).toBe(true);
    touch.endFrame();
    expect(ctl.isDown('right')).toBe(true);
    touch.set('right', false);
    expect(ctl.isDown('right')).toBe(false);
  });

  it.each(['attack', 'aim', 'left', 'right'] as const)(
    'holds %s for one update after a tap that fits between two updates',
    (action) => {
      const ctl = new ActionKeys(fakeScene().scene, fresh());
      touch.set(action, true);
      touch.set(action, false);

      expect(ctl.isDown(action)).toBe(true);
      touch.endFrame();
      expect(ctl.isDown(action)).toBe(false);
    },
  );

  it('drops a tap when the controls let go of everything, as they do when an overlay opens', () => {
    const ctl = new ActionKeys(fakeScene().scene, fresh());
    touch.set('attack', true);
    touch.set('attack', false);

    touch.reset();

    expect(ctl.isDown('attack')).toBe(false);
  });

  it('holds an action while either the key or the finger is down', () => {
    const { scene, keys } = fakeScene();
    const ctl = new ActionKeys(scene, fresh());
    const right = keys.get(KC.RIGHT);
    touch.set('right', true);
    if (right) right.isDown = true;
    touch.set('right', false);
    touch.endFrame();
    expect(ctl.isDown('right')).toBe(true);
    if (right) right.isDown = false;
    expect(ctl.isDown('right')).toBe(false);
  });

  it('reads a key press and a touch press in the same call, so neither waits a frame', () => {
    const { scene, keys } = fakeScene();
    const ctl = new ActionKeys(scene, fresh());
    const space = keys.get(KC.SPACE);
    if (space) space.downOnce = true;
    touch.set('jump', true);

    expect(ctl.pressed('jump')).toBe(true);
    expect(space?.downOnce).toBe(false);
    expect(ctl.pressed('jump')).toBe(false);
  });

  it('reports a touch release once', () => {
    const ctl = new ActionKeys(fakeScene().scene, fresh());
    touch.set('attack', true);
    touch.set('attack', false);
    expect(ctl.released('attack')).toBe(true);
    expect(ctl.released('attack')).toBe(false);
  });

  it('drops a touch press nobody read by the end of the frame', () => {
    // A jump tapped while the hero is dying is never read, and must not fire on the next level.
    const ctl = new ActionKeys(fakeScene().scene, fresh());
    touch.set('jump', true);

    touch.endFrame();

    expect(ctl.pressed('jump')).toBe(false);
    expect(ctl.isDown('jump')).toBe(true);
  });

  it('drops a touch release nobody read by the end of the frame', () => {
    const ctl = new ActionKeys(fakeScene().scene, fresh());
    touch.set('jump', true);
    touch.set('jump', false);

    touch.endFrame();

    expect(ctl.released('jump')).toBe(false);
  });
});

describe('binding warnings in the diagnostics log', () => {
  const warnings = async () => {
    const { log } = await import('./log');
    return log
      .entries()
      .filter((e) => e.cat === 'save')
      .map((e) => `${e.msg}:${Object.values(e.data ?? {}).join(',')}`);
  };
  const clearLog = async () => {
    const { log } = await import('./log');
    log.setThreshold('warn');
    log.clear();
  };
  afterEach(async () => {
    const { log } = await import('./log');
    log.setThreshold('info');
    log.clear();
  });

  it('says which reason reset the bindings, never the stored text', async () => {
    await clearLog();
    storage.setItem(STORE, '"secret"');
    loadBindings();
    storage.setItem(STORE, JSON.stringify({ attack: 5 }));
    loadBindings();
    storage.setItem(STORE, JSON.stringify({ nonsense: [1, 2] }));
    loadBindings();

    expect(await warnings()).toEqual([
      'bindings reset:shape',
      'bindings reset:shape',
      'bindings reset:unknown action',
    ]);
  });

  it('logs the json reason for unparseable storage, without the stored text', async () => {
    await clearLog();
    storage.setItem(STORE, 'secret{broken');

    loadBindings();

    expect(await warnings()).toEqual(['bindings reset:json']);
    const { log } = await import('./log');
    expect(JSON.stringify(log.entries())).not.toContain('secret');
  });

  it('logs the reserved key reason and never the key code', async () => {
    await clearLog();
    const reserved = RESERVED[0];
    storage.setItem(STORE, JSON.stringify({ attack: [reserved, null] }));

    loadBindings();

    expect(await warnings()).toEqual(['bindings reset:reserved key']);
    const { log } = await import('./log');
    // Only msg and data are checked: the time stamp is a number that could match by chance.
    const text = JSON.stringify(log.entries().map((e) => [e.msg, e.data]));
    expect(text).not.toContain(`${reserved}`);
  });

  it('logs the repeated key reason and never the key code', async () => {
    await clearLog();
    storage.setItem(STORE, JSON.stringify({ attack: [KC.F, KC.F] }));

    loadBindings();

    expect(await warnings()).toEqual(['bindings reset:repeated key']);
    const { log } = await import('./log');
    const text = JSON.stringify(log.entries().map((e) => [e.msg, e.data]));
    expect(text).not.toContain(`${KC.F}`);
  });

  it('names the blocked storage operation and the error', async () => {
    await clearLog();
    storage.failing = true;

    loadBindings();
    saveBindings(fresh());
    resetBindings();

    expect(await warnings()).toEqual([
      'storage blocked:read,Error',
      'storage blocked:write,Error',
      'storage blocked:remove,Error',
    ]);
  });
});
