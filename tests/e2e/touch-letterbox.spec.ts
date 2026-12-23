import { expect, test, type Page } from '@playwright/test';
import type { GameScene } from '../../src/scenes/GameScene';
import {
  actionHeld,
  activeScenes,
  clearStorage,
  GAME_WAIT_MS,
  gameSnapshot,
  openTouchGame,
  puzzleOption,
  puzzleState,
  textAt,
  throttleCpuFromEnv,
  waitForMoveRight,
  waitForScene,
  waitFrames,
  waitUntilStill,
} from './helpers';
import { Fingers, toPage } from './touch-helpers';

declare global {
  interface Window {
    /** Touch moves the page has had. Test use only. */
    __moves?: number;
  }
}

// Touches that land in the bars beside the game (ADR 0016). Runs on a phone held upright (the game
// turns itself sideways) and held sideways. An iPad leaves bars above and below the game, a phone
// at its sides. Points are in game coordinates, where the canvas is x 0 to 960 and y 0 to 540.

const IPAD = {
  joystick: { x: 120, y: 590 },
  joystickRight: { x: 220, y: 590 },
  joystickLeft: { x: 20, y: 590 },
  attack: { x: 900, y: 590 },
  special: { x: 740, y: 590 },
  menu: { x: 920, y: -40 },
};
const PHONE = {
  joystick: { x: -50, y: 422 },
  attack: { x: 1010, y: 440 },
  menu: { x: 1010, y: 40 },
  emptyLeft: { x: -50, y: 150 },
  emptyRight: { x: 1010, y: 180 },
  /** Where a resting palm shifts to, still on the joystick's part of the left bar. */
  palm: { x: -90, y: 370 },
};
const ON_GAME = { joystick: { x: 120, y: 422 }, joystickRight: { x: 180, y: 422 } };

const LEVEL = '?map=desert&level=1&char=ant&diff=easy';

test.beforeEach(async ({ page }) => {
  await throttleCpuFromEnv(page);
  await clearStorage(page);
});

/** Gives the page an iPad's size, held the same way up as the project's phone. */
async function useIpadSize(page: Page) {
  const size = page.viewportSize();
  if (!size) throw new Error('The project sets no viewport');
  await page.setViewportSize(
    size.width < size.height ? { width: 1024, height: 1366 } : { width: 1366, height: 1024 },
  );
}

/** Starts the level with the hero standing, and checks that each point is on screen in a bar. */
async function startLevel(page: Page, barPoints: { x: number; y: number }[]) {
  await openTouchGame(page, LEVEL);
  await waitForScene(page, 'Game');
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as GameScene).player.body?.blocked.down,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  for (const point of barPoints) {
    const at = await toPage(page, point.x, point.y);
    const found = await page.evaluate(
      ([x, y]) => document.elementFromPoint(x, y)?.tagName ?? 'off screen',
      [at.x, at.y],
    );
    expect(['BODY', 'DIV'], `${point.x}, ${point.y} is in a bar`).toContain(found);
  }
}

const owners = (page: Page) =>
  page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      touchUi: { diagState: () => { owners: { control: string }[] } };
    };
    return g.touchUi.diagState().owners.map((o) => o.control);
  });

const fingersDown = (page: Page) =>
  page.evaluate(() => window.__game.input.pointers.filter((p) => p.isDown).length);

const held = (page: Page, action: string) => expect.poll(() => actionHeld(page, action));

const shots = (page: Page) =>
  page.evaluate(() =>
    (window.__game.scene.getScene('Game') as unknown as GameScene).playerShots.getLength(),
  );

async function waitForMoveLeft(page: Page, px: number) {
  const start = (await gameSnapshot(page)).playerX;
  await page.waitForFunction(
    (limit) => (window.__game.scene.getScene('Game') as unknown as GameScene).player.x < limit,
    start - px,
    { timeout: GAME_WAIT_MS },
  );
}

test('on an iPad, ATTACK, SPECIAL and the menu button answer from the bar beside them', async ({
  page,
}) => {
  await useIpadSize(page);
  await startLevel(page, [IPAD.attack, IPAD.special, IPAD.menu]);
  const fingers = await Fingers.on(page);
  expect(await shots(page)).toBe(0);

  await fingers.down(1, IPAD.attack.x, IPAD.attack.y);
  await held(page, 'attack').toBe(true);
  await expect.poll(() => shots(page), { timeout: GAME_WAIT_MS }).toBeGreaterThan(0);
  await fingers.up(1);
  await held(page, 'attack').toBe(false);

  await fingers.down(2, IPAD.special.x, IPAD.special.y);
  await held(page, 'special').toBe(true);
  // The hero used the move, so it is now recharging.
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        specialReadyAt: number;
        time: { now: number };
      };
      return g.specialReadyAt > g.time.now;
    },
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  await fingers.up(2);
  await held(page, 'special').toBe(false);

  await fingers.tap(IPAD.menu.x, IPAD.menu.y);
  await waitForScene(page, 'Pause');
  expect(await activeScenes(page)).toEqual(['Pause']);
});

test('on an iPad, the joystick steers from the bar, and a lift or a cancel stops the hero', async ({
  page,
}) => {
  await useIpadSize(page);
  await startLevel(page, [IPAD.joystick, IPAD.joystickRight, IPAD.joystickLeft]);
  const fingers = await Fingers.on(page);

  // A finger that starts in the bar.
  await fingers.down(1, IPAD.joystick.x, IPAD.joystick.y);
  await expect.poll(() => owners(page)).toEqual(['joy']);
  await fingers.move(1, IPAD.joystickRight.x, IPAD.joystickRight.y);
  await waitForMoveRight(page, 60);
  await fingers.move(1, IPAD.joystickLeft.x, IPAD.joystickLeft.y);
  await held(page, 'left').toBe(true);
  await waitForMoveLeft(page, 20);
  await fingers.up(1);
  await held(page, 'left').toBe(false);
  await waitUntilStill(page);

  // A thumb that starts on the joystick, slides into the bar and comes back.
  await fingers.down(2, ON_GAME.joystick.x, ON_GAME.joystick.y);
  await fingers.move(2, ON_GAME.joystickRight.x, ON_GAME.joystickRight.y);
  await waitForMoveRight(page, 60);
  await fingers.move(2, IPAD.joystickLeft.x, IPAD.joystickLeft.y);
  await held(page, 'left').toBe(true);
  await waitForMoveLeft(page, 20);
  await fingers.move(2, ON_GAME.joystickRight.x, ON_GAME.joystickRight.y);
  await held(page, 'right').toBe(true);
  await waitForMoveRight(page, 20);
  await fingers.up(2);
  await held(page, 'right').toBe(false);
  await waitUntilStill(page);

  // The system cancels the touch, as an edge swipe does.
  await fingers.down(3, IPAD.joystick.x, IPAD.joystick.y);
  await fingers.move(3, IPAD.joystickRight.x, IPAD.joystickRight.y);
  await waitForMoveRight(page, 40);
  await fingers.cancelAll();
  await held(page, 'right').toBe(false);
  await waitUntilStill(page);
  expect(await owners(page)).toEqual([]);
});

test('on a phone, the side bars work the joystick and ATTACK, and their empty part does nothing', async ({
  page,
}) => {
  await startLevel(page, [
    PHONE.joystick,
    PHONE.attack,
    PHONE.menu,
    PHONE.emptyLeft,
    PHONE.emptyRight,
  ]);
  const fingers = await Fingers.on(page);

  await fingers.down(1, PHONE.emptyLeft.x, PHONE.emptyLeft.y);
  await fingers.down(2, PHONE.emptyRight.x, PHONE.emptyRight.y);
  // The game has both fingers, so what follows shows they were ignored, not lost.
  await expect.poll(() => fingersDown(page)).toBe(2);
  await waitFrames(page);
  expect(await owners(page)).toEqual([]);
  expect(await actionHeld(page, 'jump')).toBe(false);
  expect(
    await page.evaluate(
      () =>
        (window.__game.scene.getScene('Game') as unknown as GameScene).player.body?.blocked.down,
    ),
  ).toBe(true);
  await fingers.up(1);
  await fingers.up(2);

  await fingers.down(3, PHONE.joystick.x, PHONE.joystick.y);
  await held(page, 'left').toBe(true);
  await fingers.move(3, ON_GAME.joystickRight.x, ON_GAME.joystickRight.y);
  await waitForMoveRight(page, 40);

  await fingers.down(4, PHONE.attack.x, PHONE.attack.y);
  await held(page, 'attack').toBe(true);
  await expect.poll(() => shots(page), { timeout: GAME_WAIT_MS }).toBeGreaterThan(0);
  await fingers.up(4);
  await fingers.up(3);

  await fingers.tap(PHONE.menu.x, PHONE.menu.y);
  await waitForScene(page, 'Pause');
  expect(await activeScenes(page)).toEqual(['Pause']);
});

test('on a phone, a palm resting in the left bar does not take the joystick from the thumb', async ({
  page,
}) => {
  await startLevel(page, [PHONE.joystick, PHONE.palm]);
  const fingers = await Fingers.on(page);
  // Counts the moves the page gets, to show that the palm's moves arrived and were ignored.
  await page.evaluate(() => {
    window.__moves = 0;
    window.addEventListener('touchmove', () => {
      window.__moves = (window.__moves ?? 0) + 1;
    });
  });
  const moves = () => page.evaluate(() => window.__moves ?? 0);

  await fingers.down(1, PHONE.joystick.x, PHONE.joystick.y);
  await held(page, 'left').toBe(true);
  await fingers.down(2, ON_GAME.joystick.x, ON_GAME.joystick.y);
  await fingers.move(2, ON_GAME.joystickRight.x, ON_GAME.joystickRight.y);
  await waitForMoveRight(page, 40);

  const before = await moves();
  await fingers.move(1, PHONE.palm.x, PHONE.palm.y);
  await expect.poll(moves).toBeGreaterThan(before);
  await waitForMoveRight(page, 40);
  expect(await actionHeld(page, 'left')).toBe(false);

  await fingers.up(2);
  await held(page, 'right').toBe(false);
  await waitUntilStill(page);
  const lifted = await moves();
  await fingers.move(1, PHONE.joystick.x, PHONE.joystick.y);
  await expect.poll(moves).toBeGreaterThan(lifted);
  await waitFrames(page);
  expect(await actionHeld(page, 'left')).toBe(false);
  expect(await actionHeld(page, 'right')).toBe(false);
  expect(await owners(page)).toEqual(['idle']);
  await fingers.up(1);
});

test('a finger from a bar picks nothing on Pause or a puzzle, and takes the joystick back after', async ({
  page,
}) => {
  await useIpadSize(page);
  await startLevel(page, [IPAD.joystick, IPAD.attack, IPAD.menu]);
  const fingers = await Fingers.on(page);
  await fingers.down(1, IPAD.joystick.x, IPAD.joystick.y);
  await fingers.move(1, IPAD.joystickRight.x, IPAD.joystickRight.y);
  await waitForMoveRight(page, 40);

  await fingers.tap(IPAD.menu.x, IPAD.menu.y, 2);
  await waitForScene(page, 'Pause');
  await fingers.tap(IPAD.attack.x, IPAD.attack.y, 3);
  await fingers.tap(IPAD.menu.x, IPAD.menu.y, 4);
  // The held finger moves while the game is paused. Nothing takes it.
  await fingers.move(1, IPAD.joystickLeft.x, IPAD.joystickLeft.y);
  await waitFrames(page);
  expect(await owners(page)).toEqual([]);
  expect(await actionHeld(page, 'left')).toBe(false);
  const resume = await textAt(page, 'Pause', 'RESUME');
  await fingers.down(5, IPAD.attack.x, IPAD.attack.y);
  await fingers.move(5, resume.x, resume.y);
  await fingers.up(5);
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['Pause']);

  await fingers.tap(resume.x, resume.y, 6);
  await waitForScene(page, 'Game');
  await waitUntilStill(page);
  expect(await actionHeld(page, 'right')).toBe(false);
  await fingers.move(1, IPAD.joystickRight.x, IPAD.joystickRight.y);
  await waitForMoveRight(page, 40);

  // A set-up shortcut to the puzzle. The touches are real.
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as { openPuzzle: () => void }).openPuzzle();
  });
  await waitForScene(page, 'Puzzle');
  await fingers.tap(IPAD.attack.x, IPAD.attack.y, 7);
  const wrong = await puzzleOption(page, false);
  await fingers.down(8, IPAD.attack.x, IPAD.attack.y);
  await fingers.move(8, wrong.x, wrong.y);
  await fingers.up(8);
  await waitFrames(page);
  expect(await puzzleState(page)).toMatchObject({ mistakes: 0, feedback: '' });

  const right = await puzzleOption(page, true);
  await fingers.tap(right.x, right.y, 9);
  await waitForScene(page, 'Game');
  await waitUntilStill(page);
  await fingers.move(1, IPAD.joystickRight.x + 5, IPAD.joystickRight.y);
  await waitForMoveRight(page, 40);
  await fingers.up(1);
});
