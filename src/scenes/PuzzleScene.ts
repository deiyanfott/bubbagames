// Puzzle overlay shown at the puzzle totem: riddles, brain teasers and hangman.
import Phaser from 'phaser';
import { H, W } from '../constants';
import type { ChoicePuzzle } from '../puzzles';
import { HANGMAN_WORDS, RIDDLES, TEASERS } from '../puzzles';
import { sfx } from '../sfx';
import { style } from './MenuScenes';
import { gameSceneOf } from './GameScene';
import { keyboardOf } from '../controls';

type Kind = 'riddle' | 'teaser' | 'hangman';

const pick = <T>(arr: T[], not?: T) => {
  const pool = arr.length > 1 && not ? arr.filter((a) => a !== not) : arr;
  return pool[Math.floor(Math.random() * pool.length)];
};

export class PuzzleScene extends Phaser.Scene {
  private kind: Kind = 'riddle';
  private mistakes = 0;
  private busy = false;
  // multiple choice
  private puzzle?: ChoicePuzzle;
  private choice = 0;
  private optionTexts: Phaser.GameObjects.Text[] = [];
  // hangman
  private word = '';
  private hint = '';
  private guessed = new Set<string>();
  private wrong = 0;
  private gallows!: Phaser.GameObjects.Graphics;

  private title!: Phaser.GameObjects.Text;
  private body!: Phaser.GameObjects.Text;
  private feedback!: Phaser.GameObjects.Text;
  private help!: Phaser.GameObjects.Text;

  constructor() {
    super('Puzzle');
  }

  init(data: { kind: Kind }) {
    this.kind = data.kind;
    this.mistakes = 0;
    this.busy = false;
  }

  create() {
    this.add.rectangle(0, 0, W, H, 0x0b0b16, 0.75).setOrigin(0);
    this.add.rectangle(W / 2, H / 2, 820, 420, 0x262b44, 0.97).setStrokeStyle(4, 0xfee761);
    this.title = this.add.text(W / 2, 92, '', style(28, '#fee761')).setOrigin(0.5);
    this.body = this.add
      .text(W / 2, 150, '', style(22, '#ffffff', { align: 'center', wordWrap: { width: 740 } }))
      .setOrigin(0.5, 0);
    this.feedback = this.add.text(W / 2, 410, '', style(22, '#63c74d')).setOrigin(0.5);
    this.help = this.add.text(W / 2, 452, '', style(14, '#c0cbdc')).setOrigin(0.5);
    this.gallows = this.add.graphics();
    this.newPuzzle();
    keyboardOf(this).on('keydown', (ev: KeyboardEvent) => {
      this.onKey(ev);
    });
  }

  private newPuzzle() {
    this.feedback.setText('');
    this.optionTexts.forEach((t) => {
      t.destroy();
    });
    this.optionTexts = [];
    this.gallows.clear();
    if (this.kind === 'hangman') {
      const w = pick(
        HANGMAN_WORDS,
        HANGMAN_WORDS.find((h) => h.word === this.word),
      );
      this.word = w.word;
      this.hint = w.hint;
      this.guessed = new Set();
      this.wrong = 0;
      this.title.setText('HANGMAN');
      this.help.setText(
        'Type letters A-Z to guess the word.  6 wrong guesses and you get a new word.',
      );
      this.drawHangman();
      return;
    }
    const bank = this.kind === 'riddle' ? RIDDLES : TEASERS;
    this.puzzle = pick(bank, this.puzzle);
    this.choice = 0;
    this.title.setText(this.kind === 'riddle' ? 'RIDDLE' : 'BRAIN TEASER');
    this.body.setText(this.puzzle.question).setY(140);
    this.puzzle.options.forEach((o, i) => {
      this.optionTexts.push(
        this.add
          .text(
            W / 2 - 220 + (i % 2) * 300,
            250 + Math.floor(i / 2) * 60,
            `${i + 1}. ${o}`,
            style(22),
          )
          .setOrigin(0, 0.5),
      );
    });
    this.help.setText('Press 1-4, or use the arrows and ENTER.  Answer to open the gate!');
    this.drawChoice();
  }

  private drawChoice() {
    this.optionTexts.forEach((t, i) =>
      t.setColor(i === this.choice ? '#fee761' : '#ffffff').setScale(i === this.choice ? 1.06 : 1),
    );
  }

  private onKey(ev: KeyboardEvent) {
    if (this.busy) return;
    const key = ev.key.toUpperCase();
    if (this.kind === 'hangman') {
      if (/^[A-Z]$/.test(key) && !this.guessed.has(key)) {
        this.guessed.add(key);
        if (this.word.includes(key)) sfx.select();
        else {
          this.wrong++;
          sfx.wrong();
        }
        this.drawHangman();
        if (this.word.split('').every((ch) => this.guessed.has(ch))) this.solved();
        else if (this.wrong >= 6) this.failed(`The word was ${this.word}.`);
      }
      return;
    }
    const n = Number(key);
    if (n >= 1 && n <= 4) {
      this.choice = n - 1;
      this.drawChoice();
      this.answer();
      return;
    }
    if (key === 'ARROWLEFT' || key === 'A')
      this.choice = this.choice % 2 ? this.choice - 1 : this.choice;
    if (key === 'ARROWRIGHT' || key === 'D')
      this.choice = this.choice % 2 ? this.choice : this.choice + 1;
    if (key === 'ARROWUP' || key === 'W')
      this.choice = this.choice >= 2 ? this.choice - 2 : this.choice;
    if (key === 'ARROWDOWN' || key === 'S')
      this.choice = this.choice < 2 ? this.choice + 2 : this.choice;
    this.drawChoice();
    if (key === 'ENTER' || key === ' ') this.answer();
  }

  private answer() {
    if (!this.puzzle) return;
    if (this.choice === this.puzzle.answer) this.solved();
    else this.failed(`The answer was: ${this.puzzle.options[this.puzzle.answer]}`);
  }

  private solved() {
    this.busy = true;
    sfx.confirm();
    this.feedback.setColor('#63c74d').setText('CORRECT!  THE GATE IS OPENING...');
    this.time.delayedCall(1100, () => {
      gameSceneOf(this).puzzleSolved(this.mistakes);
      this.scene.stop();
      this.scene.resume('Game');
    });
  }

  private failed(msg: string) {
    this.busy = true;
    this.mistakes++;
    sfx.wrong();
    this.feedback.setColor('#e43b44').setText(`NOT QUITE! (-1 HIT)  ${msg}`);
    this.time.delayedCall(1900, () => {
      this.busy = false;
      this.newPuzzle();
    });
  }

  private drawHangman() {
    const shown = this.word
      .split('')
      .map((ch) => (this.guessed.has(ch) ? ch : '_'))
      .join(' ');
    const misses = [...this.guessed].filter((ch) => !this.word.includes(ch)).join(' ');
    this.body
      .setText(`HINT: ${this.hint}\n\n${shown}\n\nWRONG: ${misses || '-'}   (${this.wrong}/6)`)
      .setY(140);
    this.body.setX(W / 2 + 90);
    const g = this.gallows;
    g.clear();
    const x = 150,
      y = 360;
    g.lineStyle(6, 0xb86f50);
    g.lineBetween(x - 40, y, x + 60, y)
      .lineBetween(x, y, x, y - 190)
      .lineBetween(x, y - 190, x + 80, y - 190)
      .lineBetween(x + 80, y - 190, x + 80, y - 165);
    g.lineStyle(5, 0xffffff);
    const hx = x + 80,
      hy = y - 145;
    if (this.wrong > 0) g.strokeCircle(hx, hy, 20);
    if (this.wrong > 1) g.lineBetween(hx, hy + 20, hx, hy + 80);
    if (this.wrong > 2) g.lineBetween(hx, hy + 35, hx - 25, hy + 60);
    if (this.wrong > 3) g.lineBetween(hx, hy + 35, hx + 25, hy + 60);
    if (this.wrong > 4) g.lineBetween(hx, hy + 80, hx - 22, hy + 115);
    if (this.wrong > 5) g.lineBetween(hx, hy + 80, hx + 22, hy + 115);
  }
}
