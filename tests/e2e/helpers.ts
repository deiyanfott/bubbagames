// Shared helpers for the gameplay journeys. They read game state through window.__game, which
// only the dev server exposes (see src/main.ts).
import type { Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { GameScene } from '../../src/scenes/GameScene';

declare global {
  interface Window {
    __game: Phaser.Game;
    /** Scratch state for waitUntilStill. Test use only. */
    __still?: { x: number; count: number };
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

/** Whether a game action is held, through the keyboard or the touch controls. */
export async function actionHeld(page: Page, action: string): Promise<boolean> {
  return page.evaluate(
    (a) =>
      (
        window.__game.scene.getScene('Game') as unknown as {
          ctl: { isDown: (name: string) => boolean };
        }
      ).ctl.isDown(a),
    action,
  );
}

/** Waits until the hero's x position has not changed for several checks in a row. */
export async function waitUntilStill(page: Page) {
  await page.evaluate(() => {
    delete window.__still;
  });
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as { player: { x: number } };
      const x = Math.round(g.player.x);
      const s = window.__still;
      window.__still = s?.x === x ? { x, count: s.count + 1 } : { x, count: 0 };
      return window.__still.count >= 5;
    },
    undefined,
    { timeout: 15_000, polling: 100 },
  );
}

/** Waits until the hero has moved right by at least `px` from where it is now. */
export async function waitForMoveRight(page: Page, px: number) {
  const start = (await gameSnapshot(page)).playerX;
  await page.waitForFunction(
    ([x0, d]) =>
      (window.__game.scene.getScene('Game') as unknown as { player: { x: number } }).player.x >
      x0 + d,
    [start, px],
    { timeout: 15_000 },
  );
}

/** Game position of a Title menu row, read from the scene so layout changes don't break tests. */
export async function titleRow(page: Page, key: string): Promise<{ x: number; y: number }> {
  return page.evaluate((k) => {
    const t = window.__game.scene.getScene('Title') as unknown as {
      items: { key: string; text: { x: number; y: number } }[];
    };
    const row = t.items.find((it) => it.key === k);
    if (!row) throw new Error(`No Title row "${k}"`);
    return { x: row.text.x, y: row.text.y };
  }, key);
}

/** A saved game in the shape `src/save.ts` stores. */
export interface SeedSave {
  map: string;
  level: number;
  character: string;
  difficulty?: string;
}

/** Writes a save before the game loads, as if the player had reached that level. */
export async function seedSave(page: Page, save: SeedSave) {
  await page.goto('/');
  await page.evaluate((s) => {
    localStorage.setItem('bubbagames.biomebound.v1', JSON.stringify(s));
  }, save);
}

/** Whether a save is stored. */
export async function hasSave(page: Page): Promise<boolean> {
  return page.evaluate(() => localStorage.getItem('bubbagames.biomebound.v1') !== null);
}

/** Centre of the first text in a scene that starts with `prefix`, in game pixels. */
export async function textAt(
  page: Page,
  sceneKey: string,
  prefix: string,
): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([key, start]) => {
      const scene = window.__game.scene.getScene(key);
      for (const o of scene.children.list) {
        if (o.type !== 'Text') continue;
        const t = o as unknown as {
          text: string;
          getBounds: () => { centerX: number; centerY: number };
        };
        if (!t.text.startsWith(start)) continue;
        const b = t.getBounds();
        return { x: b.centerX, y: b.centerY };
      }
      throw new Error(`No text starting "${start}" in ${key}`);
    },
    [sceneKey, prefix] as const,
  );
}

/** Tap targets in the active scenes smaller than `min` game pixels on either side. */
export async function smallTapTargets(page: Page, min = 61): Promise<string[]> {
  return page.evaluate((m) => {
    const small: string[] = [];
    for (const scene of window.__game.scene.getScenes(true)) {
      for (const o of scene.children.list) {
        if (o.type !== 'Zone' || !o.input?.enabled) continue;
        const z = o as unknown as { x: number; y: number; width: number; height: number };
        if (z.width < m || z.height < m)
          small.push(
            `${scene.scene.key} ${Math.round(z.x)},${Math.round(z.y)} ${z.width}x${z.height}`,
          );
      }
    }
    return small;
  }, min);
}

/** The Puzzle scene's state that the tests check. */
export async function puzzleState(
  page: Page,
): Promise<{ mistakes: number; guessed: number; feedback: string }> {
  return page.evaluate(() => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      mistakes: number;
      guessed?: Set<string>;
      feedback: { text: string };
    };
    return { mistakes: p.mistakes, guessed: p.guessed?.size ?? 0, feedback: p.feedback.text };
  });
}
