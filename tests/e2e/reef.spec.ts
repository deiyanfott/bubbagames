// Coral Reef journeys (docs/spec/game-design.md, "Coral Reef (world 4)", ADR 0009). The hero
// swims the whole world, so these check the swim rules, undertow, trenches, blue and the boss.
//
// `quiet`, `placeHero` and the spawn calls are set-up shortcuts. They stop the level's own spawns
// from hitting the hero mid-test and put the hero where the rule under test applies. The keys
// pressed are real.
import { expect, test, type Page } from '@playwright/test';
import { GROUND_Y, SEA_SURFACE_Y, T } from '../../src/constants';
import {
  clearStorage,
  GAME_WAIT_MS,
  gameSnapshot,
  openGame,
  press,
  waitForScene,
  waitFrames,
} from './helpers';

/** The private parts of the Game scene these journeys read or set. */
interface ReefScene {
  def: {
    pits: { x: number; w: number }[];
    winds: { x: number; w: number; dir: number }[];
  };
  player: {
    x: number;
    y: number;
    setPosition: (x: number, y: number) => void;
    body: { top: number; velocity: { x: number; y: number } };
  };
  boss?: { state: string; takeDamage: (n: number) => void };
  enemies: { getChildren: () => { kind: string }[] };
  enemyShots: { getChildren: () => { texture: { key: string } }[] };
  powers: { blue: number };
  invulnUntil: number;
  nextSpawn: number;
  lastSafe: { x: number; y: number };
  wasInUndertow: boolean;
  inWater: boolean;
  time: { now: number };
  spawnEnemy: (kind: string, x: number, y: number) => void;
}

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

async function startReef(page: Page, level: number, hero = 'ant') {
  await openGame(page, `?map=coral&level=${level}&char=${hero}&diff=normal`);
  await waitForScene(page, 'Game');
}

/** Stops the level's own spawns and makes the hero safe, so only the thing under test acts. */
async function quiet(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = g.time.now + 99_999;
  });
}

async function placeHero(page: Page, x: number, y: number) {
  await page.evaluate(
    ([px, py]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      g.player.setPosition(px, py);
      g.player.body.velocity.y = 0;
    },
    [x, y],
  );
}

const heroY = (page: Page) =>
  page.evaluate(() => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.y);

test('swimming: a stroke lifts the hero, it sinks slowly, and it never rises above the sea surface', async ({
  page,
}) => {
  await startReef(page, 1);
  await quiet(page);
  expect(
    await page.evaluate(
      () => (window.__game.scene.getScene('Game') as unknown as ReefScene).inWater,
    ),
  ).toBe(true);

  await placeHero(page, 3 * T, 300);
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.y > 315,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  const sunk = await heroY(page);
  await press(page, 'Space');
  await page.waitForFunction(
    (y) => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.y < y - 40,
    sunk,
    { timeout: GAME_WAIT_MS },
  );

  // Strokes at the top of the water push against the surface line and never leave it.
  await placeHero(page, 3 * T, SEA_SURFACE_Y + 40);
  for (let i = 0; i < 4; i++) await press(page, 'ArrowUp');
  await waitFrames(page);
  const top = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.body.top,
  );

  expect(top).toBeGreaterThanOrEqual(SEA_SURFACE_Y - 1);
});

test('undertow pushes the hero toward the trench and no respawn point is saved in it', async ({
  page,
}) => {
  await startReef(page, 2);
  await quiet(page);
  const wind = await page.evaluate(() => {
    const w = (window.__game.scene.getScene('Game') as unknown as ReefScene).def.winds[0];
    return { x: w.x, w: w.w, dir: w.dir };
  });

  // Control: a respawn point is saved on the floor outside the undertow.
  const sentinel = { x: -1, y: -1 };
  await page.evaluate((s) => {
    (window.__game.scene.getScene('Game') as unknown as ReefScene).lastSafe = s;
  }, sentinel);
  await placeHero(page, wind.x - 3 * T, GROUND_Y - 40);
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).lastSafe.x !== -1,
    undefined,
    { timeout: GAME_WAIT_MS },
  );

  // Standing in the undertow, the point is refused.
  await page.evaluate((s) => {
    (window.__game.scene.getScene('Game') as unknown as ReefScene).lastSafe = s;
  }, sentinel);
  await placeHero(page, wind.x + 2 * T, GROUND_Y - 40);
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).wasInUndertow,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  const saved = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).lastSafe,
  );
  expect(saved).toEqual(sentinel);

  // A surge pushes the idle hero along the stretch, toward the trench.
  const start = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.x,
  );
  await page.waitForFunction(
    ([x0, dir]) =>
      ((window.__game.scene.getScene('Game') as unknown as ReefScene).player.x - x0) * dir > 30,
    [start, wind.dir],
    { timeout: GAME_WAIT_MS },
  );
});

test('a trench hit costs hazard damage and sends the hero back to the last safe ground', async ({
  page,
}) => {
  await startReef(page, 1, 'ant');
  const pit = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).def.pits[0],
  );
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as ReefScene).nextSpawn =
      Number.POSITIVE_INFINITY;
  });

  // Stand on the floor just before the trench so a respawn point is saved there.
  await placeHero(page, pit.x - 2 * T, GROUND_Y - 40);
  await page.waitForFunction(
    (x) => (window.__game.scene.getScene('Game') as unknown as ReefScene).lastSafe.x > x - 150,
    pit.x,
    { timeout: GAME_WAIT_MS },
  );
  await placeHero(page, pit.x + pit.w / 2, GROUND_Y + T);
  await page.waitForFunction(
    (x) => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.x < x,
    pit.x,
    { timeout: GAME_WAIT_MS },
  );

  const g = await gameSnapshot(page);
  // The Ant is weak on the reef: 3 hits of 3 hp from 14 (src/game/health.ts).
  expect(g.hp).toBe(14 - 9);
  expect(g.lives).toBe(3);
});

test('blue resists jellyfish and eel contact, but not crabs', async ({ page }) => {
  await startReef(page, 4);
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = 0;
    g.powers.blue = g.time.now + 60_000;
    const { x, y } = g.player;
    g.spawnEnemy('boxjelly', x, y);
    g.spawnEnemy('eel', x, y);
  });
  await page.waitForFunction(
    () => {
      const kinds = window.__log
        .entries()
        .filter((e) => e.msg === 'sting resisted')
        .map((e) => String((e.data as { kind?: string } | undefined)?.kind));
      return kinds.includes('boxjelly') && kinds.includes('eel');
    },
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  const before = (await gameSnapshot(page)).hp;

  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    g.spawnEnemy('crab', g.player.x, g.player.y);
  });
  await page.waitForFunction(
    (hp) => (window.__game.scene.getScene('Game') as unknown as { hp: number }).hp < hp,
    before,
    { timeout: GAME_WAIT_MS },
  );

  expect(before).toBe(14);
});

test('the Driftlight Empress follows her moves in order, summons eels, and beating her wins the game', async ({
  page,
}) => {
  await startReef(page, 6, 'fairy');
  await quiet(page);

  // Record every move and the most shock orbs seen at once, until the first summon adds eels.
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __seen?: { moves: string[]; orbs: number; eels: number } };
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      const seen = (w.__seen ??= { moves: [], orbs: 0, eels: 0 });
      const state = g.boss?.state ?? '';
      if (state && seen.moves.at(-1) !== state) seen.moves.push(state);
      const orbs = g.enemyShots.getChildren().filter((s) => s.texture.key === 'shock').length;
      seen.orbs = Math.max(seen.orbs, orbs);
      seen.eels = Math.max(
        seen.eels,
        g.enemies.getChildren().filter((e) => e.kind === 'eel').length,
      );
      return seen.moves.includes('summon') && seen.eels >= 2;
    },
    undefined,
    { timeout: 40_000, polling: 'raf' },
  );
  const seen = await page.evaluate(
    () => (window as unknown as { __seen: { moves: string[]; orbs: number; eels: number } }).__seen,
  );
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as ReefScene).boss?.takeDamage(999);
  });
  await waitForScene(page, 'Victory');

  expect(seen.moves.filter((m) => m !== 'intro').slice(0, 6)).toEqual([
    'drift',
    'pulse',
    'sting',
    'pull',
    'drift',
    'summon',
  ]);
  expect(seen.moves).toContain('summon');
  expect(seen.orbs).toBeGreaterThanOrEqual(8);
});
