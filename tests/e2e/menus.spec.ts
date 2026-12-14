import { expect, test } from '@playwright/test';
import { activeScenes, clearStorage, gameSnapshot, hold, openGame, waitForScene } from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('a new game starts in the desert with the chosen hero', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  await page.keyboard.press('Enter'); // NEW GAME is first when there is no save
  await waitForScene(page, 'Select');
  await page.keyboard.press('ArrowRight'); // Penguin
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');

  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero, g.lives]).toEqual(['desert', 1, 'penguin', 3]);
});

test('the hero moves and attacks with the default keys', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  const start = (await gameSnapshot(page)).playerX;

  await hold(page, 'd', 600);
  const moved = (await gameSnapshot(page)).playerX;
  await page.keyboard.down('q');
  await page.waitForTimeout(300);
  const shots = await page.evaluate(() =>
    (
      window.__game.scene.getScene('Game') as unknown as {
        playerShots: { getLength: () => number };
      }
    ).playerShots.getLength(),
  );
  await page.keyboard.up('q');

  expect(moved).toBeGreaterThan(start + 100);
  expect(shots).toBeGreaterThan(0);
});

test('pause, resume and quit to the title', async ({ page }) => {
  await openGame(page, '?map=tundra&level=2&char=santa');
  await waitForScene(page, 'Game');

  await page.keyboard.press('p');
  await waitForScene(page, 'Pause');
  await page.keyboard.press('p');
  await waitForScene(page, 'Game');
  await page.keyboard.press('Escape');
  await waitForScene(page, 'Pause');
  await page.keyboard.press('x');
  await waitForScene(page, 'Title');

  expect(await activeScenes(page)).toEqual(['Title']);
});

test('a rebound attack key is saved for the next visit', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');
  // Title menu without a save: NEW GAME, DIFFICULTY, CONTROLS, SOUND
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Controls');
  // Rows: move left, move right, jump, attack. Change the attack key to F.
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await page.keyboard.press('f');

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
  await hold(page, 'd', 500);
  await waitForScene(page, 'Select');
  await page.keyboard.press('n');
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
  await hold(page, 'd', 500);
  await waitForScene(page, 'Select');
  await page.keyboard.press('y');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await waitForScene(page, 'Game');

  expect((await gameSnapshot(page)).hero).toBe('penguin');
});
