// Per-world backgrounds (ADR 0013, B1). Each screen keeps the backgrounds of the world it shows
// and frees the rest, and no sprite falls back to Phaser's missing-texture placeholder.
//
// The Boss, Game Over and Victory shortcuts (`takeDamage`, `loseLife`, `onBossDefeated`,
// `dropPower`) are set-up shortcuts. They put the game in the state under test without playing up
// to it. Nothing here depends on the frame rate: every check waits for a scene or a game state.
import { expect, test, type Page } from '@playwright/test';
import {
  clearStorage,
  expectArt,
  GAME_WAIT_MS,
  gameSnapshot,
  holdUntil,
  openGame,
  press,
  seedSave,
  texturePixels,
  waitForScene,
  waitFrames,
  worldArtLog,
  worldKeys,
  WORLD_BACKGROUND_PIXELS,
} from './helpers';

/** Desert and Tundra, which the Title, new-game Select, Controls and Victory screens show. */
const MENU_KEYS = worldKeys('desert', 'tundra');

/**
 * Pixels of the art every world shares: sprites, tiles and shapes. It is 581,958 pixels measured
 * on this branch (not on main, which still holds every background) at Cloud level 1, plus 10%
 * (ADR 0013 decision 6). B1e confirms the figure.
 */
const SHARED_ART_PIXELS = 640_154;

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

test('a new game keeps the menu worlds on the hero select, then holds only the desert', async ({
  page,
}) => {
  await openGame(page);
  await waitForScene(page, 'Title');
  await press(page, 'Enter'); // NEW GAME is first when there is no save
  await waitForScene(page, 'Select');
  await expectArt(page, MENU_KEYS);

  await press(page, 'Enter');
  await waitForScene(page, 'Game');
  await expectArt(page, worldKeys('desert'));
});

test('a reef level from the dev URL holds only the coral backgrounds', async ({ page }) => {
  await openGame(page, '?map=coral&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  await expectArt(page, worldKeys('coral'));
});

test('CONTINUE from a coral save starts a reef level with only coral backgrounds', async ({
  page,
}) => {
  await seedSave(page, { map: 'coral', level: 3, character: 'fairy', difficulty: 'normal' });
  await openGame(page);
  await waitForScene(page, 'Title');
  await expectArt(page, MENU_KEYS);
  expect(await worldArtLog(page)).toEqual([{ maps: 'desert,tundra', drawn: 6, removed: 0 }]);

  await press(page, 'Enter'); // CONTINUE is first when there is a save
  await waitForScene(page, 'Game');

  expect((await gameSnapshot(page)).map).toBe('coral');
  await expectArt(page, worldKeys('coral'));
  expect(await worldArtLog(page)).toEqual([
    { maps: 'desert,tundra', drawn: 6, removed: 0 },
    { maps: 'coral', drawn: 3, removed: 6 },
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

  await expectArt(page, worldKeys('coral'));
  const added = (await worldArtLog(page)).slice(entries);
  expect(added.filter((e) => e.drawn > 0)).toEqual([]);
});

test('GAME OVER on a reef level shows the coral backgrounds, and TRY AGAIN keeps them', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=2&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  await loseLastLife(page);
  await expectArt(page, worldKeys('coral'));

  await press(page, 'Enter');
  await waitForScene(page, 'Game');
  await expectArt(page, worldKeys('coral'));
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
  await expectArt(page, worldKeys('coral'));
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

test('VICTORY after the reef boss shows the menu worlds, and ENTER returns to the Title', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=6&char=fairy');
  await waitForScene(page, 'Game');
  expect(await worldArtLog(page)).toEqual([{ maps: 'coral', drawn: 3, removed: 0 }]);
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
    { maps: 'desert,tundra', drawn: 6, removed: 3 },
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
  await expectArt(page, worldKeys('coral'));

  await press(page, 'n');
  await waitForScene(page, 'Game');

  await expectArt(page, worldKeys('coral'));
});

test('level 1 to level 2 in the same world draws no backgrounds', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  expect(await worldArtLog(page)).toEqual([{ maps: 'desert', drawn: 3, removed: 0 }]);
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
    { maps: 'desert', drawn: 3, removed: 0 },
    { maps: 'desert', drawn: 0, removed: 0 },
  ]);
  await expectArt(page, worldKeys('desert'));
});

test('a level holds one world of backgrounds and stays inside the texture pixel budget', async ({
  page,
}) => {
  await openGame(page, '?map=cloud&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');

  const pixels = await texturePixels(page);

  expect(pixels.backgrounds).toBe(WORLD_BACKGROUND_PIXELS);
  expect(pixels.shared).toBeLessThanOrEqual(SHARED_ART_PIXELS);
  expect(pixels.shared + pixels.backgrounds).toBeLessThanOrEqual(
    SHARED_ART_PIXELS + WORLD_BACKGROUND_PIXELS,
  );
});

test('the Title holds two worlds of backgrounds and no more', async ({ page }) => {
  await openGame(page);
  await waitForScene(page, 'Title');

  const pixels = await texturePixels(page);

  expect(pixels.backgrounds).toBe(2 * WORLD_BACKGROUND_PIXELS);
  expect(pixels.shared).toBeLessThanOrEqual(SHARED_ART_PIXELS);
});
