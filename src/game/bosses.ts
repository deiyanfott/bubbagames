// The final bosses: the Lava Monster, the Evil Pirate Queen, the Storm King, the Driftlight Empress,
// the Baboon King and the Gingerbread Nutcracker.
import Phaser from 'phaser';
import { BOSS_PULL_PUSH, GRAVITY, GROUND_Y, T, W, pulseOrbCount } from '../constants';
import { log } from '../log';
import { BOSS_SUMMONS, type EnemyKind } from './level';
import { gumballLandingX } from './candy';
import { barkAgainstWall } from './forest';
import { StepMeter, closeOpenMove, stepsTimedOut } from './steps';
import { swimLaneY } from './swim';
import type { GameScene } from '../scenes/GameScene';
import type { Enemy } from './enemies';

export type BossKind =
  'lavaboss' | 'queen' | 'stormking' | 'empress' | 'baboon' | 'nutcracker' | 'karrot';

/** Every move any boss can be in. A typo in a queue is a type error. */
export type BossMove =
  | 'intro'
  | 'throw'
  | 'walk'
  | 'erupt'
  | 'summon'
  | 'dash'
  | 'shoot'
  | 'cannon'
  | 'jump'
  | 'drift'
  | 'bolts'
  | 'swoop'
  | 'wind'
  | 'hail'
  | 'pulse'
  | 'sting'
  | 'pull'
  | 'toss'
  | 'bark'
  | 'chimps'
  | 'pound'
  | 'drum'
  | 'fairies'
  | 'run'
  | 'crack'
  | 'hop'
  | 'rain'
  | 'minis'
  | 'elves';

/** Each boss's move order after its intro. The queue refills when it runs out. */
export const BOSS_QUEUES: Readonly<Record<BossKind, readonly BossMove[]>> = {
  lavaboss: ['throw', 'walk', 'erupt', 'walk', 'summon', 'throw', 'erupt'],
  queen: ['dash', 'shoot', 'cannon', 'summon', 'jump', 'dash', 'shoot', 'cannon'],
  stormking: ['drift', 'bolts', 'swoop', 'wind', 'hail', 'drift', 'summon', 'swoop', 'bolts'],
  empress: ['drift', 'pulse', 'sting', 'pull', 'drift', 'summon', 'pulse', 'sting'],
  baboon: ['toss', 'bark', 'chimps', 'pound', 'drum', 'toss', 'bark', 'fairies', 'pound'],
  nutcracker: ['run', 'crack', 'minis', 'hop', 'rain', 'run', 'crack', 'elves', 'hop'],
  // Stand-in until ADR 0014 step B3 gives King Karrot his own moves and mini bosses. He only
  // jumps, handled with the Evil Pirate Queen's moves.
  karrot: ['jump'],
};

/** Bosses that float with no gravity. */
const isFloater = (k: BossKind) => k === 'stormking' || k === 'empress';

const PULSE_WARN_MS = 700;
const PULSE_END_MS = 1600;
const ORB_SPEED = 240;
const STING_END_MS = 2800;
const PULL_MS = 1800;
const SUMMON_EDGE_X = 40;
const SUMMON_MAX_ACTIVE = 4;

/** Baboon King (spec, Boss moves). Warnings and action lengths don't scale with speed. */
const TOSS_GAP_MS = 420;
const TOSS_END_MS = 600;
const BARK_WARN_MS = 500;
const BARK_WIND_MS = 1200;
const BARK_END_MS = 1900;
const POUND_LEAP_LIFT = 760;
const POUND_REST_MS = 600;
const POUND_END_MS = 3000;

/**
 * True once the pound has run `limitMs` of physics time, counted in physics steps (see steps.ts).
 * It stays a safety limit only.
 */
export function poundTimedOut(steps: number, limitMs: number = POUND_END_MS): boolean {
  return stepsTimedOut(steps, limitMs);
}

/**
 * Both texture keys of every boss, built once so the per-frame animation allocates no strings. The
 * cast is safe because the keys come from `BOSS_QUEUES`, which has one entry per `BossKind`.
 */
const BOSS_FRAME_KEYS = Object.fromEntries(
  Object.keys(BOSS_QUEUES).map((k) => [k, [`${k}_0`, `${k}_1`] as const]),
) as Record<BossKind, readonly [string, string]>;
const QUAKE_SPEED = 340;
/** The shockwave is about 36 px tall (spec), so its centre sits half that above the floor. */
const QUAKE_HALF_HEIGHT = 18;
const DRUM_SLAP_MS = 600;
const DRUM_WARN_MS = 800;
const DRUM_WARN_STEP_MS = 160;
const DRUM_END_MS = 2000;
const DRUM_FALL_SPEED = 380;
/** Drum branches are released just above the top edge of the screen. */
const DRUM_DROP_Y = -20;

/**
 * Time in ms for a branch dropped at `dropY` with downward speed `speed` to fall under `gravity`
 * to `floorY`. This solves dropY + speed * t + gravity * t * t / 2 = floorY for t.
 */
export function fallTimeMs(speed: number, gravity: number, dropY: number, floorY: number): number {
  const drop = floorY - dropY;
  const t = (-speed + Math.sqrt(speed * speed + 2 * gravity * drop)) / gravity;
  return t * 1000;
}

/** A branch is released this long before its warning ends, so it lands as the warning does. */
export const DRUM_FALL_LEAD_MS = fallTimeMs(DRUM_FALL_SPEED, GRAVITY, DRUM_DROP_Y, GROUND_Y);
/** Chimps arrive on the floor and evil fairies in the air (spec, Boss moves). */
const GROUND_SUMMON_Y = GROUND_Y - 40;
const CHIMP_SUMMON_Y = GROUND_SUMMON_Y;
const FAIRY_SUMMON_Y = GROUND_Y - 200;

/**
 * Gingerbread Nutcracker (spec, Boss moves). Warnings, waits and the gaps between clacks don't
 * scale with speed. The run and the hop end in physics steps, so they last as long on a slow
 * device.
 */
const RUN_SHOUT_MS = 900;
const RUN_CROUCH_MS = 450;
const RUN_SPEED = 680;
const RUN_STOP_MARGIN_PX = 110;
const RUN_END_MS = 2500;
const CRACK_GAP_MS = 400;
const CRACK_END_MS = 600;
/** How long the jaw stays open after a clack. */
const CLACK_OPEN_MS = 180;
const HOP_LIFT = 720;
/** The least air time before a touch of the floor counts as the hop's landing. */
const HOP_MIN_AIR_MS = 300;
const HOP_END_MS = 3000;
const RAIN_WARN_MS = 900;
const RAIN_WARN_STEP_MS = 150;
const RAIN_END_MS = 1900;
const RAIN_FALL_SPEED = 380;
const RAIN_DROP_Y = -20;
const SHOUT = "CAN'T CATCH ME!";

/** A gumball is released this long before its warning ends, so it lands as the warning does. */
export const RAIN_FALL_LEAD_MS = fallTimeMs(RAIN_FALL_SPEED, GRAVITY, RAIN_DROP_Y, GROUND_Y);

/** How many gumballs the rain drops: 4, or 6 below half health. */
export function rainCount(rage: boolean): number {
  return rage ? 6 : 4;
}

/** When gumball `i`'s warning ends and when it is released, in ms after the move starts. */
export function rainTiming(i: number): { warnMs: number; releaseMs: number } {
  const warnMs = RAIN_WARN_MS + i * RAIN_WARN_STEP_MS;
  return { warnMs, releaseMs: warnMs - RAIN_FALL_LEAD_MS };
}

/** How many walnut shells one crack spits: 3, or 5 below half health. */
export function crackCount(rage: boolean): number {
  return rage ? 5 : 3;
}

/** Why a run ended. A defeat mid-run logs its end too. */
export type RunEndReason = 'wall' | 'time' | 'defeat';

/** Has the sprinting boss reached the wall it runs toward? `dir` is 1 for right, -1 for left. */
export function runReachedWall(x: number, dir: number): boolean {
  return dir < 0 ? x < RUN_STOP_MARGIN_PX : x > W - RUN_STOP_MARGIN_PX;
}

/** Has the sprint run its 2500 ms of physics time? A safety limit, the wall normally ends it. */
export function runTimedOut(steps: number): boolean {
  return stepsTimedOut(steps, RUN_END_MS);
}

/** The parts of the scene a summon needs, so a unit test can stand in for it. */
export interface SummonHost {
  enemies: { countActive(): number };
  spawnEnemy(kind: EnemyKind, x: number, y: number): Enemy;
}

/**
 * One summon move: two helpers of one kind, one at each wall, but only while fewer than 4
 * enemies are active. Returns what was spawned, so callers and the log read the real kind and
 * count. A boss with two helper kinds calls this once per move, never once per kind.
 */
export function summonPair(host: SummonHost, boss: BossKind, kind: EnemyKind, y: number): Enemy[] {
  const active = host.enemies.countActive();
  if (active >= SUMMON_MAX_ACTIVE) {
    if (log.on('debug')) log.debug('boss', 'summon skipped', { active });
    return [];
  }
  const spawned = [
    host.spawnEnemy(kind, SUMMON_EDGE_X, y),
    host.spawnEnemy(kind, W - SUMMON_EDGE_X, y),
  ];
  log.info('boss', 'summon', {
    boss,
    kind: [...new Set(spawned.map((e) => e.kind))].join(','),
    count: spawned.length,
    y: Math.round(y),
  });
  return spawned;
}

/**
 * The Baboon King's two summon moves. Chimps calls `summonPair` with the first kind in
 * `BOSS_SUMMONS.baboon` and Fairies with the second, so one move never adds both kinds and
 * never adds more than 2 enemies.
 */
export function baboonSummon(host: SummonHost, move: 'chimps' | 'fairies'): Enemy[] {
  const chimps = move === 'chimps';
  return summonPair(
    host,
    'baboon',
    BOSS_SUMMONS.baboon[chimps ? 0 : 1],
    chimps ? CHIMP_SUMMON_Y : FAIRY_SUMMON_Y,
  );
}

/**
 * The Nutcracker's two summon moves. Minis calls `summonPair` with the first kind in
 * `BOSS_SUMMONS.nutcracker` and Elves with the second, so one move never adds both kinds and never
 * adds more than 2 enemies.
 */
export function nutcrackerSummon(host: SummonHost, move: 'minis' | 'elves'): Enemy[] {
  return summonPair(
    host,
    'nutcracker',
    BOSS_SUMMONS.nutcracker[move === 'minis' ? 0 : 1],
    GROUND_SUMMON_Y,
  );
}

export class Boss extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  maxHp: number;
  game2: GameScene;
  bossKind: BossKind;
  state: BossMove = 'intro';
  stateAt = 0;
  step = 0;
  dir = -1;
  isBoss = true;
  lastContactHit = 0;
  stunnedUntil = 0;
  harmful = true;
  invulnerable = false;
  kind = 'boss';
  private queue: BossMove[] = [];
  private poundLandedAt = 0;
  /** Physics steps (not updates) since the move began. Moves that end on movement count these, not the clock. */
  private moveSteps = 0;
  private readonly stepMeter: StepMeter;
  private stepsAtPhase = 0;
  private clackAt = -Infinity;

  constructor(scene: GameScene, kind: BossKind, hp: number) {
    super(scene, W - 170, isFloater(kind) ? GROUND_Y - 190 : GROUND_Y - 80, `${kind}_0`);
    this.bossKind = kind;
    this.game2 = scene;
    this.hp = hp;
    this.maxHp = hp;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const b = this.body as Phaser.Physics.Arcade.Body;
    if (kind === 'lavaboss') {
      b.setSize(110, 120);
      b.setOffset(17, 18);
    } else if (kind === 'queen') {
      b.setSize(80, 118);
      b.setOffset(28, 20);
    } else if (kind === 'karrot') {
      // The width of his tapered body, so shots don't hit the air beside his root tip.
      b.setSize(72, 118);
      b.setOffset(30, 20);
    } else if (kind === 'baboon') {
      // Ground boss with gravity, like the queen. The box stops at his feet.
      b.setSize(96, 120);
      b.setOffset(24, 24);
    } else if (kind === 'nutcracker') {
      // Ground boss with gravity. The box is narrower than the shako and plume above it.
      b.setSize(72, 132);
      b.setOffset(24, 12);
    } else if (kind === 'empress') {
      b.setSize(100, 130);
      b.setOffset(16, 8);
      b.setAllowGravity(false);
    } else {
      b.setSize(100, 120);
      b.setOffset(22, 12);
      b.setAllowGravity(false);
    }
    this.setDepth(4);
    this.stateAt = scene.time.now;
    this.stepMeter = new StepMeter(scene.physicsSteps);
  }

  readonly solid = true;

  takeDamage(amount: number) {
    if (this.hp <= 0 || this.state === 'intro') return false;
    this.hp -= amount;
    this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(
      70,
      () => this.active && this.clearTint().setTintMode(Phaser.TintModes.MULTIPLY),
    );
    if (this.hp <= 0) {
      // A bark cut short by the defeat still logs its end.
      closeOpenMove(this.state === 'bark' && this.step === 1, () => {
        this.game2.barkPush('end');
      });
      // A run cut short by the defeat still logs its end.
      closeOpenMove(this.state === 'run' && this.step === 2, () => {
        this.endRun('defeat');
      });
      this.game2.onBossDefeated(this);
      return true;
    }
    return false;
  }

  private get rage() {
    return this.hp < this.maxHp / 2;
  }

  private next(t: number) {
    if (!this.queue.length) {
      this.queue = [...BOSS_QUEUES[this.bossKind]];
    }
    const move = this.queue.shift();
    // The queue is refilled just above, so there is always a next move.
    if (move === undefined) throw new Error('Boss move queue is empty');
    this.state = move;
    this.stateAt = t;
    this.step = 0;
    this.moveSteps = 0;
    this.stepsAtPhase = 0;
    log.info('boss', 'move', {
      kind: this.bossKind,
      move,
      hp: Math.round(this.hp),
      enraged: this.rage,
    });
  }

  /**
   * Which of the two textures shows. The Baboon King's frame 1 is the open-mouthed bark and the
   * Nutcracker's is his jaw open just after a clack, so only those moves show it. The rest
   * alternate.
   */
  private frameFor(t: number): 0 | 1 {
    if (this.bossKind === 'baboon') return this.state === 'bark' ? 1 : 0;
    if (this.bossKind === 'nutcracker') return t - this.clackAt < CLACK_OPEN_MS ? 1 : 0;
    return Math.floor(t / 300) % 2 ? 1 : 0;
  }

  update(t: number) {
    const g = this.game2;
    const p = g.player;
    const b = this.body as Phaser.Physics.Arcade.Body;
    const ms = g.diff.enemySpeed * (this.rage ? 1.3 : 1);
    const age = t - this.stateAt;
    const toward = Math.sign(p.x - this.x) || 1;
    this.moveSteps += this.stepMeter.take(g.physicsSteps);
    const frameKey = BOSS_FRAME_KEYS[this.bossKind][this.frameFor(t)];
    if (this.texture.key !== frameKey) this.setTexture(frameKey);
    if (this.hp <= 0) {
      b.setVelocity(0, 0);
      return;
    }
    if (t < this.stunnedUntil) {
      b.setVelocityX(0);
      return;
    }

    if (this.bossKind === 'stormking') {
      this.updateKing(t, age, toward, ms);
      return;
    }
    if (this.bossKind === 'empress') {
      this.updateEmpress(t, age, toward, ms);
      return;
    }
    if (this.bossKind === 'baboon') {
      this.updateBaboon(t, age, toward, ms);
      return;
    }
    if (this.bossKind === 'nutcracker') {
      this.updateNutcracker(t, age, ms);
      return;
    }

    if (this.state === 'intro') {
      b.setVelocityX(0);
      if (age > 1600) this.next(t);
      return;
    }
    if (this.state !== 'dash') this.setFlipX(toward < 0);

    if (this.bossKind === 'lavaboss') {
      switch (this.state) {
        case 'throw': {
          b.setVelocityX(0);
          const shots = this.rage ? 5 : 3;
          if (age > this.step * (420 / ms) && this.step < shots) {
            this.step++;
            const dx = p.x - this.x;
            const flight = Math.max(0.7, Math.abs(dx) / 420);
            g.enemyShot(
              'lavaball',
              this.x,
              this.y - 50,
              dx / flight + (Math.random() - 0.5) * 120,
              -750 * flight,
              true,
              1,
              true,
            );
          }
          if (age > shots * (420 / ms) + 600) this.next(t);
          break;
        }
        case 'walk': {
          b.setVelocityX(toward * 90 * ms);
          if (age > 1500) {
            b.setVelocityX(0);
            this.next(t);
          }
          break;
        }
        case 'erupt': {
          b.setVelocityX(0);
          if (this.step === 0) {
            this.step = 1;
            g.cameras.main.shake(400, 0.008);
            const xs = [p.x, 120 + Math.random() * 300, 520 + Math.random() * 300];
            if (this.rage) xs.push(Math.random() * W);
            xs.forEach((x) => {
              g.groundWarning(x, 900);
            });
            this.setData('xs', xs);
          }
          if (this.step === 1 && age > 900) {
            this.step = 2;
            (this.getData('xs') as number[]).forEach((x) => {
              g.lavaColumn(x);
            });
          }
          if (age > 1800) this.next(t);
          break;
        }
        case 'summon': {
          b.setVelocityX(0);
          if (this.step === 0) {
            this.step = 1;
            summonPair(g, 'lavaboss', BOSS_SUMMONS.lavaboss[0], GROUND_Y - 40);
          }
          if (age > 900) this.next(t);
          break;
        }
      }
    } else {
      switch (this.state) {
        case 'dash': {
          if (this.step === 0) {
            this.step = 1;
            this.dir = this.x > W / 2 ? -1 : 1;
            this.setFlipX(this.dir < 0);
            b.setVelocityX(0);
          }
          if (age < 550) {
            this.x += Math.sin(age / 20) * 1.5;
            break;
          }
          b.setVelocityX(this.dir * 720 * ms);
          if ((this.dir < 0 && this.x < 110) || (this.dir > 0 && this.x > W - 110) || age > 2500) {
            b.setVelocityX(0);
            this.next(t);
          }
          break;
        }
        case 'shoot': {
          b.setVelocityX(0);
          const shots = this.rage ? 4 : 3;
          if (age > 300 + this.step * (380 / ms) && this.step < shots) {
            this.step++;
            const ang = Phaser.Math.Angle.Between(this.x, this.y - 20, p.x, p.y);
            g.enemyShot(
              'bullet',
              this.x + toward * 40,
              this.y - 20,
              Math.cos(ang) * 420 * ms,
              Math.sin(ang) * 420 * ms,
              false,
            );
          }
          if (age > 300 + shots * (380 / ms) + 400) this.next(t);
          break;
        }
        case 'cannon': {
          b.setVelocityX(0);
          if (this.step === 0) {
            this.step = 1;
            const n = this.rage ? 6 : 4;
            const xs: number[] = [p.x];
            for (let i = 1; i < n; i++) xs.push(60 + Math.random() * (W - 120));
            xs.forEach((x, i) => {
              g.groundWarning(x, 900 + i * 150);
              g.time.delayedCall(250 + i * 150, () =>
                g.enemyShot('cannonball', x, -20, 0, 380, true, 1),
              );
            });
          }
          if (age > 1800) this.next(t);
          break;
        }
        case 'summon': {
          b.setVelocityX(0);
          if (this.step === 0) {
            this.step = 1;
            summonPair(g, 'queen', BOSS_SUMMONS.queen[0], GROUND_Y - 50);
          }
          if (age > 900) this.next(t);
          break;
        }
        case 'jump': {
          const onGround = b.blocked.down || b.touching.down;
          if (this.step === 0 && onGround) {
            this.step = 1;
            b.setVelocity((p.x - this.x) * 0.9, -760);
          } else if (this.step === 1 && age > 300 && onGround) {
            b.setVelocityX(0);
            g.cameras.main.shake(200, 0.006);
            this.next(t);
          }
          if (age > 3000) this.next(t);
          break;
        }
      }
    }
    this.x = Phaser.Math.Clamp(this.x, T, W - T);
  }

  /**
   * The Baboon King fights on the ground like the Evil Pirate Queen. His moves are in
   * `BOSS_QUEUES.baboon`.
   */
  private updateBaboon(t: number, age: number, toward: number, ms: number) {
    const g = this.game2;
    const p = g.player;
    const b = this.body as Phaser.Physics.Arcade.Body;
    this.setFlipX(toward < 0);
    switch (this.state) {
      case 'intro':
        b.setVelocityX(0);
        if (age > 1600) this.next(t);
        break;
      case 'toss': {
        // Rocks are lobbed like the Lava Monster's fireballs. Blue resists them (flagged elemental).
        b.setVelocityX(0);
        const shots = this.rage ? 5 : 3;
        if (age > this.step * (TOSS_GAP_MS / ms) && this.step < shots) {
          this.step++;
          const dx = p.x - this.x;
          const flight = Math.max(0.7, Math.abs(dx) / 420);
          g.enemyShot(
            'rock',
            this.x,
            this.y - 50,
            dx / flight + (Math.random() - 0.5) * 120,
            -750 * flight,
            true,
            1,
            true,
          );
        }
        if (age > shots * (TOSS_GAP_MS / ms) + TOSS_END_MS) this.next(t);
        break;
      }
      case 'bark':
        b.setVelocityX(0);
        if (age < BARK_WARN_MS) this.setTint(Math.floor(t / 80) % 2 ? 0xffffff : 0xffc0c0);
        else if (this.step === 0) {
          this.step = 1;
          this.clearTint();
          // Pushes the hero away from him, toward the wall, for the length of the bark.
          g.bossWind(toward, BARK_WIND_MS);
          g.barkRings(this.x, this.y - 30);
          g.sfxBark();
          g.barkPush('start');
        } else if (this.step === 1 && age > BARK_WARN_MS + BARK_WIND_MS) {
          this.step = 2;
          g.barkPush('end');
        }
        if (age > BARK_END_MS) this.next(t);
        break;
      case 'chimps':
      case 'fairies':
        b.setVelocityX(0);
        if (this.step === 0) {
          this.step = 1;
          baboonSummon(g, this.state);
        }
        if (age > 900) this.next(t);
        break;
      case 'pound': {
        const onGround = b.blocked.down || b.touching.down;
        if (this.step === 0 && onGround) {
          this.step = 1;
          b.setVelocity((p.x - this.x) * 0.9, -POUND_LEAP_LIFT);
        } else if (this.step === 1 && age > 300 && onGround) {
          this.step = 2;
          this.poundLandedAt = t;
          b.setVelocityX(0);
          g.cameras.main.shake(200, 0.006);
          // Two dust shockwaves run along the floor, one each way, until the walls.
          for (const dir of [-1, 1])
            g.enemyShot(
              'quake',
              this.x + dir * 40,
              GROUND_Y - QUAKE_HALF_HEIGHT - 2,
              dir * QUAKE_SPEED * ms,
              0,
              false,
            ).setFlipX(dir < 0);
        }
        if (
          (this.step === 2 && t - this.poundLandedAt > POUND_REST_MS) ||
          poundTimedOut(this.moveSteps)
        ) {
          b.setVelocityX(0);
          this.next(t);
        }
        break;
      }
      case 'drum':
        b.setVelocityX(0);
        if (this.step === 0) {
          this.step = 1;
          g.cameras.main.shake(DRUM_SLAP_MS, 0.004);
          g.leafShower();
          const n = this.rage ? 5 : 3;
          const xs: number[] = [p.x];
          for (let i = 1; i < n; i++) xs.push(60 + Math.random() * (W - 120));
          xs.forEach((x, i) => {
            const warnMs = DRUM_WARN_MS + i * DRUM_WARN_STEP_MS;
            g.groundWarning(x, warnMs);
            g.time.delayedCall(
              warnMs - DRUM_FALL_LEAD_MS,
              () =>
                this.active &&
                this.hp > 0 &&
                g.enemyShot('branchfall', x, DRUM_DROP_Y, 0, DRUM_FALL_SPEED, true, 1, true),
            );
          });
        }
        if (age > DRUM_END_MS) this.next(t);
        break;
    }
    this.x = Phaser.Math.Clamp(this.x, T, W - T);
  }

  /** Logs the end of a run: where he stopped, why, and whether the hero was against that wall. */
  private endRun(reason: RunEndReason) {
    log.info('boss', 'nutcracker run end', {
      endX: Math.round(this.x),
      reason,
      pinned: barkAgainstWall(this.game2.player.x, this.dir, W),
    });
  }

  /**
   * The Gingerbread Nutcracker fights on the ground like the Evil Pirate Queen. His moves are in
   * `BOSS_QUEUES.nutcracker`. The run and the hop end on physics steps (`moveSteps`).
   */
  private updateNutcracker(t: number, age: number, ms: number) {
    const g = this.game2;
    const p = g.player;
    const b = this.body as Phaser.Physics.Arcade.Body;
    switch (this.state) {
      case 'intro':
        b.setVelocityX(0);
        if (age > 1600) this.next(t);
        break;
      case 'run':
        this.updateRun(t, age, ms);
        break;
      case 'crack': {
        b.setVelocityX(0);
        const shots = crackCount(this.rage);
        const gap = CRACK_GAP_MS / ms;
        if (this.step < shots && age > this.step * gap) {
          this.step++;
          this.clackAt = t;
          const dx = p.x - this.x;
          const flight = Math.max(0.7, Math.abs(dx) / 420);
          // Walnut shells are lobbed like the Lava Monster's fireballs and flagged elemental, so
          // blue resists them.
          g.enemyShot(
            'walnut',
            this.x,
            this.y - 50,
            dx / flight + (Math.random() - 0.5) * 120,
            -750 * flight,
            true,
            1,
            true,
          );
        }
        if (age > (shots - 1) * gap + CRACK_END_MS) this.next(t);
        break;
      }
      case 'minis':
      case 'elves':
        b.setVelocityX(0);
        if (this.step === 0) {
          this.step = 1;
          nutcrackerSummon(g, this.state);
        }
        if (age > 900) this.next(t);
        break;
      case 'hop': {
        const onGround = b.blocked.down || b.touching.down;
        if (this.step === 0 && onGround) {
          this.step = 1;
          this.stepsAtPhase = this.moveSteps;
          b.setVelocity((p.x - this.x) * 0.9, -HOP_LIFT);
        } else if (
          this.step === 1 &&
          stepsTimedOut(this.moveSteps - this.stepsAtPhase, HOP_MIN_AIR_MS) &&
          onGround
        ) {
          b.setVelocityX(0);
          g.cameras.main.shake(200, 0.006);
          this.next(t);
        } else if (stepsTimedOut(this.moveSteps, HOP_END_MS)) {
          b.setVelocityX(0);
          this.next(t);
        }
        break;
      }
      case 'rain':
        b.setVelocityX(0);
        if (this.step === 0) {
          this.step = 1;
          this.startRain();
        }
        if (age > RAIN_END_MS) this.next(t);
        break;
    }
    this.x = Phaser.Math.Clamp(this.x, T, W - T);
  }

  /**
   * One run: the shout, a crouch facing the far wall, then a sprint to it. Step 0 starts the
   * shout, step 1 waits it out and step 2 is the sprint, the only part that logs an end.
   */
  private updateRun(t: number, age: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    if (this.step === 0) {
      this.step = 1;
      this.dir = this.x > W / 2 ? -1 : 1;
      b.setVelocityX(0);
      this.game2.bossSay(this, SHOUT, RUN_SHOUT_MS);
    }
    if (this.step === 1) {
      // The crouch is a shudder, as the Evil Pirate Queen's dash warning is.
      if (age > RUN_SHOUT_MS) this.x += Math.sin(age / 20) * 1.5;
      if (age <= RUN_SHOUT_MS + RUN_CROUCH_MS) return;
      this.step = 2;
      this.stepsAtPhase = this.moveSteps;
    }
    b.setVelocityX(this.dir * RUN_SPEED * ms);
    const reachedWall = runReachedWall(this.x, this.dir);
    if (!reachedWall && !runTimedOut(this.moveSteps - this.stepsAtPhase)) return;
    b.setVelocityX(0);
    this.endRun(reachedWall ? 'wall' : 'time');
    this.next(t);
  }

  /** Gumballs fall at the hero's x and on other spots, each landing as its ground warning ends. */
  private startRain() {
    const g = this.game2;
    const xs: number[] = [g.player.x];
    for (let i = 1; i < rainCount(this.rage); i++) xs.push(60 + Math.random() * (W - 120));
    xs.forEach((spawnX, i) => {
      const x = gumballLandingX(spawnX);
      const { warnMs, releaseMs } = rainTiming(i);
      g.gumballWarning(x, warnMs);
      g.time.delayedCall(
        releaseMs,
        () =>
          this.active &&
          this.hp > 0 &&
          g.enemyShot('gumball_0', x, RAIN_DROP_Y, 0, RAIN_FALL_SPEED, true, 1, true),
      );
    });
  }

  /** The Storm King floats above the arena and only comes down to swoop. */
  private updateKing(t: number, age: number, toward: number, ms: number) {
    const g = this.game2;
    const p = g.player;
    const b = this.body as Phaser.Physics.Arcade.Body;
    const hoverY = GROUND_Y - 190;
    b.setVelocity(0, 0);
    if (this.state !== 'swoop')
      this.y = Phaser.Math.Linear(this.y, hoverY + Math.sin(t / 500) * 10, 0.08);
    this.setFlipX(toward < 0);
    switch (this.state) {
      case 'intro':
        if (age > 1600) this.next(t);
        break;
      case 'drift': {
        const tx = Phaser.Math.Clamp(p.x, 140, W - 140);
        b.setVelocityX(Phaser.Math.Clamp((tx - this.x) * 2, -150 * ms, 150 * ms));
        if (age > 1500) this.next(t);
        break;
      }
      case 'bolts': {
        if (this.step === 0) {
          this.step = 1;
          const n = this.rage ? 5 : 3;
          const xs: number[] = [p.x];
          for (let i = 1; i < n; i++) xs.push(60 + Math.random() * (W - 120));
          xs.forEach((x, i) => {
            g.groundWarning(x, 800 + i * 160);
            g.time.delayedCall(
              800 + i * 160,
              () =>
                this.active &&
                g.enemyShot('bolt', x, -10, 0, 1100 * ms, false, 1, true).setScale(1.6),
            );
          });
        }
        if (age > 1900) this.next(t);
        break;
      }
      case 'swoop': {
        // Dives down to the ground (this is the chance for close-range heroes), then rises again
        const low = GROUND_Y - 80;
        if (age < 450) this.y = Phaser.Math.Linear(hoverY, low, age / 450);
        else if (age < 2300) {
          this.y = low;
          b.setVelocityX(toward * 70 * ms);
        } else this.y = Phaser.Math.Linear(low, hoverY, Math.min(1, (age - 2300) / 450));
        if (age > 2800) this.next(t);
        break;
      }
      case 'wind': {
        if (this.step === 0) {
          this.step = 1;
          g.bossWind(Math.sign(p.x - this.x) || 1, 1800);
        }
        if (age > 2000) this.next(t);
        break;
      }
      case 'hail': {
        const every = this.rage ? 110 : 160;
        if (age < 1700 && age > this.step * every) {
          this.step++;
          g.enemyShot('hail', 30 + Math.random() * (W - 60), -10, 0, 260 * ms, true, 1);
        }
        if (age > 2100) this.next(t);
        break;
      }
      case 'summon':
        if (this.step === 0) {
          this.step = 1;
          summonPair(g, 'stormking', BOSS_SUMMONS.stormking[0], GROUND_Y - 40);
        }
        if (age > 900) this.next(t);
        break;
    }
    this.x = Phaser.Math.Clamp(this.x, 100, W - 100);
  }

  /**
   * The Driftlight Empress floats like the Storm King. Every hero can swim up to her, so no move
   * depends on a swoop to be reachable.
   */
  private updateEmpress(t: number, age: number, toward: number, ms: number) {
    const g = this.game2;
    const p = g.player;
    const b = this.body as Phaser.Physics.Arcade.Body;
    const hoverY = GROUND_Y - 190;
    b.setVelocity(0, 0);
    if (this.state !== 'sting')
      this.y = Phaser.Math.Linear(this.y, hoverY + Math.sin(t / 500) * 10, 0.08);
    this.setFlipX(toward < 0);
    // The warning glow is only a tint, so it is cleared whenever she isn't warning.
    if (this.state !== 'pulse' || age >= PULSE_WARN_MS) this.clearTint();
    switch (this.state) {
      case 'intro':
        if (age > 1600) this.next(t);
        break;
      case 'drift': {
        const tx = Phaser.Math.Clamp(p.x, 140, W - 140);
        b.setVelocityX(Phaser.Math.Clamp((tx - this.x) * 2, -140 * ms, 140 * ms));
        if (age > 1500) this.next(t);
        break;
      }
      case 'pulse': {
        if (age < PULSE_WARN_MS) this.setTint(Math.floor(t / 80) % 2 ? 0xffffff : 0x9ff6ff);
        else if (this.step === 0) {
          this.step = 1;
          g.sfxZap();
          const n = pulseOrbCount(this.rage);
          for (let i = 0; i < n; i++) {
            const ang = (i / n) * Math.PI * 2;
            // Shock orbs are flagged elemental so blue resists them, as it does Cloud Palace bolts.
            g.enemyShot(
              'shock',
              this.x,
              this.y,
              Math.cos(ang) * ORB_SPEED * ms,
              Math.sin(ang) * ORB_SPEED * ms,
              false,
              1,
              true,
            );
          }
          if (log.on('debug')) log.debug('boss', 'pulse', { orbs: n });
        }
        if (age > PULSE_END_MS) this.next(t);
        break;
      }
      case 'sting': {
        // Sinks to the hero's level, drifts toward them with her tentacles trailing, then rises.
        const low = GROUND_Y - 80;
        if (age < 450) this.y = Phaser.Math.Linear(hoverY, low, age / 450);
        else if (age < 2300) {
          this.y = low;
          b.setVelocityX(toward * 80 * ms);
        } else this.y = Phaser.Math.Linear(low, hoverY, Math.min(1, (age - 2300) / 450));
        if (age > STING_END_MS) this.next(t);
        break;
      }
      case 'pull': {
        if (this.step === 0) {
          this.step = 1;
          // The current points at her and is worked out every frame, so a hero who passes under
          // her is drawn back.
          g.bossPull(this, PULL_MS, BOSS_PULL_PUSH);
        }
        if (age > 2000) this.next(t);
        break;
      }
      case 'summon': {
        if (this.step === 0) {
          this.step = 1;
          const eels = summonPair(g, 'empress', BOSS_SUMMONS.empress[0], swimLaneY(p.y));
          // The eels swim in from the walls, so each faces the hero's side.
          eels.forEach((eel, i) => {
            eel.dir = i === 0 ? 1 : -1;
          });
        }
        if (age > 900) this.next(t);
        break;
      }
    }
    this.x = Phaser.Math.Clamp(this.x, 100, W - 100);
  }
}
