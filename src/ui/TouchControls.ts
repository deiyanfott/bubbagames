// On-screen controls for touch-only devices, drawn on top of the game.
//   Bottom left:  fixed joystick. Left/right move, push up to aim upward.
//   Bottom right: ATTACK (hold to keep firing) and SPECIAL (ring shows the cooldown, glows when ready).
//   Top right:    menu button (pause, sound, back to title).
//   Anywhere else: tap to jump, hold for a higher jump.
import Phaser from 'phaser';
import { H, W } from '../constants';
import { touch } from '../touch';
import type { Action } from '../controls';

const DEPTH = 200;
const JOY = { x: 120, y: H - 118, r: 70, knob: 30 };
const ATTACK = { x: W - 92, y: H - 100, r: 52 };
const SPECIAL = { x: W - 222, y: H - 66, r: 40, ring: 50 };
export const MENU_BUTTON = { x: W - 38, y: 38, r: 26 };

/** Star icon for the SPECIAL button, built once. */
const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 7 : 16,
    a = -Math.PI / 2 + (i * Math.PI) / 5;
  return new Phaser.Math.Vector2(SPECIAL.x + r * Math.cos(a), SPECIAL.y - 2 + r * Math.sin(a));
});

type Control = 'joy' | 'attack' | 'special' | 'menu' | 'jump';

export interface SpecialStatus {
  ready: boolean;
  progress: number;
} // progress 0..1 while cooling down

export class TouchControls {
  private g: Phaser.GameObjects.Graphics;
  private labels: Phaser.GameObjects.Text[] = [];
  /** Which control each finger is on, by pointer id. */
  private owners = new Map<number, Control>();
  private knob = { dx: 0, dy: 0 };
  private wasReady = true;
  private flashUntil = 0;

  constructor(
    private scene: Phaser.Scene,
    private special: (t: number) => SpecialStatus,
    private onMenu: () => void,
  ) {
    this.g = scene.add.graphics().setScrollFactor(0).setDepth(DEPTH);
    const label = (x: number, y: number, text: string) =>
      this.labels.push(
        scene.add
          .text(x, y, text, {
            fontFamily: 'monospace',
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#ffffff',
            stroke: '#1a1a2e',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setScrollFactor(0)
          .setDepth(DEPTH + 1)
          .setAlpha(0.8),
      );
    label(ATTACK.x, ATTACK.y + 28, 'ATTACK');
    label(SPECIAL.x, SPECIAL.y + 24, 'SPECIAL');

    const input = scene.input;
    input.on(Phaser.Input.Events.POINTER_DOWN, this.down);
    input.on(Phaser.Input.Events.POINTER_MOVE, this.move);
    input.on(Phaser.Input.Events.POINTER_UP, this.up);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.up);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy);
    touch.reset();
  }

  /** Release every finger (used when the game pauses or resumes). */
  releaseAll() {
    this.owners.clear();
    this.knob = { dx: 0, dy: 0 };
    touch.reset();
  }

  private static within(p: { x: number; y: number }, c: { x: number; y: number }, r: number) {
    return Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y) <= r;
  }

  private hit(p: Phaser.Input.Pointer): Control {
    if (TouchControls.within(p, MENU_BUTTON, MENU_BUTTON.r + 18)) return 'menu';
    if (TouchControls.within(p, ATTACK, ATTACK.r + 16)) return 'attack';
    if (TouchControls.within(p, SPECIAL, SPECIAL.ring + 12)) return 'special';
    // Generous joystick area, so a thumb that lands a little off still grabs it
    if (TouchControls.within(p, JOY, JOY.r + 60) || (p.x < 280 && p.y > H - 260)) return 'joy';
    return 'jump';
  }

  private down = (p: Phaser.Input.Pointer) => {
    const c = this.hit(p);
    this.owners.set(p.id, c);
    if (c === 'joy') this.moveKnob(p);
    else if (c === 'menu') this.onMenu();
    this.sync();
  };

  private move = (p: Phaser.Input.Pointer) => {
    if (this.owners.get(p.id) === 'joy' && p.isDown) {
      this.moveKnob(p);
      this.sync();
    }
  };

  private up = (p: Phaser.Input.Pointer) => {
    const c = this.owners.get(p.id);
    if (!c) return;
    this.owners.delete(p.id);
    if (c === 'joy') this.knob = { dx: 0, dy: 0 };
    this.sync();
  };

  private moveKnob(p: Phaser.Input.Pointer) {
    let dx = p.x - JOY.x,
      dy = p.y - JOY.y;
    const len = Math.hypot(dx, dy);
    if (len > JOY.r) {
      dx = (dx / len) * JOY.r;
      dy = (dy / len) * JOY.r;
    }
    this.knob = { dx, dy };
  }

  /** Turn finger positions into actions. */
  private sync() {
    const held = new Set(this.owners.values());
    const jx = this.knob.dx / JOY.r,
      jy = this.knob.dy / JOY.r;
    const set: [Action, boolean][] = [
      ['left', held.has('joy') && jx < -0.3],
      ['right', held.has('joy') && jx > 0.3],
      ['aim', held.has('joy') && jy < -0.55],
      ['attack', held.has('attack')],
      ['special', held.has('special')],
      ['jump', held.has('jump')],
    ];
    for (const [a, on] of set) touch.set(a, on);
  }

  /** Redraw the controls; call once per frame. */
  draw(t: number) {
    const g = this.g;
    g.clear();
    const held = new Set(this.owners.values());

    // Joystick
    g.fillStyle(0x1a1a2e, 0.35).fillCircle(JOY.x, JOY.y, JOY.r);
    g.lineStyle(3, 0xffffff, 0.35).strokeCircle(JOY.x, JOY.y, JOY.r);
    const arrow = (ax: number, ay: number, rot: number) => {
      const pts = [
        [0, -9],
        [8, 5],
        [-8, 5],
      ].map(([x, y]) => ({
        x: ax + x * Math.cos(rot) - y * Math.sin(rot),
        y: ay + x * Math.sin(rot) + y * Math.cos(rot),
      }));
      g.fillStyle(0xffffff, 0.35).fillTriangle(
        pts[0].x,
        pts[0].y,
        pts[1].x,
        pts[1].y,
        pts[2].x,
        pts[2].y,
      );
    };
    arrow(JOY.x - JOY.r + 14, JOY.y, -Math.PI / 2);
    arrow(JOY.x + JOY.r - 14, JOY.y, Math.PI / 2);
    arrow(JOY.x, JOY.y - JOY.r + 14, 0);
    g.fillStyle(0xfee761, held.has('joy') ? 0.8 : 0.5).fillCircle(
      JOY.x + this.knob.dx,
      JOY.y + this.knob.dy,
      JOY.knob,
    );
    g.lineStyle(3, 0x1a1a2e, 0.6).strokeCircle(
      JOY.x + this.knob.dx,
      JOY.y + this.knob.dy,
      JOY.knob,
    );

    // Attack button with a sword icon
    const atk = held.has('attack');
    g.fillStyle(0xe43b44, atk ? 0.85 : 0.5).fillCircle(ATTACK.x, ATTACK.y, ATTACK.r);
    g.lineStyle(3, 0xffffff, 0.5).strokeCircle(ATTACK.x, ATTACK.y, ATTACK.r);
    g.lineStyle(5, 0xffffff, 0.9).lineBetween(
      ATTACK.x - 13,
      ATTACK.y + 9,
      ATTACK.x + 13,
      ATTACK.y - 17,
    );
    g.lineBetween(ATTACK.x - 13, ATTACK.y - 7, ATTACK.x + 1, ATTACK.y + 7);

    // Special button: the ring fills while it recharges, then glows when ready
    const s = this.special(t);
    if (s.ready && !this.wasReady) this.flashUntil = t + 450;
    this.wasReady = s.ready;
    const sp = held.has('special');
    if (s.ready) {
      const pulse = 0.5 + 0.5 * Math.sin(t / 180);
      const flash = t < this.flashUntil ? (this.flashUntil - t) / 450 : 0;
      g.fillStyle(0xfee761, 0.12 + 0.18 * pulse + 0.4 * flash).fillCircle(
        SPECIAL.x,
        SPECIAL.y,
        SPECIAL.ring + 8 + 6 * pulse + 10 * flash,
      );
    }
    g.fillStyle(s.ready ? 0x3978a8 : 0x262b44, sp ? 0.9 : s.ready ? 0.65 : 0.45).fillCircle(
      SPECIAL.x,
      SPECIAL.y,
      SPECIAL.r,
    );
    g.lineStyle(6, 0x1a1a2e, 0.6).strokeCircle(SPECIAL.x, SPECIAL.y, SPECIAL.ring);
    const end = -Math.PI / 2 + Math.PI * 2 * (s.ready ? 1 : s.progress);
    g.lineStyle(6, s.ready ? 0xfee761 : 0x8b9bb4, s.ready ? 1 : 0.8);
    g.beginPath()
      .arc(SPECIAL.x, SPECIAL.y, SPECIAL.ring, -Math.PI / 2, end, false)
      .strokePath();
    g.fillStyle(s.ready ? 0xfee761 : 0x8b9bb4, s.ready ? 1 : 0.6).fillPoints(STAR, true);
    this.labels[1].setAlpha(s.ready ? 0.95 : 0.5);

    // Menu button
    g.fillStyle(0x1a1a2e, 0.6).fillCircle(MENU_BUTTON.x, MENU_BUTTON.y, MENU_BUTTON.r);
    g.lineStyle(3, 0xffffff, 0.6).strokeCircle(MENU_BUTTON.x, MENU_BUTTON.y, MENU_BUTTON.r);
    g.fillStyle(0xffffff, 0.9);
    for (const dy of [-8, 0, 8]) g.fillRect(MENU_BUTTON.x - 11, MENU_BUTTON.y + dy - 2, 22, 4);
  }

  private destroy = () => {
    const input = this.scene.input;
    input.off(Phaser.Input.Events.POINTER_DOWN, this.down);
    input.off(Phaser.Input.Events.POINTER_MOVE, this.move);
    input.off(Phaser.Input.Events.POINTER_UP, this.up);
    input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.up);
    touch.reset();
  };
}
