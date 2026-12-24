// Menus and overlays on a phone in touch mode: every target is finger sized, taps land anywhere on a
// row or button, and a finger held during play never presses a button that opens under it.
//
// `openPuzzle`, `dropPower`, `loseLife` and `onBossDefeated` are set-up shortcuts. They put the
// game in the state under test without playing up to it. The taps themselves are real.
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  activeScenes,
  clearStorage,
  gameSnapshot,
  hangmanKey,
  hangmanLetter,
  hasSave,
  heroCard,
  openTouchGame,
  puzzleOption,
  puzzleState,
  seedSave,
  seedSaveV2,
  selectState,
  tapTargetProblems,
  textAt,
  titleRow,
  waitForScene,
  waitFrames,
} from './helpers';
import { defeatKing, installScene, seedKing } from './king-helpers';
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
  expect(await tapTargetProblems(page)).toEqual([]);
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

test('the Title hint lines are 18 px, on screen and clear of the menu', async ({ page }) => {
  // With a save every row shows, so the menu reaches as far down as it can.
  await seedSaveV2(page, { ...SAVE, cleared: [] });
  await openTouchGame(page);
  await waitForScene(page, 'Title');

  const { rows, lastRow, hints } = await page.evaluate(() => {
    interface Words {
      type: string;
      text: string;
      style: { fontSize: string };
      getBounds: () => { x: number; y: number; right: number; bottom: number };
    }
    const title = window.__game.scene.getScene('Title') as unknown as {
      items: { key: string; text: Words }[];
      children: { list: Words[] };
    };
    const measure = (t: Words) => {
      const b = t.getBounds();
      return { size: t.style.fontSize, left: b.x, top: b.y, right: b.right, bottom: b.bottom };
    };
    return {
      rows: title.items.map((i) => i.key),
      lastRow: measure(title.items[title.items.length - 1].text),
      hints: title.children.list
        .filter((o) => o.type === 'Text' && /^(JOYSTICK:|Push the joystick)/.test(o.text))
        .map(measure),
    };
  });

  expect(rows).toEqual(['continue', 'new', 'diff', 'sound', 'reset']);
  expect(hints.map((h) => h.size)).toEqual(['18px', '18px']);
  for (const hint of hints) {
    expect(hint.left).toBeGreaterThanOrEqual(0);
    expect(hint.top).toBeGreaterThanOrEqual(0);
    expect(hint.right).toBeLessThanOrEqual(960);
    expect(hint.bottom).toBeLessThanOrEqual(540);
  }
  const boxes = [lastRow, ...hints];
  const overlaps = boxes.flatMap((a, i) =>
    boxes
      .slice(i + 1)
      .filter((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom),
  );
  expect(overlaps).toEqual([]);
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
  expect(await tapTargetProblems(page)).toEqual([]);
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
  const wrong = await puzzleOption(page, false);
  await fingers.move(1, wrong.x, wrong.y);
  await fingers.up(1);
  await waitFrames(page);
  expect(await puzzleState(page)).toMatchObject({ mistakes: 0, feedback: '' });
  // The riddle still takes a real tap.
  const right = await puzzleOption(page, true);
  await fingers.tap(right.x, right.y);
  // CORRECT shows at once. The gate opens on a game timer, which a slow runner stretches.
  await expect.poll(async () => (await puzzleState(page)).feedback).toContain('CORRECT');

  await startGame(page, '?map=tundra&level=3&char=penguin&diff=easy');
  await fingers.down(2, PAD.attack.x, PAD.attack.y);
  await openPuzzle(page);
  const z = await hangmanKey(page, 'Z');
  await fingers.move(2, z.x, z.y);
  await fingers.up(2);
  await waitFrames(page);
  expect((await puzzleState(page)).guessed).toBe(0);
  // The keyboard still takes a real tap.
  const letter = await hangmanKey(page, await hangmanLetter(page));
  await fingers.tap(letter.x, letter.y);
  expect((await puzzleState(page)).guessed).toBe(1);
  expect(await tapTargetProblems(page)).toEqual([]);
});

test('a finger held during play does not answer the gold prompt or the pause menu', async ({
  page,
}) => {
  const fingers = await Fingers.on(page);
  await startGame(page, '?map=desert&level=2&char=ant&diff=easy');

  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await dropGold(page);
  const yes = await textAt(page, 'Select', 'YES');
  await fingers.move(1, yes.x, yes.y);
  await fingers.up(1);
  await waitFrames(page);
  expect((await selectState(page)).step).toBe('confirm');
  expect(await tapTargetProblems(page)).toEqual([]);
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
  await waitFrames(page);
  expect(await activeScenes(page)).toContain('Pause');
  expect(await tapTargetProblems(page)).toEqual([]);
  // RESUME still takes a real tap.
  await fingers.tap(resume.x, resume.y);
  await waitForScene(page, 'Game');
});

test('the hero chooser: KEEP closes it, BACK returns to the title, the first tap only picks', async ({
  page,
}) => {
  const fingers = await Fingers.on(page);
  await startGame(page, '?map=desert&level=2&char=ant&diff=easy');

  await dropGold(page);
  const yes = await textAt(page, 'Select', 'YES');
  await fingers.tap(yes.x, yes.y);
  const keep = await textAt(page, 'Select', 'KEEP');
  await fingers.tap(keep.x, keep.y);
  await waitForScene(page, 'Game');
  expect((await gameSnapshot(page)).hero).toBe('ant');

  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const row = await titleRow(page, 'new');
  await fingers.tap(row.x, row.y);
  await waitForScene(page, 'Select');
  expect(await tapTargetProblems(page)).toEqual([]);
  const fairy = await heroCard(page, 2);
  await fingers.tap(fairy.x, fairy.y);
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['Select']);
  expect((await selectState(page)).index).toBe(2);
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
  expect(await tapTargetProblems(page)).toEqual([]);
  const again = await textAt(page, 'GameOver', 'TRY AGAIN');
  await fingers.move(1, again.x, again.y);
  await fingers.up(1);
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['GameOver']);

  await fingers.tap(again.x, again.y);
  await waitForScene(page, 'Game');
  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero, g.lives]).toEqual(['tundra', 1, 'santa', 3]);

  await loseLastLife(page);
  const back = await textAt(page, 'GameOver', 'BACK TO TITLE');
  await fingers.tap(back.x, back.y);
  await waitForScene(page, 'Title');
});

test('VICTORY: BACK TO TITLE is tapped', async ({ page }) => {
  await installScene(page);
  await seedKing(page);
  await startGame(page, '?map=king&char=fairy&diff=easy');
  const fingers = await Fingers.on(page);
  expect(await hasSave(page)).toBe(true);
  // Beating King Karrot is what leads to the Victory screen.
  await defeatKing(page);
  await waitForScene(page, 'Victory');
  // The tap journey ends the run too, so the save is gone.
  await expect.poll(() => hasSave(page)).toBe(false);
  expect(await tapTargetProblems(page)).toEqual([]);
  const back = await textAt(page, 'Victory', 'BACK TO TITLE');
  await fingers.tap(back.x, back.y);
  await waitForScene(page, 'Title');
});

test('the hero select shows no keyboard keys on touch', async ({ page }) => {
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const row = await titleRow(page, 'new');
  await fingers.tap(row.x, row.y);
  await waitForScene(page, 'Select');
  const newGame = (await selectState(page)).detail;
  expect(newGame).toContain('ATTACK:');
  expect(newGame).not.toContain('[');

  await startGame(page, '?map=desert&level=2&char=ant&diff=easy');
  await dropGold(page);
  const yes = await textAt(page, 'Select', 'YES');
  await fingers.tap(yes.x, yes.y);
  await expect.poll(async () => (await selectState(page)).step).toBe('choose');
  expect((await selectState(page)).detail).not.toContain('[');
});

test('a touch the system cancels does not answer a riddle', async ({ page }) => {
  const fingers = await Fingers.on(page);
  await startGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await openPuzzle(page);

  const wrong = await puzzleOption(page, false);
  await fingers.down(1, wrong.x, wrong.y);
  await fingers.cancelAll();
  await waitFrames(page);

  expect(await puzzleState(page)).toMatchObject({ mistakes: 0, feedback: '' });
  const right = await puzzleOption(page, true);
  await fingers.tap(right.x, right.y);
  // CORRECT shows at once. The gate opens on a game timer, which a slow runner stretches.
  await expect.poll(async () => (await puzzleState(page)).feedback).toContain('CORRECT');
});

test('YES on RESET PROGRESS does nothing while another finger is down', async ({ page }) => {
  await seedSave(page, SAVE);
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);
  const reset = await titleRow(page, 'reset');
  await fingers.tap(reset.x, reset.y);
  const yes = await textAt(page, 'Title', 'YES, ERASE');
  const no = await textAt(page, 'Title', 'NO, KEEP IT');

  // A finger resting on NO, then one on the dimmed background.
  for (const rest of [no, { x: 40, y: 40 }]) {
    await fingers.down(1, rest.x, rest.y);
    await fingers.tap(yes.x, yes.y, 2);
    await waitFrames(page);
    expect(await hasSave(page)).toBe(true);
    await fingers.cancelAll(); // let go without it counting as a tap on NO
  }

  await fingers.tap(yes.x, yes.y);
  await expect.poll(() => hasSave(page)).toBe(false);
});
