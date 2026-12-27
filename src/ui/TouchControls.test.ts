import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Phaser needs a browser. TouchControls reads only a few of its constants and two helpers at
// import time and while running, so a small stand-in is enough.
vi.mock('phaser', () => ({
  default: {
    Math: {
      Vector2: class {
        constructor(
          public x: number,
          public y: number,
        ) {}
      },
      Distance: {
        Between: (ax: number, ay: number, bx: number, by: number) => Math.hypot(ax - bx, ay - by),
      },
    },
    Input: {
      Events: {
        POINTER_DOWN: 'pointerdown',
        POINTER_MOVE: 'pointermove',
        POINTER_UP: 'pointerup',
        POINTER_UP_OUTSIDE: 'pointerupoutside',
        POINTER_DOWN_OUTSIDE: 'pointerdownoutside',
      },
    },
    Scenes: { Events: { POST_UPDATE: 'postupdate', SHUTDOWN: 'shutdown' } },
  },
}));

const { TouchControls } = await import('./TouchControls');
const { log } = await import('../log');
const { touch } = await import('../touch');
const { H } = await import('../constants');

class Emitter {
  private handlers = new Map<string, ((...a: unknown[]) => void)[]>();
  on(ev: string, fn: (...a: unknown[]) => void) {
    this.handlers.set(ev, [...(this.handlers.get(ev) ?? []), fn]);
    return this;
  }
  once(ev: string, fn: (...a: unknown[]) => void) {
    return this.on(ev, fn);
  }
  off(ev: string, fn: (...a: unknown[]) => void) {
    this.handlers.set(
      ev,
      (this.handlers.get(ev) ?? []).filter((h) => h !== fn),
    );
    return this;
  }
  emit(ev: string, ...a: unknown[]) {
    for (const h of this.handlers.get(ev) ?? []) h(...a);
  }
}

/**
 * A stand-in for a Graphics or Text. Every call returns it, so the builder chains run without a
 * renderer. It remembers only whether it is visible.
 */
function fakePart() {
  const state = { isVisible: true };
  const part: object = new Proxy(state, {
    get: (target, name) => {
      if (name === 'isVisible') return target.isVisible;
      return (value: boolean) => {
        if (name === 'setVisible') target.isVisible = value;
        return part;
      };
    },
  });
  return part as { readonly isVisible: boolean };
}

/** The part of a Phaser pointer that the controls read for a finger Phaser has not moved. */
interface FakePointer {
  id: number;
  active: boolean;
  identifier: number;
  downElement: unknown;
}

// The stand-in page is not at the canvas's origin or scale, so a position that skipped
// transformXY lands somewhere else.
const PAGE = { left: 100, top: 40, scale: 2 };

function fakeScene() {
  const parts: ReturnType<typeof fakePart>[] = [];
  const add = () => {
    const part = fakePart();
    parts.push(part);
    return part;
  };
  const state = { isActive: true };
  const canvas = {};
  const pointers: FakePointer[] = [];
  return {
    parts,
    state,
    input: Object.assign(new Emitter(), {
      isActive: () => state.isActive,
      manager: { pointers },
    }),
    events: new Emitter(),
    game: { canvas },
    scale: {
      transformXY: (pageX: number, pageY: number, out: { x: number; y: number }) => {
        out.x = (pageX - PAGE.left) / PAGE.scale;
        out.y = (pageY - PAGE.top) / PAGE.scale;
        return out;
      },
    },
    scene: { key: 'Game' },
    add: { graphics: add, text: add },
  };
}

/** A finger on the joystick. Only the id and position matter to the controls. */
const finger = (x: number, y: number, id = 1) => ({ id, x, y, isDown: true });
const JOY_X = 120;
const JOY_Y = H - 118;

describe('TouchControls', () => {
  let scene: ReturnType<typeof fakeScene>;
  let controls: InstanceType<typeof TouchControls>;
  /** The browser listeners on the stand-in window, by event. */
  let listeners: Map<string, unknown>;
  /** The options each browser listener was added with. */
  let listenerOptions: Map<string, unknown>;
  let onMenu: ReturnType<typeof vi.fn<() => void>>;

  beforeEach(() => {
    log.setThreshold('info');
    log.clear();
    listeners = new Map();
    listenerOptions = new Map();
    vi.stubGlobal('window', {
      addEventListener: (name: string, fn: unknown, options: unknown) => {
        listeners.set(name, fn);
        listenerOptions.set(name, options);
      },
      removeEventListener: (name: string, fn: unknown) => {
        if (listeners.get(name) === fn) listeners.delete(name);
      },
    });
    onMenu = vi.fn<() => void>();
    scene = fakeScene();
    controls = new TouchControls(scene as never, () => 1, onMenu);
  });
  afterEach(() => {
    scene.events.emit('shutdown');
    log.setThreshold('info');
    log.clear();
  });

  it('records no entry and calls no log method for a burst of joystick moves at info', () => {
    scene.input.emit('pointerdown', finger(JOY_X, JOY_Y));
    log.clear();
    const debug = vi.spyOn(log, 'debug');
    const info = vi.spyOn(log, 'info');

    for (let i = 0; i < 50; i++) scene.input.emit('pointermove', finger(JOY_X + (i % 40), JOY_Y));

    expect(log.entries()).toEqual([]);
    expect(debug).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it('does not call log.debug when a released finger rejoins the joystick at info', () => {
    scene.input.emit('pointerdown', finger(JOY_X, JOY_Y));
    controls.releaseAll('pause');
    log.clear();
    const debug = vi.spyOn(log, 'debug');

    scene.input.emit('pointermove', finger(JOY_X + 20, JOY_Y));
    scene.input.emit('pointermove', finger(JOY_X + 25, JOY_Y));

    expect(debug).not.toHaveBeenCalled();
    expect(log.entries()).toEqual([]);
    expect(controls.diagState().owners).toEqual([{ id: 1, control: 'joy' }]);
  });

  it('records the rejoin at debug', () => {
    log.setThreshold('debug');
    scene.input.emit('pointerdown', finger(JOY_X, JOY_Y));
    controls.releaseAll('resume');

    scene.input.emit('pointermove', finger(JOY_X + 20, JOY_Y));

    expect(log.entries().find((e) => e.msg === 'rejoin')?.data).toEqual({ id: 1 });
  });

  it('records nothing and calls no log method for endFrame at info', () => {
    log.clear();
    const debug = vi.spyOn(log, 'debug');
    const info = vi.spyOn(log, 'info');
    const endFrame = vi.spyOn(touch, 'endFrame');

    for (let i = 0; i < 5; i++) scene.events.emit('postupdate');

    expect(endFrame).toHaveBeenCalledTimes(5);
    expect(log.entries()).toEqual([]);
    expect(debug).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it('holds left and right through moves without logging coordinates', () => {
    log.setThreshold('debug');
    scene.input.emit('pointerdown', finger(JOY_X, JOY_Y));
    scene.input.emit('pointermove', finger(JOY_X + 60, JOY_Y));

    expect(touch.isDown('right')).toBe(true);
    const text = JSON.stringify(log.entries().map((e) => [e.msg, e.data]));
    expect(text).not.toContain(`${JOY_X + 60}`);
    expect(text).not.toContain(`${JOY_Y}`);
  });

  /** Positions in the bars, in game pixels, from the table in ADR 0016. */
  const BAR = {
    joyLeft: { x: -60, y: 422 },
    joyBelow: { x: 120, y: 580 },
    special: { x: 740, y: 580 },
    attack: { x: 1000, y: 440 },
    menu: { x: 1000, y: 40 },
    empty: { x: -60, y: 100 },
  };
  interface At {
    x: number;
    y: number;
  }

  const owners = () => controls.diagState().owners.map((o) => o.control);
  const held = () => controls.diagState().held;

  /** A finger that lands beside the game, as Phaser reports it. */
  function landInBar(at: At, id = 1) {
    scene.input.manager.pointers[id] = {
      id,
      active: true,
      identifier: 500 + id,
      downElement: {},
    };
    scene.input.emit('pointerdownoutside', { id, isDown: true, ...at });
  }

  /** A finger that lands on the game, known to both Phaser events and the browser listener. */
  function landOnGame(at: At, id = 1) {
    scene.input.manager.pointers[id] = {
      id,
      active: true,
      identifier: 500 + id,
      downElement: scene.game.canvas,
    };
    scene.input.emit('pointerdown', finger(at.x, at.y, id));
  }

  /** The browser's touchmove, which arrives in page coordinates. */
  function browserMove(at: At, identifier = 501) {
    const move = listeners.get('touchmove') as (e: unknown) => void;
    const pageX = at.x * PAGE.scale + PAGE.left;
    const pageY = at.y * PAGE.scale + PAGE.top;
    move({ changedTouches: [{ identifier, pageX, pageY }] });
  }

  beforeEach(() => {
    // Slot 0 is the mouse. The holes are filled, as Phaser's list has no gaps.
    for (let id = 0; id < 4; id++) {
      scene.input.manager.pointers[id] = { id, active: false, identifier: 0, downElement: null };
    }
  });

  describe('a finger that lands in a bar', () => {
    it.each([
      ['left of the game', BAR.joyLeft, 'joy'],
      ['below the game', BAR.joyBelow, 'joy'],
      ['below SPECIAL', BAR.special, 'special'],
      ['right of ATTACK', BAR.attack, 'attack'],
    ])('%s takes the control beside it until it lifts', (_where, at, control) => {
      landInBar(at);

      expect(owners()).toEqual([control]);
      scene.input.emit('pointerupoutside', finger(at.x, at.y));
      expect(owners()).toEqual([]);
      expect(held()).toEqual([]);
    });

    it('holds ATTACK and SPECIAL as actions', () => {
      landInBar(BAR.attack, 1);
      landInBar(BAR.special, 2);

      expect(held()).toEqual(['attack', 'special']);
    });

    it('presses the menu button', () => {
      landInBar(BAR.menu);

      expect(onMenu).toHaveBeenCalledTimes(1);
      expect(owners()).toEqual(['menu']);
    });

    it('steers from where it landed, in game pixels', () => {
      landInBar(BAR.joyLeft);

      expect(held()).toEqual(['left']);
    });

    it('does nothing in the empty part of a bar, and never jumps', () => {
      landInBar(BAR.empty);

      expect(owners()).toEqual([]);
      expect(held()).toEqual([]);
      expect(controls.diagState().claims).toBe(0);
      expect(onMenu).not.toHaveBeenCalled();
    });

    it('is ignored from slot 0, the mouse', () => {
      for (const at of [BAR.attack, BAR.menu, BAR.joyLeft]) {
        scene.input.emit('pointerdownoutside', { id: 0, isDown: true, ...at });
      }

      expect(owners()).toEqual([]);
      expect(onMenu).not.toHaveBeenCalled();
    });

    it('is marked in the log, with no position', () => {
      log.setThreshold('debug');
      log.clear();

      landInBar({ x: -61.5, y: 423.5 });
      browserMove({ x: -33.5, y: 431.5 });

      const down = log.entries().find((e) => e.msg === 'down');
      expect(down?.data).toEqual({ id: 1, control: 'joy', owners: 1, bar: true });
      const text = JSON.stringify(log.entries().map((e) => [e.msg, e.data]));
      for (const position of ['61.5', '423.5', '33.5', '431.5']) {
        expect(text).not.toContain(position);
      }
      // Nor the browser's identifier for the touch.
      expect(text).not.toContain('501');
    });

    it('that Phaser calls outside but is on the game follows the game rule, with a warning', () => {
      scene.input.emit('pointerdownoutside', finger(480, 250));

      expect(owners()).toEqual(['jump']);
      expect(held()).toEqual(['jump']);
      expect(log.entries().find((e) => e.msg === 'outside on canvas')).toMatchObject({
        level: 'warn',
        data: { id: 1 },
      });
      expect(log.entries().find((e) => e.msg === 'down')?.data).not.toHaveProperty('bar');
    });
  });

  describe('a move that Phaser drops', () => {
    it('is listened for without blocking the page', () => {
      expect([...listeners.keys()]).toEqual(['touchmove']);
      expect(listenerOptions.get('touchmove')).toEqual({ passive: true });
    });

    it('steers a finger that started in a bar, in the bar and on the game', () => {
      landInBar(BAR.joyLeft);

      browserMove({ x: 220, y: 560 });
      expect(held()).toEqual(['right']);
      browserMove({ x: 10, y: 422 });
      expect(held()).toEqual(['left']);
      browserMove({ x: 200, y: 422 });
      expect(held()).toEqual(['right']);
    });

    it('keeps steering as a thumb slides off the joystick into a bar and back', () => {
      landOnGame({ x: 120, y: 422 });

      browserMove({ x: 200, y: 600 });
      expect(held()).toEqual(['right']);
      browserMove({ x: -100, y: 422 });
      expect(held()).toEqual(['left']);
      scene.input.emit('pointermove', finger(200, 422));
      expect(held()).toEqual(['right']);
    });

    it('is left to Phaser while the finger started on the game and is still on it', () => {
      landOnGame({ x: 120, y: 422 });

      browserMove({ x: 200, y: 422 });

      expect(held()).toEqual([]);
    });

    it.each([
      ['in a bar', BAR.joyBelow],
      ['on the game', { x: 150, y: 422 }],
    ])('gives the joystick to an unowned finger that slides into its area %s', (_where, at) => {
      landInBar(BAR.empty);

      browserMove(at);

      expect(owners()).toEqual(['joy']);
    });

    it.each([
      ['another empty part of a bar', { x: -60, y: 280 }],
      ['ATTACK’s part of a bar', BAR.attack],
      ['open sky', { x: 480, y: 250 }],
    ])('gives nothing to an unowned finger that moves to %s', (_where, at) => {
      landInBar(BAR.empty);

      browserMove(at);

      expect(owners()).toEqual([]);
      expect(held()).toEqual([]);
    });

    it('leaves a held button held as the finger slides into the joystick’s bar', () => {
      landInBar(BAR.attack);

      browserMove(BAR.joyLeft);

      expect(owners()).toEqual(['attack']);
      expect(held()).toEqual(['attack']);
    });

    it('finds the finger by the browser identifier and ignores slot 0 and lifted fingers', () => {
      scene.input.manager.pointers[0] = { id: 0, active: true, identifier: 900, downElement: {} };
      scene.input.manager.pointers[2] = { id: 2, active: false, identifier: 901, downElement: {} };

      browserMove(BAR.joyLeft, 900);
      browserMove(BAR.joyLeft, 901);
      browserMove(BAR.joyLeft, 902);

      expect(owners()).toEqual([]);
    });

    it('does nothing while the scene is paused', () => {
      landInBar(BAR.joyLeft);
      scene.state.isActive = false;

      browserMove({ x: 220, y: 560 });

      expect(held()).toEqual(['left']);
    });

    it.each(['pause', 'resume'] as const)(
      'gives the joystick back to a finger held in a bar through a %s',
      (cause) => {
        landInBar(BAR.joyLeft);

        controls.releaseAll(cause);
        expect(owners()).toEqual([]);
        expect(held()).toEqual([]);
        browserMove({ x: 220, y: 560 });

        expect(owners()).toEqual(['joy']);
        expect(held()).toEqual(['right']);
      },
    );
  });

  describe('a cancelled touch', () => {
    it('arrives as an up and lets go of the control', () => {
      landInBar(BAR.joyLeft);

      scene.input.emit('pointerupoutside', { ...finger(-60, 422), wasCanceled: true });

      expect(owners()).toEqual([]);
      expect(held()).toEqual([]);
    });
  });

  describe('at shutdown with a finger in a bar', () => {
    it('lets go and removes both the browser listener and the outside handler', () => {
      landInBar(BAR.joyLeft);

      scene.events.emit('shutdown');

      expect([...listeners.keys()]).toEqual([]);
      expect(touch.isDown('left')).toBe(false);
      scene.input.emit('pointerdownoutside', finger(BAR.attack.x, BAR.attack.y, 2));
      expect(owners()).toEqual([]);
    });
  });

  describe('setVisible', () => {
    it('hides every part of the controls and shows them again', () => {
      controls.setVisible(false);
      const hidden = scene.parts.map((p) => p.isVisible);
      controls.setVisible(true);
      const shown = scene.parts.map((p) => p.isVisible);

      // Three layers of drawing and the two button labels.
      expect(hidden).toEqual([false, false, false, false, false]);
      expect(shown).toEqual([true, true, true, true, true]);
    });
  });

  // ADR 0016, Two fingers on the joystick, and ATTACK and SPECIAL. The joystick's centre is at
  // x 120, so a finger left of it steers left and one right of it steers right.
  const THUMB = { x: JOY_X + 60, y: JOY_Y };
  const THUMB_LEFT = { x: JOY_X - 60, y: JOY_Y };
  /** A palm in the left bar, which would steer left. */
  const PALM = BAR.joyLeft;

  /**
   * Moves a finger that landed with landInBar or landOnGame, the way the browser and Phaser report
   * it: a touchmove always, and a Phaser move while the finger is over the game.
   */
  function slide(at: At, id: number) {
    const pointer = scene.input.manager.pointers[id];
    browserMove(at, pointer.identifier);
    if (at.x >= 0 && at.x < 960 && at.y >= 0 && at.y < H) {
      scene.input.emit('pointermove', { ...pointer, ...at, isDown: true });
    }
  }

  const lift = (id: number) => {
    scene.input.emit('pointerup', { id });
  };

  const entries = (msg: string) =>
    log
      .entries()
      .filter((e) => e.msg === msg)
      .map((e) => e.data);

  describe('a resting palm and a thumb', () => {
    it('leaves the thumb steering when the palm lands in the bar, moves and lifts', () => {
      landOnGame(THUMB, 1);

      landInBar(PALM, 2);
      expect(held()).toEqual(['right']);
      slide({ x: -90, y: 500 }, 2);
      expect(held()).toEqual(['right']);
      lift(2);

      expect(held()).toEqual(['right']);
      expect(owners()).toEqual(['joy']);
    });

    it('gives a thumb that lands on the joystick the palm’s joystick', () => {
      landInBar(PALM, 2);
      expect(held()).toEqual(['left']);

      landOnGame(THUMB, 1);
      expect(held()).toEqual(['right']);
      slide({ x: -90, y: 422 }, 2);

      expect(held()).toEqual(['right']);
      expect(owners()).toEqual(['idle', 'joy']);
    });

    it('stops the hero when the thumb lifts, and never lets the palm steer again', () => {
      landInBar(PALM, 2);
      landOnGame(THUMB, 1);

      lift(1);
      expect(held()).toEqual([]);
      slide({ x: -90, y: 422 }, 2);
      expect(held()).toEqual([]);
      expect(owners()).toEqual(['idle']);

      landOnGame(THUMB, 3);
      expect(held()).toEqual(['right']);
    });

    it('keeps the thumb steering when the palm lifts first', () => {
      landInBar(PALM, 2);
      landOnGame(THUMB, 1);

      lift(2);

      expect(held()).toEqual(['right']);
      expect(owners()).toEqual(['joy']);
    });

    it('hands the joystick to the palm that moves first after a pause, then to the thumb', () => {
      landOnGame(THUMB, 1);
      landInBar(PALM, 2);

      controls.releaseAll('pause');
      expect(owners()).toEqual([]);
      expect(held()).toEqual([]);
      // The idle palm was forgotten, so it can take the free joystick by moving.
      slide({ x: -90, y: 422 }, 2);
      expect(held()).toEqual(['left']);
      slide(THUMB, 1);

      expect(held()).toEqual(['right']);
      slide({ x: -100, y: 422 }, 2);
      expect(held()).toEqual(['right']);
    });
  });

  describe('two fingers on the game', () => {
    it('lets the newer steer, and the older again once it moves in the area', () => {
      landOnGame(THUMB_LEFT, 1);
      landOnGame(THUMB, 2);
      expect(held()).toEqual(['right']);
      slide(THUMB_LEFT, 1);
      expect(held()).toEqual(['right']);

      lift(2);
      expect(held()).toEqual([]);
      // A move outside the joystick's area takes nothing.
      slide({ x: 480, y: 250 }, 1);
      expect(held()).toEqual([]);
      slide(THUMB_LEFT, 1);

      expect(held()).toEqual(['left']);
      expect(owners()).toEqual(['joy']);
    });

    it('lets an idle finger from the game take the joystick over from a palm', () => {
      landOnGame(THUMB_LEFT, 1);
      landOnGame(THUMB, 2);
      lift(2);
      landInBar(PALM, 3);

      slide(THUMB, 1);

      expect(held()).toEqual(['right']);
      expect(owners()).toEqual(['joy', 'idle']);
    });
  });

  describe('a finger from a bar that finds the joystick taken', () => {
    it.each([
      [
        'by a thumb on the game',
        () => {
          landOnGame(THUMB, 1);
        },
      ],
      [
        'by another finger from a bar',
        () => {
          landInBar({ x: 220, y: 580 }, 1);
        },
      ],
    ])('stays idle after sliding into the area, taken %s', (_who, takeIt) => {
      takeIt();
      landInBar(BAR.empty, 2);

      slide(PALM, 2);
      expect(owners()).toEqual(['joy', 'idle']);
      expect(held()).toEqual(['right']);
      lift(1);
      slide({ x: -90, y: 422 }, 2);

      expect(owners()).toEqual(['idle']);
      expect(held()).toEqual([]);
    });

    it('is logged as idle when it lands and lifts, with no position and no unowned lift', () => {
      landOnGame(THUMB, 1);
      log.clear();

      landInBar(PALM, 2);
      lift(2);

      expect(entries('down')).toEqual([{ id: 2, control: 'idle', owners: 2 }]);
      expect(entries('up')).toEqual([{ id: 2, control: 'idle', owners: 1 }]);
      expect(entries('up unowned')).toEqual([]);
    });

    it('counts as a claim, as any finger does', () => {
      landOnGame(THUMB, 1);

      landInBar(PALM, 2);

      expect(controls.diagState().claims).toBe(2);
    });
  });

  describe('a slot used again', () => {
    it('does not leave a new finger idle because the last one in its slot was', () => {
      landOnGame(THUMB, 1);
      landInBar(PALM, 2);
      lift(2);
      lift(1);

      landInBar(PALM, 2);

      expect(owners()).toEqual(['joy']);
      expect(held()).toEqual(['left']);
    });

    it('frees the joystick when the lift of the finger that had it was never reported', () => {
      landOnGame(THUMB, 1);

      // The same slot lands on ATTACK: the old finger must be gone.
      landOnGame({ x: 868, y: 440 }, 1);
      expect(held()).toEqual(['attack']);
      landInBar(PALM, 2);

      expect(held()).toEqual(['left', 'attack']);
      expect(owners()).toEqual(['attack', 'joy']);
    });
  });

  describe('shutdown with an idle finger', () => {
    it('forgets every finger and holds nothing', () => {
      landOnGame(THUMB, 1);
      landInBar(PALM, 2);

      scene.events.emit('shutdown');

      expect(owners()).toEqual([]);
      expect(held()).toEqual([]);
    });
  });

  describe('two fingers on a button', () => {
    it.each([
      ['has read the first press', true],
      ['has not read the first press', false],
    ])('presses SPECIAL again for a second finger when the game %s', (_case, isRead) => {
      landInBar(BAR.special, 1);
      if (isRead) expect(touch.pressed('special')).toBe(true);

      landOnGame({ x: 738, y: 474 }, 2);

      expect(touch.pressed('special')).toBe(true);
      expect(touch.pressed('special')).toBe(false);
      lift(1);
      expect(held()).toEqual(['special']);
      lift(2);
      expect(held()).toEqual([]);
    });

    it('holds ATTACK until the last finger lifts', () => {
      landInBar(BAR.attack, 1);
      landOnGame({ x: 868, y: 440 }, 2);

      lift(1);
      expect(held()).toEqual(['attack']);
      lift(2);

      expect(held()).toEqual([]);
    });
  });

  describe('one touchmove with two changed touches', () => {
    it.each([
      ['ATTACK first', [2, 1]],
      ['the joystick first', [1, 2]],
    ])('steers the joystick finger in the bar, %s', (_order, ids) => {
      landInBar(PALM, 1);
      landInBar(BAR.attack, 2);
      const move = listeners.get('touchmove') as (e: unknown) => void;
      const to: Record<number, At> = { 1: { x: 220, y: 580 }, 2: { x: 1000, y: 460 } };

      move({
        changedTouches: ids.map((id) => ({
          identifier: 500 + id,
          pageX: to[id].x * PAGE.scale + PAGE.left,
          pageY: to[id].y * PAGE.scale + PAGE.top,
        })),
      });

      expect(held()).toEqual(['right', 'attack']);
    });
  });

  describe('touches that fit between two updates', () => {
    const LEFT = { x: JOY_X - 60, y: JOY_Y };
    const RIGHT = { x: JOY_X + 60, y: JOY_Y };
    const TOP = { x: JOY_X, y: JOY_Y - 60 };
    /** The joystick actions the next update acts on, as `ActionKeys.isDown` reads them. */
    const counts = () =>
      (['left', 'right', 'aim'] as const).filter((a) => touch.isDown(a) || touch.isUnread(a));

    it.each([
      ['left', LEFT],
      ['right', RIGHT],
      ['aim', TOP],
    ] as const)('count a flick to %s for one update', (action, at) => {
      landOnGame(at);
      lift(1);

      expect(counts()).toEqual([action]);
      scene.events.emit('postupdate');
      expect(counts()).toEqual([]);
    });

    it.each([
      ['left to right', LEFT, RIGHT, 'right'],
      ['right to left', RIGHT, LEFT, 'left'],
      ['the top to right', TOP, RIGHT, 'right'],
    ] as const)('count only the end of a slide from %s', (_way, from, to, action) => {
      landOnGame(from);
      slide(to, 1);

      expect(counts()).toEqual([action]);
    });

    it('count only the end of a slide that then lifts', () => {
      landOnGame(LEFT);
      slide(RIGHT, 1);
      lift(1);

      expect(counts()).toEqual(['right']);
    });

    it('count only the thumb that takes the joystick from a palm in the bar', () => {
      landInBar(BAR.joyLeft, 1);
      landOnGame(RIGHT, 2);

      expect(counts()).toEqual(['right']);
    });

    it('count only the second of two flicks while its finger is down', () => {
      landOnGame(LEFT);
      lift(1);
      landOnGame(RIGHT);

      expect(counts()).toEqual(['right']);
    });

    it.each([
      [
        'the game pauses',
        () => {
          controls.releaseAll('pause');
        },
      ],
      [
        'the game resumes',
        () => {
          controls.releaseAll('resume');
        },
      ],
      [
        'the scene shuts down',
        () => {
          scene.events.emit('shutdown');
        },
      ],
    ])('drop a tap of ATTACK when %s', (_when, letGo) => {
      landInBar(BAR.attack);
      scene.input.emit('pointerupoutside', finger(BAR.attack.x, BAR.attack.y));
      expect(touch.isUnread('attack')).toBe(true);

      letGo();

      expect(touch.isUnread('attack')).toBe(false);
    });
  });
});
