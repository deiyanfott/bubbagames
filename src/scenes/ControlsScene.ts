// Lets players choose their own keys for every game action.
import Phaser from 'phaser';
import { MENU_WORLDS, useWorldArt } from '../art';
import { H, W } from '../constants';
import type { Bindings } from '../controls';
import {
  keyboardOf,
  ACTIONS,
  assignKey,
  clearKey,
  keyName,
  loadBindings,
  resetBindings,
  saveBindings,
} from '../controls';
import { sfx } from '../sfx';
import { style } from './MenuScenes';

const ROW_Y = 112;
const ROW_H = 36;
const COL_X = [430, 640];

export class ControlsScene extends Phaser.Scene {
  private b!: Bindings;
  private row = 0; // 0..ACTIONS.length-1 = actions, then reset, then back
  private col: 0 | 1 = 0;
  private waiting = false;
  private cells: Phaser.GameObjects.Text[][] = [];
  private labels: Phaser.GameObjects.Text[] = [];
  private extra: Phaser.GameObjects.Text[] = [];
  private cursor!: Phaser.GameObjects.Rectangle;
  private message!: Phaser.GameObjects.Text;
  private onKey!: (ev: KeyboardEvent) => void;

  constructor() {
    super('Controls');
  }

  create() {
    this.b = loadBindings();
    this.row = 0;
    this.col = 0;
    this.waiting = false;
    this.cells = [];
    this.labels = [];
    this.extra = [];
    useWorldArt(this, MENU_WORLDS);
    this.add.image(0, 0, 'bg_desert_sky').setOrigin(0);
    this.add.rectangle(0, 0, W, H, 0x0b0b16, 0.78).setOrigin(0);
    this.add.text(W / 2, 40, 'CONTROLS', style(34, '#fee761')).setOrigin(0.5);
    this.add.text(COL_X[0], 88, 'KEY 1', style(16, '#c0cbdc')).setOrigin(0.5);
    this.add.text(COL_X[1], 88, 'KEY 2', style(16, '#c0cbdc')).setOrigin(0.5);
    this.cursor = this.add
      .rectangle(0, 0, 190, 34)
      .setStrokeStyle(3, 0xfee761)
      .setFillStyle(0x262b44, 0.9);
    ACTIONS.forEach((a, i) => {
      const y = ROW_Y + i * ROW_H;
      this.labels.push(this.add.text(130, y, a.label.toUpperCase(), style(18)).setOrigin(0, 0.5));
      this.cells.push(COL_X.map((x) => this.add.text(x, y, '', style(18)).setOrigin(0.5)));
    });
    const yExtra = ROW_Y + ACTIONS.length * ROW_H + 8;
    this.extra.push(this.add.text(W / 2, yExtra, 'RESET TO DEFAULTS', style(18)).setOrigin(0.5));
    this.extra.push(this.add.text(W / 2, yExtra + ROW_H, 'BACK', style(18)).setOrigin(0.5));
    this.message = this.add
      .text(W / 2, H - 50, '', style(16, '#fee761', { align: 'center' }))
      .setOrigin(0.5);
    this.add
      .text(
        W / 2,
        H - 18,
        'ARROWS to move   ENTER to change a key   BACKSPACE to clear   ESC to go back',
        style(13, '#c0cbdc'),
      )
      .setOrigin(0.5);

    this.onKey = (ev: KeyboardEvent) => {
      this.handle(ev);
    };
    keyboardOf(this).on('keydown', this.onKey);
    this.events.once('shutdown', () => this.input.keyboard?.off('keydown', this.onKey));
    this.draw();
  }

  private get onAction() {
    return this.row < ACTIONS.length;
  }

  private handle(ev: KeyboardEvent) {
    // Phaser's key codes are the classic keyCode numbers, so this deprecated field is the match.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    const code = ev.keyCode;
    const KC = Phaser.Input.Keyboard.KeyCodes;
    // A held key repeats. Only the arrows may act on that, to scroll, and never while a key is
    // awaited. Otherwise Enter held on the Title's CONTROLS row would open a slot and bind itself.
    const arrows: number[] = [KC.UP, KC.DOWN, KC.LEFT, KC.RIGHT];
    if (ev.repeat && (this.waiting || !arrows.includes(code))) {
      // Still prevented, or a held Space could scroll the page.
      ev.preventDefault();
      return;
    }
    if (this.waiting) {
      ev.preventDefault();
      this.waiting = false;
      if (code === KC.ESC) {
        this.message.setText('Cancelled');
        this.draw();
        return;
      }
      const a = ACTIONS[this.row];
      const err = assignKey(this.b, a.id, this.col, code);
      if (err) {
        sfx.wrong();
        this.message.setText(err);
      } else {
        sfx.confirm();
        saveBindings(this.b);
        this.message.setText(`${a.label}: ${keyName(code)}`);
      }
      this.draw();
      return;
    }
    const rows = ACTIONS.length + 2;
    if (code === KC.UP) {
      this.row = (this.row + rows - 1) % rows;
      sfx.select();
    } else if (code === KC.DOWN) {
      this.row = (this.row + 1) % rows;
      sfx.select();
    } else if ((code === KC.LEFT || code === KC.RIGHT) && this.onAction) {
      this.col = this.col === 0 ? 1 : 0;
      sfx.select();
    } else if (code === KC.ESC) {
      this.scene.start('Title');
      return;
    } else if ((code === KC.BACKSPACE || code === KC.DELETE) && this.onAction) {
      const err = clearKey(this.b, ACTIONS[this.row].id, this.col);
      if (err) {
        sfx.wrong();
        this.message.setText(err);
      } else {
        saveBindings(this.b);
        this.message.setText('Key cleared');
      }
    } else if (code === KC.ENTER || code === KC.SPACE) {
      if (this.onAction) {
        this.waiting = true;
        this.message.setText(`Press a key for "${ACTIONS[this.row].label}"   (ESC to cancel)`);
      } else if (this.row === ACTIONS.length) {
        this.b = resetBindings();
        sfx.confirm();
        this.message.setText('Controls reset to the defaults');
      } else {
        this.scene.start('Title');
        return;
      }
    } else return;
    ev.preventDefault();
    this.draw();
  }

  private draw() {
    ACTIONS.forEach((a, i) => {
      this.cells[i].forEach((c, s) => c.setText(keyName(this.b[a.id][s])).setColor('#ffffff'));
      this.labels[i].setColor(i === this.row ? '#fee761' : '#ffffff');
    });
    this.extra.forEach((t, i) =>
      t.setColor(this.row === ACTIONS.length + i ? '#fee761' : '#ffffff'),
    );
    if (this.onAction) {
      const cell = this.cells[this.row][this.col];
      this.cursor.setPosition(COL_X[this.col], cell.y).setSize(190, 34).setVisible(true);
      if (this.waiting) cell.setText('...').setColor('#fee761');
    } else {
      const t = this.extra[this.row - ACTIONS.length];
      this.cursor
        .setPosition(W / 2, t.y)
        .setSize(300, 34)
        .setVisible(true);
    }
    this.cursor.setStrokeStyle(3, this.waiting ? 0x63c74d : 0xfee761);
  }
}
