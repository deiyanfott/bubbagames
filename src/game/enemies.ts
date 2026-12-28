// Enemy behaviours for every map.
import Phaser from 'phaser';
import { GROUND_Y, H, JELLY_BEAT_MS, JELLY_DRIFT_SPEED, JELLY_PULSE_MS } from '../constants';
import { jellyPulsesAtBeat, jellyVelocityY } from './swim';
import type { EnemyKind } from './level';
import { ENEMY_TEX, PIT_SURFACE, isWind, solidAt } from './level';
import { URCHIN_IN_MS, URCHIN_OUT_MS, crabHeading, urchinCycle } from './reef';
import {
  BRANCH_SHAKE_MS,
  CHIMP_CROUCH_MS,
  CHIMP_LEAP_RANGE_PX,
  FAIRY_FLASH_MS,
  FLYTRAP_REACH_PX,
  antHeading,
  branchLanded,
  chimpNextCrouchAt,
  fairyNextFlashAt,
  flytrapNext,
  flytrapSees,
  mosquitoPhase,
} from './forest';
import {
  CREAM_BLOB_GAP_MS,
  CREAM_GAP_MS,
  CREAM_RANGE_PX,
  CREAM_SQUEEZE_MS,
  ELF_GAP_MS,
  ELF_RANGE_PX,
  ELF_SPEED,
  ELF_THROW_MS,
  GUMBALL_ALIVE_WARN_MS,
  GUMBALL_BOUNCE_KEEP,
  GUMBALL_WARN_MS,
  HOP_MIN_STEPS,
  MARSHMALLOW_GAP_MS,
  MARSHMALLOW_HOP_LIFT,
  MARSHMALLOW_HOP_SPEED,
  MARSHMALLOW_RANGE_PX,
  MARSHMALLOW_SQUASH_MS,
  MARSHMALLOW_SQUAT_MS,
  MARSHMALLOW_WALK_SPEED,
  MINI_HOP_GAP_MS,
  MINI_HOP_LIFT,
  MINI_HOP_SPEED,
  REINDEER_CHARGE_MS,
  REINDEER_CHARGE_SPEED,
  REINDEER_GAP_MS,
  REINDEER_LEVEL_PX,
  REINDEER_PAW_MS,
  REINDEER_RANGE_PX,
  REINDEER_REST_MS,
  REINDEER_WALK_SPEED,
  creamLob,
  gumballBounced,
  gumballLandingX,
  gumballVelocityX,
  gumballRemoval,
  peppermintLob,
  reindeerFloorAhead,
  reindeerHeading,
} from './candy';
import { stepLeavesFloor, turnsAtEdge } from './step-guard';
import { StepMeter, closeOpenMove, stepsTimedOut } from './steps';
import { log } from '../log';
import type { GameScene } from '../scenes/GameScene';

interface KindDef {
  hp: number;
  gravity: boolean;
  invulnerable?: boolean;
  /** Collides with the ground and platforms. */
  solid?: boolean;
  body: [number, number, number, number]; // w, h, offX, offY in screen px
  score: number;
  /** Damage dealt on contact, in hits. 0 = harmless on contact. */
  contact: number;
  /** Enemy belongs to the desert/heat side (for ant/penguin resistances). */
}

/**
 * Both texture keys of every kind, built once so the per-frame animation allocates no strings.
 * The cast is safe because the entries come from every key of `ENEMY_TEX`, a record over all kinds.
 */
const ENEMY_FRAME_KEYS = Object.fromEntries(
  Object.entries(ENEMY_TEX).map(([kind, tex]) => [kind, [`${tex}_0`, `${tex}_1`]]),
) as unknown as Record<EnemyKind, readonly [string, string]>;

/** Urchin hitbox with spikes in, then out (1.5 times wider and taller, same bottom edge). */
const URCHIN_BODY_IN: [number, number, number, number] = [30, 30, 6, 12];
const URCHIN_BODY_OUT: [number, number, number, number] = [45, 45, -2, -3];

/** Flytrap hitbox at rest: w, h, offX, offY. The snap widens it toward the hero. */
const FLYTRAP_BODY: [number, number, number, number] = [30, 36, 6, 6];

const KINDS: Record<EnemyKind, KindDef> = {
  scorpion: {
    hp: 3,
    gravity: true,
    solid: true,
    body: [42, 27, 3, 12],
    score: 100,
    contact: 1,
  },
  cactus: {
    hp: 1,
    gravity: true,
    solid: true,
    invulnerable: true,
    body: [36, 36, 6, 6],
    score: 0,
    contact: 1,
  },
  sandworm: {
    hp: 4,
    gravity: false,
    body: [24, 44, 9, 0],
    score: 150,
    contact: 1,
  },
  vulture: { hp: 2, gravity: false, body: [36, 27, 3, 6], score: 120, contact: 1 },
  whirlwind: {
    hp: 1,
    gravity: false,
    invulnerable: true,
    body: [36, 60, 6, 0],
    score: 0,
    contact: 0,
  },
  imp: {
    hp: 2,
    gravity: true,
    solid: true,
    body: [30, 27, 9, 6],
    score: 80,
    contact: 1,
  },
  yeti: {
    hp: 9,
    gravity: true,
    solid: true,
    body: [48, 66, 12, 3],
    score: 300,
    contact: 1,
  },
  bear: {
    hp: 5,
    gravity: true,
    solid: true,
    body: [60, 30, 3, 12],
    score: 200,
    contact: 1,
  },
  snowman: {
    hp: 3,
    gravity: true,
    solid: true,
    body: [36, 42, 3, 3],
    score: 120,
    contact: 1,
  },
  icicle: {
    hp: 1,
    gravity: false,
    invulnerable: true,
    body: [12, 42, 3, 3],
    score: 0,
    contact: 1,
  },
  seal: {
    hp: 1,
    gravity: true,
    solid: true,
    invulnerable: true,
    body: [42, 18, 3, 9],
    score: 0,
    contact: 1,
  },
  deckhand: {
    hp: 3,
    gravity: true,
    solid: true,
    body: [24, 39, 12, 6],
    score: 100,
    contact: 1,
  },
  thundercloud: {
    hp: 3,
    gravity: false,
    body: [54, 27, 3, 3],
    score: 150,
    contact: 1,
  },
  harpy: { hp: 2, gravity: false, body: [36, 30, 6, 6], score: 120, contact: 1 },
  windsprite: {
    hp: 1,
    gravity: false,
    invulnerable: true,
    body: [36, 60, 6, 0],
    score: 0,
    contact: 0,
  },
  gargoyle: {
    hp: 4,
    gravity: true,
    solid: true,
    body: [36, 36, 6, 6],
    score: 180,
    contact: 1,
  },
  statue: {
    hp: 1,
    gravity: true,
    solid: true,
    invulnerable: true,
    body: [36, 48, 6, 3],
    score: 0,
    contact: 1,
  },
  stormimp: {
    hp: 2,
    gravity: true,
    solid: true,
    body: [24, 24, 6, 6],
    score: 80,
    contact: 1,
  },
  crab: {
    hp: 3,
    gravity: true,
    solid: true,
    body: [36, 24, 3, 3],
    score: 100,
    contact: 1,
  },
  shark: { hp: 5, gravity: false, body: [60, 27, 3, 3], score: 200, contact: 1 },
  boxjelly: {
    hp: 2,
    gravity: false,
    body: [30, 33, 3, 3],
    score: 150,
    contact: 1,
  },
  eel: { hp: 2, gravity: false, body: [54, 15, 3, 3], score: 150, contact: 1 },
  urchin: {
    hp: 1,
    gravity: true,
    solid: true,
    invulnerable: true,
    body: URCHIN_BODY_IN,
    score: 0,
    contact: 1,
  },
  seaweed: {
    hp: 1,
    gravity: true,
    solid: true,
    invulnerable: true,
    body: [30, 189, 3, 0],
    score: 0,
    contact: 0,
  },
  // Rooted: no gravity and never solid, so the hero walks past it. Pinned to the floor like a seal.
  flytrap: { hp: 4, gravity: false, body: FLYTRAP_BODY, score: 150, contact: 1 },
  // Wide and flat (spec), so the hero dodges sideways. It is not solid: it breaks on the floor.
  branch: {
    hp: 1,
    gravity: false,
    invulnerable: true,
    body: [72, 18, 0, 0],
    score: 0,
    contact: 1,
  },
  // At least 27 px tall (the scorpion's height) so every attack that hits a scorpion hits an ant.
  fireant: { hp: 1, gravity: true, solid: true, body: [36, 27, 3, 3], score: 40, contact: 1 },
  mosquito: { hp: 1, gravity: false, body: [30, 21, 3, 3], score: 80, contact: 1 },
  // A blocker built like the statue, about 60 by 60 px (spec), lower than any hero's jump.
  boulder: {
    hp: 1,
    gravity: true,
    solid: true,
    invulnerable: true,
    body: [60, 60, 0, 0],
    score: 0,
    contact: 1,
  },
  chimp: { hp: 4, gravity: true, solid: true, body: [36, 45, 6, 3], score: 150, contact: 1 },
  evilfairy: { hp: 2, gravity: false, body: [24, 36, 6, 3], score: 150, contact: 1 },
  // Sugarplum Peaks sizes and scores from the spec.
  creamshooter: { hp: 3, gravity: true, solid: true, body: [36, 42, 6, 6], score: 120, contact: 1 },
  // No gravity until its ground warning ends. Solid, so it bounces on the floor and wafers.
  gumball: {
    hp: 1,
    gravity: false,
    solid: true,
    invulnerable: true,
    body: [24, 24, 0, 0],
    score: 0,
    contact: 1,
  },
  reindeer: { hp: 5, gravity: true, solid: true, body: [48, 42, 6, 6], score: 200, contact: 1 },
  marshmallow: { hp: 9, gravity: true, solid: true, body: [54, 63, 3, 3], score: 300, contact: 1 },
  // A blocker built like the statue, about 36 by 66 px (spec), lower than any hero's jump.
  candycane: {
    hp: 1,
    gravity: true,
    solid: true,
    invulnerable: true,
    body: [36, 66, 0, 0],
    score: 0,
    contact: 1,
  },
  evilelf: { hp: 2, gravity: true, solid: true, body: [30, 42, 3, 3], score: 100, contact: 1 },
  // At least 27 px tall, like the fire ant, so every attack that hits a scorpion hits a mini.
  gingermini: { hp: 1, gravity: true, solid: true, body: [30, 30, 3, 3], score: 60, contact: 1 },
};

/** The hitbox of a kind, as [w, h, offX, offY] in screen px. */
export const enemyBody = (kind: EnemyKind): readonly [number, number, number, number] =>
  KINDS[kind].body;

/** Obstacles that block the way and can only be passed with the pink power-up. */
export const isBlocker = (k: string) =>
  k === 'seal' || k === 'statue' || k === 'seaweed' || k === 'boulder' || k === 'candycane';
/** Blockers that can't hurt: seaweed only stops the hero. */
export const isHarmlessBlocker = (k: string) => k === 'seaweed';
/** Reef enemies that swim with no gravity and are removed when far from the camera. */
export const isSwimmer = (k: string) => k === 'shark' || k === 'boxjelly' || k === 'eel';
/**
 * Enemies removed when far from the camera: swimmers and the forest's mosquito and evil fairy
 * (spec, Enemies).
 */
const isFarRemoved = (k: string) => isSwimmer(k) || k === 'mosquito' || k === 'evilfairy';

export class Enemy extends Phaser.Physics.Arcade.Sprite {
  kind: EnemyKind;
  hp: number;
  maxHp: number;
  def: KindDef;
  game2: GameScene;
  state = 'idle';
  stateAt = 0;
  /**
   * Physics steps since the state began, from the scene's `worldstep` count. It is not an update
   * count, because a 120 Hz screen runs fewer steps than updates (steps.ts).
   */
  steps = 0;
  /** Every physics step since the enemy spawned. `steps` is cleared by state changes, this isn't. */
  private totalSteps = 0;
  private readonly stepMeter: StepMeter;
  nextAction = 0;
  stunnedUntil = 0;
  dir = -1;
  isBoss = false;
  lastContactHit = 0;
  data2: Record<string, number> = {};

  constructor(scene: GameScene, kind: EnemyKind, x: number, y: number) {
    const d = KINDS[kind];
    super(scene, x, y, isWind(kind) ? 'poof' : `${ENEMY_TEX[kind]}_0`);
    this.kind = kind;
    this.def = d;
    this.game2 = scene;
    this.stepMeter = new StepMeter(scene.physicsSteps);
    this.hp = d.hp;
    this.maxHp = d.hp;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const b = this.body as Phaser.Physics.Arcade.Body;
    b.setAllowGravity(d.gravity);
    b.setSize(d.body[0], d.body[1]);
    b.setOffset(d.body[2], d.body[3]);
    // Seals, statues and boulders are walls: the player can't shove them along. A flytrap is
    // rooted the same way but doesn't block.
    if (isBlocker(kind) || kind === 'flytrap') {
      b.setImmovable(true);
      b.pushable = false;
      b.setAllowGravity(false);
      // stand exactly on the ground (immovable bodies can't be pushed up out of it by gravity)
      this.y = GROUND_Y - (d.body[3] + d.body[1]) + this.height / 2;
    }
    if (kind === 'gumball') b.setBounce(0, GUMBALL_BOUNCE_KEEP);
    this.setDepth(4);
    this.stateAt = scene.time.now;
    this.nextAction = scene.time.now + 800 + Math.random() * 1200;
    if (isWind(kind)) this.setVisible(false);
    // It walks from the start, and its pit-edge log entry names the state.
    if (kind === 'reindeer') this.state = 'walk';
    // Each urchin starts at a random point in its spike cycle (spec, Obstacles).
    if (kind === 'urchin') this.data2.phase = Math.random() * (URCHIN_IN_MS + URCHIN_OUT_MS);
  }

  get solid() {
    return !!this.def.solid;
  }

  get invulnerable() {
    return !!this.def.invulnerable || (this.kind === 'gargoyle' && this.state === 'stone');
  }

  /** Harmful when touched right now? */
  get harmful() {
    if (this.kind === 'cactus') return this.state === 'spiky';
    if (this.kind === 'sandworm') return this.state === 'up';
    if (this.kind === 'urchin') return this.state === 'spiky';
    if (this.kind === 'flytrap') return this.state === 'snap';
    if (isWind(this.kind)) return false;
    if (this.kind === 'gargoyle') return this.state !== 'stone';
    // A gumball is only a hazard once it has dropped, not while its warning shows.
    if (this.kind === 'gumball') return this.state === 'drop';
    return this.def.contact > 0;
  }

  /**
   * Stops an enemy that turns back at pits when its next physics step would take it over one. It
   * turns round once its update sees the new place, at most one update later. The scene calls this
   * after every step, because a slow frame runs several between two updates. It also calls it after
   * every update, because an update judges from the place before the frame's steps and can send the
   * enemy at the pit again (ADR 0018). On a fast frame the enemy has turned long before, so this
   * does nothing.
   */
  stopAtEdge() {
    if (!this.active || !turnsAtEdge(this.kind)) return;
    const b = this.body as Phaser.Physics.Arcade.Body;
    // The body's own place, because the sprite only follows it at the end of the frame.
    if (stepLeavesFloor(this.game2.def, b.position.x + b.halfWidth, b.velocity.x))
      b.setVelocityX(0);
  }

  takeDamage(amount: number) {
    if (this.invulnerable || !this.active) return false;
    if (this.kind === 'sandworm' && this.state !== 'up') return false;
    this.hp -= amount;
    if (this.kind === 'marshmallow')
      this.data2.squashUntil = this.scene.time.now + MARSHMALLOW_SQUASH_MS;
    this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(
      70,
      () => this.active && this.clearTint().setTintMode(Phaser.TintModes.MULTIPLY),
    );
    if (this.hp <= 0) {
      // A snap cut short by the kill still logs its end.
      closeOpenMove(this.kind === 'flytrap' && this.state === 'snap', () => {
        this.game2.flytrapSnapEnd(this);
      });
      this.game2.onEnemyKilled(this);
      return true;
    }
    return false;
  }

  anim2(t: number, speed = 180) {
    if (isWind(this.kind)) return;
    this.setFrame2(ENEMY_FRAME_KEYS[this.kind], Math.floor(t / speed) % 2);
  }

  update(t: number, _dtMs: number) {
    const g = this.game2;
    const p = g.player;
    const ms = g.diff.enemySpeed;
    const b = this.body as Phaser.Physics.Arcade.Body;
    const fresh = this.stepMeter.take(g.physicsSteps);
    this.steps += fresh;
    this.totalSteps += fresh;
    // A gumball can't be hurt, so a stun would only freeze it in the air.
    const stunned = t < this.stunnedUntil && this.kind !== 'gumball';
    if (stunned) {
      if (this.kind !== 'sandworm') b.setVelocityX(0);
      this.angle = Math.sin(t / 40) * 8;
      return;
    }
    this.angle = 0;
    const dx = p.x - this.x;
    const toward = Math.sign(dx) || 1;
    const onGround = b.blocked.down || b.touching.down;

    switch (this.kind) {
      case 'scorpion': {
        if (this.state === 'spit') {
          b.setVelocityX(0);
          if (t - this.stateAt > 450) this.setState2('walk', t);
        } else {
          this.dir = toward;
          b.setVelocityX(this.dir * 75 * ms);
          this.anim2(t);
          if (t > this.nextAction && Math.abs(dx) < 450) {
            this.setState2('spit', t);
            this.nextAction = t + 2400 / ms;
            g.enemyShot(
              'poison',
              this.x + this.dir * 10,
              this.y - 20,
              this.dir * 230 * ms,
              -380,
              true,
            );
          }
        }
        this.setFlipX(this.dir > 0 ? false : true);
        break;
      }
      case 'cactus': {
        if (t > this.nextAction) {
          if (this.state === 'spiky') {
            this.setState2('idle', t);
            this.nextAction = t + 2500 + Math.random() * 3500;
          } else {
            this.setState2('spiky', t);
            this.nextAction = t + 1500;
          }
        }
        // short warning wobble before spikes grow
        const warn = this.state !== 'spiky' && this.nextAction - t < 400;
        this.angle = warn ? Math.sin(t / 30) * 6 : 0;
        this.setTexture(this.state === 'spiky' ? 'cactus_1' : 'cactus_0');
        b.setVelocityX(0);
        break;
      }
      case 'sandworm': {
        const age = t - this.stateAt;
        const restY = GROUND_Y + 60;
        const upY = GROUND_Y - 20;
        if (this.state === 'idle') {
          this.y = restY;
          if (!this.data2.marker) {
            this.data2.marker = 1;
            g.groundWarning(this.x, 650);
          }
          if (age > 650) this.setState2('rise', t);
        } else if (this.state === 'rise') {
          this.y = Phaser.Math.Linear(restY, upY, Math.min(1, age / 220));
          if (age > 220) {
            this.setState2('up', t);
            g.sfxBite();
          }
        } else if (this.state === 'up') {
          this.y = upY + Math.sin(age / 60) * 3;
          this.setFlipX(dx > 0);
          if (age > 1100 / ms) this.setState2('sink', t);
        } else if (this.state === 'sink') {
          this.y = Phaser.Math.Linear(upY, restY + 20, Math.min(1, age / 300));
          if (age > 300) this.destroy();
        }
        break;
      }
      case 'vulture':
      case 'harpy': {
        this.anim2(t, 120);
        if (this.state === 'idle') {
          this.data2.tx = p.x;
          this.data2.ty = Math.min(p.y, GROUND_Y - 30);
          this.setState2('dive', t);
        }
        if (this.state === 'dive') {
          const v = new Phaser.Math.Vector2(this.data2.tx - this.x, this.data2.ty - this.y)
            .normalize()
            .scale(300 * ms);
          b.setVelocity(v.x, v.y);
          if (this.y >= this.data2.ty - 10 || t - this.stateAt > 2200) this.setState2('climb', t);
        } else if (this.state === 'climb') {
          b.setVelocity((this.x < this.data2.tx ? 1 : -1) * 200 * ms, -220 * ms);
          if (this.y < -60) this.destroy();
        }
        this.setFlipX((b.velocity.x || dx) < 0);
        break;
      }
      case 'whirlwind':
      case 'windsprite': {
        b.setVelocityX(this.dir * 150 * ms);
        g.drawWhirl(this, t);
        if (Math.abs(this.x - g.cameras.main.midPoint.x) > 900) this.destroy();
        break;
      }
      case 'imp':
      case 'stormimp': {
        this.anim2(t, 140);
        if (onGround) {
          b.setVelocityX(0);
          if (t > this.nextAction) {
            b.setVelocity(toward * 170 * ms, -430);
            this.nextAction = t + 900 / ms;
          }
        }
        this.setFlipX(toward < 0);
        break;
      }
      case 'bear': {
        if (this.state === 'charge') {
          b.setVelocityX(this.dir * 390 * ms);
          this.anim2(t, 80);
          if (t - this.stateAt > 1200) this.setState2('rest', t);
        } else if (this.state === 'rest') {
          b.setVelocityX(0);
          if (t - this.stateAt > 900 / ms) this.setState2('walk', t);
        } else {
          this.dir = toward;
          b.setVelocityX(this.dir * 70 * ms);
          this.anim2(t, 220);
          if (Math.abs(dx) < 340 && Math.abs(p.y - this.y) < 80 && t > this.nextAction) {
            this.setState2('charge', t);
            this.nextAction = t + 2500;
          }
        }
        this.setFlipX(this.dir < 0);
        break;
      }
      case 'snowman': {
        b.setVelocityX(0);
        this.setFlipX(dx < 0);
        if (t > this.nextAction && Math.abs(dx) < 520) {
          this.nextAction = t + 2200 / ms;
          const flight = Math.max(0.6, Math.abs(dx) / 360);
          g.enemyShot(
            'snowball',
            this.x,
            this.y - 20,
            (dx / flight) * 0.9,
            -GRAV_HALF * flight,
            true,
          );
        }
        break;
      }
      case 'yeti': {
        this.dir = toward;
        b.setVelocityX(onGround ? this.dir * 45 * ms : b.velocity.x);
        this.anim2(t, 260);
        this.setFlipX(this.dir < 0);
        if (t > this.nextAction && Math.abs(dx) < 560) {
          this.nextAction = t + 3300 / ms;
          const flight = Math.max(0.7, Math.abs(dx) / 330);
          g.enemyShot(
            'boulder',
            this.x,
            this.y - 40,
            (dx / flight) * 0.9,
            -GRAV_HALF * flight,
            true,
            1,
          );
        }
        break;
      }
      case 'icicle': {
        if (this.state === 'idle') {
          this.x += Math.sin(t / 25) * 0.8;
          b.setVelocity(0, 0);
          if (t - this.stateAt > 650) {
            this.setState2('fall', t);
            b.setAllowGravity(true);
          }
        } else if (b.blocked.down || b.touching.down || this.y > GROUND_Y - 10) {
          g.burst('poof', this.x, this.y + 10);
          this.destroy();
        }
        break;
      }
      case 'seal':
      case 'statue': {
        b.setVelocityX(0);
        this.anim2(t, 500);
        this.setFlipX(dx > 0);
        break;
      }
      case 'candycane':
      case 'boulder':
        b.setVelocityX(0);
        this.anim2(t, 500);
        break;
      case 'flytrap':
        this.updateFlytrap(t, dx, p.y - this.y, ms);
        break;
      case 'branch':
        this.updateBranch(t);
        break;
      case 'fireant':
        this.updateFireAnt(t, dx, ms);
        break;
      case 'mosquito':
        this.updateMosquito(t, ms);
        break;
      case 'chimp':
        this.updateChimp(t, dx, onGround, ms);
        break;
      case 'evilfairy':
        this.updateEvilFairy(t, ms);
        break;
      case 'creamshooter':
        this.updateCreamShooter(t, dx, ms);
        break;
      case 'gumball':
        this.updateGumball(t, dx, ms);
        break;
      case 'reindeer':
        this.updateReindeer(t, dx, p.y - this.y, onGround, ms);
        break;
      case 'marshmallow':
        this.updateMarshmallow(t, dx, onGround, ms);
        break;
      case 'evilelf':
        this.updateEvilElf(t, dx, ms);
        break;
      case 'gingermini':
        this.updateGingerMini(t, dx, onGround, ms);
        break;
      case 'thundercloud': {
        // Drifts above the player, flashes, then drops a lightning bolt
        if (!this.data2.off) this.data2.off = (Math.random() - 0.5) * 160 || 1;
        const tx = p.x + this.data2.off;
        b.setVelocity(Phaser.Math.Clamp((tx - this.x) * 1.2, -95 * ms, 95 * ms), 0);
        this.y = 105 + Math.sin(t / 420 + this.x) * 8;
        if (this.state === 'charge') {
          this.setTexture(Math.floor(t / 80) % 2 ? 'thundercloud_1' : 'thundercloud_0');
          if (t - this.stateAt > 600) {
            g.enemyShot('bolt', this.x, this.y + 30, 0, 720 * ms, false, 1, true);
            this.setState2('idle', t);
            this.nextAction = t + 2700 / ms;
          }
        } else {
          this.setTexture('thundercloud_0');
          if (t > this.nextAction && Math.abs(dx) < 260) this.setState2('charge', t);
        }
        if (Math.abs(this.x - g.cameras.main.midPoint.x) > 1100) this.destroy();
        break;
      }
      case 'gargoyle': {
        // Walks and swipes, then turns to stone (cannot be hurt) for a moment
        if (this.state === 'stone') {
          b.setVelocityX(0);
          this.setTexture('gargoyle_stone');
          if (t - this.stateAt > 1400) this.setState2('walk', t);
        } else {
          this.dir = toward;
          b.setVelocityX(this.dir * 85 * ms);
          this.anim2(t, 160);
          this.setFlipX(this.dir < 0);
          if (t - this.stateAt > 2600) this.setState2('stone', t);
        }
        break;
      }
      case 'crab':
        this.updateCrab(t, dx);
        break;
      case 'shark':
        this.updateShark(t, dx, p.y - this.y, ms);
        break;
      case 'boxjelly':
        this.updateJelly(t, dx, p.y, ms);
        break;
      case 'eel':
        this.updateEel(t, ms);
        break;
      case 'urchin':
        this.updateUrchin(t);
        break;
      case 'seaweed':
        b.setVelocityX(0);
        this.anim2(t, 500);
        break;
      case 'deckhand': {
        this.dir = toward;
        b.setVelocityX(this.dir * 110 * ms);
        this.anim2(t, 150);
        this.setFlipX(this.dir < 0);
        if (onGround && t > this.nextAction && Math.abs(dx) < 200 && Math.random() < 0.02) {
          b.setVelocityY(-420);
          this.nextAction = t + 1500;
        }
        break;
      }
    }
    if (this.active && this.y > H + 120) this.destroy();
    if (this.active && isFarRemoved(this.kind) && !this.near(g.cameras.main.midPoint.x))
      this.destroy();
  }

  /** Is this enemy within 1100 px of x? Flyers and swimmers beyond that are removed. */
  private near(x: number) {
    return Math.abs(this.x - x) <= FAR_REMOVE_PX;
  }

  /**
   * Scuttles sideways: 1200 ms toward the hero then 500 ms back, so it closes in slowly. It
   * turns back instead of walking into a trench.
   */
  private updateCrab(t: number, dx: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const ms = this.game2.diff.enemySpeed;
    const toward = Math.sign(dx) || 1;
    const heading = crabHeading(t, this.stateAt, toward, this.game2.def, this.x);
    b.setVelocityX(heading * CRAB_SPEED * ms);
    this.dir = toward;
    this.anim2(t, 200);
    this.setFlipX(toward < 0);
  }

  /** Cruises in its lane, flicks its tail as a warning, then charges straight along it. */
  private updateShark(t: number, dx: number, dy: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const age = t - this.stateAt;
    b.setVelocityY(0);
    switch (this.state) {
      case 'warn':
        b.setVelocityX(0);
        this.setTexture('shark_1');
        if (age > SHARK_WARN_MS) {
          this.setState2('charge', t);
          this.dir = Math.sign(dx) || 1;
          log.info('reef', 'shark charge', { level: this.game2.level });
        }
        break;
      case 'charge':
        b.setVelocityX(this.dir * SHARK_CHARGE_SPEED * ms);
        this.setTexture('shark_0');
        if (age > SHARK_CHARGE_MS) this.setState2('rest', t);
        break;
      case 'rest':
        b.setVelocityX(0);
        this.setTexture('shark_0');
        if (age > SHARK_REST_MS / ms) this.setState2('cruise', t);
        break;
      default:
        this.dir = Math.sign(dx) || 1;
        b.setVelocityX(this.dir * SHARK_CRUISE_SPEED * ms);
        this.setTexture('shark_0');
        if (t > this.nextAction && Math.abs(dy) < SHARK_LANE_PX && Math.abs(dx) < SHARK_RANGE_PX) {
          this.setState2('warn', t);
          this.nextAction = t + SHARK_GAP_MS / ms;
        }
    }
    this.setFlipX(this.dir < 0);
  }

  /** Drifts toward the hero, sinking to its height, then bobbing there with a pulse each beat. */
  private updateJelly(t: number, dx: number, heroY: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const beatMs = JELLY_BEAT_MS / ms;
    const beat = Math.floor((t - this.stateAt) / beatMs);
    // Decided once at the start of the beat and kept, so a pulse can't flicker off mid-way.
    if (beat !== this.data2.beat) {
      this.data2.beat = beat;
      this.data2.pulse = jellyPulsesAtBeat(this.y, heroY) ? 1 : 0;
    }
    const pulsing = !!this.data2.pulse && (t - this.stateAt) % beatMs < JELLY_PULSE_MS;
    b.setVelocity(
      (Math.sign(dx) || 1) * JELLY_DRIFT_SPEED * ms,
      jellyVelocityY(this.y, heroY, pulsing, ms),
    );
    this.setFrame2(JELLY_FRAMES, pulsing ? 1 : 0);
  }

  /** Lurks at a screen edge, crackling (a warning), then darts straight across. */
  private updateEel(t: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    if (this.state === 'dart') {
      b.setVelocityX(this.dir * EEL_DART_SPEED * ms);
      this.setFrame2(EEL_FRAMES, 0);
    } else {
      b.setVelocityX(0);
      if (!this.data2.zapped) {
        this.data2.zapped = 1;
        this.game2.sfxZap();
      }
      // Flicker between the glowing and plain frames so the warning is easy to see.
      this.setFrame2(EEL_FRAMES, Math.floor(t / 90) % 2);
      if (t - this.stateAt > EEL_LURK_MS) this.setState2('dart', t);
    }
    b.setVelocityY(0);
    this.setFlipX(this.dir < 0);
  }

  /**
   * Spikes cycle from the clock alone, offset per urchin, so each starts at a random point in the
   * cycle. The hitbox grows while the spikes are out.
   */
  private updateUrchin(t: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const { out, warn } = urchinCycle(t, this.data2.phase);
    if (out !== (this.state === 'spiky')) {
      const box = out ? URCHIN_BODY_OUT : URCHIN_BODY_IN;
      b.setSize(box[0], box[1]).setOffset(box[2], box[3]);
      this.setState2(out ? 'spiky' : 'idle', t);
    }
    // A short wobble warns that the spikes are about to come out.
    this.angle = warn ? Math.sin(t / 30) * 6 : 0;
    this.setTexture(out ? 'urchin_1' : 'urchin_0');
    b.setVelocityX(0);
  }

  /**
   * Turns to face the hero. When the hero is near it opens wide (warning), snaps with a hitbox
   * that reaches toward the hero, then rests closed. It only hurts while snapping (`harmful`).
   */
  private updateFlytrap(t: number, dx: number, dy: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const toward = Math.sign(dx) || 1;
    b.setVelocity(0, 0);
    const from = this.state;
    const next = flytrapNext(from, t - this.stateAt, flytrapSees(dx, dy), ms);
    if (next !== from) {
      this.setState2(next, t);
      if (next === 'snap') {
        // Widen the box toward the hero. The offset is explicit, so a flipped sprite can't move it.
        const [w, h, offX, offY] = FLYTRAP_BODY;
        b.setSize(w + FLYTRAP_REACH_PX, h);
        b.setOffset(toward > 0 ? offX : offX - FLYTRAP_REACH_PX, offY);
        this.game2.flytrapSnapStart(this);
        this.game2.sfxBite();
      } else if (from === 'snap') {
        this.game2.flytrapSnapEnd(this);
        b.setSize(FLYTRAP_BODY[0], FLYTRAP_BODY[1]).setOffset(FLYTRAP_BODY[2], FLYTRAP_BODY[3]);
      }
    }
    // A snap is faced the way it was set off, so the hero can't slip behind it mid-snap.
    if (this.state !== 'snap') this.setFlipX(toward < 0);
    this.setFrame2(FLYTRAP_FRAMES, this.state === 'warn' || this.state === 'snap' ? 1 : 0);
  }

  /**
   * The icicle rule: shakes in the canopy for 700 ms while leaves drop, then falls and breaks on
   * the first floor or platform it meets. Over a ravine it falls through.
   */
  private updateBranch(t: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    if (this.state === 'idle') {
      this.x += Math.sin(t / 25) * 0.8;
      b.setVelocity(0, 0);
      this.setFrame2(BRANCH_FRAMES, Math.floor(t / 90) % 2);
      if (!this.data2.leafAt || t >= this.data2.leafAt) {
        this.data2.leafAt = t + BRANCH_LEAF_EVERY_MS;
        this.game2.leafDrop(this.x + (Math.random() - 0.5) * 60, this.y + 10);
      }
      if (t - this.stateAt > BRANCH_SHAKE_MS) {
        this.setState2('fall', t);
        b.setAllowGravity(true);
        this.setFrame2(BRANCH_FRAMES, 0);
        this.data2.prevBottom = b.bottom;
      }
      return;
    }
    if (branchLanded(this.game2.def, this.x, this.data2.prevBottom, b.bottom)) {
      this.game2.burst('poof', this.x, this.y + 10);
      this.destroy();
      return;
    }
    this.data2.prevBottom = b.bottom;
  }

  /** Runs at the hero and turns back instead of running into a ravine. */
  private updateFireAnt(t: number, dx: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const toward = Math.sign(dx) || 1;
    const ahead = this.x + toward * FIRE_ANT_LOOKAHEAD_PX;
    this.dir = antHeading(toward, solidAt(this.game2.def, ahead));
    b.setVelocityX(this.dir * FIRE_ANT_SPEED * ms);
    this.anim2(t, 120);
    this.setFlipX(this.dir < 0);
  }

  /**
   * Hovers beside and above the hero with a wobble, glows and whines (the warning), darts at
   * where the hero was, then backs off. The phase comes from the clock, so frame rate doesn't
   * change it.
   */
  private updateMosquito(t: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const p = this.game2.player;
    if (!this.data2.start) this.data2.start = t;
    const phase = mosquitoPhase(t - this.data2.start, ms);
    if (phase !== this.state) {
      if (this.state === 'warn') this.clearTint();
      this.setState2(phase, t);
      if (phase === 'warn') this.game2.sfxBuzz();
      if (phase === 'dart') {
        // Aimed once, when the glow ends, so a hero who moves away can dodge.
        const ang = Phaser.Math.Angle.Between(this.x, this.y, p.x, p.y);
        this.data2.dartX = Math.cos(ang);
        this.data2.dartY = Math.sin(ang);
      }
    }
    switch (phase) {
      case 'hover': {
        if (!this.data2.side) this.data2.side = Math.sign(this.x - p.x) || 1;
        const tx = p.x + this.data2.side * MOSQUITO_STANDOFF_PX;
        const ty = p.y - MOSQUITO_ABOVE_PX + Math.sin(t / 180) * MOSQUITO_WOBBLE_PX;
        const cap = MOSQUITO_SPEED * ms;
        b.setVelocity(
          Phaser.Math.Clamp((tx - this.x) * 2, -cap, cap),
          Phaser.Math.Clamp((ty - this.y) * 2, -cap, cap),
        );
        this.setFrame2(MOSQUITO_FRAMES, Math.floor(t / 70) % 2);
        break;
      }
      case 'warn':
        b.setVelocity(0, 0);
        this.setFrame2(MOSQUITO_FRAMES, 1);
        this.setTint(Math.floor(t / 60) % 2 ? 0xffffff : 0xff8080);
        break;
      case 'dart':
        b.setVelocity(
          this.data2.dartX * MOSQUITO_DART_SPEED * ms,
          this.data2.dartY * MOSQUITO_DART_SPEED * ms,
        );
        this.setFrame2(MOSQUITO_FRAMES, 0);
        break;
      case 'back':
        b.setVelocity(
          -this.data2.dartX * MOSQUITO_BACKOFF_SPEED * ms,
          -this.data2.dartY * MOSQUITO_BACKOFF_SPEED * ms,
        );
        this.setFrame2(MOSQUITO_FRAMES, Math.floor(t / 70) % 2);
        break;
    }
    this.setFlipX((b.velocity.x || p.x - this.x) < 0);
  }

  /**
   * Runs at the hero. Within 220 px on the ground it crouches for 300 ms (the warning), then leaps
   * at the hero. The next crouch comes 1600 ms after a leap at the earliest, divided by enemy
   * speed.
   */
  private updateChimp(t: number, dx: number, onGround: boolean, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const toward = Math.sign(dx) || 1;
    if (this.state === 'crouch') {
      b.setVelocityX(0);
      this.setFrame2(CHIMP_FRAMES, 1);
      if (t - this.stateAt >= CHIMP_CROUCH_MS) {
        this.setState2('air', t);
        b.setVelocity(this.dir * CHIMP_LEAP_SPEED * ms, -CHIMP_LEAP_LIFT);
        this.nextAction = chimpNextCrouchAt(t, ms);
      }
    } else if (this.state === 'air') {
      this.setFrame2(CHIMP_FRAMES, 1);
      // The short wait stops the frame the leap starts on counting as a landing.
      if (onGround && t - this.stateAt > CHIMP_AIR_MIN_MS) this.setState2('run', t);
    } else {
      this.dir = toward;
      if (onGround) b.setVelocityX(this.dir * CHIMP_SPEED * ms);
      this.setFrame2(CHIMP_FRAMES, Math.floor(t / 160) % 2 && onGround ? 1 : 0);
      if (onGround && t > this.nextAction && Math.abs(dx) < CHIMP_LEAP_RANGE_PX)
        this.setState2('crouch', t);
    }
    this.setFlipX(this.dir < 0);
  }

  /**
   * Floats to a point about 220 px from the hero on her side, flashes for 400 ms (the warning),
   * then fires one thorn bolt. The next flash comes 2400 ms after a bolt, divided by enemy speed.
   */
  private updateEvilFairy(t: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const p = this.game2.player;
    if (!this.data2.side) this.data2.side = Math.sign(this.x - p.x) || 1;
    const cap = FAIRY_DRIFT_SPEED * ms;
    b.setVelocity(
      Phaser.Math.Clamp((p.x + this.data2.side * FAIRY_STANDOFF_PX - this.x) * 2, -cap, cap),
      Phaser.Math.Clamp((FAIRY_HEIGHT_Y - this.y) * 2, -cap, cap),
    );
    this.setFrame2(FAIRY_FRAMES, Math.floor(t / 120) % 2);
    if (this.state === 'flash') {
      this.setTint(Math.floor(t / 60) % 2 ? 0xffffff : 0xff6060);
      if (t - this.stateAt >= FAIRY_FLASH_MS) {
        this.clearTint();
        this.setState2('idle', t);
        this.nextAction = fairyNextFlashAt(t, ms);
        const ang = Phaser.Math.Angle.Between(this.x, this.y, p.x, p.y);
        this.game2.enemyShot(
          'thornbolt',
          this.x,
          this.y,
          Math.cos(ang) * FAIRY_BOLT_SPEED * ms,
          Math.sin(ang) * FAIRY_BOLT_SPEED * ms,
          false,
        );
      }
    } else if (t > this.nextAction) {
      this.setState2('flash', t);
    }
    this.setFlipX(p.x < this.x);
  }

  /**
   * A piping-bag turret. It faces the hero and, within 520 px, lobs two blobs 250 ms apart every
   * 2400 ms (cooldown, so enemy speed divides it). The second blob is timed from the update, so
   * no timer outlives the shooter.
   */
  private updateCreamShooter(t: number, dx: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    b.setVelocityX(0);
    this.setFlipX(dx < 0);
    if (t > this.nextAction && Math.abs(dx) < CREAM_RANGE_PX) {
      this.nextAction = t + CREAM_GAP_MS / ms;
      this.data2.secondAt = t + CREAM_BLOB_GAP_MS;
      this.fireCream(t, dx, ms);
    } else if (this.data2.secondAt && t >= this.data2.secondAt) {
      this.data2.secondAt = 0;
      this.fireCream(t, dx, ms);
    }
    this.setFrame2(CREAM_FRAMES, t < this.data2.squeezeUntil ? 1 : 0);
  }

  private fireCream(t: number, dx: number, ms: number) {
    const { vx, vy } = creamLob(dx, ms);
    this.data2.squeezeUntil = t + CREAM_SQUEEZE_MS;
    this.game2.enemyShot(
      'creamblob',
      this.x + Math.sign(dx) * 14,
      this.y - 16,
      vx,
      vy,
      true,
      1,
      true,
    );
  }

  /**
   * A warning shows where the ball will land (600 ms), then it drops, bounces twice keeping 55%
   * of its speed each time and from its first bounce rolls toward where the hero stood when it spawned. It pops
   * 1200 ms of physics time after the second bounce, or goes sooner on a blocker or in a pit.
   */
  private updateGumball(t: number, dx: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    if (this.state === 'idle') {
      if (!this.data2.marked) {
        this.data2.marked = 1;
        this.data2.dir = Math.sign(dx) || 1;
        this.setTint(GUMBALL_TINTS[Math.floor(Math.random() * GUMBALL_TINTS.length)]);
        this.setVisible(false);
        this.game2.gumballWarning(gumballLandingX(this.x), GUMBALL_WARN_MS);
      }
      b.setVelocity(0, 0);
      if (t - this.stateAt >= GUMBALL_WARN_MS) {
        this.setState2('drop', t);
        this.setVisible(true);
        b.setAllowGravity(true);
        this.data2.prevVy = 0;
        this.data2.bounces = 0;
        this.data2.dropSteps = this.totalSteps;
      }
      return;
    }
    b.setVelocityX(gumballVelocityX(this.data2.bounces, this.data2.dir, ms));
    if (gumballBounced(this.data2.prevVy, b.velocity.y)) {
      this.data2.bounces += 1;
      if (this.data2.bounces === 2) this.steps = 0;
      this.game2.sfxBoing();
    }
    if (
      !this.data2.warned &&
      stepsTimedOut(this.totalSteps - this.data2.dropSteps, GUMBALL_ALIVE_WARN_MS)
    ) {
      this.data2.warned = 1;
      log.warn('candy', 'gumball alive', {
        x: Math.round(this.x),
        y: Math.round(this.y),
        vx: Math.round(b.velocity.x),
        vy: Math.round(b.velocity.y),
      });
    }
    this.data2.prevVy = b.velocity.y;
    this.setFrame2(GUMBALL_FRAMES, Math.floor(this.x / 14) % 2 === 0 ? 0 : 1);
    this.angle = (this.x * 4) % 360;
    const reason = gumballRemoval(
      this.data2.bounces,
      this.steps,
      this.game2.touchesBlocker(this),
      this.y,
    );
    if (!reason) return;
    if (log.on('debug'))
      log.debug('candy', 'gumball removed', { reason, bounces: this.data2.bounces });
    if (reason === 'popped') this.game2.burst('poof', this.x, this.y);
    this.destroy();
  }

  /**
   * Walks at the hero. Level with it and within 360 px it paws for 450 ms (the warning), charges
   * for 1000 ms of physics time, then rests. Walking or charging, it turns back at a caramel pit edge.
   */
  private updateReindeer(t: number, dx: number, dy: number, onGround: boolean, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const toward = Math.sign(dx) || 1;
    switch (this.state) {
      case 'paw':
        b.setVelocityX(0);
        this.setFrame2(REINDEER_FRAMES, Math.floor(t / 110) % 2);
        if (t - this.stateAt >= REINDEER_PAW_MS) {
          this.dir = toward;
          this.setState2('charge', t);
        }
        break;
      case 'charge': {
        this.dir = this.reindeerTurn(this.dir);
        b.setVelocityX(this.dir * REINDEER_CHARGE_SPEED * ms);
        this.setFrame2(REINDEER_FRAMES, 0);
        if (stepsTimedOut(this.steps, REINDEER_CHARGE_MS)) this.setState2('rest', t);
        break;
      }
      case 'rest':
        b.setVelocityX(0);
        this.setFrame2(REINDEER_FRAMES, 0);
        if (t - this.stateAt > REINDEER_REST_MS / ms) this.setState2('walk', t);
        break;
      default:
        // At a pit edge it backs off, so it stays out of the caramel (user decision, 2026-12-21).
        this.dir = this.reindeerTurn(toward);
        b.setVelocityX(this.dir * REINDEER_WALK_SPEED * ms);
        this.setFrame2(REINDEER_FRAMES, 0);
        if (
          onGround &&
          t > this.nextAction &&
          Math.abs(dx) < REINDEER_RANGE_PX &&
          Math.abs(dy) < REINDEER_LEVEL_PX
        ) {
          this.setState2('paw', t);
          this.nextAction = t + REINDEER_GAP_MS / ms;
        }
    }
    // A walker backing off a pit edge keeps facing the hero, so it doesn't flip every frame.
    this.setFlipX((this.state === 'charge' ? this.dir : toward) < 0);
  }

  /**
   * The heading a reindeer takes this frame: `heading`, or its opposite at a caramel pit edge. It
   * logs the first frame of a turn and the first frame it is sunk in the caramel.
   */
  private reindeerTurn(heading: number): number {
    const dir = reindeerHeading(heading, reindeerFloorAhead(this.game2.def, this.x, heading));
    const turned = dir !== heading;
    if (turned && !this.data2.edgeTurned && log.on('debug')) {
      log.debug('candy', 'reindeer pit edge', {
        outcome: 'turned',
        state: this.state,
        x: Math.round(this.x),
      });
    }
    this.data2.edgeTurned = turned ? 1 : 0;
    if (this.y > PIT_SURFACE && !this.data2.fellLogged) {
      this.data2.fellLogged = 1;
      if (log.on('debug')) log.debug('candy', 'reindeer pit edge', { outcome: 'fell' });
    }
    return dir;
  }

  /**
   * Walks slowly at the hero. Within 260 px it squats for 400 ms (the warning), then hops at the
   * hero. A hit squashes it for a frame, as art only.
   */
  private updateMarshmallow(t: number, dx: number, onGround: boolean, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const toward = Math.sign(dx) || 1;
    if (this.state === 'squat') {
      b.setVelocityX(0);
      if (t - this.stateAt >= MARSHMALLOW_SQUAT_MS) {
        this.setState2('air', t);
        b.setVelocity(toward * MARSHMALLOW_HOP_SPEED * ms, -MARSHMALLOW_HOP_LIFT);
        this.game2.sfxBoing();
      }
    } else if (this.state === 'air') {
      // A few steps must pass, or the frame the hop starts on would count as the landing.
      if (onGround && this.steps > HOP_MIN_STEPS) this.setState2('walk', t);
    } else {
      this.dir = toward;
      if (onGround) b.setVelocityX(this.dir * MARSHMALLOW_WALK_SPEED * ms);
      if (onGround && t > this.nextAction && Math.abs(dx) < MARSHMALLOW_RANGE_PX) {
        this.setState2('squat', t);
        this.nextAction = t + MARSHMALLOW_GAP_MS / ms;
      }
    }
    const squashed = this.state === 'squat' || t < this.data2.squashUntil;
    this.setFrame2(MARSHMALLOW_FRAMES, squashed ? 1 : 0);
    this.setFlipX(toward < 0);
  }

  /** Runs at the hero. Within 420 px it stops for 300 ms, then lobs a peppermint at the hero. */
  private updateEvilElf(t: number, dx: number, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const toward = Math.sign(dx) || 1;
    if (this.state === 'throw') {
      b.setVelocityX(0);
      this.setFrame2(ELF_FRAMES, 1);
      if (t - this.stateAt >= ELF_THROW_MS) {
        this.setState2('run', t);
        const { vx, vy } = peppermintLob(dx, ms);
        this.game2.enemyShot(
          'peppermint',
          this.x + toward * 12,
          this.y - 16,
          vx,
          vy,
          true,
          1,
          true,
        );
      }
    } else {
      this.dir = toward;
      b.setVelocityX(this.dir * ELF_SPEED * ms);
      this.setFrame2(ELF_FRAMES, Math.floor(t / 130) % 2 ? 0 : 1);
      if (t > this.nextAction && Math.abs(dx) < ELF_RANGE_PX) {
        this.setState2('throw', t);
        this.nextAction = t + ELF_GAP_MS / ms;
      }
    }
    this.setFlipX(toward < 0);
  }

  /** Hops at the hero every 800 ms, like the imp. */
  private updateGingerMini(t: number, dx: number, onGround: boolean, ms: number) {
    const b = this.body as Phaser.Physics.Arcade.Body;
    const toward = Math.sign(dx) || 1;
    if (onGround) {
      b.setVelocityX(0);
      if (t > this.nextAction) {
        b.setVelocity(toward * MINI_HOP_SPEED * ms, -MINI_HOP_LIFT);
        this.nextAction = t + MINI_HOP_GAP_MS / ms;
      }
    }
    this.setFrame2(MINI_FRAMES, onGround ? 0 : 1);
    this.setFlipX(toward < 0);
  }

  /** Sets a texture from a constant key list, only when the frame changes. */
  private setFrame2(keys: readonly string[], i: number) {
    if (this.texture.key !== keys[i]) this.setTexture(keys[i]);
  }

  setState2(s: string, t: number) {
    this.state = s;
    this.stateAt = t;
    this.steps = 0;
  }
}

/**
 * Coral Reef timing rule (spec, Coral Reef, Enemies): speeds are multiplied by the difficulty's
 * enemy speed, cooldowns, rests and gaps are divided by it, and warnings and action lengths
 * (lurk, tail flick, charge, pulse, crab legs, urchin cycle) never change.
 */
/** Crab scuttle (spec, Enemies): toward the hero, then back, at one speed. */
const CRAB_SPEED = 110;
/** Shark (spec, Enemies). */
const SHARK_CRUISE_SPEED = 80;
const SHARK_CHARGE_SPEED = 480;
const SHARK_WARN_MS = 350;
const SHARK_CHARGE_MS = 1100;
const SHARK_REST_MS = 800;
const SHARK_GAP_MS = 2500;
const SHARK_LANE_PX = 40;
const SHARK_RANGE_PX = 420;
/** Electric eel (spec, Enemies). */
const EEL_LURK_MS = 700;
const EEL_DART_SPEED = 460;
const JELLY_FRAMES = ['boxjelly_0', 'boxjelly_1'] as const;
const EEL_FRAMES = ['eel_0', 'eel_1'] as const;
/** Far-removed enemies farther than this from the camera centre are removed (spec, Enemies). */
const FAR_REMOVE_PX = 1100;

/**
 * Mossvine Wilds timing rule (spec, Mossvine Wilds, Enemies): speeds are multiplied by the
 * difficulty's enemy speed, cooldowns are divided by it, and warnings and action lengths
 * (flytrap snap, mosquito glow and dart, crouch, flash) never change. The phase rules are in
 * `forest.ts`.
 */
const FLYTRAP_FRAMES = ['flytrap_0', 'flytrap_1'] as const;
const BRANCH_FRAMES = ['branch_0', 'branch_1'] as const;
const MOSQUITO_FRAMES = ['mosquito_0', 'mosquito_1'] as const;
const CHIMP_FRAMES = ['chimp_0', 'chimp_1'] as const;
const FAIRY_FRAMES = ['evilfairy_0', 'evilfairy_1'] as const;
/** A shaking branch drops a leaf this often (ms). */
const BRANCH_LEAF_EVERY_MS = 140;
const FIRE_ANT_SPEED = 160;
const FIRE_ANT_LOOKAHEAD_PX = 24;
const MOSQUITO_SPEED = 200;
const MOSQUITO_STANDOFF_PX = 140;
const MOSQUITO_ABOVE_PX = 60;
const MOSQUITO_WOBBLE_PX = 20;
const MOSQUITO_DART_SPEED = 360;
const MOSQUITO_BACKOFF_SPEED = 140;
const CHIMP_SPEED = 140;
const CHIMP_LEAP_SPEED = 190;
const CHIMP_LEAP_LIFT = 480;
const CHIMP_AIR_MIN_MS = 120;
const FAIRY_DRIFT_SPEED = 90;
const FAIRY_STANDOFF_PX = 220;
const FAIRY_HEIGHT_Y = GROUND_Y - 180;
const FAIRY_BOLT_SPEED = 300;

/**
 * Sugarplum Peaks timing rule (spec, Sugarplum Peaks, Enemies): speeds are multiplied by the
 * difficulty's enemy speed, cooldowns and rests are divided by it, and warnings and action
 * lengths never change. Charges and the gumball pop count physics steps. The rules are in
 * `candy.ts`.
 */
const CREAM_FRAMES = ['creamshooter_0', 'creamshooter_1'] as const;
const GUMBALL_FRAMES = ['gumball_0', 'gumball_1'] as const;
const REINDEER_FRAMES = ['reindeer_0', 'reindeer_1'] as const;
const MARSHMALLOW_FRAMES = ['marshmallow_0', 'marshmallow_1'] as const;
const ELF_FRAMES = ['evilelf_0', 'evilelf_1'] as const;
const MINI_FRAMES = ['gingermini_0', 'gingermini_1'] as const;
/** Pastel tints a gumball may take (spec: a random colour). */
const GUMBALL_TINTS: readonly number[] = [0xff7f9e, 0x7fc8ff, 0xffe066, 0x9be37a, 0xc79bff];

/** Half of gravity, used for lob calculations (vy = g*t/2 to land after t seconds). */
const GRAV_HALF = 750;
