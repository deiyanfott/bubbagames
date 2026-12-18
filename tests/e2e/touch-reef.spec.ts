// Swimming on the Coral Reef with touch (docs/spec/game-design.md, "Underwater movement"): the
// joystick swims left and right, and each tap on the open screen is one stroke. Runs on the phone
// held sideways. The upright phone uses the same code with the screen turned, which
// touch.spec.ts already covers.
import { expect, test } from '@playwright/test';
import {
  clearStorage,
  GAME_WAIT_MS,
  openTouchGame,
  waitForMoveRight,
  waitForScene,
} from './helpers';
import { Fingers, PAD } from './touch-helpers';

interface Swimmer {
  player: { y: number; setPosition: (x: number, y: number) => void };
  invulnUntil: number;
  nextSpawn: number;
  touchUi?: object;
  time: { now: number };
}

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('on the reef the joystick swims and a tap on the open screen is one stroke', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'phone-landscape',
    'one orientation is enough for a swim journey',
  );
  await openTouchGame(page, '?map=coral&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  // Set-up shortcut: no spawns or hits, and the hero mid-water, so only the taps move it.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as Swimmer;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = g.time.now + 99_999;
    g.player.setPosition(150, 300);
  });
  const heroY = () =>
    page.evaluate(() => (window.__game.scene.getScene('Game') as unknown as Swimmer).player.y);
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as Swimmer).player.y > 315,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  const sunk = await heroY();

  await fingers.tap(PAD.openSky.x, PAD.openSky.y);
  await page.waitForFunction(
    (y) => (window.__game.scene.getScene('Game') as unknown as Swimmer).player.y < y - 40,
    sunk,
    { timeout: GAME_WAIT_MS },
  );

  // Swimming right with the joystick while a second finger taps for strokes.
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await waitForMoveRight(page, 60);
  const before = await heroY();
  await fingers.tap(PAD.openSky.x, PAD.openSky.y, 2);
  await page.waitForFunction(
    (y) => (window.__game.scene.getScene('Game') as unknown as Swimmer).player.y < y - 40,
    before,
    { timeout: GAME_WAIT_MS },
  );

  await fingers.up(1);
  expect(
    await page.evaluate(
      () => (window.__game.scene.getScene('Game') as unknown as Swimmer).touchUi !== undefined,
    ),
  ).toBe(true);
});
