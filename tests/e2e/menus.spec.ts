import { expect, test, type Page } from '@playwright/test';
import {
  activeScenes,
  clearStorage,
  gameSnapshot,
  hasSave,
  holdUntil,
  openGame,
  press,
  seedSave,
  seedSaveV2,
  waitForScene,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('a new game starts in the chosen world with the chosen hero', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  await press(page, 'Enter'); // NEW GAME is first when there is no save
  await waitForScene(page, 'Select');
  await press(page, 'ArrowRight'); // Penguin
  await press(page, 'Enter');
  await waitForScene(page, 'MapSelect');
  await press(page, 'Enter'); // the first world not cleared is selected: the Desert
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

test('Shift attacks and M starts the special cooldown', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  interface Cooldowns {
    playerShots: { getLength: () => number };
    specialReadyAt: number;
    time: { now: number };
  }

  await holdUntil(page, 'Shift', () => {
    const g = window.__game.scene.getScene('Game') as unknown as Cooldowns;
    return g.playerShots.getLength() > 0;
  });
  const before = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as Cooldowns;
    return g.specialReadyAt <= g.time.now;
  });
  await holdUntil(page, 'm', () => {
    const g = window.__game.scene.getScene('Game') as unknown as Cooldowns;
    return g.specialReadyAt > g.time.now;
  });

  expect(before).toBe(true);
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
  // Rows: move left, move right, jump, attack. Change the first attack key to F. The second
  // slot keeps its default, Shift (16).
  for (let i = 0; i < 3; i++) await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await press(page, 'f');

  const saved = await page.evaluate(() => localStorage.getItem('bubbagames.controls.v1'));
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ attack: [70, 16] });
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
  // Guards the emulation, not the game: if a Chromium update stopped reporting a fine pointer
  // here, keyboard mode would fail for the wrong reason, and this line says why.
  expect(await page.evaluate(() => matchMedia('(pointer: fine)').matches)).toBe(true);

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
  await waitForResetPrompt(page, true);
  await press(page, 'Enter');
  await waitForResetPrompt(page, false);
  expect(await hasSave(page)).toBe(true);

  await press(page, 'Enter');
  await waitForResetPrompt(page, true);
  await press(page, 'Escape'); // ESC also keeps it
  await waitForResetPrompt(page, false);
  expect(await hasSave(page)).toBe(true);

  await press(page, 'Enter');
  await waitForResetPrompt(page, true);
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
  expect([g.map, g.level, g.hero, g.lives]).toEqual(['tundra', 1, 'santa', 3]);

  await loseLastLife();
  await waitForScene(page, 'GameOver');
  await press(page, 'Escape');
  await waitForScene(page, 'Title');
});

test('VICTORY: ENTER goes back to the title', async ({ page }) => {
  // Five worlds are cleared, so this boss is the sixth clear. Fewer would return to map select.
  await seedSaveV2(page, {
    character: 'fairy',
    cleared: ['desert', 'tundra', 'cloud', 'coral', 'forest'],
    map: 'candy',
    level: 6,
  });
  await openGame(page, '?map=candy&level=6&char=fairy');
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

test('desktop browser zoom is left alone on the title and in play', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');
  await expectZoomAllowed(page);

  await openGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');
  await expectZoomAllowed(page);
});

/**
 * Ctrl+plus and Ctrl+scroll over the game are how desktop browsers zoom. Real input goes through
 * Playwright, and a window listener added after the game's own reads whether anything cancelled
 * it. Phaser listens on the window for keys and on the canvas for the wheel, so both run first.
 */
async function expectZoomAllowed(page: Page) {
  await page.evaluate(() => {
    const seen: Record<string, boolean> = {};
    (window as unknown as { __zoom: Record<string, boolean> }).__zoom = seen;
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.code === 'Equal') seen.key = e.defaultPrevented;
    });
    window.addEventListener('wheel', (e) => {
      if (e.ctrlKey) seen.wheel = e.defaultPrevented;
    });
  });
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('No game canvas');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.keyboard.down('Control');
  await page.keyboard.press('Equal');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Control');

  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { __zoom: Record<string, boolean> }).__zoom),
    )
    .toEqual({ key: false, wheel: false });
}

/** Waits for the RESET PROGRESS question to open or close. */
async function waitForResetPrompt(page: Page, open: boolean) {
  await page.waitForFunction(
    (o) =>
      ((window.__game.scene.getScene('Title') as unknown as { resetPrompt: unknown })
        .resetPrompt !==
        null) ===
      o,
    open,
  );
}

test.describe('a touchscreen laptop', () => {
  // A touchscreen laptop has touch points and a mouse or trackpad as its primary pointer. ADR 0008
  // keeps it on keyboard controls. Chromium's touch emulation always reports a coarse primary
  // pointer, which makes it look like a tablet, so this answers the two pointer queries the way
  // a touchscreen laptop does. The touch points, the detection code and the game are all real.
  test.use({ hasTouch: true, isMobile: false });

  test('keeps keyboard controls even though it has a touchscreen', async ({ page }) => {
    await page.addInitScript(() => {
      const real = window.matchMedia.bind(window);
      const laptop = new Map([
        ['(pointer: fine)', true],
        ['(pointer: coarse)', false],
      ]);
      window.matchMedia = (query: string) => {
        const list = real(query);
        const answer = laptop.get(query);
        if (answer === undefined) return list;
        // Only `matches` is overridden. The rest of the MediaQueryList stays the browser's own.
        Object.defineProperty(list, 'matches', { value: answer });
        return list;
      };
    });
    await openGame(page);
    await waitForScene(page, 'Title');

    const device = await page.evaluate(() => ({
      touchPoints: navigator.maxTouchPoints,
      primaryFine: matchMedia('(pointer: fine)').matches,
      touchMode: document.body.classList.contains('touch'),
    }));

    expect(device.touchPoints).toBeGreaterThan(0);
    expect(device.primaryFine).toBe(true);
    expect(device.touchMode).toBe(false);
    expect(
      await page.evaluate(() =>
        (
          window.__game.scene.getScene('Title') as unknown as { items: { key: string }[] }
        ).items.some((i) => i.key === 'controls'),
      ),
    ).toBe(true);
  });
});
