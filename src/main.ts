import Phaser from 'phaser';
import './style.css';
import { H, W } from './constants';
import { GameScene } from './scenes/GameScene';
import { PuzzleScene } from './scenes/PuzzleScene';
import { ControlsScene } from './scenes/ControlsScene';
import { MapSelectScene } from './scenes/MapSelectScene';
import { touchMode } from './touch';
import { setupLandscape } from './orientation';
import { isDiagRequested, startDiagnostics } from './diag';
import { log } from './log';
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
  // On touch devices the page's CSS centres the canvas, which also works when it is turned sideways
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: touchMode ? Phaser.Scale.NO_CENTER : Phaser.Scale.CENTER_BOTH,
  },
  // Phaser would count at most 16.7 ms a frame for the first 120 frames after a load or a return to
  // the game, so a slow device played those seconds in slow motion while power-ups ran out (ADR 0017).
  fps: { panicMax: 0 },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: {
    activePointers: 4, // several fingers at once: joystick, jump and attack
    // The game doesn't use the wheel. Letting it through keeps Ctrl+scroll zoom working on desktop.
    mouse: { preventDefaultWheel: false },
  },
  scene: [
    BootScene,
    TitleScene,
    SelectScene,
    MapSelectScene,
    GameScene,
    PuzzleScene,
    PauseScene,
    ControlsScene,
    GameOverScene,
    VictoryScene,
  ],
});

if (touchMode) setupLandscape(game);

// The one URL parameter production reads: ?diag=1 shows the diagnostics panel (ADR 0010).
startDiagnostics(game, isDiagRequested(window.location.search));

if (import.meta.env.DEV) {
  (window as unknown as { __game: Phaser.Game }).__game = game;
  (window as unknown as { __log: typeof log }).__log = log;
}
