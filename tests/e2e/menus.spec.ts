import { expect, test } from '@playwright/test';
import {
  activeScenes,
  clearStorage,
  gameSnapshot,
  hasSave,
  holdUntil,
  openGame,
  press,
  seedSave,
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

test('RESET PROGRESS asks first: ENTER keeps the save, LEFT then ENTER erases it', async ({
  page,
}) => {
  await seedSave(page, { map: 'tundra', level: 3, character: 'penguin' });
  await openGame(page);
  await waitForScene(page, 'Title');
  const resetIndex = await page.evaluate(() =>
    (
      window.__game.scene.getScene('Title') as unknown as { items: { key: string }[] }
    ).items.findIndex((i) => i.key === 'reset'),
  );
  for (let i = 0; i < resetIndex; i++) await press(page, 'ArrowDown');

  await press(page, 'Enter'); // open the question, NO is selected
  await press(page, 'Enter');
  expect(await hasSave(page)).toBe(true);

  await press(page, 'Enter');
  await press(page, 'Escape'); // ESC also keeps it
  expect(await hasSave(page)).toBe(true);

  await press(page, 'Enter');
  await press(page, 'ArrowLeft');
  await press(page, 'Enter');
  await expect.poll(() => hasSave(page)).toBe(false);
});

test('GAME OVER: ENTER tries again from level 1 and ESC goes to the title', async ({ page }) => {
  await openGame(page, '?map=tundra&level=2&char=santa');
  await waitForScene(page, 'Game');
  const loseLastLife = () =>
    // Set-up shortcut: losing the last life is what leads to GAME OVER.
    page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        lives: number;
        loseLife: () => void;
      };
      g.lives = 1;
      g.loseLife();
    });

  await loseLastLife();
  await waitForScene(page, 'GameOver');
  await press(page, 'Enter');
  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['tundra', 1, 'santa']);

  await loseLastLife();
  await waitForScene(page, 'GameOver');
  await press(page, 'Escape');
  await waitForScene(page, 'Title');
});

test('VICTORY: ENTER goes back to the title', async ({ page }) => {
  await openGame(page, '?map=cloud&level=6&char=fairy');
  await waitForScene(page, 'Game');
  // Set-up shortcut: beating the last map's boss is what leads to VICTORY.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      boss?: object;
      onBossDefeated: (b: object) => void;
    };
    if (!g.boss) throw new Error('Level 6 has no boss');
    g.onBossDefeated(g.boss);
  });
  await waitForScene(page, 'Victory');
  await press(page, 'Enter');
  await waitForScene(page, 'Title');
});

test('desktop browser zoom is left alone', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  // Ctrl+wheel and Ctrl+plus are how desktop browsers zoom. The game must not cancel either.
  const cancelled = await page.evaluate(() => {
    const wheel = new WheelEvent('wheel', { ctrlKey: true, deltaY: -100, cancelable: true });
    const key = new KeyboardEvent('keydown', { key: '=', ctrlKey: true, cancelable: true });
    document.querySelector('canvas')?.dispatchEvent(wheel);
    window.dispatchEvent(key);
    return { wheel: wheel.defaultPrevented, key: key.defaultPrevented };
  });

  expect(cancelled).toEqual({ wheel: false, key: false });
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(false);
});
