// Boot, title, character select, pause, game over and victory screens.
import Phaser from 'phaser';
import type { CharId, Difficulty, MapId } from '../constants';
import {
  BOSS_LEVEL,
  CHARACTERS,
  MAP_TITLES,
  FINAL_MAP,
  DIFFICULTIES,
  FONT,
  H,
  MAP_NAMES,
  W,
  charById,
} from '../constants';
import { MENU_WORLDS, generateArt, useWorldArt } from '../art';
import { log } from '../log';
import { clearProgress, loadProgress, saveProgress } from '../save';
import { gameOverChoices } from '../game/map-select';
import type { GameOverChoice } from '../game/map-select';
import { keyboardOf, keysLabel, loadBindings, moveLabel } from '../controls';
import { sfx } from '../sfx';
import { gameSceneOf } from './GameScene';
import { tapZone } from '../ui/tap';
import { TAP_MIN, otherFingerDown, touchOnly } from '../touch';

export const style = (
  size: number,
  color = '#ffffff',
  extra: Phaser.Types.GameObjects.Text.TextStyle = {},
) => ({
  fontFamily: FONT,
  fontSize: `${size}px`,
  fontStyle: 'bold',
  color,
  stroke: '#1a1a2e',
  strokeThickness: Math.max(3, size / 5),
  ...extra,
});

const C = Phaser.Input.Keyboard.KeyCodes;

/**
 * Adds a key for a menu or prompt that reads it with `JustDown`. A key held since before the screen
 * opened does nothing until it is pressed again.
 */
function menuKey(scene: Phaser.Scene, code: number) {
  const key = keyboardOf(scene).addKey(code);
  // Each screen gets new Key objects, so the browser's repeat of a held key looks like a first press
  // to Phaser. It is read and thrown away as it arrives, which leaves no JustDown to fire later and
  // keeps a real press that is followed by repeats in the same frame.
  key.on('down', () => {
    if (key.originalEvent.repeat) Phaser.Input.Keyboard.JustDown(key);
  });
  return key;
}

/** Shared keyboard helper: arrows/WASD to move, Enter/Space to confirm, Esc to go back. */
export function menuKeys(scene: Phaser.Scene) {
  const k = (c: number) => menuKey(scene, c);
  const keys = {
    up: [k(C.UP), k(C.W)],
    down: [k(C.DOWN), k(C.S)],
    left: [k(C.LEFT), k(C.A)],
    right: [k(C.RIGHT), k(C.D)],
    ok: [k(C.ENTER), k(C.SPACE)],
    back: [k(C.ESC)],
  };
  // Every key of the action is read before deciding, or a second key pressed in the same frame
  // would still count on the next one.
  return (name: keyof typeof keys) =>
    keys[name].map((key) => Phaser.Input.Keyboard.JustDown(key)).some(Boolean);
}

export function backdrop(scene: Phaser.Scene, map: MapId = 'desert') {
  scene.add.image(0, 0, `bg_${map}_sky`).setOrigin(0);
  scene.add.image(0, 0, `bg_${map}_far`).setOrigin(0);
  scene.add.image(0, 0, `bg_${map}_near`).setOrigin(0);
  scene.add.rectangle(0, 0, W, H, 0x0b0b16, 0.45).setOrigin(0);
}

/** 0 is YES and 1 is NO in the two-button prompts. */
type YesNo = 0 | 1;

/**
 * Title screen positions. On touch the rows are TAP_MIN apart so each is a full finger target,
 * which pushes the title and heroes up to make room.
 */
const TITLE_KEYBOARD = { presentsY: 70, titleY: 130, heroesY: 220, rowsTop: 268, rowStep: 31 };
const TITLE_TOUCH = { presentsY: 22, titleY: 62, heroesY: 150, rowsTop: 214, rowStep: TAP_MIN };
const TITLE_ROW_W = 560;

/** Extra reach around a drawn button's frame, so a thumb landing just outside it still counts. */
const TAP_PAD = 16;

/** RESET PROGRESS prompt layout, as offsets from the centre of the screen. */
const RESET_PROMPT = {
  panelW: 560,
  panelH: 240,
  questionDy: -60,
  buttonDy: 40,
  buttonDx: 130,
  buttonW: 220,
  hintDy: 100,
};

/** Centre line of the hero cards on the Select screen. */
const CARD_Y = 190;

/** Touch button height: TAP_MIN plus a little room for the frame. */
const BUTTON_H = 64;
const BUTTON_STROKE = 3;
const BUTTON_EDGE = 0x5a6988;
const BUTTON_PRESSED = 0xfee761;

/** A framed button for touch screens. The tap area is at least TAP_MIN in both directions. */
export function tapButton(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  fn: () => void,
  w = 300,
  h = BUTTON_H,
) {
  const box = scene.add
    .rectangle(x, y, w, h, 0x1a1a2e, 0.92)
    .setStrokeStyle(BUTTON_STROKE, BUTTON_EDGE);
  const text = scene.add.text(x, y, label, style(20)).setOrigin(0.5);
  const zone = tapZone(scene, x, y, w, h, fn, {
    label,
    onPress: () => box.setStrokeStyle(BUTTON_STROKE + 1, BUTTON_PRESSED),
    onRelease: () => box.setStrokeStyle(BUTTON_STROKE, BUTTON_EDGE),
  });
  return { box, text, zone };
}

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }
  create() {
    const start = performance.now();
    generateArt(this);
    log.info('scene', 'boot art', {
      ms: Math.round(performance.now() - start),
      textures: this.textures.getTextureKeys().length,
    });
    // Developer shortcut (dev server only, removed from production builds):
    // ?map=tundra&level=6&char=santa&diff=hard (level 6 is the boss)
    const params = import.meta.env.DEV ? new URLSearchParams(window.location.search) : null;
    const isKing = params?.get('map') === FINAL_MAP;
    if (params && (isKing || params.get('level'))) {
      this.scene.start('Game', {
        // Dev server only, so these values are not validated.
        map: (params.get('map') ?? 'desert') as MapId,
        // King Karrot's map is only a boss arena.
        level: isKing ? BOSS_LEVEL : Number(params.get('level')),
        character: (params.get('char') ?? 'ant') as CharId,
        difficulty: (params.get('diff') ?? 'normal') as Difficulty,
        cleared: loadProgress()?.cleared ?? [],
      });
      return;
    }
    this.scene.start('Title');
  }
}

export class TitleScene extends Phaser.Scene {
  private items: { key: string; label: string; text: Phaser.GameObjects.Text }[] = [];
  private index = 0;
  private difficulty: Difficulty = 'normal';
  private pressed!: ReturnType<typeof menuKeys>;
  /** The RESET PROGRESS question while it is open. NO is selected first. */
  private resetPrompt: { parts: Phaser.GameObjects.GameObject[]; choice: YesNo } | null = null;
  private resetButtons: { box: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }[] =
    [];

  constructor() {
    super('Title');
  }

  init() {
    this.resetPrompt = null;
    this.resetButtons = [];
  }

  create() {
    const save = loadProgress();
    this.difficulty = save?.difficulty ?? 'normal';
    useWorldArt(this, MENU_WORLDS);
    backdrop(this, 'desert');
    // Right half of the title screen shows the tundra
    for (const k of ['sky', 'far', 'near'])
      this.add
        .image(0, 0, `bg_tundra_${k}`)
        .setOrigin(0)
        .setCrop(W / 2, 0, W / 2, H);
    this.add.rectangle(W / 2, 0, W / 2, H, 0x0b0b16, 0.45).setOrigin(0);
    const layout = touchOnly ? TITLE_TOUCH : TITLE_KEYBOARD;
    this.add
      .text(W / 2, layout.presentsY, 'BUBBA GAMES PRESENTS', style(18, '#c0cbdc'))
      .setOrigin(0.5);
    const title = this.add
      .text(W / 2, layout.titleY, 'BIOMEBOUND', style(56, '#fee761', { strokeThickness: 10 }))
      .setOrigin(0.5);
    this.tweens.add({
      targets: title,
      y: layout.titleY + 8,
      yoyo: true,
      repeat: -1,
      duration: 1200,
      ease: 'Sine.inOut',
    });
    CHARACTERS.forEach((c, i) => {
      const s = this.add.image(W / 2 - 250 + i * 100, layout.heroesY, `${c.id}_0`).setScale(1.3);
      this.tweens.add({
        targets: s,
        y: layout.heroesY - 8,
        yoyo: true,
        repeat: -1,
        duration: 400 + i * 60,
        ease: 'Sine.inOut',
      });
    });

    this.items = [];
    const opts: [string, string][] = [];
    if (save) {
      let where = 'MAP SELECT';
      if (save.map === FINAL_MAP) where = MAP_NAMES[save.map];
      else if (save.map && save.level)
        where = `${MAP_NAMES[save.map]} ${save.level === BOSS_LEVEL ? 'BOSS' : `LEVEL ${save.level}`}`;
      opts.push(['continue', `CONTINUE  (${where}, ${charById(save.character).name})`]);
    }
    opts.push(['new', 'NEW GAME'], ['diff', '']);
    if (!touchOnly) opts.push(['controls', 'CONTROLS']); // key rebinding only matters with a keyboard
    opts.push(['sound', '']);
    if (save) opts.push(['reset', 'RESET PROGRESS']);
    opts.forEach(([key, label], i) => {
      const y = layout.rowsTop + i * layout.rowStep;
      const text = this.add.text(W / 2, y, label, style(21)).setOrigin(0.5);
      this.items.push({ key, label, text });
      if (touchOnly) {
        // Fixed full-width rows: the DIFFICULTY and SOUND labels are filled in later, so the
        // text's own width at this point is no guide to the tap area.
        tapZone(this, W / 2, y, TITLE_ROW_W, layout.rowStep, () => {
          if (this.resetPrompt) return;
          this.index = i;
          this.activate(key);
        });
      }
    });
    this.index = 0;
    const kb = loadBindings();
    const L = (a: Parameters<typeof keysLabel>[1]) => keysLabel(kb, a);
    if (touchOnly) {
      this.add
        .text(
          W / 2,
          H - 46,
          'JOYSTICK: MOVE    TAP ANYWHERE: JUMP    ATTACK and SPECIAL buttons: bottom right',
          style(13, '#c0cbdc'),
        )
        .setOrigin(0.5);
      this.add
        .text(
          W / 2,
          H - 24,
          'Push the joystick up while attacking to aim upward.  Menu button: top right.',
          style(13, '#8b9bb4'),
        )
        .setOrigin(0.5);
    } else {
      this.add
        .text(
          W / 2,
          H - 52,
          `MOVE: ${moveLabel(kb)}    JUMP: ${L('jump')}    ATTACK: ${L('attack')}    SPECIAL: ${L('special')}    PAUSE: ${L('pause')}    SOUND: ${L('mute')}`,
          style(13, '#c0cbdc'),
        )
        .setOrigin(0.5);
      this.add
        .text(
          W / 2,
          H - 28,
          `Hold ${L('aim')} while attacking to aim upward.  Change keys in CONTROLS.`,
          style(13, '#8b9bb4'),
        )
        .setOrigin(0.5);
    }
    this.pressed = menuKeys(this);
    this.refresh();
  }

  private refresh() {
    this.items.forEach((it, i) => {
      let label = it.label;
      if (it.key === 'diff') label = `DIFFICULTY:  < ${DIFFICULTIES[this.difficulty].label} >`;
      if (it.key === 'sound') label = `SOUND: ${sfx.isMuted() ? 'OFF' : 'ON'}`;
      const sel = i === this.index;
      it.text
        .setText(sel ? `> ${label} <` : label)
        .setColor(sel ? '#fee761' : '#ffffff')
        .setScale(sel ? 1.08 : 1);
    });
  }

  private cycleDifficulty(step: number) {
    const order: Difficulty[] = ['easy', 'normal', 'hard'];
    this.difficulty = order[(order.indexOf(this.difficulty) + step + 3) % 3];
    sfx.select();
  }

  update() {
    const item = this.items[this.index];
    const up = this.pressed('up'),
      down = this.pressed('down'),
      left = this.pressed('left'),
      right = this.pressed('right'),
      ok = this.pressed('ok'),
      back = this.pressed('back');
    if (this.resetPrompt) {
      this.updateResetPrompt(left || right, ok, back);
      return;
    }
    if (up) {
      this.index = (this.index + this.items.length - 1) % this.items.length;
      sfx.select();
    }
    if (down) {
      this.index = (this.index + 1) % this.items.length;
      sfx.select();
    }
    if (item.key === 'diff' && (left || right)) this.cycleDifficulty(left ? -1 : 1);
    if (ok) {
      this.activate(item.key);
      return;
    }
    if (up || down || left || right) this.refresh();
  }

  /** Run a menu item, chosen with ENTER or by tapping it. */
  private activate(key: string) {
    sfx.confirm();
    const save = loadProgress();
    switch (key) {
      case 'continue':
        if (save?.map === FINAL_MAP)
          this.scene.start('Select', {
            mode: 'final',
            current: save.character,
            difficulty: this.difficulty,
            cleared: save.cleared,
          });
        else if (save?.map && save.level)
          this.scene.start('Game', {
            map: save.map,
            level: save.level,
            character: save.character,
            difficulty: this.difficulty,
            cleared: save.cleared,
          });
        // A save on map select (or a version 1 save migrated to one) opens map select.
        else if (save)
          this.scene.start('MapSelect', {
            mode: 'return',
            character: save.character,
            difficulty: this.difficulty,
            cleared: save.cleared,
          });
        return;
      case 'new':
        this.scene.start('Select', { mode: 'new', difficulty: this.difficulty });
        return;
      case 'diff':
        this.cycleDifficulty(1);
        break;
      case 'sound':
        sfx.toggleMute();
        break;
      case 'controls':
        this.scene.start('Controls');
        return;
      case 'reset':
        this.openResetPrompt();
        return;
    }
    this.refresh();
  }

  private updateResetPrompt(toggle: boolean, ok: boolean, back: boolean) {
    const prompt = this.resetPrompt;
    if (!prompt) return;
    if (back) {
      this.answerReset(false);
      return;
    }
    if (ok) {
      this.answerReset(prompt.choice === 0);
      return;
    }
    if (toggle) {
      prompt.choice = prompt.choice === 0 ? 1 : 0;
      sfx.select();
      this.drawResetButtons();
    }
  }

  /** Asks before erasing the save. Erasing can't be undone, so NO is the default answer. */
  private openResetPrompt() {
    const parts: Phaser.GameObjects.GameObject[] = [];
    const add = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      parts.push(o);
      return o;
    };
    // The dim layer takes taps so the Title rows underneath can't be pressed through it.
    add(this.add.rectangle(0, 0, W, H, 0x0b0b16, 0.7).setOrigin(0).setInteractive());
    const P = RESET_PROMPT;
    add(
      this.add
        .rectangle(W / 2, H / 2, P.panelW, P.panelH, 0x262b44, 0.97)
        .setStrokeStyle(4, 0xfee761),
    );
    add(
      this.add
        .text(
          W / 2,
          H / 2 + P.questionDy,
          'Erase your saved progress?\nThis cannot be undone.',
          style(22, '#ffffff', { align: 'center' }),
        )
        .setOrigin(0.5),
    );
    this.resetButtons = [];
    (['YES, ERASE', 'NO, KEEP IT'] as const).forEach((t, i) => {
      const x = W / 2 + (i === 0 ? -P.buttonDx : P.buttonDx);
      const y = H / 2 + P.buttonDy;
      const box = add(
        this.add.rectangle(x, y, P.buttonW, BUTTON_H, 0x1a1a2e).setStrokeStyle(3, BUTTON_EDGE),
      );
      const label = add(this.add.text(x, y, t, style(18)).setOrigin(0.5));
      this.resetButtons.push({ box, label });
      if (touchOnly)
        add(
          tapZone(this, x, y, P.buttonW, BUTTON_H, (p) => {
            const erase = i === 0;
            // Erasing can't be undone. A palm or second finger on the screen makes YES a likely
            // slip, so it only counts when this is the only finger down (docs/spec/controls.md).
            if (erase && otherFingerDown(this.input.manager.pointers, p.id)) return;
            this.answerReset(erase);
          }),
        );
    });
    if (!touchOnly) {
      add(
        this.add
          .text(
            W / 2,
            H / 2 + P.hintDy,
            'LEFT / RIGHT and ENTER    ESC to keep',
            style(14, '#c0cbdc'),
          )
          .setOrigin(0.5),
      );
    }
    this.resetPrompt = { parts, choice: 1 };
    this.drawResetButtons();
  }

  private drawResetButtons() {
    const choice = this.resetPrompt?.choice;
    this.resetButtons.forEach(({ box, label }, i) => {
      const sel = i === choice;
      box.setStrokeStyle(sel ? 4 : 3, sel ? BUTTON_PRESSED : BUTTON_EDGE);
      label.setColor(sel ? '#fee761' : '#ffffff');
    });
  }

  private answerReset(erase: boolean) {
    if (!this.resetPrompt) return;
    sfx.confirm();
    if (erase) {
      clearProgress();
      this.scene.restart();
      return;
    }
    this.resetPrompt.parts.forEach((o) => {
      o.destroy();
    });
    this.resetPrompt = null;
    this.resetButtons = [];
  }
}

/**
 * Why hero select is open: a new game, the gold power-up's switch over a paused level, or the
 * choice before each attempt at the final fight (ADR 0014, amendment 11).
 */
type SelectData = { difficulty: Difficulty } & (
  | { mode: 'new' }
  | { mode: 'switch'; current: CharId }
  | { mode: 'final'; current: CharId; cleared: readonly MapId[]; score?: number }
);

/** The heading above the hero cards and the hint below them, in each mode. */
const SELECT_TEXT: Record<
  SelectData['mode'],
  { title: string; subtitle: string; keyboardHint: string; touchHint: string }
> = {
  new: {
    title: 'CHOOSE YOUR HERO',
    subtitle: 'You keep this hero from world to world. A gold power-up lets you switch.',
    keyboardHint: 'LEFT / RIGHT to choose    ENTER to start    ESC to go back',
    touchHint: 'Tap a hero, then tap it again to start',
  },
  switch: {
    title: 'CHOOSE YOUR NEW HERO',
    subtitle: 'You keep your life bar and lives. Take your time.',
    keyboardHint: 'LEFT / RIGHT to choose    ENTER to confirm    ESC to keep your current hero',
    touchHint: 'Tap a hero, then tap it again to switch',
  },
  final: {
    title: 'ONE LAST FIGHT. CHOOSE YOUR HERO',
    subtitle: 'You start with a full life bar and full lives. Take your time.',
    keyboardHint: 'LEFT / RIGHT to choose    ENTER to start    ESC to go to the title',
    touchHint: 'Tap the highlighted hero to start, or tap another to pick it',
  },
};

/**
 * The final fight's hero select follows a boss fight, and Space is both jump and confirm, so a
 * confirm this soon after the screen opens is taken as a player still jumping.
 */
const FINAL_CONFIRM_DELAY_MS = 500;

export class SelectScene extends Phaser.Scene {
  private index = 0;
  private data2!: SelectData;
  private cards: Phaser.GameObjects.Container[] = [];
  private cardFrames: Phaser.GameObjects.Rectangle[] = [];
  private info!: Phaser.GameObjects.Text;
  private bars!: Phaser.GameObjects.Graphics;
  private pressed!: ReturnType<typeof menuKeys>;
  /** Gold power-up flow: first ask whether to switch at all, then show the heroes. */
  private step: 'confirm' | 'choose' = 'choose';
  private chooser: Phaser.GameObjects.GameObject[] = [];
  private confirmUi: Phaser.GameObjects.GameObject[] = [];
  private yesNo = 0; // 0 = yes, 1 = no
  /** False while a confirm would be too soon after the final fight's hero select opened. */
  private confirmReady = true;
  private buttons: { box: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }[] = [];
  private yKey!: Phaser.Input.Keyboard.Key;
  private binds = loadBindings();
  private nKey!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('Select');
  }

  init(data: SelectData) {
    this.data2 = data;
    this.index = data.mode === 'new' ? 0 : CHARACTERS.findIndex((c) => c.id === data.current);
    this.confirmReady = data.mode !== 'final';
    this.step = data.mode === 'switch' ? 'confirm' : 'choose';
    this.binds = loadBindings();
    this.yesNo = 0;
    this.chooser = [];
    this.cardFrames = [];
    this.confirmUi = [];
    this.buttons = [];
  }

  create() {
    const sw = this.data2.mode === 'switch';
    if (sw) this.add.rectangle(0, 0, W, H, 0x0b0b16, 0.93).setOrigin(0);
    else {
      // The final fight's screen draws only its backdrop's world, to save memory on every retry.
      useWorldArt(this, this.data2.mode === 'final' ? ['desert'] : MENU_WORLDS);
      backdrop(this, 'desert');
    }
    if (this.data2.mode === 'final') {
      log.info('scene', 'final select open', { hero: this.data2.current });
      this.time.delayedCall(FINAL_CONFIRM_DELAY_MS, () => {
        this.confirmReady = true;
      });
    }
    const text = SELECT_TEXT[this.data2.mode];
    const current = this.data2.mode === 'new' ? undefined : this.data2.current;
    const track = <T extends Phaser.GameObjects.GameObject>(o: T) => {
      this.chooser.push(o);
      return o;
    };
    track(this.add.text(W / 2, 40, text.title, style(30, '#fee761')).setOrigin(0.5));
    track(this.add.text(W / 2, 76, text.subtitle, style(14, '#c0cbdc')).setOrigin(0.5));
    this.cards = CHARACTERS.map((c, i) => {
      const x = 95 + i * 154;
      const box = this.add.rectangle(0, 0, 136, 150, 0x1a1a2e, 0.85).setStrokeStyle(3, 0x5a6988);
      this.cardFrames[i] = box;
      if (touchOnly) {
        track(
          tapZone(this, x, CARD_Y, box.width, box.height, () => {
            this.tapHero(i);
          }),
        );
      }
      const img = this.add.image(0, -14, `${c.id}_big`).setScale(0.75);
      const name = this.add
        .text(0, 54, c.name + (c.id === current ? ' (NOW)' : ''), style(16))
        .setOrigin(0.5);
      return track(this.add.container(x, CARD_Y, [box, img, name]));
    });
    this.bars = track(this.add.graphics());
    this.info = track(
      this.add.text(
        70,
        290,
        '',
        style(16, '#ffffff', { lineSpacing: 6, wordWrap: { width: 820 } }),
      ),
    );
    const hint = touchOnly ? text.touchHint : text.keyboardHint;
    track(this.add.text(W / 2, H - 14, hint, style(14, '#c0cbdc')).setOrigin(0.5));
    if (touchOnly) {
      const back = tapButton(
        this,
        92,
        40,
        sw ? 'KEEP' : 'BACK',
        () => {
          this.goBack();
        },
        130,
      );
      track(back.box);
      track(back.text);
      track(back.zone);
    }
    this.pressed = menuKeys(this);
    this.yKey = menuKey(this, C.Y);
    this.nKey = menuKey(this, C.N);
    if (sw) this.buildConfirm();
    this.showStep();
    this.refresh();
  }

  private buildConfirm() {
    if (this.data2.mode !== 'switch') return;
    const cur = charById(this.data2.current);
    const ui = <T extends Phaser.GameObjects.GameObject>(o: T): T => {
      this.confirmUi.push(o);
      return o;
    };
    ui(this.add.rectangle(W / 2, H / 2, 640, 330, 0x262b44, 0.98).setStrokeStyle(4, 0xfee761));
    ui(this.add.image(W / 2 - 230, H / 2 - 95, 'pw_gold').setScale(2));
    ui(
      this.add.text(W / 2 + 20, H / 2 - 110, 'GOLD POWER-UP!', style(34, '#fee761')).setOrigin(0.5),
    );
    ui(
      this.add
        .text(
          W / 2,
          H / 2 - 40,
          `Do you want to switch your hero?\nYou are playing as ${cur.name}.`,
          style(20, '#ffffff', { align: 'center' }),
        )
        .setOrigin(0.5),
    );
    ui(this.add.image(W / 2, H / 2 + 10, `${cur.id}_0`));
    ['YES, SWITCH', 'NO, KEEP ' + cur.name].forEach((t, i) => {
      const x = W / 2 + (i === 0 ? -150 : 150);
      const box = ui(
        this.add.rectangle(x, H / 2 + 80, 260, BUTTON_H, 0x1a1a2e).setStrokeStyle(3, 0x5a6988),
      );
      const label = ui(this.add.text(x, H / 2 + 80, t, style(18)).setOrigin(0.5));
      this.buttons.push({ box, label });
      if (touchOnly) {
        ui(
          tapZone(this, x, H / 2 + 80, box.width + TAP_PAD, box.height + TAP_PAD, () => {
            this.yesNo = i;
            this.drawButtons();
            this.answerSwitch(i === 0);
          }),
        );
      }
    });
    ui(
      this.add
        .text(
          W / 2,
          H / 2 + 135,
          touchOnly ? 'Tap YES or NO' : 'LEFT / RIGHT and ENTER, or press Y / N',
          style(14, '#c0cbdc'),
        )
        .setOrigin(0.5),
    );
    this.drawButtons();
  }

  private drawButtons() {
    this.buttons.forEach((b, i) => {
      const sel = i === this.yesNo;
      b.box.setStrokeStyle(sel ? 5 : 3, sel ? 0xfee761 : 0x5a6988);
      b.label.setColor(sel ? '#fee761' : '#ffffff');
    });
  }

  private showStep() {
    const confirm = this.step === 'confirm';
    this.confirmUi.forEach((o) =>
      (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(confirm),
    );
    this.chooser.forEach((o) =>
      (o as unknown as Phaser.GameObjects.Components.Visible).setVisible(!confirm),
    );
  }

  /** Close the gold power-up overlay and return to the game. */
  private finishSwitch(id?: CharId) {
    sfx.confirm();
    gameSceneOf(this).finishGoldSwitch(id);
    this.scene.stop();
    this.scene.resume('Game');
  }

  private refresh() {
    const c = CHARACTERS[this.index];
    this.cards.forEach((card, i) => {
      const box = this.cardFrames[i];
      const sel = i === this.index;
      box.setStrokeStyle(sel ? 5 : 3, sel ? 0xfee761 : 0x5a6988);
      card.setScale(sel ? 1.08 : 1);
      card.setY(sel ? 184 : 190);
    });
    const g = this.bars;
    g.clear();
    const stats: [string, number][] = [
      ['SPEED', c.speed],
      ['JUMP', c.jump],
      ['ATTACK', c.attack],
    ];
    stats.forEach(([, v], i) => {
      for (let p = 0; p < 5; p++) {
        g.fillStyle(p < v ? 0xfee761 : 0x3a4466).fillRect(190 + p * 34, 296 + i * 28, 28, 16);
        g.lineStyle(2, 0x1a1a2e).strokeRect(190 + p * 34, 296 + i * 28, 28, 16);
      }
    });
    const isFinal = this.data2.mode === 'final';
    const extra = [
      c.iceSpeed ? `Speed on ice: ${c.iceSpeed}` : '',
      c.waterSpeed ? `Speed in water: ${c.waterSpeed}` : '',
    ]
      .filter(Boolean)
      .join('.  ');
    // The final arena has no ice or water, so the speed notes are left off there.
    const blurb = isFinal ? (c.finalBlurb ?? c.blurb) : c.blurb + (extra ? `  ${extra}.` : '');
    // Strong and weak worlds don't count in the final fight, so listing them would mislead.
    const affinity = isFinal
      ? 'No hero is strong or weak in this fight.'
      : `Strong in: ${c.strong.map((m) => MAP_TITLES[m]).join(', ')}.   Weak in: ${c.weak.map((m) => MAP_TITLES[m]).join(', ')}.`;
    this.info.setText(
      [
        'SPEED',
        'JUMP',
        'ATTACK',
        '',
        // Touch players use the on-screen buttons, so key names would only confuse them.
        touchOnly
          ? `ATTACK:  ${c.attackName}`
          : `ATTACK [${keysLabel(this.binds, 'attack')}]:  ${c.attackName}`,
        touchOnly
          ? `SPECIAL:  ${c.specialName}`
          : `SPECIAL [${keysLabel(this.binds, 'special')}]:  ${c.specialName}`,
        blurb,
        affinity,
      ].join('\n'),
    );
    this.info.setLineSpacing(6);
    this.info.setY(292);
  }

  update() {
    if (this.step === 'confirm') {
      // Read each key once per frame: JustDown is consumed when it is checked.
      const left = this.pressed('left'),
        right = this.pressed('right'),
        ok = this.pressed('ok'),
        back = this.pressed('back');
      const yKey = Phaser.Input.Keyboard.JustDown(this.yKey),
        nKey = Phaser.Input.Keyboard.JustDown(this.nKey);
      if (left || right) {
        this.yesNo = 1 - this.yesNo;
        sfx.select();
        this.drawButtons();
      }
      const yes = yKey || (ok && this.yesNo === 0);
      const no = nKey || back || (ok && this.yesNo === 1);
      if (yes) this.answerSwitch(true);
      else if (no) this.answerSwitch(false);
      return;
    }
    const left = this.pressed('left'),
      right = this.pressed('right'),
      ok = this.pressed('ok'),
      back = this.pressed('back');
    if (left) {
      this.index = (this.index + CHARACTERS.length - 1) % CHARACTERS.length;
      sfx.select();
      this.refresh();
    }
    if (right) {
      this.index = (this.index + 1) % CHARACTERS.length;
      sfx.select();
      this.refresh();
    }
    if (back) {
      this.goBack();
      return;
    }
    if (ok) this.chooseHero();
  }

  private answerSwitch(yes: boolean) {
    if (this.step !== 'confirm') return;
    if (yes) {
      sfx.confirm();
      this.step = 'choose';
      this.showStep();
      this.refresh();
    } else this.finishSwitch();
  }

  /** A tap on the picked hero starts, and a tap on another picks it. */
  private tapHero(i: number) {
    if (this.step !== 'choose') return;
    if (i === this.index) {
      this.chooseHero();
      return;
    }
    this.index = i;
    sfx.select();
    this.refresh();
  }

  private goBack() {
    // Only the gold switch has a game to return to. The other modes write nothing on the way out.
    if (this.data2.mode === 'switch') this.finishSwitch();
    else this.scene.start('Title');
  }

  private chooseHero() {
    const id = CHARACTERS[this.index].id;
    if (this.data2.mode === 'new') {
      sfx.confirm();
      this.scene.start('MapSelect', {
        mode: 'new',
        character: id,
        difficulty: this.data2.difficulty,
        cleared: [],
      });
    } else if (this.data2.mode === 'final') {
      if (!this.confirmReady) return;
      sfx.confirm();
      const { current, difficulty, cleared, score } = this.data2;
      log.info('scene', 'final hero', { hero: id, kept: id === current });
      this.scene.start('Game', {
        map: FINAL_MAP,
        level: BOSS_LEVEL,
        character: id,
        difficulty,
        cleared,
        score,
      });
    } else this.finishSwitch(id);
  }
}

export class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }
  create() {
    this.add.rectangle(0, 0, W, H, 0x0b0b16, 0.7).setOrigin(0);
    this.add.text(W / 2, H / 2 - 70, 'PAUSED', style(48, '#fee761')).setOrigin(0.5);
    const resume = () => {
      this.scene.stop();
      this.scene.resume('Game');
    };
    const quit = () => {
      this.scene.stop('Game');
      this.scene.start('Title');
    };
    if (touchOnly) {
      tapButton(this, W / 2, H / 2 + 10, 'RESUME', resume);
      const snd = tapButton(this, W / 2, H / 2 + 76, '', () => {
        sfx.toggleMute();
        label();
      });
      const label = () => snd.text.setText(`SOUND: ${sfx.isMuted() ? 'OFF' : 'ON'}`);
      label();
      tapButton(this, W / 2, H / 2 + 142, 'RETURN TO TITLE', quit);
      return;
    }
    const sound = this.add.text(W / 2, H / 2 + 50, '', style(18)).setOrigin(0.5);
    const b = loadBindings();
    const quitKey = [...b.pause, ...b.mute].includes(C.X) ? C.BACKSPACE : C.X;
    const draw = () =>
      sound.setText(
        `${keysLabel(b, 'pause')} - RESUME     ${keysLabel(b, 'mute')} - SOUND ${sfx.isMuted() ? 'OFF' : 'ON'}     ${quitKey === C.X ? 'X' : 'BACKSPACE'} - QUIT TO TITLE`,
      );
    draw();
    const kb = keyboardOf(this);
    // The pause key is often still held when this screen opens. Its repeats must not close it.
    const onPress = (code: number, act: () => void) =>
      kb.addKey(code).on('down', (_key: Phaser.Input.Keyboard.Key, ev: KeyboardEvent) => {
        if (!ev.repeat) act();
      });
    b.pause.forEach((code) => code !== null && onPress(code, resume));
    onPress(C.ESC, resume);
    b.mute.forEach(
      (code) =>
        code !== null &&
        onPress(code, () => {
          sfx.toggleMute();
          draw();
        }),
    );
    onPress(quitKey, quit);
  }
}

const GAME_OVER_LABELS: Record<GameOverChoice, string> = {
  again: 'TRY AGAIN',
  select: 'MAP SELECT',
  title: 'BACK TO TITLE',
};

interface GameOverData {
  map: MapId;
  character: CharId;
  difficulty: Difficulty;
  score: number;
  cleared: readonly MapId[];
}

export class GameOverScene extends Phaser.Scene {
  private pressed!: ReturnType<typeof menuKeys>;
  private info!: GameOverData;
  private choices: GameOverChoice[] = [];
  private rows: Phaser.GameObjects.Text[] = [];
  private index = 0;
  constructor() {
    super('GameOver');
  }
  update() {
    const up = this.pressed('up'),
      down = this.pressed('down'),
      ok = this.pressed('ok'),
      back = this.pressed('back');
    if (up || down) {
      const n = this.choices.length;
      this.index = (this.index + (down ? 1 : n - 1)) % n;
      sfx.select();
      this.drawRows();
    }
    if (back) this.choose('title');
    else if (ok) this.choose(this.choices[this.index]);
  }
  create(data: GameOverData) {
    this.info = data;
    this.choices = gameOverChoices(data.map);
    this.index = 0;
    this.rows = [];
    useWorldArt(this, [data.map]);
    backdrop(this, data.map);
    this.add
      .text(W / 2, 150, 'GAME OVER', style(64, '#e43b44', { strokeThickness: 10 }))
      .setOrigin(0.5);
    this.add
      .text(W / 2, 230, `SCORE ${String(data.score).padStart(6, '0')}`, style(22))
      .setOrigin(0.5);
    this.choices.forEach((c, i) => {
      const label =
        c === 'again' && data.map !== FINAL_MAP
          ? `TRY AGAIN FROM ${MAP_NAMES[data.map]} LEVEL 1`
          : GAME_OVER_LABELS[c];
      if (touchOnly) {
        const button = tapButton(
          this,
          W / 2,
          310 + i * 70,
          label,
          () => {
            this.choose(c);
          },
          520,
        );
        // A physical keyboard's Up and Down still move the choice, so the button shows it.
        this.rows.push(button.text);
      } else this.rows.push(this.add.text(W / 2, 300 + i * 40, label, style(22)).setOrigin(0.5));
    });
    this.drawRows();
    this.pressed = menuKeys(this);
  }

  private drawRows() {
    this.rows.forEach((r, i) => {
      r.setColor(i === this.index ? '#fee761' : '#c0cbdc');
    });
  }

  private choose(choice: GameOverChoice) {
    const { map, character, difficulty, cleared } = this.info;
    log.info('scene', 'game over choice', { choice });
    if (choice === 'title') this.scene.start('Title');
    else if (choice === 'again') {
      // The final fight offers a new hero before every attempt. A world restarts at its level 1.
      if (map === FINAL_MAP)
        this.scene.start('Select', { mode: 'final', current: character, difficulty, cleared });
      else this.scene.start('Game', { map, level: 1, character, difficulty, cleared });
    } else {
      // The save moves to map select, so CONTINUE comes back here and not into the lost level.
      saveProgress({ character, difficulty, cleared: [...cleared], map: null, level: null });
      // Game Over resets the score on every choice, so none is passed on.
      this.scene.start('MapSelect', { mode: 'return', character, difficulty, cleared });
    }
  }
}

export class VictoryScene extends Phaser.Scene {
  private pressed!: ReturnType<typeof menuKeys>;
  constructor() {
    super('Victory');
  }
  update() {
    if (this.pressed('ok')) this.scene.start('Title');
  }
  create(data: { character: CharId; score: number }) {
    useWorldArt(this, MENU_WORLDS);
    backdrop(this, 'tundra');
    this.add
      .text(W / 2, 90, 'YOU WIN!', style(64, '#fee761', { strokeThickness: 10 }))
      .setOrigin(0.5);
    this.add
      .text(W / 2, 160, 'Every boss is defeated. The land is safe again!', style(18))
      .setOrigin(0.5);
    const hero = this.add.image(W / 2, 290, `${data.character}_big`);
    this.tweens.add({
      targets: hero,
      y: 270,
      yoyo: true,
      repeat: -1,
      duration: 500,
      ease: 'Sine.inOut',
    });
    this.add
      .text(W / 2, 400, `FINAL SCORE ${String(data.score).padStart(6, '0')}`, style(24))
      .setOrigin(0.5);
    if (touchOnly) tapButton(this, W / 2, 470, 'BACK TO TITLE', () => this.scene.start('Title'));
    else this.add.text(W / 2, 460, 'ENTER - BACK TO TITLE', style(18, '#c0cbdc')).setOrigin(0.5);
    sfx.win();
    this.pressed = menuKeys(this);
  }
}
