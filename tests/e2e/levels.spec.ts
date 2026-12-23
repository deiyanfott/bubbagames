import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import {
  BOSS_CYCLE_WAIT_MS,
  bgKeys,
  clearStorage,
  defeatBoss,
  expectArt,
  GAME_WAIT_MS,
  gameSnapshot,
  holdUntil,
  mapSelectView,
  openGame,
  press,
  puzzleState,
  startWorld,
  storedSaveV2,
  waitForScene,
  waitFrames,
  worldArtLog,
  worldTextureCount,
  throttleCpuFromEnv,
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

/**
 * Sends the browser's key repeat of keys that are already down, and returns how many repeats
 * reached the page while the puzzle was open. A check that they changed nothing means nothing if
 * none arrived. Playwright marks a second `down` of a held key as a repeat.
 */
async function repeatKeys(page: Page, ...keys: string[]): Promise<number> {
  await page.evaluate(() => {
    const w = window as unknown as { __repeats?: number };
    if (w.__repeats === undefined) {
      window.addEventListener('keydown', (e) => {
        if (e.repeat && window.__game.scene.isActive('Puzzle'))
          w.__repeats = (w.__repeats ?? 0) + 1;
      });
    }
    w.__repeats = 0;
  });
  for (let i = 0; i < 3; i++) {
    for (const key of keys) await page.keyboard.down(key);
    await waitFrames(page, 2);
  }
  return page.evaluate(() => (window as unknown as { __repeats: number }).__repeats);
}

/** The riddle on screen: the highlighted option, the right one and how the player is doing. */
async function riddleState(page: Page) {
  return page.evaluate(() => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      choice: number;
      busy: boolean;
      mistakes: number;
      puzzle: { answer: number };
    };
    return { choice: p.choice, busy: p.busy, mistakes: p.mistakes, answer: p.puzzle.answer };
  });
}

/** Waits until the hero is, or is no longer, standing on something. */
async function waitForGrounded(page: Page, grounded: boolean) {
  await page.waitForFunction(
    (want) =>
      (
        window.__game.scene.getScene('Game') as unknown as {
          player: { body: { blocked: { down: boolean } } };
        }
      ).player.body.blocked.down === want,
    grounded,
    { timeout: GAME_WAIT_MS },
  );
}

/** How long a lava drop gets to cost a life before the journey drops the hero again. */
const LAVA_DROP_RETRY_MS = 3_000;

test.beforeEach(async ({ page }) => {
  await throttleCpuFromEnv(page);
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
  // Drops the hero onto the first lava pit, and again after every retry window until the goal is met.
  // Enemies can't hurt the hero, so only the lava counts. A low frame rate can swallow a drop (the
  // hero is moved, but the lava overlap never fires), so no single drop is trusted to land. The
  // wait is the only timeout.
  const dropUntil = (goal: 'hit' | 'life') =>
    page.waitForFunction(
      ({ retryMs, wanted }) => {
        const w = window as unknown as { __lastDropAt?: number };
        const g = window.__game.scene.getScene('Game') as unknown as {
          def: { pits: ({ x: number; w: number } | undefined)[] };
          player: {
            setPosition: (x: number, y: number) => void;
            body: { setVelocity: (x: number, y: number) => void };
          };
          invulnUntil: number;
          hazardCooldownUntil: number;
          hp: number;
          lives: number;
          dying: boolean;
          time: { now: number };
        };
        if (wanted === 'hit' ? g.hp < 14 : g.lives === 2) return true;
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
      { retryMs: LAVA_DROP_RETRY_MS, wanted: goal },
      { timeout: GAME_WAIT_MS, polling: 'raf' },
    );

  // Wait for the first lava hit, then check its exact cost: 3 hits of the Penguin's 3 hp on its
  // weak world. Polling for the value 5 itself could pass on a later, different hit.
  await dropUntil('hit');
  expect(await gameSnapshot(page)).toMatchObject({ hp: 5, lives: 3 });

  await dropUntil('life');
});

test('solving the riddle opens the gate, a wrong answer costs one hit and held keys answer nothing', async ({
  page,
}) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const hpBefore = (await gameSnapshot(page)).hp;

  // Space and D stay down from the walk into the totem. The jump has to land first, or the hero
  // sails over it.
  await waitForGrounded(page, true);
  await page.keyboard.down('Space');
  await waitForGrounded(page, false);
  await waitForGrounded(page, true);
  await placeHero(page, 'totem');
  await page.keyboard.down('d');
  await waitForScene(page, 'Puzzle');
  expect(await repeatKeys(page, 'Space', 'd')).toBeGreaterThan(0);
  expect(await riddleState(page)).toMatchObject({ choice: 0, busy: false, mistakes: 0 });
  await page.keyboard.up('Space');
  await page.keyboard.up('d');

  // A wrong answer, held until the next riddle is up.
  const wrong = String((((await riddleState(page)).answer + 1) % 4) + 1);
  await page.keyboard.down(wrong);
  await page.waitForFunction(
    () => {
      const p = window.__game.scene.getScene('Puzzle') as unknown as {
        busy: boolean;
        mistakes: number;
      };
      return p.mistakes === 1 && !p.busy;
    },
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  expect(await repeatKeys(page, wrong)).toBeGreaterThan(0);
  const next = await riddleState(page);
  expect(next).toMatchObject({ busy: false, mistakes: 1 });
  await page.keyboard.up(wrong);

  // The options are a 2 by 2 grid and the first one is selected.
  if (next.answer % 2) await press(page, 'ArrowRight');
  if (next.answer >= 2) await press(page, 'ArrowDown');
  await press(page, 'Space');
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

test('hangman is solved by typing fast, and D held from the walk guesses nothing', async ({
  page,
}) => {
  await openGame(page, '?map=tundra&level=3&char=penguin&diff=easy');
  await waitForScene(page, 'Game');

  await placeHero(page, 'totem');
  await page.keyboard.down('d');
  await waitForScene(page, 'Puzzle');
  expect(await repeatKeys(page, 'd')).toBeGreaterThan(0);
  expect((await puzzleState(page)).guessed).toBe(0);
  await page.keyboard.up('d');
  const word = await page.evaluate(
    () => (window.__game.scene.getScene('Puzzle') as unknown as { word: string }).word,
  );
  // Each letter goes down while the ones before it are still held.
  const letters = [...new Set(word)];
  for (const ch of letters) await page.keyboard.down(ch);
  await waitFrames(page, 2);
  expect((await puzzleState(page)).guessed).toBe(letters.length);
  for (const ch of letters) await page.keyboard.up(ch);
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

  const saved = await page.evaluate(() => localStorage.getItem('bubbagames.biomebound.v2'));
  expect(JSON.parse(saved ?? '{}')).toMatchObject({ map: 'cloud', level: 3, character: 'fairy' });
});

test('beating the Tundra boss returns to map select, and the Cloud Palace starts from it', async ({
  page,
}) => {
  await openGame(page, '?map=tundra&level=6&char=santa');
  await waitForScene(page, 'Game');
  await expectArt(page, bgKeys('tundra'));

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  expect((await mapSelectView(page)).cleared).toEqual(['tundra']);
  expect(await storedSaveV2(page)).toMatchObject({ cleared: ['tundra'], map: null, level: null });
  await startWorld(page, 'cloud');
  const g = await gameSnapshot(page);
  expect([g.map, g.level]).toEqual(['cloud', 1]);
  await expectArt(page, bgKeys('cloud'));
});

test('beating the Desert boss returns to map select, which keeps only the Desert art', async ({
  page,
}) => {
  await openGame(page, '?map=desert&level=6&char=ant');
  await waitForScene(page, 'Game');
  await expectArt(page, bgKeys('desert'));

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  // Map select after a boss win needs only the Desert backdrop, which the level already drew.
  await expectArt(page, bgKeys('desert'));
  expect((await worldArtLog(page)).at(-1)).toEqual({ maps: 'desert', drawn: 0, removed: 0 });
});

test('the Storm King fights back, and beating him returns to map select with the Cloud Palace cleared', async ({
  page,
}) => {
  await openGame(page, '?map=cloud&level=6&char=fairy');
  await waitForScene(page, 'Game');
  await expectArt(page, bgKeys('cloud'));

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
  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');

  const saved = await storedSaveV2(page);
  expect((await mapSelectView(page)).cleared).toEqual(['cloud']);
  expect(saved).toMatchObject({ cleared: ['cloud'], map: null, level: null });
  expect(moves?.length).toBeGreaterThanOrEqual(3);

  await startWorld(page, 'coral');
  await expectArt(page, bgKeys('coral'));
});

test('the Driftlight Empress returns to map select, and Mossvine Wilds starts with only forest art', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=6&char=fairy');
  await waitForScene(page, 'Game');
  await expectArt(page, bgKeys('coral'));

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['coral']);

  // Taken here, because starting the world removes the menu art.
  const menuTextures = await worldTextureCount(page, 'desert', 'tundra');

  await startWorld(page, 'forest');
  await expectArt(page, bgKeys('forest'));
  const g = await gameSnapshot(page);
  const saved = await storedSaveV2(page);
  expect([g.map, g.level]).toEqual(['forest', 1]);
  expect(saved).toMatchObject({ map: 'forest', level: 1, cleared: ['coral'] });
  expect((await worldArtLog(page)).at(-1)).toEqual({
    maps: 'forest',
    drawn: await worldTextureCount(page, 'forest'),
    removed: menuTextures,
  });
});

// Boss summons (ADR 0012 F9). One summon move adds helpers of one kind, never more than 2.
const SUMMON_JOURNEYS = [
  { boss: 'lavaboss', name: 'the Lava Monster', map: 'desert', hero: 'ant', helper: 'imp' },
  {
    boss: 'queen',
    name: 'the Evil Pirate Queen',
    map: 'tundra',
    hero: 'santa',
    helper: 'deckhand',
  },
  { boss: 'stormking', name: 'the Storm King', map: 'cloud', hero: 'fairy', helper: 'stormimp' },
] as const;

for (const { boss, name, map, hero, helper } of SUMMON_JOURNEYS) {
  test(`${name} logs a summon move and 1 to 2 ${helper} helpers appear`, async ({ page }) => {
    await openGame(page, `?map=${map}&level=6&char=${hero}`);
    await waitForScene(page, 'Game');
    // Set-up shortcut: no ambient spawns to fill the "fewer than 4 active" limit, and a safe hero.
    await page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        nextSpawn: number;
        invulnUntil: number;
        time: { now: number };
      };
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.invulnUntil = g.time.now + 99_999;
    });

    // The game logs the summon as it happens, so a slow page can't miss it. Then wait until
    // the helpers are in the scene, counting the most seen at once.
    const handle = await page.waitForFunction(
      ([who, kind]) => {
        const entry = window.__log
          .entries()
          .find((e) => e.cat === 'boss' && e.msg === 'summon' && e.data?.boss === who);
        if (!entry) return null;
        const g = window.__game.scene.getScene('Game') as unknown as {
          enemies: { getChildren: () => { kind: string; active: boolean }[] };
        };
        const alive = g.enemies.getChildren().filter((e) => e.kind === kind && e.active).length;
        const w = window as unknown as { __maxHelpers?: number };
        w.__maxHelpers = Math.max(w.__maxHelpers ?? 0, alive);
        return w.__maxHelpers >= 1 ? { data: entry.data, most: w.__maxHelpers } : null;
      },
      [boss, helper] as const,
      { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
    );
    const seen = (await handle.jsonValue()) as {
      data: { kind: string; count: number };
      most: number;
    };
    const counts = await page.evaluate(
      (who) =>
        window.__log
          .entries()
          .filter((e) => e.cat === 'boss' && e.msg === 'summon' && e.data?.boss === who)
          .map((e) => Number(e.data?.count)),
      boss,
    );

    expect(seen.data.kind).toBe(helper);
    expect(seen.most).toBeLessThanOrEqual(2);
    expect(counts.every((n) => n >= 1 && n <= 2)).toBe(true);
  });
}
