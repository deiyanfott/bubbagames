// The two final bosses: the Lava Monster (desert) and the Evil Pirate Queen (tundra).
import Phaser from 'phaser';
import { GROUND_Y, T, W } from '../constants';
import type GameScene from '../scenes/GameScene';

export class Boss extends Phaser.Physics.Arcade.Sprite {
  hp: number;
  maxHp: number;
  game2: GameScene;
  bossKind: 'lavaboss' | 'queen';
  state = 'intro';
  stateAt = 0;
  step = 0;
  dir = -1;
  isBoss = true;
  lastContactHit = 0;
  stunnedUntil = 0;
  harmful = true;
  invulnerable = false;
  kind = 'boss';
  private queue: string[] = [];

  constructor(scene: GameScene, kind: 'lavaboss' | 'queen', hp: number) {
    super(scene, W - 170, GROUND_Y - 80, `${kind}_0`);
    this.bossKind = kind;
    this.game2 = scene;
    this.hp = hp;
    this.maxHp = hp;
    scene.add.existing(this);
    scene.physics.add.existing(this);
    const b = this.body as Phaser.Physics.Arcade.Body;
    if (kind === 'lavaboss') { b.setSize(110, 120); b.setOffset(17, 18); }
    else { b.setSize(80, 118); b.setOffset(28, 20); }
    this.setDepth(4);
    this.stateAt = scene.time.now;
  }

  get solid() { return true; }

  takeDamage(amount: number) {
    if (this.hp <= 0 || this.state === 'intro') return false;
    this.hp -= amount;
    this.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(70, () => this.active && this.clearTint().setTintMode(Phaser.TintModes.MULTIPLY));
    if (this.hp <= 0) { this.game2.onBossDefeated(this); return true; }
    return false;
  }

  private get rage() { return this.hp < this.maxHp / 2; }

  private next(t: number) {
    if (!this.queue.length) {
      this.queue = this.bossKind === 'lavaboss'
        ? ['throw', 'walk', 'erupt', 'walk', 'summon', 'throw', 'erupt']
        : ['dash', 'shoot', 'cannon', 'summon', 'jump', 'dash', 'shoot', 'cannon'];
    }
    this.state = this.queue.shift()!;
    this.stateAt = t;
    this.step = 0;
  }

  update(t: number) {
    const g = this.game2;
    const p = g.player;
    const b = this.body as Phaser.Physics.Arcade.Body;
    const ms = g.diff.enemySpeed * (this.rage ? 1.3 : 1);
    const age = t - this.stateAt;
    const toward = Math.sign(p.x - this.x) || 1;
    this.setTexture(`${this.bossKind}_${Math.floor(t / 300) % 2}`);
    if (this.hp <= 0) { b.setVelocity(0, 0); return; }
    if (t < this.stunnedUntil) { b.setVelocityX(0); return; }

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
            g.enemyShot('lavaball', this.x, this.y - 50, (dx / flight) + (Math.random() - 0.5) * 120, -750 * flight, true, 1, true);
          }
          if (age > shots * (420 / ms) + 600) this.next(t);
          break;
        }
        case 'walk': {
          b.setVelocityX(toward * 90 * ms);
          if (age > 1500) { b.setVelocityX(0); this.next(t); }
          break;
        }
        case 'erupt': {
          b.setVelocityX(0);
          if (this.step === 0) {
            this.step = 1;
            g.cameras.main.shake(400, 0.008);
            const xs = [p.x, 120 + Math.random() * 300, 520 + Math.random() * 300];
            if (this.rage) xs.push(Math.random() * W);
            xs.forEach((x) => g.groundWarning(x, 900));
            this.setData('xs', xs);
          }
          if (this.step === 1 && age > 900) {
            this.step = 2;
            (this.getData('xs') as number[]).forEach((x) => g.lavaColumn(x));
          }
          if (age > 1800) this.next(t);
          break;
        }
        case 'summon': {
          b.setVelocityX(0);
          if (this.step === 0) {
            this.step = 1;
            if (g.enemies.countActive() < 4) { g.spawnEnemy('imp', 40, GROUND_Y - 40); g.spawnEnemy('imp', W - 40, GROUND_Y - 40); }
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
          if (age < 550) { this.x += Math.sin(age / 20) * 1.5; break; }
          b.setVelocityX(this.dir * 720 * ms);
          if ((this.dir < 0 && this.x < 110) || (this.dir > 0 && this.x > W - 110) || age > 2500) { b.setVelocityX(0); this.next(t); }
          break;
        }
        case 'shoot': {
          b.setVelocityX(0);
          const shots = this.rage ? 4 : 3;
          if (age > 300 + this.step * (380 / ms) && this.step < shots) {
            this.step++;
            const ang = Phaser.Math.Angle.Between(this.x, this.y - 20, p.x, p.y);
            g.enemyShot('bullet', this.x + toward * 40, this.y - 20, Math.cos(ang) * 420 * ms, Math.sin(ang) * 420 * ms, false);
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
              g.time.delayedCall(250 + i * 150, () => g.enemyShot('cannonball', x, -20, 0, 380, true, 1));
            });
          }
          if (age > 1800) this.next(t);
          break;
        }
        case 'summon': {
          b.setVelocityX(0);
          if (this.step === 0) {
            this.step = 1;
            if (g.enemies.countActive() < 4) { g.spawnEnemy('deckhand', 40, GROUND_Y - 50); g.spawnEnemy('deckhand', W - 40, GROUND_Y - 50); }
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
}
