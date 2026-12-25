import type { Page } from '@playwright/test';
import type Phaser from 'phaser';
import type { LogEntry } from '../../src/log';
import type { GameScene } from '../../src/scenes/GameScene';
import { expect, test } from './fixtures';
import {
  clearStorage,
  GAME_WAIT_MS,
  gameSnapshot,
  openTouchGame,
  waitFrames,
  waitForScene,
} from './helpers';
import { Fingers, PAD, toPage } from './touch-helpers';

// The diagnostics panel and log (ADR 0010) in touch mode, on the dev server where window.__log
// exists. Runs on a phone held upright and held sideways. Chromium can't reproduce the iPad touch
// bug, so these check that the log points and the panel work, not the bug fix.

declare global {
  interface Window {
    __log: {
      entries: () => LogEntry[];
      counter: (name: string) => number;
    };
  }
}

const counter = (page: Page, name: string) => page.evaluate((n) => window.__log.counter(n), name);
const entries = (page: Page) => page.evaluate(() => window.__log.entries());

/** Waits for the panel to be rewritten `n` times. It is rewritten on every 500 ms watchdog tick. */
async function waitPanelRefreshes(page: Page, n: number) {
  await page.evaluate(
    (count) =>
      new Promise<void>((resolve) => {
        const panel = document.querySelector('.diag-panel');
        if (!panel) throw new Error('No diagnostics panel on the page');
        let seen = 0;
        const observer = new MutationObserver(() => {
          seen += 1;
          if (seen >= count) {
            observer.disconnect();
            resolve();
          }
        });
        observer.observe(panel, { childList: true, characterData: true, subtree: true });
      }),
    n,
  );
}

/** The watchdog warnings in the log, by message. */
const warnings = (page: Page, name: string) =>
  page.evaluate(
    (n) => window.__log.entries().filter((e) => e.level === 'warn' && e.msg === `watchdog ${n}`),
    name,
  );

/**
 * Stops the level's own spawns, removes its enemies and power-ups and ends an active blue, so that
 * nothing keeps the hero from dying in the pit. With blue it stands on the lava, and a whirlwind can then
 * push it on to the totem, where the puzzle pauses the game. The spawns start again after a respawn.
 */
async function clearTheLevel(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.enemies.clear(true, true);
    g.pickups.clear(true, true);
    g.powers.blue = 0;
  });
}

/**
 * Moves a hero that is standing on the ground to the air over the first pit, so it falls in the
 * way a missed jump does. Returns true once the hero is dying or has lost a life. Throws when the game
 * is paused, because the hero can't fall then.
 */
async function dropOverPit(page: Page, livesBefore: number) {
  return page.evaluate((lives) => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    if (g.dying || g.lives < lives) return true;
    if (g.puzzleOpen || window.__game.scene.isPaused('Game')) {
      const at = `x ${Math.round(g.player.x)}, y ${Math.round(g.player.y)}`;
      throw new Error(`The game is paused (puzzle open: ${g.puzzleOpen}) with the hero at ${at}`);
    }
    // Only the pit may cost a life, not an enemy on the way.
    g.invulnUntil = g.time.now + 60_000;
    const body = g.player.body as Phaser.Physics.Arcade.Body;
    if (body.blocked.down) {
      const pit = g.def.pits[0];
      g.player.setPosition(pit.x + pit.w / 2, 300);
    }
    return false;
  }, livesBefore);
}

/**
 * A game point the controls always read as a jump: above the joystick's corner (below y 280 on the
 * left) and its circle, and far from the buttons on the right (src/ui/TouchControls.ts). The panel
 * covers it on an upright phone and on one held sideways, whatever font the panel is drawn in.
 */
const JUMP_UNDER_PANEL = { x: 100, y: 230 };

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('?diag=1 shows the panel, and it takes no touches', async ({ page }) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy&diag=1');
  await waitForScene(page, 'Game');
  const panel = page.locator('.diag-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('DIAG');
  const box = await panel.boundingBox();
  if (!box) throw new Error('The panel has no box');

  const point = await toPage(page, JUMP_UNDER_PANEL.x, JUMP_UNDER_PANEL.y);
  // The panel must cover the point, or this journey would pass without testing anything.
  expect(point.x).toBeGreaterThan(box.x);
  expect(point.x).toBeLessThan(box.x + box.width);
  expect(point.y).toBeGreaterThan(box.y);
  expect(point.y).toBeLessThan(box.y + box.height);

  const under = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.className ?? '',
    [point.x, point.y],
  );
  const downBefore = await counter(page, 'phaser.down');
  const logged = (await entries(page)).length;
  await page.touchscreen.tap(point.x, point.y);

  expect(under).not.toContain('diag-panel');
  await page.waitForFunction((n) => window.__log.counter('phaser.down') > n, downBefore);
  // The tap reached the controls, which read it as a jump.
  await page.waitForFunction(
    (n) =>
      window.__log
        .entries()
        .slice(n)
        .some((e) => e.msg === 'down' && e.data?.control === 'jump'),
    logged,
  );
});

test('the dom and phaser counts rise after taps', async ({ page }) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy&diag=1');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  const before = {
    dom: await counter(page, 'dom.touchstart'),
    phaser: await counter(page, 'phaser.down'),
  };

  await fingers.tap(PAD.openSky.x, PAD.openSky.y);
  await fingers.tap(PAD.openSky.x, PAD.openSky.y);

  await page.waitForFunction(
    (b) =>
      window.__log.counter('dom.touchstart') >= b.dom + 2 &&
      window.__log.counter('phaser.down') >= b.phaser + 2,
    before,
  );
  // The panel text is rewritten every 500 ms, so wait for it to show the new count.
  const now = await counter(page, 'dom.touchstart');
  await expect(page.locator('.diag-panel')).toContainText(`dom ts ${now}`);
});

test('a pit death with the joystick and SPECIAL held is logged and the controls still hear a tap', async ({
  page,
}) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy&diag=1');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  const livesBefore = (await gameSnapshot(page)).lives;
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.down(2, PAD.special.x, PAD.special.y);
  await page.waitForFunction(() =>
    window.__log.entries().some((e) => e.msg === 'down' && e.data?.control === 'special'),
  );

  await clearTheLevel(page);
  // The hero falls until its hit points run out (hazardHit), which costs a life.
  await expect
    .poll(() => dropOverPit(page, livesBefore), { timeout: 30_000, intervals: [300] })
    .toBe(true);
  await page.waitForFunction(() => window.__log.entries().some((e) => e.msg === 'respawn'), {
    timeout: GAME_WAIT_MS,
  });

  const log = await entries(page);
  const lost = log.find((e) => e.msg === 'loseLife');
  expect(lost?.data).toMatchObject({
    cause: 'hazard',
    lives: livesBefore - 1,
    dying: true,
    owners: 2,
  });
  expect(String(lost?.data?.held)).toContain('special');
  expect(log.some((e) => e.msg === 'hazardHit')).toBe(true);
  const respawn = log.find((e) => e.msg === 'respawn');
  expect(respawn?.data).toMatchObject({ dying: false });
  expect(log.some((e) => e.msg === 'death timer')).toBe(true);

  // Lift both fingers: each lift is an `up` for the control that owned the finger.
  await fingers.up(1);
  await fingers.up(2);
  await page.waitForFunction(() => {
    const ups = window.__log.entries().filter((e) => e.msg === 'up');
    return (
      ups.some((e) => e.data?.control === 'joy') && ups.some((e) => e.data?.control === 'special')
    );
  });
  const afterLift = await entries(page);
  expect(afterLift.some((e) => e.msg === 'up unowned')).toBe(false);
  // Nothing released the fingers during the death: the scene stays up, so no releaseAll or destroy.
  expect(afterLift.some((e) => e.msg === 'releaseAll' || e.msg === 'destroyed')).toBe(false);
  expect(await warnings(page, 'ghostFinger')).toEqual([]);

  // Then tap: the controls claim the new finger.
  await waitFrames(page);
  const claims = await counter(page, 'ctrl.claim');
  await fingers.tap(PAD.attack.x, PAD.attack.y);
  await page.waitForFunction((n) => window.__log.counter('ctrl.claim') > n, claims);
  const last = (await entries(page)).filter((e) => e.msg === 'down').pop();
  expect(last?.data).toMatchObject({ control: 'attack' });
});

test('a pit death on the last life reaches GameOver and the controls are destroyed with fingers held', async ({
  page,
}) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy&diag=1');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as GameScene).lives = 1;
  });
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.down(2, PAD.special.x, PAD.special.y);
  await page.waitForFunction(() =>
    window.__log.entries().some((e) => e.msg === 'down' && e.data?.control === 'special'),
  );

  await clearTheLevel(page);
  await expect.poll(() => dropOverPit(page, 1), { timeout: 30_000, intervals: [300] }).toBe(true);
  await waitForScene(page, 'GameOver');

  const log = await entries(page);
  const lost = log.find((e) => e.msg === 'loseLife');
  expect(lost?.data).toMatchObject({ cause: 'hazard', lives: 0, owners: 2 });
  expect(log.find((e) => e.msg === 'death timer')?.data).toMatchObject({ next: 'GameOver' });
  const shutdown = log.findIndex((e) => e.msg === 'shutdown' && e.data?.key === 'Game');
  const start = log.findIndex((e) => e.msg === 'start' && e.data?.key === 'GameOver');
  expect(shutdown).toBeGreaterThan(-1);
  expect(start).toBeGreaterThan(shutdown);
  // The Game scene's controls are destroyed with both fingers still down.
  expect(log.some((e) => e.msg === 'destroyed' && e.data?.scene === 'Game')).toBe(true);
  await fingers.up(1);
  await fingers.up(2);
});

test('markup in a thrown error and a rejected promise shows on the panel as text only', async ({
  page,
}) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy&diag=1');
  await waitForScene(page, 'Game');
  const panel = page.locator('.diag-panel');
  await expect(panel).toBeVisible();

  // Both run from a page task, so they are uncaught. Inline script is blocked, so no markup runs.
  await page.evaluate(() => {
    setTimeout(() => {
      throw new Error('<img src=x onerror=1>');
    }, 0);
    setTimeout(() => {
      void Promise.reject(new Error('<img src=x onerror=1>'));
    }, 0);
  });
  await page.waitForFunction(() => {
    const names = window.__log.entries().map((e) => e.msg);
    return names.includes('window error') && names.includes('unhandled rejection');
  });
  await waitPanelRefreshes(page, 2);

  expect(await panel.evaluate((el) => el.children.length)).toBe(0);
  expect(await page.evaluate(() => document.querySelector('img'))).toBeNull();
  expect(await panel.textContent()).toContain('<img');
});

test.describe('taps outside the game canvas', () => {
  // The game is shown at its own aspect ratio, so these viewports leave bars around the canvas.
  const cases = [
    {
      name: 'the side bars of a phone held sideways (844 by 390)',
      size: { width: 844, height: 390 },
      x: 20,
      y: 20,
    },
    {
      name: 'the top bar of an iPad (1366 by 1024)',
      size: { width: 1366, height: 1024 },
      x: 200,
      y: 20,
    },
  ];
  for (const c of cases) {
    test(`do not raise a Phaser missed touches warning: ${c.name}`, async ({ page }) => {
      await page.setViewportSize(c.size);
      await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy&diag=1');
      await waitForScene(page, 'Game');
      const canvas = await page.locator('canvas').boundingBox();
      if (!canvas) throw new Error('The canvas has no box');
      // Guard the setup: the tap point must really be outside the canvas.
      const inside =
        c.x >= canvas.x &&
        c.x <= canvas.x + canvas.width &&
        c.y >= canvas.y &&
        c.y <= canvas.y + canvas.height;
      expect(inside).toBe(false);

      const before = await counter(page, 'dom.touchstart');
      const canvasBefore = await counter(page, 'dom.touchstart.canvas');
      for (let i = 0; i < 4; i += 1) {
        await page.touchscreen.tap(c.x, c.y);
      }
      await page.waitForFunction((n) => window.__log.counter('dom.touchstart') >= n + 4, before);
      // Two ticks confirm a watchdog, so a warning would show within a few panel refreshes.
      await waitPanelRefreshes(page, 4);

      expect(await counter(page, 'dom.touchstart.canvas')).toBe(canvasBefore);
      expect(await warnings(page, 'phaserMissed')).toEqual([]);
    });
  }

  test('canvas taps raise the canvas count on the panel and no warning', async ({ page }) => {
    await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy&diag=1');
    await waitForScene(page, 'Game');
    const fingers = await Fingers.on(page);
    const before = await counter(page, 'dom.touchstart.canvas');
    for (let i = 0; i < 4; i += 1) await fingers.tap(PAD.openSky.x, PAD.openSky.y);
    await page.waitForFunction(
      (n) => window.__log.counter('dom.touchstart.canvas') >= n + 4,
      before,
    );
    const now = await counter(page, 'dom.touchstart.canvas');
    const all = await counter(page, 'dom.touchstart');
    await expect(page.locator('.diag-panel')).toContainText(`dom ts ${all} cv ${now}`);
    await waitPanelRefreshes(page, 4);

    expect(await warnings(page, 'phaserMissed')).toEqual([]);
  });
});
