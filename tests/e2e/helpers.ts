// Shared helpers for the gameplay journeys. They read game state through window.__game, which
// only the dev server exposes (see src/main.ts).
import type { Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { GameScene } from '../../src/scenes/GameScene';

declare global {
  interface Window {
    __game: Phaser.Game;
  }
}

/** Keys of the scenes that are running (paused scenes are left out). */
export async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => window.__game.scene.getScenes(true).map((s) => s.scene.key));
}

/**
 * Waits until the given scene is running, then a little longer so its key and tap handlers are
 * set up. A player can't press a key in the same frame a scene appears, but a test can.
 */
export async function waitForScene(page: Page, key: string) {
  await page.waitForFunction((k) => window.__game.scene.isActive(k), key, { timeout: 15_000 });
  await page.waitForTimeout(150);
}

/** The parts of the Game scene the journeys check. */
export interface GameSnapshot {
  map: string;
  level: number;
  hero: string;
  hp: number;
  lives: number;
  gateSolved: boolean;
  playerX: number;
  bossHp: number | null;
}

/** Reads the Game scene's current state. */
export async function gameSnapshot(page: Page): Promise<GameSnapshot> {
  return page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    return {
      map: g.map,
      level: g.level,
      hero: g.charDef.id,
      hp: g.hp,
      lives: g.lives,
      gateSolved: g.gateSolved,
      playerX: Math.round(g.player.x),
      bossHp: g.boss?.active ? g.boss.hp : null,
    };
  });
}

/** Opens the page, waits for the game, and gives it keyboard focus. */
export async function openGame(page: Page, query = '') {
  await page.goto(`/${query}`);
  await page.waitForFunction(() => window.__game.scene.getScenes(true).length > 0);
  await page.locator('canvas').click({ position: { x: 5, y: 5 } });
}

/** Opens the page on a touch device and waits for the game. No click: taps are the input. */
export async function openTouchGame(page: Page, query = '') {
  await page.goto(`/${query}`);
  await page.waitForFunction(() => window.__game.scene.getScenes(true).length > 0);
}

/**
 * Presses a key the way a player does: held across a few frames, so the game sees it even when
 * frames are slow (CI runners draw much more slowly than a laptop).
 */
export async function press(page: Page, key: string) {
  await page.keyboard.down(key);
  await page.waitForTimeout(120);
  await page.keyboard.up(key);
  await page.waitForTimeout(60);
}

/** Holds a key until something happens in the game, instead of for a fixed time. */
export async function holdUntil(page: Page, key: string, done: () => boolean, timeout = 20_000) {
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(done, undefined, { timeout, polling: 100 });
  } finally {
    await page.keyboard.up(key);
  }
}

/** Clears saves and key bindings so every test starts from a fresh browser. */
export async function clearStorage(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
  });
}
