import Phaser from 'phaser';
import './style.css';
import { H, W } from './constants';
import { GameScene } from './scenes/GameScene';
import { PuzzleScene } from './scenes/PuzzleScene';
import { ControlsScene } from './scenes/ControlsScene';
import {
  BootScene,
  GameOverScene,
  PauseScene,
  SelectScene,
  TitleScene,
  VictoryScene,
} from './scenes/MenuScenes';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  banner: false,
  parent: 'game',
  width: W,
  height: H,
  backgroundColor: '#0b0b16',
  pixelArt: true,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [
    BootScene,
    TitleScene,
    SelectScene,
    GameScene,
    PuzzleScene,
    PauseScene,
    ControlsScene,
    GameOverScene,
    VictoryScene,
  ],
});

if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
