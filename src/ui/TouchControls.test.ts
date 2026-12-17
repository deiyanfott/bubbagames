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

// Every Graphics and Text call returns the same object, so the builder chains in the
// constructor run without a real renderer.
const drawing: object = new Proxy(
  {},
  {
    get: () => () => drawing,
  },
);

function fakeScene() {
  return {
    input: new Emitter(),
    events: new Emitter(),
    scene: { key: 'Game' },
    add: { graphics: () => drawing, text: () => drawing },
  };
}

/** A finger on the joystick. Only the id and position matter to the controls. */
const finger = (x: number, y: number, id = 1) => ({ id, x, y, isDown: true });
const JOY_X = 120;
const JOY_Y = H - 118;

describe('TouchControls', () => {
  let scene: ReturnType<typeof fakeScene>;
  let controls: InstanceType<typeof TouchControls>;

  beforeEach(() => {
    log.setThreshold('info');
    log.clear();
    scene = fakeScene();
    controls = new TouchControls(scene as never, () => 1, vi.fn());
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
});
