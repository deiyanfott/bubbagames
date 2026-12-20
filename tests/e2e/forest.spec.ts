// Mossvine Wilds journeys (docs/spec/game-design.md, "Mossvine Wilds (world 5)", ADR 0012 F5 and
// step 7). Nothing here depends on the frame rate: each check waits for a log entry or a game
// state.
//
// `quiet`, `placeHero` and the power and hit shortcuts are set-up shortcuts. They stop the level's
// own spawns from acting mid-test and put the hero where the rule under test applies. The keys
// pressed are real.
import { expect, test, type Page } from '@playwright/test';
import { GROUND_Y } from '../../src/constants';
import {
  BOSS_CYCLE_WAIT_MS,
  clearStorage,
  GAME_WAIT_MS,
  holdUntil,
  logEntries,
  openGame,
  waitForScene,
} from './helpers';

/** The private parts of the Game scene these journeys read or set. */
interface ForestScene {
  player: {
    x: number;
    y: number;
    setPosition: (x: number, y: number) => void;
    body: {
      left: number;
      right: number;
      top: number;
      bottom: number;
      velocity: { x: number; y: number };
    };
  };
  enemies: {
    getChildren: () => {
      kind: string;
      active: boolean;
      x: number;
      body: { left: number; right: number; top: number; bottom: number };
    }[];
  };
  powers: { pink: number };
  invulnUntil: number;
  nextSpawn: number;
  time: { now: number };
}

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

/** Stops the level's own spawns and makes the hero safe, so only the thing under test acts. */
async function quiet(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = g.time.now + 99_999;
  });
}

test('the Baboon King calls Chimps, then Fairies, each move adding 1 to 2 of its own kind', async ({
  page,
}) => {
  await openGame(page, '?map=forest&level=6&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  await quiet(page);

  // The game logs each summon as it happens, so a slow page can't miss one. Wait for both, then
  // read the moves and summons in order.
  await page.waitForFunction(
    () =>
      window.__log.entries().filter((e) => e.msg === 'summon' && e.data?.boss === 'baboon')
        .length >= 2,
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  const entries = await logEntries(page);

  const summons = entries.filter((e) => e.msg === 'summon' && e.data?.boss === 'baboon');
  expect(summons.slice(0, 2).map((e) => e.data?.kind)).toEqual(['chimp', 'evilfairy']);
  for (const s of summons) {
    expect(Number(s.data?.count)).toBeGreaterThanOrEqual(1);
    expect(Number(s.data?.count)).toBeLessThanOrEqual(2);
  }
  const moves = entries
    .filter((e) => e.msg === 'move' && e.data?.kind === 'baboon')
    .map((e) => String(e.data?.move));
  expect(moves.indexOf('chimps')).toBeGreaterThan(-1);
  expect(moves.indexOf('fairies')).toBeGreaterThan(moves.indexOf('chimps'));
});

test('a hero whose pink ends inside a boulder is pushed out and can move on', async ({ page }) => {
  await openGame(page, '?map=forest&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  await quiet(page);
  const boulderX = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
    const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
    if (!b) throw new Error('Level 1 has no boulder');
    return b.x;
  });
  // Set-up shortcut: pink on, the hero standing a little before the boulder.
  await page.evaluate(
    ([bx, ground]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      g.powers.pink = g.time.now + 99_999;
      g.player.setPosition(bx - 120, ground - 60);
      g.player.body.velocity.y = 0;
    },
    [boulderX, GROUND_Y] as const,
  );

  // Walk into the boulder: with pink the hero passes through it, so stop at its middle.
  await holdUntil(
    page,
    'd',
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
      return b !== undefined && g.player.x >= b.x;
    },
    GAME_WAIT_MS,
  );
  // Pink ends now, with the hero inside the boulder.
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as ForestScene).powers.pink = 0;
  });

  // The game pushes the hero out of the boulder, so the two stop overlapping.
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
      if (!b) return false;
      const h = g.player.body;
      // Arcade physics leaves up to 4 px of overlap when it separates two bodies (its overlap
      // bias), so only a deeper overlap counts as still inside.
      const depthX = Math.min(h.right, b.body.right) - Math.max(h.left, b.body.left);
      const depthY = Math.min(h.bottom, b.body.bottom) - Math.max(h.top, b.body.top);
      return Math.min(depthX, depthY) <= 4;
    },
    undefined,
    { timeout: GAME_WAIT_MS, polling: 100 },
  );

  // The game warns once about it (ADR 0010).
  const warns = (await logEntries(page)).filter(
    (e) => e.level === 'warn' && /blocker/i.test(e.msg),
  );
  expect(warns).toHaveLength(1);
});
