import { expect, test } from '@playwright/test';
import {
  actionHeld,
  activeScenes,
  clearStorage,
  gameSnapshot,
  openTouchGame,
  waitForMoveRight,
  waitForScene,
  titleRow,
  waitUntilStill,
} from './helpers';
import { Fingers, PAD } from './touch-helpers';

// Runs on a phone held upright (the game turns itself sideways) and held sideways.

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('the game fills the screen sideways and shows the touch controls', async ({ page }, info) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');

  const layout = await page.evaluate(() => {
    const r = document.querySelector('canvas')?.getBoundingClientRect();
    const g = window.__game.scene.getScene('Game') as unknown as { touchUi?: object };
    return {
      rotated: document.body.classList.contains('rotated'),
      long: Math.round(Math.max(r?.width ?? 0, r?.height ?? 0)),
      touchUi: g.touchUi !== undefined,
    };
  });

  expect(layout.rotated).toBe(info.project.name === 'phone-portrait');
  expect(layout.long).toBeGreaterThan(600);
  expect(layout.touchUi).toBe(true);
});

test('a new game starts by tapping the menu and a hero', async ({ page }) => {
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);

  const newGame = await titleRow(page, 'new');
  await fingers.tap(newGame.x, newGame.y);
  await waitForScene(page, 'Select');
  await fingers.tap(95 + 154, 190); // Penguin: the first tap picks it
  await fingers.tap(95 + 154, 190); // the second tap starts
  await waitForScene(page, 'Game');

  const g = await gameSnapshot(page);
  expect([g.map, g.level, g.hero]).toEqual(['desert', 1, 'penguin']);
});

test('the joystick moves, a tap jumps while moving, and the buttons attack and use the special', async ({
  page,
}) => {
  await openTouchGame(page, '?map=desert&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  const start = (await gameSnapshot(page)).playerX;

  // Push the joystick right and keep holding it.
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await page.waitForFunction(
    (x0) =>
      (window.__game.scene.getScene('Game') as unknown as { player: { x: number } }).player.x >
      x0 + 100,
    start,
    { timeout: 20_000 },
  );
  // A second finger taps open sky to jump while the first still holds the joystick.
  const groundY = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as { player: { y: number } }).player.y,
  );
  await fingers.down(2, PAD.openSky.x, PAD.openSky.y);
  await page.waitForFunction(
    (y0) =>
      (window.__game.scene.getScene('Game') as unknown as { player: { y: number } }).player.y <
      y0 - 40,
    groundY,
    { timeout: 10_000 },
  );
  // Lifting the jump finger leaves the joystick held, so the hero keeps running.
  await fingers.up(2);
  await waitForMoveRight(page, 40);
  // Lifting the joystick finger stops the hero and releases the action.
  await fingers.up(1);
  await waitUntilStill(page);
  expect(await actionHeld(page, 'right')).toBe(false);

  // Hold ATTACK until a shot appears.
  await fingers.down(3, PAD.attack.x, PAD.attack.y);
  await page.waitForFunction(
    () =>
      (
        window.__game.scene.getScene('Game') as unknown as {
          playerShots: { getLength: () => number };
        }
      ).playerShots.getLength() > 0,
    undefined,
    { timeout: 10_000 },
  );
  await fingers.up(3);

  // Tap SPECIAL: its cooldown starts.
  await fingers.tap(PAD.special.x, PAD.special.y);
  const cooling = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      specialReadyAt: number;
      time: { now: number };
    };
    return g.specialReadyAt > g.time.now;
  });
  expect(cooling).toBe(true);
});

test('the menu button pauses, toggles sound, resumes with nothing held, and returns to the title', async ({
  page,
}) => {
  await openTouchGame(page, '?map=tundra&level=2&char=santa&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  const soundLabel = () =>
    page.evaluate(() =>
      window.__game.scene
        .getScene('Pause')
        .children.list.filter((o) => o.type === 'Text')
        .map((o) => (o as unknown as { text: string }).text)
        .find((t) => t.startsWith('SOUND')),
    );

  await fingers.tap(PAD.menu.x, PAD.menu.y);
  await waitForScene(page, 'Pause');
  const before = await soundLabel();
  await fingers.tap(480, 270 + 76);
  expect(await soundLabel()).not.toBe(before);
  await fingers.tap(480, 270 + 76); // sound back as it was
  await fingers.tap(480, 270 + 10); // RESUME
  await waitForScene(page, 'Game');
  const x0 = (await gameSnapshot(page)).playerX;
  await page.waitForTimeout(600);
  expect(Math.abs((await gameSnapshot(page)).playerX - x0)).toBeLessThan(5);

  await fingers.tap(PAD.menu.x, PAD.menu.y);
  await waitForScene(page, 'Pause');
  await fingers.tap(480, 270 + 142); // RETURN TO TITLE
  await waitForScene(page, 'Title');
  expect(await activeScenes(page)).toEqual(['Title']);
});

test('riddle answers and hangman letters are tapped', async ({ page }) => {
  const fingers = await Fingers.on(page);
  const openPuzzle = async (query: string) => {
    await openTouchGame(page, query);
    await waitForScene(page, 'Game');
    await page.evaluate(() => {
      (window.__game.scene.getScene('Game') as unknown as { openPuzzle: () => void }).openPuzzle();
    });
    await waitForScene(page, 'Puzzle');
  };

  await openPuzzle('?map=desert&level=1&char=ant&diff=easy');
  const answer = await page.evaluate(() => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      puzzle: { answer: number };
      optionTexts: { x: number; y: number; width: number }[];
    };
    const o = p.optionTexts[p.puzzle.answer];
    return { x: o.x + o.width / 2, y: o.y };
  });
  await fingers.tap(answer.x, answer.y);
  await waitForScene(page, 'Game');
  expect((await gameSnapshot(page)).gateSolved).toBe(true);

  await openPuzzle('?map=tundra&level=3&char=penguin&diff=easy');
  const keys = await page.evaluate(() => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      word: string;
      letterKeys: Map<string, { box: { x: number; y: number } }>;
    };
    return [...new Set(p.word)].map((ch) => {
      const k = p.letterKeys.get(ch);
      return { x: k?.box.x ?? 0, y: k?.box.y ?? 0 };
    });
  });
  for (const k of keys) await fingers.tap(k.x, k.y);
  await waitForScene(page, 'Game');
  expect((await gameSnapshot(page)).gateSolved).toBe(true);
});

test('the gold power-up prompt is answered by tapping YES, then a hero twice', async ({ page }) => {
  await openTouchGame(page, '?map=desert&level=2&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);

  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      player: { x: number; y: number };
      dropPower: (kind: string, x: number, y: number) => void;
    };
    g.dropPower('gold', g.player.x, g.player.y);
  });
  await waitForScene(page, 'Select');
  await fingers.tap(480 - 150, 270 + 80); // YES, SWITCH
  await fingers.tap(95 + 4 * 154, 190); // Santa: pick
  await fingers.tap(95 + 4 * 154, 190); // and confirm
  await waitForScene(page, 'Game');

  expect((await gameSnapshot(page)).hero).toBe('santa');
});
