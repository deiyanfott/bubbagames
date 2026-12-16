import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { clearStorage, gameSnapshot, holdUntil, openGame, press, waitForScene } from './helpers';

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

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('a full life bar is 7 segments, and a weak hero loses a life on the fifth hit', async ({
  page,
}) => {
  // The Penguin is weak in the Desert: each hit costs 3 of the 14 hit points.
  await openGame(page, '?map=desert&level=1&char=penguin');
  await waitForScene(page, 'Game');
  const hit = () =>
    // Set-up shortcut: a real enemy hit, minus the wait for the invulnerability after each one.
    page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        invulnUntil: number;
        hurtPlayer: (hits?: number) => void;
      };
      g.invulnUntil = 0;
      g.hurtPlayer();
    });
  const state = () =>
    page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        hp: number;
        lives: number;
        dying: boolean;
      };
      return { hp: g.hp, lives: g.lives, dying: g.dying };
    });

  expect(await state()).toEqual({ hp: 14, lives: 3, dying: false });
  for (let i = 0; i < 4; i++) await hit();
  expect(await state()).toEqual({ hp: 2, lives: 3, dying: false });
  await hit();
  expect(await state()).toMatchObject({ lives: 2, dying: true });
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
    { timeout: 15_000 },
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
  await page.waitForTimeout(1500);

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
    { timeout: 15_000 },
  );

  const g = await gameSnapshot(page);
  expect([g.map, g.level]).toEqual(['cloud', 1]);
});

test('the Storm King fights back, and beating him wins the game', async ({ page }) => {
  await openGame(page, '?map=cloud&level=6&char=fairy');
  await waitForScene(page, 'Game');
  const moves = new Set<string>();

  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(500);
    moves.add(
      await page.evaluate(
        () =>
          (window.__game.scene.getScene('Game') as unknown as { boss: { state: string } }).boss
            .state,
      ),
    );
  }
  await page.evaluate(() => {
    (
      window.__game.scene.getScene('Game') as unknown as {
        boss: { takeDamage: (n: number) => void };
      }
    ).boss.takeDamage(999);
  });
  await waitForScene(page, 'Victory');

  expect(moves.size).toBeGreaterThanOrEqual(3);
});
