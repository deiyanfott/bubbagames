// Mossvine Wilds journeys (docs/spec/game-design.md, "Mossvine Wilds (world 5)", ADR 0012 F5 and
// step 7). Nothing here depends on the frame rate: each check waits for a log entry or a game
// state.
//
// `quiet`, `placeHero` and the power and hit shortcuts are set-up shortcuts. They stop the level's
// own spawns from acting mid-test and put the hero where the rule under test applies. The keys
// pressed are real.
import type { Page } from '@playwright/test';
import { BOSS_WIND_PUSH, DIFFICULTIES, GROUND_Y, HIT, HP_MAX, W } from '../../src/constants';
import { expect, test } from './fixtures';
import {
  BOSS_CYCLE_WAIT_MS,
  clearStorage,
  GAME_WAIT_MS,
  holdUntil,
  logEntries,
  openGame,
  spawnWatched,
  waitForScene,
  waitFrames,
  watchedHit,
  type WatchedFoe,
} from './helpers';

/** The private parts of the Game scene these journeys read or set. */
interface ForestScene {
  events: { on: (event: string, fn: () => void) => unknown };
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
      y: number;
      body: {
        left: number;
        right: number;
        top: number;
        bottom: number;
        velocity: { x: number; y: number };
      };
    }[];
  };
  enemyShots: { getChildren: () => { destroy: () => void }[] };
  powers: { pink: number; blue: number; rainbow: number };
  hp: number;
  def: { spawnTable: [string, number][]; pits: { x: number; w: number }[] };
  spawnEnemy: (kind: string, x: number, y: number) => unknown;
  invulnUntil: number;
  nextSpawn: number;
  time: { now: number };
  dying: boolean;
  loseLife: (cause: string) => void;
}

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

/** Sets when a power-up ends, in game time. 0 ends it now. */
async function setPower(page: Page, power: 'pink' | 'rainbow', until: number) {
  await page.evaluate(
    ([kind, at]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      g.powers[kind] = at;
    },
    [power, until] as const,
  );
}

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

/** How far from the Baboon King the hero is held while he winds up a bark (px). */
const BARK_STANDOFF_PX = 250;

/**
 * The least speed a bark must drive the hero away from him (px per second). The push is
 * `BOSS_WIND_PUSH`, and the hero's speed eases toward it. Speed is the check because the distance
 * covered in the push's 1.2 s depends on the frame rate, and the speed doesn't.
 */
const BARK_MIN_PUSH_SPEED = BOSS_WIND_PUSH * 0.6;

/** What the recorder in `watchBossShots` collects. */
interface BossShotRecord {
  kind: 'warning' | 'shot';
  /** The hero's x at the moment of the call, since the hero moves on while the test reads. */
  heroX: number;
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
    // The Game scene's private `player`, which this loose typing hides.
    const heroX = () => (g as unknown as ForestScene).player.x;
    const groundWarning = (g.groundWarning as (x: number, ms: number) => void).bind(g);
    g.groundWarning = (x: number, ms: number) => {
      seen.push({ kind: 'warning', x, tex: '', vx: 0, heroX: heroX() });
      groundWarning(x, ms);
    };
    const enemyShot = (g.enemyShot as (...a: unknown[]) => unknown).bind(g);
    g.enemyShot = (...a: unknown[]) => {
      seen.push({
        kind: 'shot',
        x: Number(a[1]),
        tex: String(a[0]),
        vx: Number(a[3]),
        heroX: heroX(),
      });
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

  // Set-up shortcut: while a bark winds up, hold the hero on the side of the boss with more room,
  // so the push has room to move it. The boss goes where his own moves take him, so a fixed spot
  // can leave the hero against a wall, and a bark at a slow frame rate can begin before the test
  // acts. Placing the hero on every frame of every wind-up covers both.
  await page.evaluate(
    ([ground, standoff, arena]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene & {
        boss: { x: number; state: string; step: number; stateAt: number };
      };
      const sides: number[] = [];
      const peaks: number[] = [];
      const w = window as unknown as {
        __barkSides: number[];
        __barkPeaks: number[];
        __logFrom: number;
      };
      w.__barkSides = sides;
      w.__barkPeaks = peaks;
      // Barks that began earlier were not placed, so the test leaves their logs out.
      w.__logFrom = window.__log.entries().length;
      let lastBarkAt = -1;
      g.events.on('update', () => {
        // Once the push starts, note the fastest the hero gets driven away from him.
        if (g.boss.state === 'bark' && g.boss.step > 0 && peaks.length > 0) {
          const last = peaks.length - 1;
          peaks[last] = Math.max(peaks[last], g.player.body.velocity.x * sides[last]);
        }
        if (g.boss.state !== 'bark' || g.boss.step !== 0) return;
        const side = g.boss.x >= arena / 2 ? -1 : 1;
        // One entry per bark, in order, so the nth bark push in the log has its side here.
        if (g.boss.stateAt !== lastBarkAt) {
          sides.push(side);
          peaks.push(0);
        }
        lastBarkAt = g.boss.stateAt;
        g.player.setPosition(g.boss.x + side * standoff, ground - 60);
      });
    },
    [GROUND_Y, BARK_STANDOFF_PX, W] as const,
  );
  // Wait for a whole push the test placed the hero for: a start right before an end.
  await page.waitForFunction(
    () => {
      const from = (window as unknown as { __logFrom: number }).__logFrom;
      const pushes = window.__log
        .entries()
        .slice(from)
        .map((e) => e.msg)
        .filter((m) => m.startsWith('bark push'));
      return pushes.some((m, i) => m === 'bark push end' && pushes[i - 1] === 'bark push start');
    },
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
  const { barkSides, barkPeaks } = await page.evaluate(() => {
    const w = window as unknown as { __barkSides: number[]; __barkPeaks: number[] };
    return { barkSides: w.__barkSides, barkPeaks: w.__barkPeaks };
  });
  const logFrom = await page.evaluate(() => (window as unknown as { __logFrom: number }).__logFrom);
  const entries = await logEntries(page);

  // The logs carry the hero's x, so a whole push shows as a move away from the boss. Take the first
  // end that follows a start: after a long frame stall a bark can log its start and skip its end.
  const pushLogs = entries.slice(logFrom).filter((e) => e.msg.startsWith('bark push'));
  const endAt = pushLogs.findIndex(
    (e, i) => e.msg === 'bark push end' && pushLogs[i - 1]?.msg === 'bark push start',
  );
  expect(endAt).toBeGreaterThan(0);
  const start = pushLogs[endAt - 1];
  const end = pushLogs[endAt];
  expect(start.msg).toBe('bark push start');
  const startsBefore = pushLogs.slice(0, endAt).filter((e) => e.msg === 'bark push start').length;
  const barkSide = barkSides[startsBefore - 1];
  // It drove the hero away from him, fast, and the hero ended further from him than it began.
  expect(barkPeaks[startsBefore - 1]).toBeGreaterThan(BARK_MIN_PUSH_SPEED);
  expect((Number(end.data?.heroX) - Number(start.data?.heroX)) * barkSide).toBeGreaterThan(0);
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
  expect(Math.abs((seen[firstWarning]?.x ?? 0) - (seen[firstWarning]?.heroX ?? 0))).toBeLessThan(
    40,
  );
  // The pound comes before the drum.
  expect(seen.findIndex((r) => r.tex === 'quake')).toBeLessThan(firstWarning);
});

for (const [power, other] of [
  ['pink', 'rainbow'],
  ['rainbow', 'pink'],
] as const) {
  test(`a hero whose ${power} ends inside a boulder is pushed out and can move on`, async ({
    page,
  }) => {
    await openGame(page, '?map=forest&level=1&char=ant&diff=easy');
    await waitForScene(page, 'Game');
    await quiet(page);
    const boulderX = await page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
      if (!b) throw new Error('Level 1 has no boulder');
      return b.x;
    });
    // Set-up shortcut: the power-up on, the hero standing a little before the boulder.
    await page.evaluate(
      ([bx, ground, power]) => {
        const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
        g.powers[power] = g.time.now + 99_999;
        g.player.setPosition(bx - 120, ground - 60);
        g.player.body.velocity.y = 0;
      },
      [boulderX, GROUND_Y, power] as const,
    );

    // Walk into the boulder: with the power-up the hero passes through it, so stop at its middle.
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
    // Set-up shortcut: put the hero at rest just right of the boulder's middle, because the walk
    // above can run on past it by a frame rate dependent distance, and a hero already clear of the
    // boulder has nothing to warn about. The other power-up is on as well now.
    await page.evaluate((other) => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
      if (!b) throw new Error('The boulder is gone');
      g.player.setPosition(b.x + 10, g.player.y);
      g.player.body.velocity.x = 0;
      g.powers[other] = g.time.now + 99_999;
    }, other);
    await waitFrames(page, 3);
    // The other one ends first. The hero still passes through the boulder, so nothing is wrong.
    await setPower(page, other, 0);
    await waitFrames(page, 3);
    const early = (await logEntries(page)).filter((e) => /blocker/i.test(e.msg));
    expect(early).toEqual([]);
    // The last one ends now, with the hero inside the boulder.
    await setPower(page, power, 0);
    // The game warns once about it (ADR 0010). Wait for that before the hero walks on.
    await page.waitForFunction(
      () => window.__log.entries().some((e) => e.level === 'warn' && /blocker/i.test(e.msg)),
      undefined,
      { timeout: GAME_WAIT_MS, polling: 'raf' },
    );

    // The hero can move on: walking on, it clears the boulder, and nothing holds it inside. How far
    // the game's own push-out gets before then depends on how fast the hero was moving when it
    // ended and on the frame rate (Arcade leaves a shallow overlap alone), so the test doesn't read it.
    await holdUntil(
      page,
      'd',
      () => {
        const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
        const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
        return b !== undefined && g.player.body.left >= b.body.right;
      },
      GAME_WAIT_MS,
    );
    const overlap = await page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
      if (!b) throw new Error('The boulder is gone');
      const h = g.player.body;
      return Math.min(h.right, b.body.right) - Math.max(h.left, b.body.left);
    });
    expect(overlap).toBeLessThanOrEqual(0);

    // And only once.
    const warns = (await logEntries(page)).filter(
      (e) => e.level === 'warn' && /blocker/i.test(e.msg),
    );
    expect(warns).toHaveLength(1);
  });
}

/** The game's warnings that a power-up ended with the hero inside a blocker. */
async function blockerWarnings(page: Page): Promise<number> {
  return (await logEntries(page)).filter((e) => e.msg === 'hero inside blocker').length;
}

/**
 * Turns pink on, puts the hero at rest inside the level's boulder and ends pink there. Returns once
 * the game has seen it end.
 */
async function endPinkInsideBoulder(page: Page) {
  await setPower(page, 'pink', Number.MAX_SAFE_INTEGER);
  await page.evaluate((ground) => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
    const b = g.enemies.getChildren().find((e) => e.kind === 'boulder' && e.active);
    if (!b) throw new Error('The boulder is gone');
    g.player.setPosition(b.x + 10, ground - 40);
    g.player.body.velocity.x = 0;
  }, GROUND_Y);
  await waitFrames(page, 3);
  await setPower(page, 'pink', 0);
  await waitFrames(page, 3);
}

test('a hero stuck in a boulder twice in one life is warned about once, and again in the next life', async ({
  page,
}) => {
  await openGame(page, '?map=forest&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  await quiet(page);

  await endPinkInsideBoulder(page);
  expect(await blockerWarnings(page)).toBe(1);
  await endPinkInsideBoulder(page);
  expect(await blockerWarnings(page)).toBe(1);

  // Set-up shortcut: the life is lost directly. The respawn is the game's own.
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as ForestScene).loseLife('enemy');
  });
  await page.waitForFunction(
    () => !(window.__game.scene.getScene('Game') as unknown as ForestScene).dying,
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  await quiet(page);
  await endPinkInsideBoulder(page);
  expect(await blockerWarnings(page)).toBe(2);
});

// Forest hazards (spec, Enemies and Power-ups). Each journey puts the hero on level 1 with nothing
// else alive, spawns one hazard beside it and reads the game's own log and state.

/**
 * Clears every enemy and enemy shot, stops the level's spawns and makes the hero hittable, with blue
 * on or off. Also refills the hero's hit points and stops the hero.
 */
async function hazardSetUp(page: Page, blue: boolean) {
  await page.evaluate(
    ([isBlue, ground, fullHp]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
      for (const e of g.enemies.getChildren()) e.destroy();
      for (const s of g.enemyShots.getChildren()) s.destroy();
      // On slow frames the level can hit the hero before this set-up runs.
      g.hp = fullHp;
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.invulnUntil = 0;
      g.powers.blue = isBlue ? g.time.now + 99_999 : 0;
      g.player.setPosition(g.player.x, ground - 60);
      g.player.body.velocity.x = g.player.body.velocity.y = 0;
    },
    [blue, GROUND_Y, HP_MAX] as const,
  );
}

/**
 * Makes the level drop one falling branch beside the hero through its own spawner, so the
 * `branch spawned` entry is logged. The random roll is fixed so the branch lands on the hero, and
 * the spawner is switched off again as soon as the branch exists. Records each texture and state
 * the branch shows, so a slow page can't miss the shaking frame.
 */
async function dropBranchOnHero(page: Page): Promise<number> {
  // Entries logged before this point (a spawn that beat the set-up) are not this test's branch.
  const logFrom = await page.evaluate(() => window.__log.entries().length);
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
  return logFrom;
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

  const logFrom = await dropBranchOnHero(page);
  await noBranchLeft(page);

  const spawned = (await logEntries(page)).slice(logFrom).filter((e) => e.msg === 'branch spawned');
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

  const logFrom = await dropBranchOnHero(page);
  await noBranchLeft(page);

  const spawned = (await logEntries(page)).slice(logFrom).filter((e) => e.msg === 'branch spawned');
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

/** How many times the fire ant must turn away from the ravine before the test believes it. */
const RAVINE_TURNS = 3;

test('a fire ant that runs at the hero turns back at a ravine', async ({ page }) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=normal');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, false);
  await quiet(page);

  // Set-up shortcut: the hero past the first ravine and one ant before it, so its way to the hero
  // leads into the ravine.
  await page.evaluate((ground) => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
    const pit = g.def.pits[0];
    g.player.setPosition(pit.x + pit.w + 80, ground - 60);
    g.spawnEnemy('fireant', pit.x - 120, ground - 40);
    const ant = g.enemies.getChildren().find((e) => e.kind === 'fireant' && e.active);
    if (!ant) throw new Error('No fire ant spawned');
    const seen = { pitX: pit.x, turns: 0, maxX: 0, maxBottom: 0 };
    (window as unknown as { __ant: typeof seen }).__ant = seen;
    let lastX = ant.x;
    let wasBack = false;
    g.events.on('update', () => {
      const isBack = ant.x < lastX;
      if (isBack && !wasBack) seen.turns++;
      wasBack = isBack;
      lastX = ant.x;
      seen.maxX = Math.max(seen.maxX, ant.x);
      seen.maxBottom = Math.max(seen.maxBottom, ant.body.bottom);
    });
  }, GROUND_Y);
  await page.waitForFunction(
    (n) => (window as unknown as { __ant: { turns: number } }).__ant.turns >= n,
    RAVINE_TURNS,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );

  const ant = await page.evaluate(
    () => (window as unknown as { __ant: { pitX: number; maxX: number; maxBottom: number } }).__ant,
  );
  expect(ant.maxX).toBeLessThan(ant.pitX);
  expect(ant.maxBottom).toBeLessThanOrEqual(GROUND_Y + 1);
});

/** How far from the hero a mosquito starts its dart (px), clear of the hero but within its reach. */
const DART_FROM_PX = 45;

/** How fast a mosquito darts on normal (px/s, spec, Mossvine Wilds enemies). */
const DART_SPEED = 360;

test('a mosquito glows, then its dart costs the hero 1 hit', async ({ page }) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=normal');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, false);
  await spawnWatched(page, 'mosquito', 140, 100);
  // Set-up shortcut: the glow finds it beside the hero. The dart lasts 500 ms whatever the frame rate,
  // and a slow page moves it less far in that time. So the dart's speed stands in for its reach.
  await page.evaluate((dx) => {
    const g = window.__game.scene.getScene('Game') as unknown as ForestScene;
    const fly = g.enemies.getChildren().find((e) => e.kind === 'mosquito' && e.active);
    if (!fly) throw new Error('No mosquito spawned');
    const w = window as unknown as { __dartSpeed: number };
    w.__dartSpeed = 0;
    g.events.on('update', () => {
      if (fly.state === 'dart') {
        const v = fly.body.velocity;
        w.__dartSpeed = Math.max(w.__dartSpeed, Math.hypot(v.x, v.y));
      }
      if (fly.state !== 'warn') return;
      fly.x = g.player.x + dx;
      fly.y = g.player.y;
    });
  }, DART_FROM_PX);

  const { states, hit } = await watchedHit(page);
  const dartSpeed = await page.evaluate(
    () => (window as unknown as { __dartSpeed: number }).__dartSpeed,
  );

  expect(states.map((s) => s.name)).toEqual(['hover', 'warn', 'dart']);
  expect(dartSpeed).toBeCloseTo(DART_SPEED, 0);
  expect(hit).toMatchObject({ hp: HP_MAX - HIT, cause: 'enemy', state: 'dart' });
});

/** How far from the hero a chimp starts: inside its 220 px leap range, about one leap away (px). */
const CHIMP_FROM_PX = 110;

/** The least time a chimp crouches before its leap (spec, Mossvine Wilds enemies). */
const CROUCH_WARNING_MS = 300;

/** The least time an evil fairy flashes before her bolt (spec, Mossvine Wilds enemies). */
const FLASH_WARNING_MS = 400;

test('a chimp crouches, then leaps at the hero and costs 1 hit', async ({ page }) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=normal');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, false);
  await spawnWatched(page, 'chimp', CHIMP_FROM_PX, 40);

  const { states, leaps, hit } = await watchedHit(page);

  expect(states.map((s) => s.name)).toEqual(['crouch', 'air']);
  expect(states[1].atMs - states[0].atMs).toBeGreaterThanOrEqual(CROUCH_WARNING_MS);
  expect(leaps[0]?.isTowardHero).toBe(true);
  expect(hit).toEqual({ hp: HP_MAX - HIT, cause: 'enemy', state: 'air', isFoeInAir: true });
});

test('an evil fairy flashes, then fires one thorn bolt that costs the hero 1 hit', async ({
  page,
}) => {
  await openGame(page, '?map=forest&level=1&char=fairy&diff=normal');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, false);
  await spawnWatched(page, 'evilfairy', 220, 180);

  const { states, shots, hit } = await watchedHit(page);

  expect(states.slice(0, 2).map((s) => s.name)).toEqual(['flash', 'idle']);
  expect(states[1].atMs - states[0].atMs).toBeGreaterThanOrEqual(FLASH_WARNING_MS);
  // Only the first attack: on slow frames the next one can start before the first bolt lands.
  expect(shots.filter((s) => s.after.length <= 2)).toEqual([
    { tex: 'thornbolt', after: ['flash', 'idle'] },
  ]);
  expect(hit).toMatchObject({ hp: HP_MAX - HIT, cause: 'shot' });
});

/** The enemy speed on Easy, which divides every wait. */
const EASY_SPEED = DIFFICULTIES.easy.enemySpeed;

// On Easy the waits are longer than on normal, so a wait that isn't divided by the enemy speed
// fails, as does one that starts at the warning or the landing.
for (const { kind, name, dx, rise, warning, attack, waitMs } of [
  {
    kind: 'chimp',
    name: 'a chimp crouches again only 1600 ms after its leap',
    dx: CHIMP_FROM_PX,
    rise: 40,
    warning: 'crouch',
    attack: 'air',
    waitMs: 1600,
  },
  {
    kind: 'evilfairy',
    name: 'an evil fairy flashes again only 2400 ms after her bolt',
    dx: 220,
    rise: 180,
    warning: 'flash',
    attack: 'idle',
    waitMs: 2400,
  },
]) {
  test(`${name}, divided by enemy speed`, async ({ page }) => {
    await openGame(page, '?map=forest&level=1&char=fairy&diff=easy');
    await waitForScene(page, 'Game');
    await hazardSetUp(page, false);
    await spawnWatched(page, kind, dx, rise, true);
    await page.waitForFunction(
      (warn) =>
        (window as unknown as { __foe: WatchedFoe }).__foe.states.filter((s) => s.name === warn)
          .length >= 2,
      warning,
      { timeout: GAME_WAIT_MS, polling: 'raf' },
    );

    const { states } = await page.evaluate(
      () => (window as unknown as { __foe: WatchedFoe }).__foe,
    );
    expect(states.slice(0, 2).map((s) => s.name)).toEqual([warning, attack]);
    const attackAt = states[1].atMs;
    const nextWarning = states.filter((s) => s.name === warning)[1];

    // The wait the game set, so neither a frame's length nor the way back to the hero counts.
    expect(nextWarning.readyAtMs - attackAt).toBeCloseTo(waitMs / EASY_SPEED, 3);
    expect(nextWarning.atMs).toBeGreaterThanOrEqual(nextWarning.readyAtMs);
  });
}
