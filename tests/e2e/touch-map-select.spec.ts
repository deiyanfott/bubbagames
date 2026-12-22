// Map select by touch (ADR 0014): tap a world to pick it, tap it again to start, BACK, the
// CLEARED marks after a boss win, CONTINUE, Game Over MAP SELECT and the version 1 move.
// Runs on a phone held upright and held sideways. Every test stands alone (ADR 0011).
import { expect, test } from '@playwright/test';
import {
  activeScenes,
  clearStorage,
  defeatBoss,
  gameSnapshot,
  hasV1Key,
  heroCard,
  mapCard,
  mapSelectView,
  openTouchGame,
  seedSave,
  seedSaveV2,
  storedSaveV2,
  tapTargetProblems,
  textAt,
  titleRow,
  titleRowText,
  waitFrames,
  waitForScene,
} from './helpers';
import { Fingers } from './touch-helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('a new game starts by tapping a hero, then a world once to pick it and again to start', async ({
  page,
}) => {
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const newGame = await titleRow(page, 'new');
  await fingers.tap(newGame.x, newGame.y);
  await waitForScene(page, 'Select');
  const hero = await heroCard(page, 0);
  await fingers.tap(hero.x, hero.y); // the card starts selected, so one tap picks it
  await waitForScene(page, 'MapSelect');
  expect(await tapTargetProblems(page)).toEqual([]);

  const tundra = await mapCard(page, 'tundra');
  await fingers.tap(tundra.x, tundra.y);
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['MapSelect']);
  expect((await mapSelectView(page)).index).toBe(1);
  await fingers.tap(tundra.x, tundra.y);
  await waitForScene(page, 'Game');

  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.lives]).toEqual(['tundra', 1, 3]);
  expect(await storedSaveV2(page)).toMatchObject({ map: 'tundra', level: 1, cleared: [] });
});

test('a finger that slides off a card before lifting does not start the world', async ({
  page,
}) => {
  await seedSaveV2(page, { character: 'ant', cleared: [], map: null, level: null });
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const row = await titleRow(page, 'continue');
  await fingers.tap(row.x, row.y);
  await waitForScene(page, 'MapSelect');
  const desert = await mapCard(page, 'desert'); // already highlighted, so a tap would start it

  await fingers.down(1, desert.x, desert.y);
  await fingers.move(1, 480, 250); // the gap between the cards
  await fingers.up(1);
  await waitFrames(page);

  expect(await activeScenes(page)).toEqual(['MapSelect']);
});

test('BACK on a new game returns to the hero select', async ({ page }) => {
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const newGame = await titleRow(page, 'new');
  await fingers.tap(newGame.x, newGame.y);
  await waitForScene(page, 'Select');
  const hero = await heroCard(page, 0);
  await fingers.tap(hero.x, hero.y);
  await waitForScene(page, 'MapSelect');

  const back = await textAt(page, 'MapSelect', 'BACK');
  await fingers.tap(back.x, back.y);

  await waitForScene(page, 'Select');
});

test('a boss win returns to map select with the world CLEARED, BACK goes to the title, and CONTINUE comes back', async ({
  page,
}) => {
  await openTouchGame(page, '?map=tundra&level=6&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['tundra']);
  expect(await storedSaveV2(page)).toMatchObject({ cleared: ['tundra'], map: null, level: null });

  const back = await textAt(page, 'MapSelect', 'BACK');
  await fingers.tap(back.x, back.y);
  await waitForScene(page, 'Title');
  // The highlighted row has arrows around it, so check the label inside.
  expect(await titleRowText(page, 'continue')).toContain('CONTINUE  (MAP SELECT, SANTA)');
  const row = await titleRow(page, 'continue');
  await fingers.tap(row.x, row.y);
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['tundra']);
});

test('a cleared world is replayed by two taps and starts from level 1 with three lives', async ({
  page,
}) => {
  await seedSaveV2(page, {
    character: 'fairy',
    cleared: ['desert', 'tundra'],
    map: null,
    level: null,
  });
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const row = await titleRow(page, 'continue');
  await fingers.tap(row.x, row.y);
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).index).toBe(2); // Cloud, the first world not cleared

  const desert = await mapCard(page, 'desert');
  await fingers.tap(desert.x, desert.y);
  await waitFrames(page);
  expect((await mapSelectView(page)).index).toBe(0);
  await fingers.tap(desert.x, desert.y);
  await waitForScene(page, 'Game');

  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.lives, g.hero]).toEqual(['desert', 1, 3, 'fairy']);
  expect((await storedSaveV2(page))?.cleared).toEqual(['desert', 'tundra']);
});

test('CONTINUE from a level save resumes that level', async ({ page }) => {
  await seedSaveV2(page, { character: 'penguin', cleared: ['desert'], map: 'tundra', level: 3 });
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);

  const row = await titleRow(page, 'continue');
  await fingers.tap(row.x, row.y);

  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['tundra', 3, 'penguin']);
});

test('Game Over shows three tap buttons, and MAP SELECT keeps the cleared list', async ({
  page,
}) => {
  await seedSaveV2(page, { character: 'santa', cleared: ['desert'], map: 'cloud', level: 2 });
  await openTouchGame(page, '?map=cloud&level=2&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  // Set-up shortcut: losing the last life is what leads to GAME OVER.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      lives: number;
      loseLife: () => void;
    };
    g.lives = 1;
    g.loseLife();
  });
  await waitForScene(page, 'GameOver');
  expect(await tapTargetProblems(page)).toEqual([]);

  const select = await textAt(page, 'GameOver', 'MAP SELECT');
  await textAt(page, 'GameOver', 'TRY AGAIN');
  await textAt(page, 'GameOver', 'BACK TO TITLE');
  await fingers.tap(select.x, select.y);

  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['desert']);
  expect(await storedSaveV2(page)).toMatchObject({ map: null, level: null, cleared: ['desert'] });
});

test('a version 1 save moves to version 2 when CONTINUE is tapped', async ({ page }) => {
  await seedSave(page, { map: 'forest', level: 2, character: 'fairy', difficulty: 'easy' });
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const row = await titleRow(page, 'continue');

  await fingers.tap(row.x, row.y);

  await waitForScene(page, 'Game');
  expect(await storedSaveV2(page)).toEqual({
    v: 2,
    character: 'fairy',
    difficulty: 'easy',
    cleared: ['desert', 'tundra', 'cloud', 'coral'],
    map: 'forest',
    level: 2,
  });
  expect(await hasV1Key(page)).toBe(false);
});
