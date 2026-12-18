import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  BOSS_CYCLE_WAIT_MS,
  clearStorage,
  GAME_WAIT_MS,
  gameSnapshot,
  holdUntil,
  openGame,
  press,
  waitForScene,
} from './helpers';

/** Moves the hero just before a point and makes them safe from enemies for the test. */
async function placeHero(page: Page, where: 'totem' | 'exit') {
  await page.evaluate((w) => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      def: { totemX: number; exitX: number };
      player: { setPosition: (x: number, y: number) => void };
      invulnUntil: number;
      time: { now: number };
    };
    g.player.setPosition((w === 'totem' ? g.def.totemX : g.def.exitX) - 90, 300);
    g.invulnUntil = g.time.now + 99_999;
  }, where);
}

/** How long a lava drop gets to cost a life before the journey drops the hero again. */
const LAVA_DROP_RETRY_MS = 3_000;

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

/** A real enemy hit (set-up shortcut: skips the wait for the invulnerability after each one). */
async function hitHero(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      invulnUntil: number;
      hurtPlayer: (hits?: number) => void;
    };
    g.invulnUntil = 0;
    g.hurtPlayer();
  });
}

test('a weak hero has 14 hp, loses a life on the fifth hit and respawns with a full bar', async ({
  page,
}) => {
  // The Penguin is weak in the Desert: each hit costs 3 of the 14 hit points.
  await openGame(page, '?map=desert&level=1&char=penguin');
  await waitForScene(page, 'Game');
  expect(await gameSnapshot(page)).toMatchObject({ hp: 14, lives: 3, dying: false });

  for (let i = 0; i < 4; i++) await hitHero(page);
  expect(await gameSnapshot(page)).toMatchObject({ hp: 2, lives: 3, dying: false });
  await hitHero(page);
  expect(await gameSnapshot(page)).toMatchObject({ lives: 2, dying: true });

  await expect
    .poll(async () => (await gameSnapshot(page)).dying, { timeout: GAME_WAIT_MS })
    .toBe(false);
  expect(await gameSnapshot(page)).toMatchObject({ hp: 14, lives: 2 });
});

test('a strong hero loses half a segment a hit', async ({ page }) => {
  // The Ant is strong in the Desert: each hit costs 1 hit point.
  await openGame(page, '?map=desert&level=1&char=ant');
  await waitForScene(page, 'Game');

  await hitHero(page);

  expect((await gameSnapshot(page)).hp).toBe(13);
});

test('lava costs three hits, so a weak hero loses a life on the second fall', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=penguin');
  await waitForScene(page, 'Game');
  // Drop the hero onto the first lava pit. Enemies can't hurt them, so only the lava counts.
  const dropIntoLava = () =>
    page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        def: { pits: ({ x: number; w: number } | undefined)[] };
        player: {
          setPosition: (x: number, y: number) => void;
          body: { setVelocity: (x: number, y: number) => void };
        };
        invulnUntil: number;
        hazardCooldownUntil: number;
        time: { now: number };
      };
      const pit = g.def.pits[0];
      if (!pit) throw new Error('Desert level 1 has no lava pit');
      g.invulnUntil = g.time.now + 60_000;
      g.hazardCooldownUntil = 0;
      g.player.setPosition(pit.x + pit.w / 2, 300);
      g.player.body.setVelocity(0, 400);
    });

  await dropIntoLava();
  // Wait for the first lava hit, then check its exact cost: 3 hits of the Penguin's 3 hp on its
  // weak world. Polling for the value 5 itself could pass on a later, different hit.
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as { hp: number }).hp < 14,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  expect(await gameSnapshot(page)).toMatchObject({ hp: 5, lives: 3 });

  // A low frame rate can swallow a drop (the hero is moved, but the lava overlap never fires), so
  // drop again if no life was lost within a retry window. The wait below is the only timeout.
  await page.waitForFunction(
    ({ retryMs }) => {
      const w = window as unknown as { __lastDropAt?: number };
      const g = window.__game.scene.getScene('Game') as unknown as {
        def: { pits: ({ x: number; w: number } | undefined)[] };
        player: {
          setPosition: (x: number, y: number) => void;
          body: { setVelocity: (x: number, y: number) => void };
        };
        invulnUntil: number;
        hazardCooldownUntil: number;
        lives: number;
        dying: boolean;
        time: { now: number };
      };
      if (g.lives === 2) return true;
      const pit = g.def.pits[0];
      if (!pit || g.dying) return false;
      const now = performance.now();
      if (w.__lastDropAt !== undefined && now - w.__lastDropAt < retryMs) return false;
      w.__lastDropAt = now;
      g.invulnUntil = g.time.now + 60_000;
      g.hazardCooldownUntil = 0;
      g.player.setPosition(pit.x + pit.w / 2, 300);
      g.player.body.setVelocity(0, 400);
      return false;
    },
    { retryMs: LAVA_DROP_RETRY_MS },
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
});

test('solving the riddle opens the gate, a wrong answer costs one hit', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const hpBefore = (await gameSnapshot(page)).hp;

  await placeHero(page, 'totem');
  await holdUntil(page, 'd', () => window.__game.scene.isActive('Puzzle'));
  await waitForScene(page, 'Puzzle');
  const answer = await page.evaluate(
    () =>
      (window.__game.scene.getScene('Puzzle') as unknown as { puzzle: { answer: number } }).puzzle
        .answer,
  );
  await press(page, String(((answer + 1) % 4) + 1)); // a wrong answer
  // The next puzzle appears once the feedback has been shown.
  await page.waitForFunction(
    () => {
      const p = window.__game.scene.getScene('Puzzle') as unknown as { busy: boolean };
      return !p.busy;
    },
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  const next = await page.evaluate(
    () =>
      (window.__game.scene.getScene('Puzzle') as unknown as { puzzle: { answer: number } }).puzzle
        .answer,
  );
  await press(page, String(next + 1));
  await waitForScene(page, 'Game');

  const g = await gameSnapshot(page);
  expect(g.gateSolved).toBe(true);
  expect(g.hp).toBe(hpBefore - 2);
});

test('a wrong puzzle answer never takes the last hit point', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as { hp: number }).hp = 2;
  });

  await placeHero(page, 'totem');
  await holdUntil(page, 'd', () => window.__game.scene.isActive('Puzzle'));
  await waitForScene(page, 'Puzzle');
  const answerNow = () =>
    page.evaluate(
      () =>
        (window.__game.scene.getScene('Puzzle') as unknown as { puzzle: { answer: number } }).puzzle
          .answer,
    );
  await press(page, String((((await answerNow()) + 1) % 4) + 1)); // a wrong answer
  await page.waitForFunction(
    () => !(window.__game.scene.getScene('Puzzle') as unknown as { busy: boolean }).busy,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  await press(page, String((await answerNow()) + 1));
  await waitForScene(page, 'Game');

  expect(await gameSnapshot(page)).toMatchObject({ gateSolved: true, hp: 1, lives: 3 });
});

test('hangman is solved by typing letters', async ({ page }) => {
  await openGame(page, '?map=tundra&level=3&char=penguin&diff=easy');
  await waitForScene(page, 'Game');

  await placeHero(page, 'totem');
  await holdUntil(page, 'd', () => window.__game.scene.isActive('Puzzle'));
  await waitForScene(page, 'Puzzle');
  const word = await page.evaluate(
    () => (window.__game.scene.getScene('Puzzle') as unknown as { word: string }).word,
  );
  for (const ch of new Set(word)) await press(page, ch);
  await waitForScene(page, 'Game');

  expect((await gameSnapshot(page)).gateSolved).toBe(true);
});

test('reaching the exit starts the next level and saves progress', async ({ page }) => {
  await openGame(page, '?map=cloud&level=2&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as { gateSolved: boolean }).gateSolved = true;
  });

  await placeHero(page, 'exit');
  await holdUntil(
    page,
    'd',
    () => (window.__game.scene.getScene('Game') as unknown as { level: number }).level === 3,
  );

  const saved = await page.evaluate(() => localStorage.getItem('bubbagames.biomebound.v1'));
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ map: 'cloud', level: 3, character: 'fairy' });
});

test('beating the Tundra boss moves on to the Cloud Palace', async ({ page }) => {
  await openGame(page, '?map=tundra&level=6&char=santa');
  await waitForScene(page, 'Game');
  // The boss can't be hurt during its intro.
  await page.waitForFunction(
    () =>
      (window.__game.scene.getScene('Game') as unknown as { boss: { state: string } }).boss
        .state !== 'intro',
    undefined,
    { timeout: GAME_WAIT_MS },
  );

  await page.evaluate(() => {
    (
      window.__game.scene.getScene('Game') as unknown as {
        boss: { takeDamage: (n: number) => void };
      }
    ).boss.takeDamage(999);
  });
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as { map: string }).map === 'cloud',
    undefined,
    { timeout: GAME_WAIT_MS },
  );

  const g = await gameSnapshot(page);
  expect([g.map, g.level]).toEqual(['cloud', 1]);
});

test('the Storm King fights back, and beating him leads to Coral Reef level 1', async ({
  page,
}) => {
  await openGame(page, '?map=cloud&level=6&char=fairy');
  await waitForScene(page, 'Game');

  // Record each move the Storm King makes until he has shown three different ones.
  const handle = await page.waitForFunction(
    () => {
      const w = window as unknown as { __moves?: string[] };
      const moves = (w.__moves ??= []);
      const boss = (window.__game.scene.getScene('Game') as unknown as { boss: { state: string } })
        .boss;
      if (boss.state !== 'intro' && !moves.includes(boss.state)) moves.push(boss.state);
      return moves.length >= 3 ? moves : null;
    },
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  const moves = await handle.jsonValue();
  await page.evaluate(() => {
    (
      window.__game.scene.getScene('Game') as unknown as {
        boss: { takeDamage: (n: number) => void };
      }
    ).boss.takeDamage(999);
  });
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as { map: string }).map === 'coral',
    undefined,
    { timeout: GAME_WAIT_MS },
  );

  const g = await gameSnapshot(page);
  const saved = await page.evaluate(() => localStorage.getItem('bubbagames.biomebound.v1'));
  expect([g.map, g.level]).toEqual(['coral', 1]);
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ map: 'coral', level: 1 });
  expect(moves?.length).toBeGreaterThanOrEqual(3);
});
