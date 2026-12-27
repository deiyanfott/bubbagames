import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  actionHeld,
  activeScenes,
  bannerAtResume,
  clearStorage,
  expectQuickTapsCount,
  GAME_WAIT_MS,
  gameSnapshot,
  heroCard,
  holdFrames,
  holdLevelBanner,
  levelBanner,
  logEntries,
  mapCard,
  noteBannerAtResume,
  openTouchGame,
  press,
  puzzleOption,
  selectState,
  SLOWEST_FRAME_MS,
  waitForMoveRight,
  waitForScene,
  textAt,
  titleRow,
  waitFrames,
  waitUntilStill,
} from './helpers';
import { Fingers, PAD } from './touch-helpers';

// Runs on a phone held upright (the game turns itself sideways) and held sideways.

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

/**
 * Whether each part of the on-screen controls shows. TouchControls draws them at depths 200 to
 * 203, over everything else in the level.
 */
const padsShown = (page: Page) =>
  page.evaluate(() =>
    window.__game.scene
      .getScene('Game')
      .children.list.map((o) => o as unknown as { depth: number; visible: boolean })
      .filter((o) => o.depth >= 200 && o.depth <= 203)
      .map((o) => o.visible),
  );

// Three layers of drawing and the two button labels.
const ALL_PADS = [true, true, true, true, true];
const NO_PADS = [false, false, false, false, false];

test('the game fills the screen sideways and shows the touch controls', async ({ page }, info) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');
  // Touch mode comes from the real detection here (no ?touch=1): a touchscreen whose primary
  // pointer is coarse (ADR 0008). Check the emulated phone reports that, so a change in
  // Playwright's emulation fails here and not somewhere confusing.
  expect(await page.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true);
  expect(await page.evaluate(() => document.body.classList.contains('touch'))).toBe(true);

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

test('a new game starts by tapping the menu, a hero and a world', async ({ page }) => {
  await openTouchGame(page);
  await waitForScene(page, 'Title');
  const fingers = await Fingers.on(page);

  const newGame = await titleRow(page, 'new');
  await fingers.tap(newGame.x, newGame.y);
  await waitForScene(page, 'Select');
  const penguin = await heroCard(page, 1);
  await fingers.tap(penguin.x, penguin.y); // the first tap picks it
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['Select']);
  expect((await selectState(page)).index).toBe(1);
  await fingers.tap(penguin.x, penguin.y); // the second tap starts
  await waitForScene(page, 'MapSelect');
  // The Desert is highlighted first, so one tap on it starts it.
  const desert = await mapCard(page, 'desert');
  await fingers.tap(desert.x, desert.y);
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
    { timeout: GAME_WAIT_MS },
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
    { timeout: GAME_WAIT_MS },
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
    { timeout: GAME_WAIT_MS },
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
  // The button's ring shows the cooldown, so the keyboard's label stays hidden.
  const labelShows = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      hudText: { special: { visible: boolean } };
    };
    return g.hudText.special.visible;
  });
  expect(labelShows).toBe(false);
});

test('on the slowest frames a quick tap of ATTACK always attacks', async ({ page }) => {
  await holdFrames(page, SLOWEST_FRAME_MS);
  await openTouchGame(page, '?map=desert&level=1&char=penguin&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  await expectQuickTapsCount(page, 'attacked', ['touchstart', 'touchend'], () =>
    fingers.quickTap(PAD.attack.x, PAD.attack.y),
  );
});

test('the menu button pauses, toggles sound and returns to the title', async ({ page }) => {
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
  const sound = await textAt(page, 'Pause', 'SOUND');
  await fingers.tap(sound.x, sound.y);
  expect(await soundLabel()).not.toBe(before);
  await fingers.tap(sound.x, sound.y); // sound back as it was
  const quit = await textAt(page, 'Pause', 'RETURN TO TITLE');
  await fingers.tap(quit.x, quit.y);
  await waitForScene(page, 'Title');
  expect(await activeScenes(page)).toEqual(['Title']);
});

test('a paired keyboard works the pause screen', async ({ page, viewport }) => {
  test.skip((viewport?.width ?? 0) < (viewport?.height ?? 0), 'landscape only');
  // X as the pause key, so that quitting moves to Backspace.
  await page.evaluate(() => {
    localStorage.setItem('bubbagames.controls.v1', JSON.stringify({ pause: [88, null] }));
  });
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const soundLabel = () =>
    page.evaluate(() =>
      window.__game.scene
        .getScene('Pause')
        .children.list.filter((o) => o.type === 'Text')
        .map((o) => (o as unknown as { text: string }).text)
        .find((t) => t.startsWith('SOUND:')),
    );

  await press(page, 'x');
  await waitForScene(page, 'Pause');
  expect(await soundLabel()).toBe('SOUND: ON');
  await press(page, 'n');
  expect(await soundLabel()).toBe('SOUND: OFF');
  await press(page, 'x');
  await waitForScene(page, 'Game');
  expect(await activeScenes(page)).toEqual(['Game']);
  await press(page, 'x');
  await waitForScene(page, 'Pause');
  await press(page, 'Escape');
  await waitForScene(page, 'Game');
  expect(await activeScenes(page)).toEqual(['Game']);
  await press(page, 'x');
  await waitForScene(page, 'Pause');
  await press(page, 'Backspace');
  await waitForScene(page, 'Title');

  expect(await activeScenes(page)).toEqual(['Title']);
});

test('a finger lifted while paused is not still held after RESUME', async ({ page }) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);

  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await waitForMoveRight(page, 40);
  await fingers.tap(PAD.menu.x, PAD.menu.y, 2);
  await waitForScene(page, 'Pause');
  await fingers.up(1); // the paused game never sees this lift
  const resume = await textAt(page, 'Pause', 'RESUME');
  await fingers.tap(resume.x, resume.y, 3);
  await waitForScene(page, 'Game');

  await waitUntilStill(page);
  expect(await actionHeld(page, 'right')).toBe(false);
});

test('a finger still on the joystick after RESUME takes it back when it moves', async ({
  page,
}) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);

  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await waitForMoveRight(page, 40);
  await fingers.tap(PAD.menu.x, PAD.menu.y, 2);
  await waitForScene(page, 'Pause');
  const resume = await textAt(page, 'Pause', 'RESUME');
  await fingers.tap(resume.x, resume.y, 3);
  await waitForScene(page, 'Game');

  // Released on resume, so the hero stops even though the finger never lifted.
  await waitUntilStill(page);
  expect(await actionHeld(page, 'right')).toBe(false);
  // The next move of that finger grabs the joystick again.
  await fingers.move(1, PAD.joystick.x + 65, PAD.joystick.y);
  await waitForMoveRight(page, 40);
  await fingers.up(1);
});

test('the joystick has a dead zone, walks left and aims up', async ({ page }) => {
  await openTouchGame(page, '?map=desert&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);

  // 15 px of a 70 px radius is inside the 30% dead zone.
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 15, PAD.joystick.y);
  await waitUntilStill(page);
  expect(await actionHeld(page, 'right')).toBe(false);

  const x0 = (await gameSnapshot(page)).playerX;
  await fingers.move(1, PAD.joystick.x - 60, PAD.joystick.y);
  await page.waitForFunction(
    (x) =>
      (window.__game.scene.getScene('Game') as unknown as { player: { x: number } }).player.x <
      x - 40,
    x0,
    { timeout: GAME_WAIT_MS },
  );

  await fingers.move(1, PAD.joystick.x, PAD.joystick.y - 60);
  await expect.poll(() => actionHeld(page, 'aim')).toBe(true);
  expect(await actionHeld(page, 'left')).toBe(false);
  await fingers.down(2, PAD.attack.x, PAD.attack.y);
  await page.waitForFunction(
    () =>
      (
        window.__game.scene.getScene('Game') as unknown as {
          playerShots: { getChildren: () => { body: { velocity: { y: number } } }[] };
        }
      ).playerShots
        .getChildren()
        .some((s) => s.body.velocity.y < 0),
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  await fingers.up(2);
  await fingers.up(1);
});

test('the game keeps 16:9 at full size and follows a turn of the phone', async ({ page }, info) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');
  const canvas = () =>
    page.evaluate(() => {
      const r = document.querySelector('canvas')?.getBoundingClientRect();
      const w = r?.width ?? 0,
        h = r?.height ?? 0;
      return {
        long: Math.max(w, h),
        short: Math.min(w, h),
        rotated: document.body.classList.contains('rotated'),
      };
    });
  // A 390 by 844 phone fits a 16:9 game at 693 by 390.
  const expectFit = async (rotated: boolean) => {
    await page.waitForFunction((r) => document.body.classList.contains('rotated') === r, rotated);
    await expect.poll(async () => Math.round((await canvas()).long)).toBe(693);
    const c = await canvas();
    expect(c.short).toBeCloseTo(390, 0);
  };

  const portrait = info.project.name === 'phone-portrait';
  await expectFit(portrait);
  const size = page.viewportSize() ?? { width: 0, height: 0 };
  await page.setViewportSize({ width: size.height, height: size.width });
  await expectFit(!portrait);
});

test('without fullscreen and an orientation lock the game turns itself and still plays', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone-portrait', 'only an upright phone needs turning');
  const pageErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));
  // As on an iPhone: no fullscreen at all, and a lock that is refused.
  await page.addInitScript(() => {
    Reflect.deleteProperty(Element.prototype, 'requestFullscreen');
    Object.defineProperty(ScreenOrientation.prototype, 'lock', {
      value: () => Promise.reject(new DOMException('refused', 'NotSupportedError')),
    });
  });
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);

  // The first tap asks for both.
  await fingers.tap(PAD.openSky.x, PAD.openSky.y);
  await page.waitForFunction(
    () => window.__log.entries().some((e) => e.msg.startsWith('lock ')),
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  const locks = (await logEntries(page)).filter((e) => e.msg.startsWith('lock '));
  expect(locks.map((e) => [e.msg, e.data?.step, e.data?.name])).toEqual([
    ['lock failed', 'orientation', 'NotSupportedError'],
  ]);

  // The page is turned, and the joystick still lands where it is drawn.
  expect(await page.evaluate(() => document.body.classList.contains('rotated'))).toBe(true);
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await waitForMoveRight(page, 40);
  await fingers.up(1);
  expect(pageErrors).toEqual([]);
});

// `openPuzzle` and `dropPower` below are set-up shortcuts. The taps are real.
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
  expect(await padsShown(page)).toEqual(NO_PADS);
  const yes = await textAt(page, 'Select', 'YES');
  await fingers.tap(yes.x, yes.y);
  await expect.poll(async () => (await selectState(page)).step).toBe('choose');
  const santa = await heroCard(page, 4);
  await fingers.tap(santa.x, santa.y); // pick
  await fingers.tap(santa.x, santa.y); // and confirm
  await waitForScene(page, 'Game');

  expect(await padsShown(page)).toEqual(ALL_PADS);
  expect((await gameSnapshot(page)).hero).toBe('santa');
});

test('the pads are hidden during a puzzle and Pause, and come back after', async ({ page }) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  expect(await padsShown(page)).toEqual(ALL_PADS);

  await fingers.tap(PAD.menu.x, PAD.menu.y);
  await waitForScene(page, 'Pause');
  expect(await padsShown(page)).toEqual(NO_PADS);
  const resume = await textAt(page, 'Pause', 'RESUME');
  await fingers.tap(resume.x, resume.y);
  await waitForScene(page, 'Game');
  expect(await padsShown(page)).toEqual(ALL_PADS);

  // A set-up shortcut to the puzzle. The answer is tapped.
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as { openPuzzle: () => void }).openPuzzle();
  });
  await waitForScene(page, 'Puzzle');
  expect(await padsShown(page)).toEqual(NO_PADS);
  const right = await puzzleOption(page, true);
  await fingers.tap(right.x, right.y);
  await waitForScene(page, 'Game');
  expect(await padsShown(page)).toEqual(ALL_PADS);
});

test('the level banner is hidden during Pause and returns after it', async ({ page }) => {
  await openTouchGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);

  await holdLevelBanner(page);
  await fingers.tap(PAD.menu.x, PAD.menu.y);
  await waitForScene(page, 'Pause');
  const paused = await levelBanner(page);
  expect(paused.alpha).toBeGreaterThan(0);
  expect(paused.visible).toBe(false);
  await noteBannerAtResume(page);
  const resume = await textAt(page, 'Pause', 'RESUME');
  await fingers.tap(resume.x, resume.y);
  await waitForScene(page, 'Game');

  // As it was, not faded out: the name has the rest of its time to show.
  expect(await bannerAtResume(page)).toEqual({ visible: true, alpha: paused.alpha });
});
