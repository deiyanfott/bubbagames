// Mossvine Wilds journeys (docs/spec/game-design.md, "Mossvine Wilds (world 5)", ADR 0012 F5 and
// step 7). Nothing here depends on the frame rate: each check waits for a log entry or a game
// state.
//
// `quiet`, `placeHero` and the power and hit shortcuts are set-up shortcuts. They stop the level's
// own spawns from acting mid-test and put the hero where the rule under test applies. The keys
// pressed are real.
import { expect, test, type Page } from '@playwright/test';
import { GROUND_Y, HIT, HP_MAX } from '../../src/constants';
import {
  BOSS_CYCLE_WAIT_MS,
  clearStorage,
  GAME_WAIT_MS,
  holdUntil,
  logEntries,
  openGame,
  SCENE_WAIT_MS,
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
      state: string;
      texture: { key: string };
      setTexture: (key: string) => unknown;
      setState2: (s: string, t: number) => void;
      destroy: () => void;
      x: number;
      body: { left: number; right: number; top: number; bottom: number };
    }[];
  };
  powers: { pink: number; blue: number };
  hp: number;
  def: { spawnTable: [string, number][] };
  spawnEnemy: (kind: string, x: number, y: number) => unknown;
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

test('the Baboon King calls Chimps, then Fairies, each move adding exactly 2 of its own kind', async ({
  page,
}) => {
  await openGame(page, '?map=forest&level=6&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  await quiet(page);

  // Read the live enemies in the same frame the game logs a summon, so a slow page can't miss one.
  const aliveAfterSummon = async (nth: number) => {
    const handle = await page.waitForFunction(
      (n) => {
        const summons = window.__log
          .entries()
          .filter((e) => e.msg === 'summon' && e.data?.boss === 'baboon');
        if (summons.length < n) return false;
        const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
        const alive = g.enemies.getChildren().filter((e) => e.active);
        return {
          chimps: alive.filter((e) => e.kind === 'chimp').length,
          fairies: alive.filter((e) => e.kind === 'evilfairy').length,
        };
      },
      nth,
      { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
    );
    const counts = await handle.jsonValue();
    // The wait only resolves with the counts object, never with false.
    if (!counts) throw new Error('No summon counts');
    return counts;
  };

  const afterChimps = await aliveAfterSummon(1);
  const afterFairies = await aliveAfterSummon(2);
  const entries = await logEntries(page);

  expect(afterChimps).toEqual({ chimps: 2, fairies: 0 });
  expect(afterFairies.fairies).toBe(2);
  const summons = entries.filter((e) => e.msg === 'summon' && e.data?.boss === 'baboon');
  expect(summons.slice(0, 2).map((e) => [e.data?.kind, e.data?.count])).toEqual([
    ['chimp', 2],
    ['evilfairy', 2],
  ]);
  const moves = entries
    .filter((e) => e.msg === 'move' && e.data?.kind === 'baboon')
    .map((e) => String(e.data?.move));
  expect(moves.indexOf('chimps')).toBeGreaterThan(-1);
  expect(moves.indexOf('fairies')).toBeGreaterThan(moves.indexOf('chimps'));
});

/** What the recorder in `watchBossShots` collects. */
interface BossShotRecord {
  kind: 'warning' | 'shot';
  /** Warning x, or the shot's texture. */
  x: number;
  tex: string;
  vx: number;
}

/**
 * Records every ground warning and boss shot the game makes, in order, by wrapping the two Game
 * scene methods that create them. The wrapper only notes the call, so the game behaves as usual.
 */
async function watchBossShots(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as Record<string, unknown>;
    const seen: BossShotRecord[] = [];
    (window as unknown as { __bossSeen: BossShotRecord[] }).__bossSeen = seen;
    const groundWarning = (g.groundWarning as (x: number, ms: number) => void).bind(g);
    g.groundWarning = (x: number, ms: number) => {
      seen.push({ kind: 'warning', x, tex: '', vx: 0 });
      groundWarning(x, ms);
    };
    const enemyShot = (g.enemyShot as (...a: unknown[]) => unknown).bind(g);
    g.enemyShot = (...a: unknown[]) => {
      seen.push({ kind: 'shot', x: Number(a[1]), tex: String(a[0]), vx: Number(a[3]) });
      return enemyShot(...a);
    };
  });
}

test('the Baboon King barks the hero away, pounds with two quakes and drums a warning first', async ({
  page,
}) => {
  await openGame(page, '?map=forest&level=6&char=fairy&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await quiet(page);
  await watchBossShots(page);

  // Put the hero left of him with room to be pushed, as soon as the bark move begins.
  await page.waitForFunction(
    () => window.__log.entries().some((e) => e.msg === 'move' && e.data?.move === 'bark'),
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  await page.evaluate((ground) => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene & {
      boss: { x: number };
    };
    g.player.setPosition(g.boss.x - 300, ground - 60);
  }, GROUND_Y);
  await page.waitForFunction(
    () => window.__log.entries().some((e) => e.msg === 'bark push start'),
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  // The push drives the hero left, away from the boss on his right.
  await page.waitForFunction(
    () =>
      (window.__game.scene.getScene('Game') as unknown as ForestScene).player.body.velocity.x < 0,
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  await page.waitForFunction(
    () => window.__log.entries().some((e) => e.msg === 'bark push end'),
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );

  // Pound, then drum.
  await page.waitForFunction(
    () => {
      const seen = (window as unknown as { __bossSeen: BossShotRecord[] }).__bossSeen;
      return seen.some((r) => r.tex === 'branchfall');
    },
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  const seen = await page.evaluate(
    () => (window as unknown as { __bossSeen: BossShotRecord[] }).__bossSeen,
  );
  const heroX = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as ForestScene).player.x,
  );
  const entries = await logEntries(page);

  const logged = entries.map((e) => e.msg).filter((m) => m.startsWith('bark push'));
  expect(logged.slice(0, 2)).toEqual(['bark push start', 'bark push end']);
  // The logs carry the hero's x, so the whole push shows as a move away from the boss.
  const [start, end] = entries.filter((e) => e.msg.startsWith('bark push'));
  expect(Number(end.data?.heroX)).toBeLessThan(Number(start.data?.heroX) - 100);
  const quakes = seen.filter((r) => r.tex === 'quake');
  expect(
    quakes
      .slice(0, 2)
      .map((q) => Math.sign(q.vx))
      .sort(),
  ).toEqual([-1, 1]);
  // The first drum warning is at the hero's x, before any branch is dropped.
  const firstWarning = seen.findIndex((r) => r.kind === 'warning');
  const firstBranch = seen.findIndex((r) => r.tex === 'branchfall');
  expect(firstWarning).toBeGreaterThan(-1);
  expect(firstWarning).toBeLessThan(firstBranch);
  expect(Math.abs((seen[firstWarning]?.x ?? 0) - heroX)).toBeLessThan(40);
  // The pound comes before the drum.
  expect(seen.findIndex((r) => r.tex === 'quake')).toBeLessThan(firstWarning);
});

test('a real attack that takes the last boss hp ends the game with Victory', async ({ page }) => {
  await openGame(page, '?map=forest&level=6&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  await quiet(page);
  // Set-up shortcut: his intro makes him unhurtable, so wait for it, then leave him 1 hp and stand
  // the hero in front of him facing him. The attack is the real key.
  await page.waitForFunction(
    () =>
      (window.__game.scene.getScene('Game') as unknown as { boss: { state: string } }).boss
        .state !== 'intro',
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  await page.evaluate((ground) => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene & {
      boss: { x: number; hp: number };
      facing: number;
    };
    g.boss.hp = 1;
    g.player.setPosition(g.boss.x - 160, ground - 60);
    g.facing = 1;
  }, GROUND_Y);

  await holdUntil(page, 'q', () => window.__game.scene.isActive('Victory'), SCENE_WAIT_MS);

  await waitForScene(page, 'Victory');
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

// Forest hazards (spec, Enemies and Power-ups). Each journey puts the hero on level 1 with nothing
// else alive, spawns one hazard beside it and reads the game's own log and state.

/** Clears every enemy, stops the level's spawns and makes the hero hittable, with blue on or off. */
async function hazardSetUp(page: Page, blue: boolean) {
  await page.evaluate(
    ([isBlue, ground]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      for (const e of g.enemies.getChildren()) e.destroy();
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.invulnUntil = 0;
      g.powers.blue = isBlue ? g.time.now + 99_999 : 0;
      g.player.setPosition(g.player.x, ground - 60);
    },
    [blue, GROUND_Y] as const,
  );
}

/**
 * Makes the level drop one falling branch beside the hero through its own spawner, so the
 * `branch spawned` entry is logged. The random roll is fixed so the branch lands on the hero, and
 * the spawner is switched off again as soon as the branch exists. Records each texture and state
 * the branch shows, so a slow page can't miss the shaking frame.
 */
async function dropBranchOnHero(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
    const real = Math.random;
    Math.random = () => 0.25;
    (window as unknown as { __realRandom: () => number }).__realRandom = real;
    g.def.spawnTable = [['branch', 1]];
    g.nextSpawn = 0;
  });
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      const branch = g.enemies.getChildren().find((e) => e.kind === 'branch' && e.active);
      if (!branch) return false;
      Math.random = (window as unknown as { __realRandom: () => number }).__realRandom;
      g.nextSpawn = Number.POSITIVE_INFINITY;
      const seen: string[] = [];
      (window as unknown as { __branchSeen: string[] }).__branchSeen = seen;
      const setTexture = branch.setTexture.bind(branch);
      branch.setTexture = (key: string) => {
        seen.push(`${branch.state} ${key}`);
        return setTexture(key);
      };
      seen.push(`${branch.state} ${branch.texture.key}`);
      return true;
    },
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
}

async function hp(page: Page): Promise<number> {
  return page.evaluate(() => (window.__game.scene.getScene('Game') as unknown as ForestScene).hp);
}

async function noBranchLeft(page: Page) {
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      return !g.enemies.getChildren().some((e) => e.kind === 'branch' && e.active);
    },
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
}

/** Spawns a flytrap `dx` px right of the hero and records every state it enters. */
async function plantFlytrap(page: Page, dx: number) {
  await page.evaluate(
    ([offset, ground]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      g.spawnEnemy('flytrap', g.player.x + offset, ground - 40);
      const trap = g.enemies.getChildren().find((e) => e.kind === 'flytrap' && e.active);
      if (!trap) throw new Error('No flytrap spawned');
      const states: string[] = [trap.state];
      (window as unknown as { __trapStates: string[] }).__trapStates = states;
      const setState2 = trap.setState2.bind(trap);
      trap.setState2 = (s: string, t: number) => {
        states.push(s);
        setState2(s, t);
      };
    },
    [dx, GROUND_Y] as const,
  );
}

test('a flytrap snaps after its warning and costs the hero 1 hit', async ({ page }) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, false);
  await plantFlytrap(page, 50);

  await page.waitForFunction(
    () => window.__log.entries().some((e) => e.msg === 'flytrap snap'),
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );

  const snap = (await logEntries(page)).find((e) => e.msg === 'flytrap snap');
  const states = await page.evaluate(
    () => (window as unknown as { __trapStates: string[] }).__trapStates,
  );
  expect(snap?.data?.hit).toBe(true);
  expect(states.indexOf('warn')).toBeGreaterThan(-1);
  expect(states.indexOf('snap')).toBeGreaterThan(states.indexOf('warn'));
  expect(await hp(page)).toBe(HP_MAX - HIT);
});

test('a falling branch shakes before it falls and costs a hero without blue 1 hit', async ({
  page,
}) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, false);

  await dropBranchOnHero(page);
  await noBranchLeft(page);

  const spawned = (await logEntries(page)).filter((e) => e.msg === 'branch spawned');
  const seen = await page.evaluate(
    () => (window as unknown as { __branchSeen: string[] }).__branchSeen,
  );
  expect(spawned).toHaveLength(1);
  expect(seen).toContain('idle branch_1');
  expect(await hp(page)).toBe(HP_MAX - HIT);
});

test('blue stops a falling branch that lands on the hero costing hp', async ({ page }) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, true);

  await dropBranchOnHero(page);
  await noBranchLeft(page);

  const spawned = (await logEntries(page)).filter((e) => e.msg === 'branch spawned');
  expect(spawned).toHaveLength(1);
  expect(await hp(page)).toBe(HP_MAX);
});

test('a flytrap does not block the hero, who walks past it', async ({ page }) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, false);
  // A hit would not change this journey, so keep the hero safe and only test movement.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
    g.invulnUntil = g.time.now + 99_999;
  });
  await plantFlytrap(page, 150);

  await holdUntil(
    page,
    'd',
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      const trap = g.enemies.getChildren().find((e) => e.kind === 'flytrap' && e.active);
      return trap !== undefined && g.player.x > trap.x + 60;
    },
    GAME_WAIT_MS,
  );

  const states = await page.evaluate(
    () => (window as unknown as { __trapStates: string[] }).__trapStates,
  );
  expect(states).toContain('warn');
});
