import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import type { LogEntry } from '../../src/log';
import { clearStorage, gameSnapshot, openTouchGame, waitFrames, waitForScene } from './helpers';
import { Fingers, PAD } from './touch-helpers';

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

  const under = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x, y)?.className ?? '',
    [box.x + box.width / 2, box.y + box.height / 2],
  );
  const downBefore = await counter(page, 'phaser.down');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

  expect(under).not.toContain('diag-panel');
  await page.waitForFunction((n) => window.__log.counter('phaser.down') > n, downBefore);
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

test('holding the joystick and SPECIAL through a death is logged and the controls still hear a tap', async ({
  page,
}) => {
  await openTouchGame(page, '?map=desert&level=1&char=penguin&diff=easy&diag=1');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  const livesBefore = (await gameSnapshot(page)).lives;
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await fingers.down(2, PAD.special.x, PAD.special.y);
  await page.waitForFunction(() =>
    window.__log.entries().some((e) => e.msg === 'down' && e.data?.control === 'special'),
  );

  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as { loseLife: () => void }).loseLife();
  });
  await page.waitForFunction(() => window.__log.entries().some((e) => e.msg === 'respawn'), {
    timeout: 15_000,
  });

  const log = await entries(page);
  const lost = log.find((e) => e.msg === 'loseLife');
  expect(lost?.data).toMatchObject({ lives: livesBefore - 1, dying: true, owners: 2 });
  expect(String(lost?.data?.held)).toContain('special');
  const respawn = log.find((e) => e.msg === 'respawn');
  expect(respawn?.data).toMatchObject({ dying: false });
  expect(log.some((e) => e.msg === 'death timer')).toBe(true);

  // Lift both fingers, then tap: the controls claim the new finger.
  await fingers.up(1);
  await fingers.up(2);
  await waitFrames(page);
  const claims = await counter(page, 'ctrl.claim');
  await fingers.tap(PAD.attack.x, PAD.attack.y);
  await page.waitForFunction((n) => window.__log.counter('ctrl.claim') > n, claims);
  const last = (await entries(page)).filter((e) => e.msg === 'down').pop();
  expect(last?.data).toMatchObject({ control: 'attack' });
});
