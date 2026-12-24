import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  activeScenes,
  bannerAtResume,
  clearStorage,
  GAME_WAIT_MS,
  gameSnapshot,
  hasSave,
  holdLevelBanner,
  holdUntil,
  levelBanner,
  noteBannerAtResume,
  openGame,
  press,
  seedSave,
  selectState,
  waitForScene,
  waitFrames,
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

test('the SPECIAL label is green when ready, also after a restart, and grey while it cools down', async ({
  page,
}) => {
  /** What comes after the key names, with every number as N, and the colour. */
  const label = () =>
    page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        hudText: { special: { text: string; style: { color: string } } };
      };
      const { text, style } = g.hudText.special;
      return [text.replace(/^.*\] /, '').replace(/\d+/, 'N'), style.color];
    });
  const ready = ['READY', '#63c74d'];
  // The Mermaid's special cools down for 8 s, which leaves time to read the label.
  await openGame(page, '?map=desert&level=1&char=mermaid&diff=easy');
  await waitForScene(page, 'Game');
  await expect.poll(label).toEqual(ready);

  // Left while the label is ready, so the next level has to colour its own new label.
  await press(page, 'p');
  await waitForScene(page, 'Pause');
  await press(page, 'x');
  await waitForScene(page, 'Title');
  await press(page, 'Enter'); // CONTINUE is first when there is a save
  await waitForScene(page, 'Game');
  await expect.poll(label).toEqual(ready);

  await holdUntil(page, 'm', () => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      specialReadyAt: number;
      time: { now: number };
    };
    return g.specialReadyAt > g.time.now;
  });
  await expect.poll(label).toEqual(['Ns', '#8b9bb4']);

  // Set-up shortcut: the cooldown is over at once.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as { specialReadyAt: number };
    g.specialReadyAt = 0;
  });
  await expect.poll(label).toEqual(ready);
});

test('pause, resume and quit to the title', async ({ page }) => {
  await openGame(page, '?map=tundra&level=2&char=santa');
  await waitForScene(page, 'Game');

  // The pause key is often still held as the screen opens. A second `down` of a held key is the
  // browser's key repeat.
  await page.keyboard.down('p');
  await waitForScene(page, 'Pause');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('p');
    await waitFrames(page, 2);
    expect(await activeScenes(page)).toEqual(['Pause']);
  }
  await page.keyboard.up('p');
  // Held to resume, neither key may pause again with its repeats. A new press of it still does.
  for (const key of ['p', 'Escape']) {
    await page.keyboard.down(key);
    await waitForScene(page, 'Game');
    for (let i = 0; i < 3; i++) {
      await page.keyboard.down(key);
      await waitFrames(page, 2);
      expect(await activeScenes(page)).toEqual(['Game']);
    }
    await page.keyboard.up(key);
    await press(page, key);
    await waitForScene(page, 'Pause');
  }
  await press(page, 'x');
  await waitForScene(page, 'Title');

  expect(await activeScenes(page)).toEqual(['Title']);
});

test('PAUSED shows without the level banner, which returns on resume', async ({ page }) => {
  await openGame(page, '?map=tundra&level=2&char=santa');
  await waitForScene(page, 'Game');

  await holdLevelBanner(page);
  await press(page, 'p');
  await waitForScene(page, 'Pause');
  const paused = await levelBanner(page);
  expect(paused.alpha).toBeGreaterThan(0);
  expect(paused.visible).toBe(false);
  await noteBannerAtResume(page);
  await press(page, 'p');
  await waitForScene(page, 'Game');

  // As it was, not faded out: the name has the rest of its time to show.
  expect(await bannerAtResume(page)).toEqual({ visible: true, alpha: paused.alpha });
});

test('a rebound attack key is saved, and kept for this visit when saving fails', async ({
  page,
}) => {
  await openGame(page);
  await waitForScene(page, 'Title');
  // Title menu without a save: NEW GAME, DIFFICULTY, CONTROLS, SOUND
  await press(page, 'ArrowDown');
  await press(page, 'ArrowDown');
  // Enter stays down into the Controls screen, where its repeats must neither open a slot nor be
  // bound to one.
  await page.keyboard.down('Enter');
  await waitForScene(page, 'Controls');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('Enter');
    await waitFrames(page, 2);
  }
  await page.keyboard.up('Enter');
  expect(
    await page.evaluate(() => ({
      waiting: (window.__game.scene.getScene('Controls') as unknown as { waiting: boolean })
        .waiting,
      saved: localStorage.getItem('bubbagames.controls.v1'),
    })),
  ).toEqual({ waiting: false, saved: null });
  // Rows: move left, move right, jump, attack. Change the first attack key to F. The second
  // slot keeps its default, Shift (16).
  for (let i = 0; i < 3; i++) await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await press(page, 'f');

  const saved = await page.evaluate(() => localStorage.getItem('bubbagames.controls.v1'));
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ attack: [70, 16] });

  // Storage stops taking writes. The new key must still be in use after leaving the screen.
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await press(page, 'Enter');
  await press(page, 'g');
  await press(page, 'Escape');
  await waitForScene(page, 'Title');

  expect(await keyLine(page)).toContain('ATTACK: G');
  expect(await page.evaluate(() => localStorage.getItem('bubbagames.controls.v1'))).toBe(saved);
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
  // N answers NO and stays down into the level, where its repeats must not turn the sound off.
  await page.keyboard.down('n');
  await waitForScene(page, 'Game');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('n');
    await waitFrames(page, 2);
  }
  expect((await gameSnapshot(page)).hero).toBe('ant');
  await press(page, 'p');
  await waitForScene(page, 'Pause');
  expect(await pauseHint(page)).toContain('SOUND ON');
  await press(page, 'p');
  await waitForScene(page, 'Game');
  await page.keyboard.up('n');

  // A new press of N still works.
  await press(page, 'n');
  await press(page, 'p');
  await waitForScene(page, 'Pause');
  expect(await pauseHint(page)).toContain('SOUND OFF');
});

test('with X and Backspace both pausing, the pause screen quits with Z', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('bubbagames.controls.v1', JSON.stringify({ pause: [88, 8] }));
  });
  await openGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');

  await press(page, 'x');
  await waitForScene(page, 'Pause');
  expect(await pauseHint(page)).toMatch(/Z - QUIT TO TITLE$/);
  await press(page, 'Backspace');
  await waitForScene(page, 'Game');
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['Game']);
  await press(page, 'x');
  await waitForScene(page, 'Pause');
  await press(page, 'z');
  await waitForScene(page, 'Title');

  expect(await activeScenes(page)).toEqual(['Title']);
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
  // N, the prompt's NO, is held with repeats from before the prompt opens. The page notes that
  // the prompt was built, so one that a repeat closed at once still fails below and not on a
  // timeout.
  await page.evaluate(() => {
    const seen = { opened: false, repeats: 0 };
    (window as unknown as { __prompt: typeof seen }).__prompt = seen;
    window.__game.scene.getScene('Select').events.once('create', () => {
      seen.opened = true;
    });
    window.addEventListener('keydown', (e) => {
      if (e.repeat && e.code === 'KeyN' && window.__game.scene.isActive('Select')) seen.repeats++;
    });
  });
  await page.keyboard.down('n');
  await page.keyboard.down('d');
  await expect
    .poll(
      async () => {
        await page.keyboard.down('n');
        return page.evaluate(
          () => (window as unknown as { __prompt: { opened: boolean } }).__prompt.opened,
        );
      },
      { timeout: GAME_WAIT_MS, intervals: [50] },
    )
    .toBe(true);
  await page.keyboard.up('d');
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('n');
    await waitFrames(page, 2);
  }
  await page.keyboard.up('n');
  expect(
    await page.evaluate(
      () => (window as unknown as { __prompt: { repeats: number } }).__prompt.repeats,
    ),
  ).toBeGreaterThan(0);
  expect(await activeScenes(page)).toEqual(['Select']);
  expect((await selectState(page)).step).toBe('confirm');

  // Both confirm keys in one frame, with a repeat between them: YES shows the heroes, and the
  // second key must not go on to choose one.
  const keys = { enter: 13, space: 32 };
  await page.evaluate(({ enter, space }) => {
    const send = (keyCode: number, repeat = false) => {
      // Phaser knows a key by its `keyCode`, so the events made here have to give one.
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      window.dispatchEvent(new KeyboardEvent('keydown', { keyCode, repeat }));
    };
    send(enter);
    send(enter, true);
    send(space);
  }, keys);
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['Select']);
  expect((await selectState(page)).step).toBe('choose');
  await page.evaluate(({ enter, space }) => {
    for (const keyCode of [enter, space]) {
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      window.dispatchEvent(new KeyboardEvent('keyup', { keyCode }));
    }
  }, keys);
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

/** The pause screen's line that lists its keys, in keyboard mode. */
async function pauseHint(page: Page): Promise<string | undefined> {
  return page.evaluate(() =>
    window.__game.scene
      .getScene('Pause')
      .children.list.filter((o) => o.type === 'Text')
      .map((o) => (o as unknown as { text: string }).text)
      .find((t) => t.includes('QUIT TO TITLE')),
  );
}

/** The Title's line that lists the player's keys. */
async function keyLine(page: Page): Promise<string | undefined> {
  return page.evaluate(() =>
    window.__game.scene
      .getScene('Title')
      .children.list.filter((o) => o.type === 'Text')
      .map((o) => (o as unknown as { text: string }).text)
      .find((t) => t.startsWith('MOVE:')),
  );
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
