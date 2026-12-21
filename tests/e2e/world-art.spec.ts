// Per-world backgrounds (ADR 0013, B1). Each screen keeps the backgrounds of the world it shows
// and frees the rest, and no sprite falls back to Phaser's missing-texture placeholder.
//
// The Boss, Game Over and Victory shortcuts (`takeDamage`, `loseLife`, `onBossDefeated`,
// `dropPower`) are set-up shortcuts. They put the game in the state under test without playing up
// to it. Nothing here depends on the frame rate: every check waits for a scene or a game state.
import { expect, test, type Page } from '@playwright/test';
import { MAP_ORDER } from '../../src/constants';
import {
  bgKeys,
  clearStorage,
  expectArt,
  GAME_WAIT_MS,
  gameSnapshot,
  holdUntil,
  logEntries,
  missingTextures,
  openGame,
  press,
  seedSave,
  seedSaveV2,
  texturePixels,
  waitForScene,
  waitFrames,
  worldArtLog,
  worldTextureCount,
  WORLD_BACKGROUND_PIXELS,
} from './helpers';

/** Desert and Tundra, which the Title, new-game Select, Controls and Victory screens show. */
const MENU_KEYS = bgKeys('desert', 'tundra');

/**
 * Pixels of the art every world shares (textures with no world mark and no `bg_` prefix). W1d
 * measured the peak at 257,507 px (the Title after visiting levels, all six heroes, easy and
 * hard, levels 1, 3 and 6 of every world). This is that peak plus 10%, rounded up (ADR 0013,
 * W1 Budgets).
 */
const SHARED_ART_PIXELS = 283_258;

/** Per-world art besides the three backgrounds, at most (ADR 0013, W1 Budgets). */
const WORLD_ART_PIXELS = 300_000;

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

async function loseLastLife(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      lives: number;
      loseLife: () => void;
    };
    g.lives = 1;
    g.loseLife();
  });
  await waitForScene(page, 'GameOver');
}

test('the Title shows Desert and Tundra and nothing else', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  await expectArt(page, MENU_KEYS);
});

test('a new game keeps the menu worlds on the hero select and map select, then holds only the desert', async ({
  page,
}) => {
  await openGame(page);
  await waitForScene(page, 'Title');
  await press(page, 'Enter'); // NEW GAME is first when there is no save
  await waitForScene(page, 'Select');
  await expectArt(page, MENU_KEYS);

  await press(page, 'Enter');
  await waitForScene(page, 'MapSelect');
  await expectArt(page, MENU_KEYS);

  await press(page, 'Enter');
  await waitForScene(page, 'Game');
  await expectArt(page, bgKeys('desert'));
});

test('a reef level from the dev URL holds only the coral backgrounds', async ({ page }) => {
  await openGame(page, '?map=coral&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  await expectArt(page, bgKeys('coral'));
});

test('CONTINUE from a coral save starts a reef level with only coral backgrounds', async ({
  page,
}) => {
  await seedSave(page, { map: 'coral', level: 3, character: 'fairy', difficulty: 'normal' });
  await openGame(page);
  await waitForScene(page, 'Title');
  await expectArt(page, MENU_KEYS);
  const menuTextures = await worldTextureCount(page, 'desert', 'tundra');
  expect(menuTextures).toBeGreaterThan(6);
  expect(await worldArtLog(page)).toEqual([
    { maps: 'desert,tundra', drawn: menuTextures, removed: 0 },
  ]);

  await press(page, 'Enter'); // CONTINUE is first when there is a save
  await waitForScene(page, 'Game');

  expect((await gameSnapshot(page)).map).toBe('coral');
  await expectArt(page, bgKeys('coral'));
  expect(await worldArtLog(page)).toEqual([
    { maps: 'desert,tundra', drawn: menuTextures, removed: 0 },
    { maps: 'coral', drawn: await worldTextureCount(page, 'coral'), removed: menuTextures },
  ]);
});

test('CONTINUE into a reef level zeroes the canvas of the desert sky it frees', async ({
  page,
}) => {
  await seedSave(page, { map: 'coral', level: 3, character: 'fairy', difficulty: 'normal' });
  await openGame(page);
  await waitForScene(page, 'Title');
  // A set-up shortcut: keep the sky's canvas so the test can read its size after the texture is
  // gone. The texture manager no longer holds it by then.
  await page.evaluate(() => {
    (window as unknown as { __skyCanvas: unknown }).__skyCanvas = window.__game.textures
      .get('bg_desert_sky')
      .getSourceImage();
  });

  await press(page, 'Enter'); // CONTINUE
  await waitForScene(page, 'Game');

  expect(
    await page.evaluate(() => {
      const c = (window as unknown as { __skyCanvas: HTMLCanvasElement }).__skyCanvas;
      return [c.width, c.height];
    }),
  ).toEqual([0, 0]);
});

test('losing a life on a reef level keeps the coral textures and draws no new layers', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=2&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const entries = (await worldArtLog(page)).length;

  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as { loseLife: () => void }).loseLife();
  });
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        dying: boolean;
        lives: number;
      };
      return !g.dying && g.lives >= 1;
    },
    undefined,
    { timeout: GAME_WAIT_MS },
  );

  await expectArt(page, bgKeys('coral'));
  const added = (await worldArtLog(page)).slice(entries);
  expect(added.filter((e) => e.drawn > 0)).toEqual([]);
});

test('GAME OVER on a reef level shows the coral backgrounds, and TRY AGAIN keeps them', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=2&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  await loseLastLife(page);
  await expectArt(page, bgKeys('coral'));

  await press(page, 'Enter');
  await waitForScene(page, 'Game');
  await expectArt(page, bgKeys('coral'));
});

test('BACK TO TITLE from GAME OVER on a reef level brings back the menu worlds', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=2&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  await loseLastLife(page);

  await press(page, 'Escape');
  await waitForScene(page, 'Title');

  await expectArt(page, MENU_KEYS);
});

test('quitting from Pause on a reef level brings back the menu worlds', async ({ page }) => {
  await openGame(page, '?map=coral&level=2&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  await press(page, 'Escape');
  await waitForScene(page, 'Pause');
  await expectArt(page, bgKeys('coral'));
  await press(page, 'x');
  await waitForScene(page, 'Title');

  await expectArt(page, MENU_KEYS);
});

test('the Controls screen shows the menu worlds and the desert sky', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  // Title menu without a save: NEW GAME, DIFFICULTY, CONTROLS, SOUND
  await press(page, 'ArrowDown');
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await waitForScene(page, 'Controls');

  await expectArt(page, MENU_KEYS);
  const skies = await page.evaluate(() =>
    window.__game.scene
      .getScene('Controls')
      .children.list.filter((o) => o.type === 'Image')
      .map((o) => (o as unknown as { texture: { key: string } }).texture.key),
  );
  expect(skies).toContain('bg_desert_sky');
});

test('VICTORY after the Gingerbread Nutcracker shows the menu worlds, and ENTER returns to the Title', async ({
  page,
}) => {
  // Five worlds are cleared, so this boss is the sixth clear and leads to Victory.
  await seedSaveV2(page, {
    character: 'fairy',
    cleared: ['desert', 'tundra', 'cloud', 'coral', 'forest'],
    map: 'candy',
    level: 6,
  });
  await openGame(page, '?map=candy&level=6&char=fairy');
  await waitForScene(page, 'Game');
  const candyTextures = await worldTextureCount(page, 'candy');
  expect(await worldArtLog(page)).toEqual([{ maps: 'candy', drawn: candyTextures, removed: 0 }]);
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      boss?: object;
      onBossDefeated: (b: object) => void;
    };
    if (!g.boss) throw new Error('Level 6 has no boss');
    g.onBossDefeated(g.boss);
  });
  await waitForScene(page, 'Victory');
  await expectArt(page, MENU_KEYS);
  expect((await worldArtLog(page)).slice(1)).toEqual([
    {
      maps: 'desert,tundra',
      drawn: await worldTextureCount(page, 'desert', 'tundra'),
      removed: candyTextures,
    },
  ]);

  await press(page, 'Enter');
  await waitForScene(page, 'Title');
  await expectArt(page, MENU_KEYS);
  expect((await worldArtLog(page)).slice(2)).toEqual([
    { maps: 'desert,tundra', drawn: 0, removed: 0 },
  ]);
});

test('a gold hero switch on a reef level keeps the coral backgrounds while it is open and after', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=2&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      player: { x: number; y: number };
      dropPower: (kind: string, x: number, y: number) => void;
    };
    g.dropPower('gold', g.player.x, g.player.y);
  });
  await waitForScene(page, 'Select');
  await expectArt(page, bgKeys('coral'));

  await press(page, 'n');
  await waitForScene(page, 'Game');

  await expectArt(page, bgKeys('coral'));
  expect((await texturePixels(page)).worlds).toEqual(['coral']);
});

test('level 1 to level 2 in the same world draws no backgrounds', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const desertTextures = await worldTextureCount(page, 'desert');
  expect(await worldArtLog(page)).toEqual([{ maps: 'desert', drawn: desertTextures, removed: 0 }]);
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      gateSolved: boolean;
      def: { exitX: number };
      player: { setPosition: (x: number, y: number) => void };
      invulnUntil: number;
      time: { now: number };
    };
    g.gateSolved = true;
    g.player.setPosition(g.def.exitX - 90, 300);
    g.invulnUntil = g.time.now + 99_999;
  });

  await holdUntil(
    page,
    'd',
    () => (window.__game.scene.getScene('Game') as unknown as { level: number }).level === 2,
  );
  await waitForScene(page, 'Game');
  await waitFrames(page, 3);

  expect(await worldArtLog(page)).toEqual([
    { maps: 'desert', drawn: desertTextures, removed: 0 },
    { maps: 'desert', drawn: 0, removed: 0 },
  ]);
  await expectArt(page, bgKeys('desert'));
});

test('a level holds one world of art and stays inside the texture pixel budget', async ({
  page,
}) => {
  await openGame(page, '?map=cloud&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');

  const pixels = await texturePixels(page);

  expect(pixels.worlds).toEqual(['cloud']);
  expect(pixels.backgrounds).toBe(WORLD_BACKGROUND_PIXELS);
  expect(pixels.world).toBeGreaterThan(0);
  expect(pixels.world).toBeLessThanOrEqual(WORLD_ART_PIXELS);
  expect(pixels.shared).toBeLessThanOrEqual(SHARED_ART_PIXELS);
  expect(pixels.shared + pixels.world + pixels.backgrounds).toBeLessThanOrEqual(
    SHARED_ART_PIXELS + WORLD_BACKGROUND_PIXELS + WORLD_ART_PIXELS,
  );
});

test("the Title holds the menu worlds' art and no more", async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  const pixels = await texturePixels(page);

  expect(pixels.worlds).toEqual(['desert', 'tundra']);
  expect(pixels.backgrounds).toBe(2 * WORLD_BACKGROUND_PIXELS);
  expect(pixels.world).toBeGreaterThan(0);
  expect(pixels.world).toBeLessThanOrEqual(2 * WORLD_ART_PIXELS);
  expect(pixels.shared).toBeLessThanOrEqual(SHARED_ART_PIXELS);
});

for (const map of MAP_ORDER) {
  for (const level of [3, 6]) {
    test(`${map} level ${level} shows no missing textures and logs no missing enemy textures`, async ({
      page,
    }) => {
      await openGame(page, `?map=${map}&level=${level}&char=ant&diff=easy`);
      await waitForScene(page, 'Game');
      await waitFrames(page, 3);

      expect(await missingTextures(page)).toEqual([]);
      const errors = (await logEntries(page)).filter(
        (e) => e.level === 'error' && e.msg === 'missing enemy textures',
      );
      expect(errors).toEqual([]);
      expect((await texturePixels(page)).worlds).toEqual([map]);
    });
  }
}
