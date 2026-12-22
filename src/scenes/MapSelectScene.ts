// Map select (ADR 0014): six world cards after hero select, and the place a cleared world returns to.
import Phaser from 'phaser';
import type { CharId, Difficulty, MapId } from '../constants';
import { DIFFICULTIES, H, MAP_NAMES, MAP_ORDER, MAP_SWATCH, W, charById } from '../constants';
import { MENU_WORLDS, useWorldArt } from '../art';
import { firstOpenIndex, moveCard } from '../game/map-select';
import { log } from '../log';
import { sfx } from '../sfx';
import { touchOnly } from '../touch';
import { tapZone } from '../ui/tap';
import { backdrop, menuKeys, style, tapButton } from './MenuScenes';

export interface MapSelectData {
  /** 'new' came from hero select and goes back to it. 'return' goes back to the Title. */
  mode: 'new' | 'return';
  character: CharId;
  difficulty: Difficulty;
  cleared: readonly MapId[];
  score?: number;
}

const CARD_W = 260;
const CARD_H = 150;
const CARD_XS = [190, 480, 770];
const CARD_YS = [170, 340];
const FRAME = 0x5a6988;
const GOLD = 0xfee761;

export class MapSelectScene extends Phaser.Scene {
  /** Set by `init`, which always runs before `create`. */
  private run!: MapSelectData;
  private index = 0;
  private frames: Phaser.GameObjects.Rectangle[] = [];
  private pressed!: ReturnType<typeof menuKeys>;

  constructor() {
    super('MapSelect');
  }

  init(data: MapSelectData) {
    this.run = data;
    this.index = firstOpenIndex(data.cleared);
    this.frames = [];
  }

  create() {
    // Only the Desert backdrop is drawn here. A new game keeps the menu worlds because hero
    // select goes back through them, and the Title redraws its own when it opens.
    useWorldArt(this, this.run.mode === 'new' ? MENU_WORLDS : ['desert']);
    backdrop(this, 'desert');
    const { character, difficulty, cleared } = this.run;
    const hero = charById(character);
    this.add.text(W / 2, 40, 'CHOOSE A WORLD', style(30, '#fee761')).setOrigin(0.5);
    this.add
      .text(W / 2, 76, `${hero.name}    ${DIFFICULTIES[difficulty].label}`, style(16, '#c0cbdc'))
      .setOrigin(0.5);
    MAP_ORDER.forEach((map, i) => {
      this.buildCard(map, i, cleared.includes(map), hero.strong, hero.weak);
    });
    this.add
      .text(
        W / 2,
        H - 14,
        touchOnly
          ? 'Tap a world, then tap it again to start'
          : 'ARROWS to choose    ENTER to start    ESC to go back',
        style(14, '#c0cbdc'),
      )
      .setOrigin(0.5);
    if (touchOnly)
      tapButton(
        this,
        92,
        40,
        'BACK',
        () => {
          this.goBack();
        },
        130,
      );
    this.pressed = menuKeys(this);
    this.refresh();
    log.info('scene', 'map select open', { cleared: cleared.length, mode: this.run.mode });
  }

  private buildCard(
    map: MapId,
    i: number,
    isCleared: boolean,
    strong: readonly MapId[],
    weak: readonly MapId[],
  ) {
    const x = CARD_XS[i % CARD_XS.length];
    const y = CARD_YS[Math.floor(i / CARD_XS.length)];
    const frame = this.add.rectangle(x, y, CARD_W, CARD_H, 0x1a1a2e, 0.9).setStrokeStyle(3, FRAME);
    this.frames[i] = frame;
    this.add.rectangle(x, y - 38, CARD_W - 24, 46, MAP_SWATCH[map]).setStrokeStyle(2, 0x1a1a2e);
    this.add.text(x, y + 10, MAP_NAMES[map], style(20)).setOrigin(0.5);
    if (isCleared) this.add.text(x, y + 38, 'CLEARED', style(16, '#63c74d')).setOrigin(0.5);
    // A hero is never both strong and weak in one world (constants test).
    const affinity = strong.includes(map) ? 'STRONG' : weak.includes(map) ? 'WEAK' : '';
    if (affinity)
      this.add
        .text(x, y + 60, affinity, style(14, affinity === 'STRONG' ? '#fee761' : '#e43b44'))
        .setOrigin(0.5);
    if (touchOnly)
      tapZone(
        this,
        x,
        y,
        CARD_W,
        CARD_H,
        () => {
          this.tapCard(i);
        },
        { label: `world ${map}` },
      );
  }

  private refresh() {
    this.frames.forEach((f, i) => {
      const sel = i === this.index;
      f.setStrokeStyle(sel ? 6 : 3, sel ? GOLD : FRAME);
    });
  }

  update() {
    const left = this.pressed('left'),
      right = this.pressed('right'),
      up = this.pressed('up'),
      down = this.pressed('down'),
      ok = this.pressed('ok'),
      back = this.pressed('back');
    const move = left ? 'left' : right ? 'right' : up ? 'up' : down ? 'down' : null;
    if (move) {
      this.index = moveCard(this.index, move);
      sfx.select();
      this.refresh();
    }
    if (back) this.goBack();
    else if (ok) this.start();
  }

  /** First tap picks a world, a second tap on the same world starts it. */
  private tapCard(i: number) {
    if (i === this.index) {
      this.start();
      return;
    }
    this.index = i;
    sfx.select();
    this.refresh();
  }

  private start() {
    const map = MAP_ORDER[this.index];
    const { character, difficulty, cleared, score } = this.run;
    sfx.confirm();
    log.info('scene', 'map select', { map });
    this.scene.start('Game', { map, level: 1, character, difficulty, score, cleared });
  }

  private goBack() {
    this.scene.start(
      this.run.mode === 'new' ? 'Select' : 'Title',
      this.run.mode === 'new' ? { mode: 'new', difficulty: this.run.difficulty } : undefined,
    );
  }
}
