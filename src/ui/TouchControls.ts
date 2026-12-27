// On-screen controls for touch mode (phones and tablets), drawn on top of the game.
//   Bottom left:  fixed joystick. Left and right move, push up to aim upward.
//   Bottom right: ATTACK (hold to keep firing) and SPECIAL (ring shows the cooldown, glows when ready).
//   Top right:    menu button (pause, sound, back to title).
//   Anywhere else on the game: tap to jump, hold for a higher jump.
// The controls next to an empty bar beside the game also answer a finger in it, and one finger at
// a time has the joystick (ADR 0016).
// See docs/spec/controls.md and docs/decisions/0007-touch-controls.md.
import Phaser from 'phaser';
import type { Action } from '../controls';
import { log } from '../log';
import {
  ATTACK,
  ATTACK_REACH,
  JOY,
  JOY_CORNER,
  JOY_REACH,
  MENU_BUTTON,
  MENU_REACH,
  SPECIAL,
  SPECIAL_REACH,
  barControl,
  clampKnob,
  isBesideGame,
  joystickActions,
  touch,
  type Control,
} from '../touch';

const DEPTH = 200;

/** How long the special button flashes when it becomes ready, in ms. */
const READY_FLASH_MS = 450;
/** Period of the ready glow's pulse: the sine of (time / this). */
const PULSE_DIVISOR_MS = 180;

const WHITE = 0xffffff;
const NAVY = 0x1a1a2e;
const GOLD = 0xfee761;
const GREY = 0x8b9bb4;

/** Star icon for the SPECIAL button, built once. */
const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 7 : 16,
    a = -Math.PI / 2 + (i * Math.PI) / 5;
  return new Phaser.Math.Vector2(SPECIAL.x + r * Math.cos(a), SPECIAL.y - 2 + r * Math.sin(a));
});

/** Left, right and up arrows on the joystick base, as triangle corners. */
const ARROWS = (
  [
    [JOY.x - JOY.r + 14, JOY.y, -Math.PI / 2],
    [JOY.x + JOY.r - 14, JOY.y, Math.PI / 2],
    [JOY.x, JOY.y - JOY.r + 14, 0],
  ] as const
).map(([ax, ay, rot]) =>
  (
    [
      [0, -9],
      [8, 5],
      [-8, 5],
    ] as const
  ).map(([x, y]) => ({
    x: ax + x * Math.cos(rot) - y * Math.sin(rot),
    y: ay + x * Math.sin(rot) + y * Math.cos(rot),
  })),
);

/** Actions the controls can hold down, for the diagnostics panel. */
const HELD_ACTIONS: readonly Action[] = ['left', 'right', 'aim', 'attack', 'special', 'jump'];

/** The actions that the joystick's position stands for. */
const JOY_ACTIONS = ['left', 'right', 'aim'] as const;

/** A read-only view of the controls for the diagnostics panel (ADR 0010). */
export interface TouchDiagState {
  /** Each finger the controls own: Phaser pointer id and the control it is on. */
  readonly owners: readonly { id: number; control: string }[];
  /** Actions the shared `touch` state reports as held. */
  readonly held: readonly string[];
  /** How many fingers the controls have claimed since the page loaded. */
  readonly claims: number;
}

const within = (p: { x: number; y: number }, c: { x: number; y: number }, r: number) =>
  Phaser.Math.Distance.Between(p.x, p.y, c.x, c.y) <= r;

const inJoyZone = (p: { x: number; y: number }) =>
  within(p, JOY, JOY.r + JOY_REACH) || (p.x < JOY_CORNER.maxX && p.y > JOY_CORNER.minY);

/**
 * The on-screen joystick and buttons for touch mode. It turns fingers into actions in
 * the shared `touch` state, which ActionKeys reads alongside the keyboard. Create one per game
 * scene. It removes its listeners when the scene shuts down.
 */
export class TouchControls {
  /** Live instances. More than one means a scene made a second set without removing the first. */
  private static live = 0;
  /** Drawn once: joystick base, arrows, outlines, icons and the menu button. */
  private readonly base: Phaser.GameObjects.Graphics;
  /** Redrawn each frame under the base: button fills and the special glow. */
  private readonly under: Phaser.GameObjects.Graphics;
  /** Redrawn each frame over the base: the knob, the cooldown ring and the star. */
  private readonly over: Phaser.GameObjects.Graphics;
  private readonly specialLabel: Phaser.GameObjects.Text;
  private readonly attackLabel: Phaser.GameObjects.Text;
  /**
   * Which control each finger is on, by pointer id. An idle finger is one that lost the joystick
   * or was refused it. It steers nothing.
   */
  private readonly owners = new Map<number, Control | 'idle'>();
  /** The one finger that has the joystick, and whether it landed in a bar. */
  private joyId: number | undefined;
  private isJoyFromBar = false;
  /** Scratch for the position of a touch that Phaser dropped, so the position allocates nothing. */
  private readonly point = { x: 0, y: 0 };
  private knobDx = 0;
  private knobDy = 0;
  private joyHeld = false;
  private attackHeld = false;
  private specialHeld = false;
  private wasReady = true;
  private flashUntil = 0;
  private claims = 0;

  /**
   * @param specialProgress Recharge of the special attack at a scene time, 0 to 1 (1 is ready).
   * @param onMenu Called when the menu button is touched.
   */
  constructor(
    private readonly scene: Phaser.Scene,
    private readonly specialProgress: (t: number) => number,
    private readonly onMenu: () => void,
  ) {
    const layer = (depth: number) => scene.add.graphics().setScrollFactor(0).setDepth(depth);
    this.under = layer(DEPTH);
    this.base = layer(DEPTH + 1);
    this.over = layer(DEPTH + 2);
    const label = (x: number, y: number, text: string) =>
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
        .setDepth(DEPTH + 3)
        .setAlpha(0.8);
    this.attackLabel = label(ATTACK.x, ATTACK.y + 28, 'ATTACK');
    this.specialLabel = label(SPECIAL.x, SPECIAL.y + 24, 'SPECIAL');
    this.drawBase();

    const input = scene.input;
    input.on(Phaser.Input.Events.POINTER_DOWN, this.down);
    input.on(Phaser.Input.Events.POINTER_MOVE, this.move);
    input.on(Phaser.Input.Events.POINTER_UP, this.up);
    input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.up);
    input.on(Phaser.Input.Events.POINTER_DOWN_OUTSIDE, this.downOutside);
    // Phaser hears touch moves on the canvas only, so the bars need a listener of their own.
    window.addEventListener('touchmove', this.touchMove, { passive: true });
    // After the game has read input for the frame, forget presses it didn't read.
    scene.events.on(Phaser.Scenes.Events.POST_UPDATE, this.endFrame);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy);
    touch.reset();
    TouchControls.live += 1;
    log.info('touchui', 'created', { scene: scene.scene.key, live: TouchControls.live });
  }

  /** The fingers and held actions right now, for the diagnostics panel. Allocates, so call rarely. */
  diagState(): TouchDiagState {
    return {
      owners: Array.from(this.owners, ([id, control]) => ({ id, control })),
      held: HELD_ACTIONS.filter((a) => touch.isDown(a)),
      claims: this.claims,
    };
  }

  /**
   * Lets go of every finger and forgets which were idle. Call before the game pauses and when it
   * resumes. A finger that then moves on the joystick takes it. Jump and the buttons need a fresh
   * touch.
   * @param cause Why, for the diagnostics log.
   */
  releaseAll(cause: 'pause' | 'resume') {
    if (log.on('info')) {
      log.info('touchui', 'releaseAll', {
        cause,
        owners: this.owners.size,
        held: HELD_ACTIONS.filter((a) => touch.isDown(a)).join(','),
      });
    }
    this.owners.clear();
    this.dropJoystick();
    this.sync();
    touch.reset();
  }

  /** Hides the controls behind an overlay, and shows them again. */
  setVisible(isVisible: boolean) {
    for (const part of [this.under, this.base, this.over, this.attackLabel, this.specialLabel]) {
      part.setVisible(isVisible);
    }
  }

  private hit(p: Phaser.Input.Pointer): Control {
    if (within(p, MENU_BUTTON, MENU_BUTTON.r + MENU_REACH)) return 'menu';
    if (within(p, ATTACK, ATTACK.r + ATTACK_REACH)) return 'attack';
    if (within(p, SPECIAL, SPECIAL.ring + SPECIAL_REACH)) return 'special';
    if (inJoyZone(p)) return 'joy';
    return 'jump';
  }

  private down = (p: Phaser.Input.Pointer) => {
    this.claim(p, this.hit(p), false);
  };

  /** A finger that landed beside the game, not on the canvas. */
  private downOutside = (p: Phaser.Input.Pointer) => {
    if (!isBesideGame(p.x, p.y)) {
      // Should never happen. If it does, the controls still work and the log says so.
      log.warn('touchui', 'outside on canvas', { id: p.id });
      this.down(p);
      return;
    }
    // Slot 0 is the mouse. After a tap in a bar, Safari can send a made-up click there.
    if (p.id === 0) return;
    const c = barControl(p.x, p.y);
    if (c) this.claim(p, c, true);
  };

  private claim(p: Phaser.Input.Pointer, c: Control, isBar: boolean) {
    // A finger in the slot of the one with the joystick means that lift was never reported.
    if (p.id === this.joyId) this.dropJoystick();
    // SPECIAL fires on a new press only. A finger that lands while another holds it (a palm) is
    // one, so the release here is followed by the press in sync().
    if (c === 'special' && this.specialHeld) touch.set('special', false);
    let control: Control | 'idle' = c;
    if (c === 'joy') {
      // A finger on the game takes the joystick over. One from a bar only takes a free one.
      if (this.joyId === undefined || !isBar) this.takeJoystick(p.id, isBar);
      else control = 'idle';
    }
    this.owners.set(p.id, control);
    this.claims += 1;
    log.count('ctrl.claim');
    // Read now, not on the next panel tick, so the controls missed watchdog compares like with
    // like. Whichever of this and the diagnostics `POINTER_DOWN` handler runs first, the lag right
    // after a claim is at most 1, below the watchdog's threshold of 2.
    log.setCounter('ctrl.gameDownAtClaim', log.counter('phaser.gameDown'));
    // No coordinates: the control a finger hit is enough to see where it went.
    const data = { id: p.id, control, owners: this.owners.size };
    log.info('touchui', 'down', isBar && control !== 'idle' ? { ...data, bar: true } : data);
    if (control === 'joy') this.moveKnob(p);
    else if (control === 'menu') this.onMenu();
    this.sync();
  }

  private move = (p: Phaser.Input.Pointer) => {
    if (p.isDown) this.steer(p.id, p, p.downElement === this.scene.game.canvas);
  };

  /**
   * The moves Phaser drops: the finger started off the canvas, or is off it now. Phaser still
   * gives the finger its pointer, so it is found by the browser's touch identifier.
   */
  private touchMove = (e: TouchEvent) => {
    // A paused scene gets no input events from Phaser, so this listener does nothing either.
    if (!this.scene.input.isActive()) return;
    const pointers = this.scene.input.manager.pointers;
    for (const t of e.changedTouches) {
      // From 1: slot 0 is the mouse.
      for (let j = 1; j < pointers.length; j++) {
        const p = pointers[j];
        if (!p.active || p.identifier !== t.identifier) continue;
        const at = this.point;
        this.scene.scale.transformXY(t.pageX, t.pageY, at);
        const isFromGame = p.downElement === this.scene.game.canvas;
        if (!isFromGame || isBesideGame(at.x, at.y)) this.steer(p.id, at, isFromGame);
        break;
      }
    }
  };

  /**
   * Moves the knob for the finger with the joystick, or passes the joystick to this finger when it
   * moves inside the joystick's area (ADR 0016, Two fingers on the joystick).
   * @param isFromGame Whether the finger landed on the game, wherever it is now.
   */
  private steer(id: number, at: { x: number; y: number }, isFromGame: boolean) {
    if (id !== this.joyId) {
      const owner = this.owners.get(id);
      // Only a finger with no control can take it, or an idle one that landed on the game.
      if (owner !== undefined && !(owner === 'idle' && isFromGame)) return;
      if (!(isBesideGame(at.x, at.y) ? barControl(at.x, at.y) === 'joy' : inJoyZone(at))) return;
      // A finger on the game beats one from a bar. Otherwise the joystick has to be free.
      if (this.joyId !== undefined && !(isFromGame && this.isJoyFromBar)) {
        // A finger from a bar that found it taken stays idle until it lifts.
        if (!isFromGame) this.owners.set(id, 'idle');
        return;
      }
      this.takeJoystick(id, !isFromGame);
      if (log.on('debug')) log.debug('touchui', 'rejoin', { id });
    }
    this.moveKnob(at);
    this.sync();
  }

  /** Gives the joystick to a finger. The one that had it becomes idle. */
  private takeJoystick(id: number, isFromBar: boolean) {
    if (this.joyId !== undefined) this.owners.set(this.joyId, 'idle');
    this.owners.set(id, 'joy');
    this.joyId = id;
    this.isJoyFromBar = isFromBar;
  }

  /** Leaves the joystick free, with the knob in the middle. */
  private dropJoystick() {
    this.joyId = undefined;
    this.knobDx = 0;
    this.knobDy = 0;
  }

  private up = (p: Phaser.Input.Pointer) => {
    const c = this.owners.get(p.id);
    if (!c) {
      // An up for a finger nobody owns means its down was missed, or releaseAll let it go.
      log.info('touchui', 'up unowned', { id: p.id });
      return;
    }
    this.owners.delete(p.id);
    log.info('touchui', 'up', { id: p.id, control: c, owners: this.owners.size });
    if (p.id === this.joyId) this.dropJoystick();
    this.sync();
  };

  private moveKnob(p: { x: number; y: number }) {
    const k = clampKnob(p.x - JOY.x, p.y - JOY.y, JOY.r);
    this.knobDx = k.dx;
    this.knobDy = k.dy;
  }

  /** Turns finger positions into actions. Runs on touch events, not every frame. */
  private sync() {
    let joyHeld = false,
      attackHeld = false,
      specialHeld = false,
      jumpHeld = false;
    for (const c of this.owners.values()) {
      if (c === 'joy') joyHeld = true;
      else if (c === 'attack') attackHeld = true;
      else if (c === 'special') specialHeld = true;
      else if (c === 'jump') jumpHeld = true;
    }
    this.joyHeld = joyHeld;
    this.attackHeld = attackHeld;
    this.specialHeld = specialHeld;
    const joy = joystickActions(this.knobDx, this.knobDy, JOY.r);
    for (const a of JOY_ACTIONS) {
      touch.set(a, this.joyHeld && joy[a]);
      // Only the latest position of a finger that is still down counts, or a slide from left to right
      // within one slow frame would read as both. A lift keeps the press, so a flick counts (ADR 0018).
      if (this.joyHeld && !joy[a]) touch.pressed(a);
    }
    touch.set('attack', this.attackHeld);
    touch.set('special', this.specialHeld);
    touch.set('jump', jumpHeld);
  }

  private drawBase() {
    const g = this.base;
    g.fillStyle(NAVY, 0.35).fillCircle(JOY.x, JOY.y, JOY.r);
    g.lineStyle(3, WHITE, 0.35).strokeCircle(JOY.x, JOY.y, JOY.r);
    g.fillStyle(WHITE, 0.35);
    for (const [a, b, c] of ARROWS) g.fillTriangle(a.x, a.y, b.x, b.y, c.x, c.y);

    g.lineStyle(3, WHITE, 0.5).strokeCircle(ATTACK.x, ATTACK.y, ATTACK.r);
    g.lineStyle(5, WHITE, 0.9);
    g.lineBetween(ATTACK.x - 13, ATTACK.y + 9, ATTACK.x + 13, ATTACK.y - 17);
    g.lineBetween(ATTACK.x - 13, ATTACK.y - 7, ATTACK.x + 1, ATTACK.y + 7);

    g.lineStyle(6, NAVY, 0.6).strokeCircle(SPECIAL.x, SPECIAL.y, SPECIAL.ring);

    g.fillStyle(NAVY, 0.6).fillCircle(MENU_BUTTON.x, MENU_BUTTON.y, MENU_BUTTON.r);
    g.lineStyle(3, WHITE, 0.6).strokeCircle(MENU_BUTTON.x, MENU_BUTTON.y, MENU_BUTTON.r);
    g.fillStyle(WHITE, 0.9);
    for (const dy of [-8, 0, 8]) g.fillRect(MENU_BUTTON.x - 11, MENU_BUTTON.y + dy - 2, 22, 4);
  }

  /** Redraws the parts that change. Call once per frame with the scene time. */
  draw(t: number) {
    const progress = this.specialProgress(t);
    const ready = progress >= 1;
    if (ready && !this.wasReady) this.flashUntil = t + READY_FLASH_MS;
    this.wasReady = ready;

    const u = this.under.clear();
    u.fillStyle(0xe43b44, this.attackHeld ? 0.85 : 0.5).fillCircle(ATTACK.x, ATTACK.y, ATTACK.r);
    if (ready) {
      const pulse = 0.5 + 0.5 * Math.sin(t / PULSE_DIVISOR_MS);
      const flash = t < this.flashUntil ? (this.flashUntil - t) / READY_FLASH_MS : 0;
      u.fillStyle(GOLD, 0.12 + 0.18 * pulse + 0.4 * flash).fillCircle(
        SPECIAL.x,
        SPECIAL.y,
        SPECIAL.ring + 8 + 6 * pulse + 10 * flash,
      );
    }
    const specialAlpha = this.specialHeld ? 0.9 : ready ? 0.65 : 0.45;
    u.fillStyle(ready ? 0x3978a8 : 0x262b44, specialAlpha).fillCircle(
      SPECIAL.x,
      SPECIAL.y,
      SPECIAL.r,
    );

    const o = this.over.clear();
    const kx = JOY.x + this.knobDx,
      ky = JOY.y + this.knobDy;
    o.fillStyle(GOLD, this.joyHeld ? 0.8 : 0.5).fillCircle(kx, ky, JOY.knob);
    o.lineStyle(3, NAVY, 0.6).strokeCircle(kx, ky, JOY.knob);
    o.lineStyle(6, ready ? GOLD : GREY, ready ? 1 : 0.8);
    o.beginPath()
      .arc(SPECIAL.x, SPECIAL.y, SPECIAL.ring, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress)
      .strokePath();
    o.fillStyle(ready ? GOLD : GREY, ready ? 1 : 0.6).fillPoints(STAR, true);
    this.specialLabel.setAlpha(ready ? 0.95 : 0.5);
  }

  private endFrame = () => {
    touch.endFrame();
  };

  private destroy = () => {
    const input = this.scene.input;
    input.off(Phaser.Input.Events.POINTER_DOWN, this.down);
    input.off(Phaser.Input.Events.POINTER_MOVE, this.move);
    input.off(Phaser.Input.Events.POINTER_UP, this.up);
    input.off(Phaser.Input.Events.POINTER_UP_OUTSIDE, this.up);
    input.off(Phaser.Input.Events.POINTER_DOWN_OUTSIDE, this.downOutside);
    window.removeEventListener('touchmove', this.touchMove);
    this.scene.events.off(Phaser.Scenes.Events.POST_UPDATE, this.endFrame);
    // No listener count here: Phaser's input plugin removes all its listeners on SHUTDOWN before
    // this runs, so the count would always read 0 and look clean whatever happened.
    if (log.on('info')) {
      log.info('touchui', 'destroyed', { scene: this.scene.scene.key, owners: this.owners.size });
    }
    TouchControls.live -= 1;
    // Forget every finger when the scene shuts down, as docs/spec/privacy.md says.
    this.owners.clear();
    this.dropJoystick();
    touch.reset();
  };
}
