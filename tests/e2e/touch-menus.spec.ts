// Menus and overlays on a touch-only phone: every target is finger sized, taps land anywhere on a
// row or button, and a finger held during play never presses a button that opens under it.
//
// `openPuzzle`, `dropPower`, `loseLife` and `onBossDefeated` are set-up shortcuts. They put the
// game in the state under test without playing up to it. The taps themselves are real.
import { expect, test, type Page } from '@playwright/test';
import {
  activeScenes,
  clearStorage,
  gameSnapshot,
  hasSave,
  openTouchGame,
  puzzleState,
  seedSave,
  smallTapTargets,
  textAt,
  titleRow,
  waitForScene,
} from './helpers';
import { Fingers, PAD } from './touch-helpers';

const SAVE = { map: 'tundra', level: 3, character: 'penguin', difficulty: 'normal' };

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

async function startGame(page: Page, query: string) {
  await openTouchGame(page, query);
  await waitForScene(page, 'Game');
}

async function openPuzzle(page: Page) {
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as { openPuzzle: () => void }).openPuzzle();
  });
  await waitForScene(page, 'Puzzle');
}

async function dropGold(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      player: { x: number; y: number };
      dropPower: (kind: string, x: number, y: number) => void;
    };
    g.dropPower('gold', g.player.x, g.player.y);
  });
  await waitForScene(page, 'Select');
}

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

async function difficulty(page: Page) {
  return page.evaluate(() => {
    const t = window.__game.scene.getScene('Title') as unknown as { difficulty: string };
    return t.difficulty;
  });
}

test('Title rows are finger sized and tap anywhere along the row', async ({ page }) => {
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  expect(await smallTapTargets(page)).toEqual([]);
  expect(
    await page.evaluate(() =>
      (window.__game.scene.getScene('Title') as unknown as { items: { key: string }[] }).items.map(
        (i) => i.key,
      ),
    ),
  ).not.toContain('controls');

  // Tap the far right end of each row, well past the words.
  const diff = await titleRow(page, 'diff');
  const before = await difficulty(page);
  await fingers.tap(diff.x + 250, diff.y);
  expect(await difficulty(page)).not.toBe(before);

  const sound = await titleRow(page, 'sound');
  const soundText = () =>
    page.evaluate(
      () =>
        (
          window.__game.scene.getScene('Title') as unknown as {
            items: { key: string; text: { text: string } }[];
          }
        ).items.find((i) => i.key === 'sound')?.text.text,
    );
  const was = await soundText();
  await fingers.tap(sound.x - 250, sound.y);
  expect(await soundText()).not.toBe(was);
  await fingers.tap(sound.x, sound.y); // sound back on for the next test
});

test('CONTINUE resumes the saved level', async ({ page }) => {
  await seedSave(page, SAVE);
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);

  const row = await titleRow(page, 'continue');
  await fingers.tap(row.x, row.y);
  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['tundra', 3, 'penguin']);
});

test('RESET PROGRESS asks first, and only YES erases the save', async ({ page }) => {
  await seedSave(page, SAVE);
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const reset = await titleRow(page, 'reset');

  await fingers.tap(reset.x, reset.y);
  expect(await smallTapTargets(page)).toEqual([]);
  // A tap on a Title row under the prompt does nothing.
  const newGame = await titleRow(page, 'new');
  await fingers.tap(newGame.x + 260, newGame.y);
  expect(await activeScenes(page)).toEqual(['Title']);
  const no = await textAt(page, 'Title', 'NO, KEEP IT');
  await fingers.tap(no.x, no.y);
  expect(await hasSave(page)).toBe(true);

  await fingers.tap(reset.x, reset.y);
  const yes = await textAt(page, 'Title', 'YES, ERASE');
  await fingers.tap(yes.x, yes.y);
  await page.waitForFunction(
    () =>
      !(
        window.__game.scene.getScene('Title') as unknown as { items: { key: string }[] }
      ).items.some((i) => i.key === 'continue'),
  );
  expect(await hasSave(page)).toBe(false);
});

test('a finger held during play does not answer a riddle or hangman when lifted', async ({
  page,
}) => {
  const fingers = await Fingers.on(page);

  await startGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await fingers.down(1, PAD.openSky.x, PAD.openSky.y);
  await openPuzzle(page);
  const answer = await page.evaluate(() => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      puzzle: { answer: number };
      optionTexts: { x: number; y: number; width: number }[];
    };
    const wrong = p.optionTexts[(p.puzzle.answer + 1) % p.optionTexts.length];
    return { x: wrong.x + wrong.width / 2, y: wrong.y };
  });
  await fingers.move(1, answer.x, answer.y);
  await fingers.up(1);
  await page.waitForTimeout(300);
  expect(await puzzleState(page)).toMatchObject({ mistakes: 0, feedback: '' });

  await startGame(page, '?map=tundra&level=3&char=penguin&diff=easy');
  await fingers.down(2, PAD.attack.x, PAD.attack.y);
  await openPuzzle(page);
  const z = await textAt(page, 'Puzzle', 'Z');
  await fingers.move(2, z.x, z.y);
  await fingers.up(2);
  await page.waitForTimeout(300);
  expect((await puzzleState(page)).guessed).toBe(0);
  expect(await smallTapTargets(page)).toEqual([]);
});

test('a finger held during play does not answer the gold prompt or the pause menu', async ({
  page,
}) => {
  const fingers = await Fingers.on(page);
  await startGame(page, '?map=desert&level=2&char=ant&diff=easy');

  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await dropGold(page);
  await fingers.move(1, 480 - 150, 270 + 80); // over YES, SWITCH
  await fingers.up(1);
  await page.waitForTimeout(300);
  expect(
    await page.evaluate(
      () => (window.__game.scene.getScene('Select') as unknown as { step: string }).step,
    ),
  ).toBe('confirm');
  expect(await smallTapTargets(page)).toEqual([]);
  const no = await textAt(page, 'Select', 'NO, KEEP');
  await fingers.tap(no.x, no.y);
  await waitForScene(page, 'Game');
  expect((await gameSnapshot(page)).hero).toBe('ant');

  // The menu button opens Pause as soon as it is touched. Sliding that finger onto RESUME and
  // lifting it must not resume.
  await fingers.down(2, PAD.menu.x, PAD.menu.y);
  await waitForScene(page, 'Pause');
  const resume = await textAt(page, 'Pause', 'RESUME');
  await fingers.move(2, resume.x, resume.y);
  await fingers.up(2);
  await page.waitForTimeout(300);
  expect(await activeScenes(page)).toContain('Pause');
  expect(await smallTapTargets(page)).toEqual([]);
});

test('the hero chooser: KEEP closes it, BACK returns to the title, the first tap only picks', async ({
  page,
}) => {
  const fingers = await Fingers.on(page);
  await startGame(page, '?map=desert&level=2&char=ant&diff=easy');

  await dropGold(page);
  await fingers.tap(480 - 150, 270 + 80); // YES, SWITCH
  const keep = await textAt(page, 'Select', 'KEEP');
  await fingers.tap(keep.x, keep.y);
  await waitForScene(page, 'Game');
  expect((await gameSnapshot(page)).hero).toBe('ant');

  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const row = await titleRow(page, 'new');
  await fingers.tap(row.x, row.y);
  await waitForScene(page, 'Select');
  expect(await smallTapTargets(page)).toEqual([]);
  await fingers.tap(95 + 2 * 154, 190);
  await page.waitForTimeout(300);
  expect(await activeScenes(page)).toEqual(['Select']);
  const back = await textAt(page, 'Select', 'BACK');
  await fingers.tap(back.x, back.y);
  await waitForScene(page, 'Title');
});

test('GAME OVER: a held finger does nothing, TRY AGAIN restarts and BACK goes to the title', async ({
  page,
}) => {
  const fingers = await Fingers.on(page);
  await startGame(page, '?map=tundra&level=2&char=santa&diff=easy');

  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await loseLastLife(page);
  expect(await smallTapTargets(page)).toEqual([]);
  const again = await textAt(page, 'GameOver', 'TRY AGAIN');
  await fingers.move(1, again.x, again.y);
  await fingers.up(1);
  await page.waitForTimeout(300);
  expect(await activeScenes(page)).toEqual(['GameOver']);

  await fingers.tap(again.x, again.y);
  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['tundra', 1, 'santa']);

  await loseLastLife(page);
  const back = await textAt(page, 'GameOver', 'BACK TO TITLE');
  await fingers.tap(back.x, back.y);
  await waitForScene(page, 'Title');
});

test('VICTORY: BACK TO TITLE is tapped', async ({ page }) => {
  await startGame(page, '?map=cloud&level=6&char=fairy&diff=easy');
  const fingers = await Fingers.on(page);
  // Beating the last map's boss is what leads to the Victory screen.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      boss?: object;
      onBossDefeated: (b: object) => void;
    };
    if (!g.boss) throw new Error('Level 6 has no boss');
    g.onBossDefeated(g.boss);
  });
  await waitForScene(page, 'Victory');
  expect(await smallTapTargets(page)).toEqual([]);
  const back = await textAt(page, 'Victory', 'BACK TO TITLE');
  await fingers.tap(back.x, back.y);
  await waitForScene(page, 'Title');
});
