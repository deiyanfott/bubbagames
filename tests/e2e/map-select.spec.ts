// Map select journeys (ADR 0014): picking a world, the CLEARED marks, replaying a cleared world,
// the way back, CONTINUE, the Game Over choices and the move from a version 1 save. Every test
// stands alone because CI shards split by test (ADR 0011).
import type { Page } from '@playwright/test';
import { MAP_NAMES, MAP_ORDER, charById, type MapId } from '../../src/constants';
import { expect, test } from './fixtures';
import {
  activeScenes,
  bgKeys,
  blockStorage,
  clearStorage,
  defeatBoss,
  expectArt,
  gameSnapshot,
  hasSave,
  hasV1Key,
  logHas,
  mapSelectView,
  openGame,
  press,
  seedSave,
  seedSaveV2,
  setRunState,
  startWorld,
  storedSaveV2,
  textAt,
  titleRowText,
  waitForScene,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

/** Title, NEW GAME, the first hero (ANT), then map select. */
async function newGameToMapSelect(page: Page) {
  await openGame(page);
  await waitForScene(page, 'Title');
  await press(page, 'Enter'); // NEW GAME is first when there is no save
  await waitForScene(page, 'Select');
  await press(page, 'Enter');
  await waitForScene(page, 'MapSelect');
}

async function loseLastLife(page: Page) {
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
}

test('a new game shows six uncleared worlds, the first selected, with the hero and difficulty', async ({
  page,
}) => {
  await newGameToMapSelect(page);

  const view = await mapSelectView(page);
  expect(view.index).toBe(0);
  expect(view.cleared).toEqual([]);
  expect(view.subtitle).toContain('ANT');
  expect(view.subtitle).toContain('NORMAL');
  for (const map of MAP_ORDER) expect(await textAt(page, 'MapSelect', MAP_NAMES[map])).toBeTruthy();
});

test('each card shows STRONG or WEAK for the chosen hero and nothing else', async ({ page }) => {
  await newGameToMapSelect(page);

  const view = await mapSelectView(page);
  const ant = charById('ant');
  expect(view.strong).toEqual([...ant.strong].sort((a, b) => order(a) - order(b)));
  expect(view.weak).toEqual([...ant.weak].sort((a, b) => order(a) - order(b)));
});

function order(map: MapId) {
  return MAP_ORDER.indexOf(map);
}

test('the arrows wrap along a row and swap rows, and WASD does the same', async ({ page }) => {
  await newGameToMapSelect(page);

  await press(page, 'ArrowLeft'); // wraps to the end of the first row
  expect((await mapSelectView(page)).index).toBe(2);
  await press(page, 'ArrowDown');
  expect((await mapSelectView(page)).index).toBe(5);
  await press(page, 'ArrowRight'); // wraps to the start of the second row
  expect((await mapSelectView(page)).index).toBe(3);
  await press(page, 'w');
  expect((await mapSelectView(page)).index).toBe(0);
  await press(page, 'd');
  expect((await mapSelectView(page)).index).toBe(1);
});

test('picking Coral Reef starts its level 1 with three lives and saves the position', async ({
  page,
}) => {
  await newGameToMapSelect(page);

  await startWorld(page, 'coral');

  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero, g.lives]).toEqual(['coral', 1, 'ant', 3]);
  expect(await logHas(page, 'scene', 'map select', { map: 'coral' })).toBe(true);
  expect(await storedSaveV2(page)).toMatchObject({
    map: 'coral',
    level: 1,
    character: 'ant',
    cleared: [],
  });
});

test('ESC on a new game goes back to the hero select', async ({ page }) => {
  await newGameToMapSelect(page);

  await press(page, 'Escape');

  await waitForScene(page, 'Select');
  expect(await activeScenes(page)).toEqual(['Select']);
});

test('a new game leaves the old save alone until a world is picked', async ({ page }) => {
  await seedSaveV2(page, {
    character: 'penguin',
    difficulty: 'hard',
    cleared: ['desert', 'coral'],
    map: 'tundra',
    level: 4,
  });
  await openGame(page);
  await waitForScene(page, 'Title');
  await press(page, 'ArrowDown'); // NEW GAME is under CONTINUE
  await press(page, 'Enter');
  await waitForScene(page, 'Select');
  await press(page, 'Enter');
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual([]);

  await press(page, 'Escape');
  await waitForScene(page, 'Select');
  await press(page, 'Escape');
  await waitForScene(page, 'Title');

  expect(await storedSaveV2(page)).toMatchObject({
    character: 'penguin',
    cleared: ['desert', 'coral'],
    map: 'tundra',
    level: 4,
  });

  await press(page, 'Enter'); // CONTINUE still resumes the old level
  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['tundra', 4, 'penguin']);
});

test('picking a world after a new game replaces the old save', async ({ page }) => {
  await seedSaveV2(page, {
    character: 'penguin',
    cleared: ['desert', 'coral'],
    map: 'tundra',
    level: 4,
  });
  await openGame(page);
  await waitForScene(page, 'Title');
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await waitForScene(page, 'Select');
  await press(page, 'Enter');

  await startWorld(page, 'cloud');

  expect(await storedSaveV2(page)).toMatchObject({
    character: 'ant',
    cleared: [],
    map: 'cloud',
    level: 1,
  });
});

test('a boss win returns to map select with that world CLEARED and the next one highlighted', async ({
  page,
}) => {
  await openGame(page, '?map=tundra&level=6&char=santa&diff=easy');
  await waitForScene(page, 'Game');

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  const view = await mapSelectView(page);
  expect(view.cleared).toEqual(['tundra']);
  expect(view.index).toBe(0); // the first world not yet cleared
  expect(view.subtitle).toContain('SANTA');
  expect(view.subtitle).toContain('EASY');
  expect(await storedSaveV2(page)).toMatchObject({
    cleared: ['tundra'],
    map: null,
    level: null,
    character: 'santa',
    difficulty: 'easy',
  });
});

test('the cleared list keeps the order worlds were first cleared in', async ({ page }) => {
  await seedSaveV2(page, {
    character: 'fairy',
    cleared: ['coral'],
    map: 'forest',
    level: 6,
  });
  await openGame(page, '?map=forest&level=6&char=fairy');
  await waitForScene(page, 'Game');

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  expect((await mapSelectView(page)).cleared).toEqual(['coral', 'forest']);
  expect((await storedSaveV2(page))?.cleared).toEqual(['coral', 'forest']);
});

test('a cleared world can be replayed from level 1 with three lives, and its boss adds nothing again', async ({
  page,
}) => {
  await seedSaveV2(page, { character: 'ant', cleared: ['desert'], map: null, level: null });
  await openGame(page);
  await waitForScene(page, 'Title');
  await press(page, 'Enter'); // CONTINUE
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['desert']);

  await startWorld(page, 'desert');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.lives]).toEqual(['desert', 1, 3]);

  // Set-up shortcut: go to its boss with the dev URL. The save already lists the Desert.
  await openGame(page, '?map=desert&level=6&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  expect((await mapSelectView(page)).cleared).toEqual(['desert']);
  expect((await storedSaveV2(page))?.cleared).toEqual(['desert']);
});

test('ESC on map select after a boss win goes to the title and keeps the save', async ({
  page,
}) => {
  await openGame(page, '?map=tundra&level=6&char=santa');
  await waitForScene(page, 'Game');
  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  await press(page, 'Escape');

  await waitForScene(page, 'Title');
  expect(await storedSaveV2(page)).toMatchObject({ cleared: ['tundra'], map: null });
});

test('CONTINUE from a level save resumes that level', async ({ page }) => {
  await seedSaveV2(page, {
    character: 'fairy',
    cleared: ['desert'],
    map: 'tundra',
    level: 3,
  });
  await openGame(page);
  await waitForScene(page, 'Title');

  await press(page, 'Enter');

  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['tundra', 3, 'fairy']);
});

test('CONTINUE from a map select save opens map select with the cleared worlds marked', async ({
  page,
}) => {
  await seedSaveV2(page, {
    character: 'fairy',
    difficulty: 'hard',
    cleared: ['desert', 'cloud'],
    map: null,
    level: null,
  });
  await openGame(page);
  await waitForScene(page, 'Title');
  // The highlighted row has arrows around it, so check the label inside.
  expect(await titleRowText(page, 'continue')).toContain(
    `CONTINUE  (MAP SELECT, ${charById('fairy').name})`,
  );

  await press(page, 'Enter');

  await waitForScene(page, 'MapSelect');
  const view = await mapSelectView(page);
  expect(view.cleared).toEqual(['desert', 'cloud']);
  expect(view.index).toBe(1); // Tundra is the first world not cleared
  expect(view.subtitle).toContain('FAIRY');
  await expectArt(page, bgKeys('desert'));
});

test('Game Over offers TRY AGAIN, MAP SELECT and BACK TO TITLE, and MAP SELECT keeps the cleared list', async ({
  page,
}) => {
  await seedSaveV2(page, {
    character: 'santa',
    cleared: ['desert'],
    map: 'cloud',
    level: 2,
  });
  await openGame(page, '?map=cloud&level=2&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  await loseLastLife(page);
  for (const label of ['TRY AGAIN', 'MAP SELECT', 'BACK TO TITLE'])
    expect(await textAt(page, 'GameOver', label)).toBeTruthy();

  await press(page, 'ArrowDown');
  await press(page, 'Enter');

  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['desert']);
  // The lost level's art is gone. Map select shows the desert, whichever world comes next.
  await expectArt(page, bgKeys('desert'));
  // The save moved to map select, so CONTINUE does not come back to the lost level.
  expect(await storedSaveV2(page)).toMatchObject({ map: null, level: null, cleared: ['desert'] });
});

test('Game Over: Enter alone is TRY AGAIN and the third choice is BACK TO TITLE', async ({
  page,
}) => {
  await openGame(page, '?map=tundra&level=2&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  await loseLastLife(page);

  await press(page, 'Enter');
  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.lives]).toEqual(['tundra', 1, 3]);

  await loseLastLife(page);
  await press(page, 'ArrowUp'); // wraps to the last choice
  await press(page, 'Enter');
  await waitForScene(page, 'Title');
});

test('a version 1 save moves to version 2 on CONTINUE and removes the version 1 key', async ({
  page,
}) => {
  // The old order was desert, tundra, cloud, coral, forest, candy, so a save on coral level 3
  // means the first three worlds were cleared.
  await seedSave(page, { map: 'coral', level: 3, character: 'penguin', difficulty: 'hard' });
  expect(await hasV1Key(page)).toBe(true);
  await openGame(page);
  await waitForScene(page, 'Title');

  await press(page, 'Enter'); // CONTINUE

  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['coral', 3, 'penguin']);
  expect(await storedSaveV2(page)).toEqual({
    v: 2,
    character: 'penguin',
    difficulty: 'hard',
    cleared: ['desert', 'tundra', 'cloud'],
    map: 'coral',
    level: 3,
  });
  expect(await hasV1Key(page)).toBe(false);
  expect(await hasSave(page)).toBe(true);

  await loseLastLife(page);
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['desert', 'tundra', 'cloud']);
});

/** The score map select holds for the next world. A read of private scene data. */
async function mapSelectScore(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      (window.__game.scene.getScene('MapSelect') as unknown as { run: { score?: number } }).run
        .score ?? 0,
  );
}

test('the score from a boss win carries into the next world, with lives back to three', async ({
  page,
}) => {
  await openGame(page, '?map=tundra&level=6&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  // Set-up shortcut: a known score and one life left going into the boss.
  await setRunState(page, { score: 1234, lives: 1 });

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');
  const carried = await mapSelectScore(page);
  await startWorld(page, 'coral');

  const g = await gameSnapshot(page);
  expect(carried).toBeGreaterThanOrEqual(1234);
  expect([g.map, g.level, g.lives, g.score]).toEqual(['coral', 1, 3, carried]);
});

test('two boss wins in one visit with storage blocked still show two worlds CLEARED', async ({
  page,
}) => {
  await blockStorage(page);
  await openGame(page, '?map=tundra&level=6&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['tundra']);

  await startWorld(page, 'coral');
  // Set-up shortcut: finish level 5 so the next level is the boss, in the same run.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      level: number;
      completeLevel: () => void;
    };
    g.level = 5;
    g.completeLevel();
  });
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as { level: number }).level === 6,
    undefined,
    { timeout: 20_000, polling: 'raf' },
  );
  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  expect((await mapSelectView(page)).cleared).toEqual(['tundra', 'coral']);
});

test('Game Over TRY AGAIN resets the score to 0', async ({ page }) => {
  await openGame(page, '?map=tundra&level=2&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  await setRunState(page, { score: 4321 });
  await loseLastLife(page);

  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  expect((await gameSnapshot(page)).score).toBe(0);
});

test('Game Over MAP SELECT resets the score to 0 for the next world', async ({ page }) => {
  await openGame(page, '?map=tundra&level=2&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  await setRunState(page, { score: 4321 });
  await loseLastLife(page);

  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await startWorld(page, 'coral');

  expect((await gameSnapshot(page)).score).toBe(0);
});
