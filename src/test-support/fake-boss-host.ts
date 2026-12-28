// A stand-in for Phaser and the game scene, so unit tests can run the real `Boss` class. The host
// steps the clock and `physicsSteps` together, as one physics step a frame at 60 fps does.
import type { GameScene } from '../scenes/GameScene';

/** One frame and one physics step, in ms. */
export const FRAME_MS = 1000 / 60;
const GRAVITY = 1500;

/** The parts of an Arcade body a boss reads and writes, with a flat floor to stand on. */
class FakeBody {
  enable = true;
  readonly velocity = { x: 0, y: 0 };
  readonly blocked = { down: true };
  readonly touching = { down: false };
  private floorY: number;
  private gravity = true;

  constructor(private readonly sprite: FakeSprite) {
    this.floorY = sprite.y;
  }

  setSize() {
    return this;
  }

  setOffset() {
    return this;
  }

  setAllowGravity(on: boolean) {
    this.gravity = on;
    return this;
  }

  setVelocity(x: number, y: number) {
    this.velocity.x = x;
    this.velocity.y = y;
    return this;
  }

  setVelocityX(x: number) {
    this.velocity.x = x;
    return this;
  }

  reset(x: number, y: number) {
    this.sprite.x = x;
    this.sprite.y = y;
    this.floorY = y;
    this.setVelocity(0, 0);
  }

  step(seconds: number, pinned: boolean) {
    if (!pinned) this.sprite.x += this.velocity.x * seconds;
    if (!this.gravity || (this.velocity.y >= 0 && this.sprite.y >= this.floorY)) return;
    this.velocity.y += GRAVITY * seconds;
    this.sprite.y = Math.min(this.floorY, this.sprite.y + this.velocity.y * seconds);
    this.blocked.down = this.sprite.y === this.floorY;
    if (this.blocked.down) this.velocity.y = 0;
  }
}

/** The sprite methods `Boss` calls. None of them draws anything. */
class FakeSprite {
  active = true;
  width = 132;
  height = 160;
  readonly texture: { key: string };
  body?: FakeBody;
  private readonly data = new Map<string, unknown>();

  constructor(
    readonly scene: unknown,
    public x: number,
    public y: number,
    textureKey: string,
  ) {
    this.texture = { key: textureKey };
  }

  setTexture(textureKey: string) {
    this.texture.key = textureKey;
    return this;
  }

  setData(name: string, value: unknown) {
    this.data.set(name, value);
    return this;
  }

  getData(name: string) {
    return this.data.get(name);
  }

  setDepth() {
    return this;
  }

  setCrop() {
    return this;
  }

  setFlipX() {
    return this;
  }

  setTint() {
    return this;
  }

  setTintMode() {
    return this;
  }

  clearTint() {
    return this;
  }

  destroy() {
    this.active = false;
  }
}

/** The default export a test gives `vi.mock('phaser', ...)`. */
export const fakePhaser = {
  Math: {
    Clamp: (v: number, min: number, max: number) => Math.min(max, Math.max(min, v)),
    Linear: (from: number, to: number, t: number) => from + (to - from) * t,
    Angle: {
      Between: (x1: number, y1: number, x2: number, y2: number) => Math.atan2(y2 - y1, x2 - x1),
    },
  },
  Physics: { Arcade: { Sprite: FakeSprite } },
  TintModes: { FILL: 1, MULTIPLY: 0 },
};

/** A shot as `enemyShot` made it, with what the boss changed on it afterwards. */
export class FakeShot {
  noSolid = false;
  expireAt?: number;
  size?: readonly [number, number];
  readonly body = {
    setSize: (w: number, h: number) => {
      this.size = [w, h];
      return this.body;
    },
    setOffset: () => this.body,
  };

  constructor(
    /** The shot's texture name. */
    readonly name: string,
    readonly x: number,
    readonly vx: number,
    /** Game time when it was fired. */
    readonly at: number,
    /** Whether the boss stood on the floor when he fired it. */
    readonly grounded: boolean,
  ) {}

  setFlipX() {
    return this;
  }

  setScale() {
    return this;
  }
}

/** The text a boss speaks with. A letter is as wide as in the game's font at 18 px. */
export class FakeText {
  text = '';
  x = 0;
  y = 0;
  visible = false;
  destroyed = false;

  constructor(readonly use: string) {}

  get width() {
    return this.text.length * 11;
  }

  setText(text: string) {
    this.text = text;
    return this;
  }

  setPosition(x: number, y: number) {
    this.x = x;
    this.y = y;
    return this;
  }

  setVisible(visible: boolean) {
    this.visible = visible;
    return this;
  }

  destroy() {
    this.destroyed = true;
  }
}

interface Updatable {
  body?: unknown;
  update(t: number): void;
}

/** One fight: the scene a boss is built in, and everything it asked that scene to do. */
export class FakeFight {
  now = 0;
  physicsSteps = 0;
  readonly shots: FakeShot[] = [];
  /** The speech texts bosses asked for, one each at most. */
  readonly speeches: FakeText[] = [];
  /** The orbs King Karrot's phases brought, in order. */
  readonly orbs: string[] = [];
  readonly warnings: { x: number; ms: number; at: number }[] = [];
  /** Stops the boss moving sideways, as something he can't pass would. */
  pinned = false;
  mini?: { active: boolean };
  readonly player = { x: 200, y: 350 };
  readonly host: GameScene;
  private timers: { due: number; run: () => void }[] = [];
  private boss?: Updatable;

  constructor(enemySpeed: number) {
    const nothing = () => undefined;
    const clock = () => this.now;
    const time = {
      get now() {
        return clock();
      },
      delayedCall: (ms: number, run: () => void) => {
        this.timers.push({ due: this.now + ms, run });
      },
    };
    const image = {
      setDepth: () => image,
      setPosition: () => image,
      setAngle: () => image,
      destroy: nothing,
    };
    const host = {
      time,
      diff: { enemySpeed },
      player: this.player,
      add: { existing: nothing, image: () => image },
      physics: {
        add: {
          existing: (sprite: FakeSprite) => {
            sprite.body = new FakeBody(sprite);
            this.boss = sprite as unknown as Updatable;
          },
        },
      },
      cameras: { main: { shake: nothing } },
      enemyShot: (name: string, x: number, _y: number, vx: number) => {
        const body = this.boss?.body as FakeBody;
        const shot = new FakeShot(name, x, vx, this.now, body.blocked.down);
        this.shots.push(shot);
        return shot;
      },
      groundWarning: (x: number, ms: number) => {
        this.warnings.push({ x, ms, at: this.now });
      },
      spawnMini: () => {
        this.mini = { active: true };
      },
      placeRainbow: () => {
        this.orbs.push('rainbow');
      },
      placeSilver: () => {
        this.orbs.push('silver');
      },
      placeFullHeal: nothing,
      bossSpeech: (use: string) => {
        const text = new FakeText(use);
        this.speeches.push(text);
        return text;
      },
      sfxZap: nothing,
      sfxBark: nothing,
      barkPush: nothing,
      barkRings: nothing,
      bossPull: nothing,
      bossWind: nothing,
      gumballWarning: nothing,
      lavaColumn: nothing,
      leafShower: nothing,
      onBossDefeated: nothing,
      onMiniDefeated: nothing,
      // As many as stop a summon, so no fight here needs real enemies.
      enemies: { countActive: () => 4 },
    };
    Object.defineProperties(host, {
      physicsSteps: { get: () => this.physicsSteps },
      mini: { get: () => this.mini },
    });
    // Only what the bosses under test call is here.
    this.host = host as unknown as GameScene;
  }

  /** One frame in Phaser's order: physics, then timers, then the boss's update. */
  frame() {
    this.now += FRAME_MS;
    this.physicsSteps += 1;
    (this.boss?.body as FakeBody).step(FRAME_MS / 1000, this.pinned);
    const due = this.timers.filter((timer) => timer.due <= this.now);
    this.timers = this.timers.filter((timer) => timer.due > this.now);
    due.forEach((timer) => {
      timer.run();
    });
    this.boss?.update(this.now);
  }

  run(ms: number) {
    for (const end = this.now + ms; this.now < end;) this.frame();
  }

  /** Runs frames until `done`, and fails the test if that takes over 30 s of game time. */
  runUntil(done: () => boolean) {
    for (const end = this.now + 30000; !done();) {
      if (this.now > end) throw new Error('The boss never got there');
      this.frame();
    }
  }
}
