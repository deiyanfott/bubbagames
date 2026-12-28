// King Karrot on a phone in touch mode (docs/decisions/0014-map-select-and-king-karrot.md, B5
// journey 12): one minion phase played with the pads, and an item on a side shelf reached with a
// held tap. Setting his health and holding the hero next to its target are set-up shortcuts. The
// attacks and the jump are real touches.
import type { Page } from '@playwright/test';
import { CHARACTERS, GROUND_Y, W } from '../../src/constants';
import { MENU_BUTTON, MENU_REACH, TAP_MIN } from '../../src/touch';
import { expect, test } from './fixtures';
import {
  activeScenes,
  clearStorage,
  GAME_WAIT_MS,
  gameSnapshot,
  heroCard,
  openTouchGame,
  recordSpeech,
  spokenLines,
  SCENE_WAIT_MS,
  storedSaveV2,
  tapTargetProblems,
  textAt,
  titleRow,
  waitForLine,
  waitForScene,
  waitFrames,
} from './helpers';
import {
  finalSelect,
  installScene,
  keepSafe,
  logged,
  miniHits,
  seedKing,
  standMiniInRange,
  startPhase,
  takeItem,
  takeUntil,
  waitFinalSelect,
  waitForLog,
  waitIntro,
  waitingItem,
  type KingScene,
} from './king-helpers';
import { Fingers, PAD } from './touch-helpers';

/** Runs in the page (see `installScene`). */
declare function scene(): KingScene;

/** The height of an item on a low side shelf. */
const SHELF_ITEM_Y = GROUND_Y - 135 - 19;

/** How far from its target the hero is held while the attack pad is down (px). */
const STANDOFF_PX = 120;

test.beforeEach(async ({ page }) => {
  await installScene(page);
  await clearStorage(page);
});

async function openArena(page: Page) {
  // The Desert first, so phase one brings the Lava Monster, which walks on the floor.
  await seedKing(page, { character: 'penguin' });
  await openTouchGame(page, '?map=king&char=penguin&diff=easy');
  await waitForScene(page, 'Game');
  await keepSafe(page);
  await waitIntro(page);
}

test('a minion phase is played with the pads', async ({ page }) => {
  await openArena(page);
  const fingers = await Fingers.on(page);
  // One hit above the first threshold. The mini boss is left one hit from defeat once it appears.
  await page.evaluate(
    ([standoff, arena]) => {
      const g = scene();
      if (g.boss) g.boss.hp = 167;
      let weakened = false;
      g.events.on('update', () => {
        // His health on every shielded frame, so the last one is what it was as the shield drops.
        if (g.boss?.invulnerable) (window as unknown as { __hp: number }).__hp = g.boss.hp;
        const target = g.mini ?? (g.boss?.invulnerable === false ? g.boss : undefined);
        if (!target) return;
        if (g.mini && !weakened) {
          g.mini.hp = 1;
          weakened = true;
        }
        const side = target.x >= arena / 2 ? -1 : 1;
        g.player.setPosition(target.x + side * standoff, g.player.y);
        g.facing = -side;
      });
    },
    [STANDOFF_PX, W] as const,
  );

  await fingers.down(1, PAD.attack.x, PAD.attack.y);
  await waitForLog(page, 'king', 'phase start', { phase: 1 });
  await waitForLog(page, 'king', 'shield off', { phase: 1 }, SCENE_WAIT_MS);
  await fingers.up(1);

  expect((await logged(page, 'mini defeated')).map((e) => e.data?.kind)).toEqual(['lavaboss']);
  const [start] = await logged(page, 'phase start');
  expect(start.data?.hp).toBe(166);
  expect(await page.evaluate(() => (window as unknown as { __hp: number }).__hp)).toBe(
    start.data?.hp,
  );
});

test('a line he says stays clear of the HUD and the touch controls', async ({ page }) => {
  await openArena(page);
  await recordSpeech(page);

  await waitForLine(page);

  const [line] = await spokenLines(page);
  const hudBottom = await page.evaluate(() => {
    const texts = Object.values(scene().hudText) as unknown as {
      text: string;
      visible: boolean;
      getBounds: () => { bottom: number };
    }[];
    return Math.max(...texts.filter((t) => t.visible && t.text).map((t) => t.getBounds().bottom));
  });
  expect(line.moves).toEqual(['volley']);
  expect(line.top).toBeGreaterThan(Math.max(hudBottom, MENU_BUTTON.y + MENU_BUTTON.r + MENU_REACH));
  // The highest control below is the attack pad. The joystick's ring reaches y 352.
  expect(line.bottom).toBeLessThan(352);
  expect(line.left).toBeGreaterThanOrEqual(0);
  expect(line.right).toBeLessThanOrEqual(W);
});

test.describe('hero select before the fight', () => {
  // One layout in game pixels for both orientations, so one is enough (CI time).
  test.skip(({ viewport }) => (viewport?.width ?? 0) < (viewport?.height ?? 0), 'landscape only');

  test('CONTINUE by tap lets the player go back, or keep the hero and start', async ({ page }) => {
    await seedKing(page, { character: 'penguin' });
    await openTouchGame(page);
    await waitForScene(page, 'Title');
    const saved = await storedSaveV2(page);
    const fingers = await Fingers.on(page);
    const tapContinue = async () => {
      const row = await titleRow(page, 'continue');
      await fingers.tap(row.x, row.y);
      await waitFinalSelect(page);
    };

    const santa = CHARACTERS.findIndex((c) => c.id === 'santa');
    const penguin = CHARACTERS.findIndex((c) => c.id === 'penguin');

    await tapContinue();
    expect(await tapTargetProblems(page, TAP_MIN)).toEqual([]);
    // A tap on another hero only picks, and leaving then writes nothing.
    const other = await heroCard(page, santa);
    await fingers.tap(other.x, other.y);
    await waitFrames(page);
    expect(await activeScenes(page)).toEqual(['Select']);
    expect((await finalSelect(page)).index).toBe(santa);
    const back = await textAt(page, 'Select', 'BACK');
    await fingers.tap(back.x, back.y);
    await waitForScene(page, 'Title');
    expect(await storedSaveV2(page)).toEqual(saved);

    // Second visit, with the screen's clock stopped as it is built, so the confirm delay can't end.
    await page.evaluate(() => {
      const select = window.__game.scene.getScene('Select');
      select.events.once('create', () => {
        select.time.paused = true;
      });
    });
    const row = await titleRow(page, 'continue');
    await fingers.tap(row.x, row.y);
    await waitForScene(page, 'Select');
    const current = await heroCard(page, penguin);
    await fingers.tap(current.x, current.y);
    await waitFrames(page);
    expect(await activeScenes(page)).toEqual(['Select']);
    expect(await finalSelect(page)).toMatchObject({ index: penguin, confirmReady: false });
    expect(await storedSaveV2(page)).toEqual(saved);

    await page.evaluate(() => {
      window.__game.scene.getScene('Select').time.paused = false;
    });
    await waitFinalSelect(page);
    await fingers.tap(current.x, current.y);
    await waitForScene(page, 'Game');

    expect(await gameSnapshot(page)).toMatchObject({ map: 'king', hero: 'penguin' });
    expect(await storedSaveV2(page)).toMatchObject({ map: 'king', character: 'penguin' });
  });
});

test.describe('the silver orb', () => {
  // The same pad and damage as held upright, so one orientation is enough (CI time).
  test.skip(({ viewport }) => (viewport?.width ?? 0) < (viewport?.height ?? 0), 'landscape only');

  test('doubles the damage of a fish thrown with the attack pad', async ({ page }) => {
    await openArena(page);
    const fingers = await Fingers.on(page);
    await startPhase(page, 1);
    expect((await takeUntil(page, 'phase')).kind).toBe('silver');
    await takeItem(page);
    await standMiniInRange(page, 140);

    await fingers.down(1, PAD.attack.x, PAD.attack.y);
    const [fish] = await miniHits(page, 1);
    await fingers.up(1);

    // 1.5 for the fish, times 1.2 for the Penguin's attack of 3, doubled.
    expect(fish).toBeCloseTo(3.6);
  });
});

test.describe('the side shelf', () => {
  // The same touches and jump as held upright, so one orientation is enough (CI time).
  test.skip(({ viewport }) => (viewport?.width ?? 0) < (viewport?.height ?? 0), 'landscape only');

  test('a held tap reaches an item on a side shelf', async ({ page }) => {
    await openArena(page);
    const fingers = await Fingers.on(page);
    // Spots are random, so floor items are cleared away until one lands on a shelf.
    let item = await waitingItem(page);
    for (let i = 0; i < 30 && item.y !== SHELF_ITEM_Y; i++) {
      await takeItem(page);
      await page.evaluate(() => {
        scene().placeRainbow();
      });
      item = await waitingItem(page);
    }
    expect(item.y).toBe(SHELF_ITEM_Y);
    // Under the shelf, on the floor, with an empty bar so a heal can be taken.
    await page.evaluate(
      ([x, ground]) => {
        const g = scene();
        g.hp = 1;
        g.player.setPosition(x, ground - 30);
        g.player.body.setVelocity(0, 0);
      },
      [Number(item.x), GROUND_Y] as const,
    );
    await page.waitForFunction(() => scene().player.body.blocked.down, undefined, {
      timeout: GAME_WAIT_MS,
      polling: 'raf',
    });
    expect(await page.evaluate(() => scene().arenaPickup !== undefined)).toBe(true);
    const taken = (await logged(page, 'power-up')).length;

    await fingers.down(1, PAD.openSky.x, PAD.openSky.y);
    await page.waitForFunction(
      (n) => window.__log.entries().filter((e) => e.msg === 'power-up').length > n,
      taken,
      { timeout: GAME_WAIT_MS, polling: 'raf' },
    );
    await fingers.up(1);

    expect((await logged(page, 'power-up')).at(-1)?.data?.kind).toBe(item.kind);
  });
});
