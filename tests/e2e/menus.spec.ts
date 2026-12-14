import { expect, test } from '@playwright/test';
import {
  activeScenes,
  clearStorage,
  gameSnapshot,
  holdUntil,
  openGame,
  press,
  waitForScene,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('a new game starts in the desert with the chosen hero', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  await press(page, 'Enter'); // NEW GAME is first when there is no save
  await waitForScene(page, 'Select');
  await press(page, 'ArrowRight'); // Penguin
  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero, g.lives]).toEqual(['desert', 1, 'penguin', 3]);
});

test('the hero moves and attacks with the default keys', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  const start = (await gameSnapshot(page)).playerX;

  await holdUntil(page, 'd', () => {
    const g = window.__game.scene.getScene('Game') as unknown as { player: { x: number } };
    return g.player.x > 400;
  });
  const moved = (await gameSnapshot(page)).playerX;
  // Attacking makes a shot. Hold Q until one appears.
  await holdUntil(page, 'q', () => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      playerShots: { getLength: () => number };
    };
    return g.playerShots.getLength() > 0;
  });

  expect(moved).toBeGreaterThan(start + 100);
});

test('pause, resume and quit to the title', async ({ page }) => {
  await openGame(page, '?map=tundra&level=2&char=santa');
  await waitForScene(page, 'Game');

  await press(page, 'p');
  await waitForScene(page, 'Pause');
  await press(page, 'p');
  await waitForScene(page, 'Game');
  await press(page, 'Escape');
  await waitForScene(page, 'Pause');
  await press(page, 'x');
  await waitForScene(page, 'Title');

  expect(await activeScenes(page)).toEqual(['Title']);
});

test('a rebound attack key is saved for the next visit', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');
  // Title menu without a save: NEW GAME, DIFFICULTY, CONTROLS, SOUND
  await press(page, 'ArrowDown');
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await waitForScene(page, 'Controls');
  // Rows: move left, move right, jump, attack. Change the attack key to F.
  for (let i = 0; i < 3; i++) await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await press(page, 'f');

  const saved = await page.evaluate(() => localStorage.getItem('bubbagames.controls.v1'));
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ attack: [70, null] });
});

test('a gold power-up offers a hero switch, and NO keeps the current hero', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');

  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      player: { x: number; y: number };
      dropPower: (kind: string, x: number, y: number) => void;
    };
    g.dropPower('gold', g.player.x + 50, g.player.y);
  });
  await holdUntil(page, 'd', () => window.__game.scene.isActive('Select'));
  await waitForScene(page, 'Select');
  await press(page, 'n');
  await waitForScene(page, 'Game');
  expect((await gameSnapshot(page)).hero).toBe('ant');
});

test('a gold power-up switches to another hero', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');

  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      player: { x: number; y: number };
      dropPower: (kind: string, x: number, y: number) => void;
    };
    g.dropPower('gold', g.player.x + 50, g.player.y);
  });
  await holdUntil(page, 'd', () => window.__game.scene.isActive('Select'));
  await waitForScene(page, 'Select');
  await press(page, 'y');
  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  expect((await gameSnapshot(page)).hero).toBe('penguin');
});

test('desktop shows no touch controls and keeps the page layout', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');

  const desktop = await page.evaluate(() => ({
    bodyClass: document.body.className,
    touchUi: (window.__game.scene.getScene('Game') as unknown as { touchUi?: object }).touchUi,
  }));

  expect(desktop).toEqual({ bodyClass: '', touchUi: undefined });
});
