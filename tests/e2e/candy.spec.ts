// Sugarplum Peaks journeys (docs/spec/game-design.md, "Sugarplum Peaks (world 6)", ADR 0012
// Sugarplum Peaks build plan, step 6). Nothing here depends on the frame rate: each check waits
// for a log entry or a game state, with `polling: 'raf'`, and every time limit is at least 4x the
// event's game time.
//
// `hazardSetUp`, the hero placement, the power shortcuts and `invulnUntil` are set-up shortcuts.
// They stop the level's own spawns from acting mid-test and put the hero where the rule under
// test applies. The keys pressed are real.
import type { Page } from '@playwright/test';
import { GROUND_Y, HIT, HP_MAX, W } from '../../src/constants';
import { REINDEER_LOOKAHEAD_PX } from '../../src/game/candy';
import { expect, test } from './fixtures';
import {
  activeScenes,
  averageFrameMs,
  BOSS_CYCLE_WAIT_MS,
  bgKeys,
  clearStorage,
  defeatBoss,
  expectArt,
  GAME_WAIT_MS,
  gameSnapshot,
  holdFrames,
  holdUntil,
  logEntries,
  mapSelectView,
  openGame,
  press,
  SCENE_WAIT_MS,
  seedSaveV2,
  setRunState,
  slowDownSetting,
  spawnWatched,
  startWorld,
  storedSaveV2,
  waitForScene,
  waitFrames,
  watchedHit,
  worldArtLog,
  worldTextureCount,
  type LogEntry,
  recordSpeech,
  spokenLines,
  waitForLine,
} from './helpers';
import { waitFinalSelect } from './king-helpers';

/**
 * How far below the setting the average may fall (ms). Each hold lasts the full time, but the
 * average reads its own clock a moment later, so a late first reading makes it slightly short.
 */
const CLOCK_MARGIN_MS = 0.5;

/** How long a gumball's ground warning shows (spec: 600 ms), read in game time. */
const GUMBALL_WARN_MS = 600;

/** How far right of the hero a gumball is spawned (px). It falls straight down, so none. */
const GUMBALL_OFFSET_PX = 0;

/** How far a gumball may land from its warning: the hero's half-width (px, body 30 px wide). */
const LANDING_SLACK_PX = 15;

/** How long a run leaves the hero safe past each update, short of the rain's first landing (ms). */
const RUN_SAFE_MS = 100;

/** How far a rain gumball may land from its warning (px). Its x never changes in flight. */
const RAIN_LANDING_SLACK_PX = 3;

/** A whole first pass of the Nutcracker's queue, at the slowest frame rate CI reaches. */
const BOSS_PASS_TIMEOUT_MS = 150_000;

/** How far from the Nutcracker the hero is held while the Victory attack lands (px). */
const ATTACK_STANDOFF_PX = 160;

/** The most a placed hero may differ from a rain warning's x (px). */
const WARNING_X_SLACK_PX = 40;

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface CandyEnemy {
  kind: string;
  active: boolean;
  visible: boolean;
  state: string;
  x: number;
  y: number;
  data2: Record<string, number>;
  setState2: (s: string, t: number) => void;
  setPosition: (x: number, y: number) => void;
  destroy: () => void;
  body: Box;
}

/** The private parts of the Game scene these journeys read or set. */
interface CandyScene {
  events: { on: (event: string, fn: () => void) => unknown };
  physics: { world: { on: (event: string, fn: () => void) => unknown } };
  player: {
    x: number;
    y: number;
    setPosition: (x: number, y: number) => void;
    body: Box & {
      velocity: { x: number; y: number };
      touching: { right: boolean };
      blocked: { right: boolean };
    };
  };
  enemies: { getChildren: () => CandyEnemy[] };
  enemyShots: {
    getChildren: () => { texture: { key: string }; x: number; y: number; destroy: () => void }[];
  };
  enemyShotHits: (s: { texture: { key: string } }) => void;
  boss: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    state: string;
    queue: string[];
    body: { blocked: { down: boolean }; touching: { down: boolean } };
  };
  powers: { pink: number; blue: number; rainbow: number };
  hp: number;
  facing: number;
  def: { pits: { x: number; w: number }[]; statics: { kind: string; x: number }[] };
  spawnEnemy: (kind: string, x: number, y: number) => CandyEnemy;
  gumballWarning: (x: number, ms: number) => void;
  enemyShot: (...args: unknown[]) => unknown;
  invulnUntil: number;
  nextSpawn: number;
  time: { now: number };
}

/**
 * The Game scene, typed for these journeys. The function bodies passed to `page.evaluate` and
 * `page.waitForFunction` run in the page, where this file's functions do not exist, so the
 * `beforeEach` below installs a page global of the same name that does the same lookup.
 */
declare function scene(): CandyScene;

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    (window as unknown as { scene: () => unknown }).scene = () =>
      window.__game.scene.getScene('Game');
  });
  await clearStorage(page);
});

/**
 * Clears the enemies except those of `keep`, stops the level's spawns, makes the hero hittable (or
 * safe) and puts it on the floor, with blue on or off. Also refills the hero's hit points, clears
 * enemy shots and stops the hero.
 */
async function hazardSetUp(page: Page, opts: { blue?: boolean; keep?: string } = {}) {
  await page.evaluate(
    ([blue, keep, ground, fullHp]) => {
      const g = scene();
      for (const e of g.enemies.getChildren()) if (e.kind !== keep) e.destroy();
      for (const s of g.enemyShots.getChildren()) s.destroy();
      // On slow frames the level can hit the hero before this set-up runs.
      g.hp = fullHp;
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.invulnUntil = 0;
      g.powers.blue = blue ? g.time.now + 99_999 : 0;
      g.player.setPosition(g.player.x, ground - 60);
      g.player.body.velocity.x = g.player.body.velocity.y = 0;
    },
    [opts.blue ?? false, opts.keep ?? '', GROUND_Y, HP_MAX] as const,
  );
}

/** Makes the hero unhittable, so only the thing under test acts on the hero. */
async function keepSafe(page: Page) {
  await page.evaluate(() => {
    const g = scene();
    g.invulnUntil = g.time.now + 99_999;
  });
}

async function heroHp(page: Page): Promise<number> {
  return page.evaluate(() => scene().hp);
}

/** Entries logged by the game since the log held `from` entries. */
async function logSince(page: Page, from: number): Promise<LogEntry[]> {
  return (await logEntries(page)).slice(from);
}

async function logLength(page: Page): Promise<number> {
  return page.evaluate(() => window.__log.entries().length);
}

/** The first hit the hero took, as `watchFirstHit` records it. */
interface FirstHit {
  hp: number;
  atMs: number;
}

/**
 * Notes the hero's health and the game time in the update where it first drops, and makes the hero
 * unhittable from then on. The game's own update does it, so a slow page can't let a second hit
 * land before the test reads the first.
 */
async function watchFirstHit(page: Page) {
  await page.evaluate(() => {
    const g = scene();
    const w = window as unknown as { __firstHit?: FirstHit };
    delete w.__firstHit;
    g.events.on('update', () => {
      if (w.__firstHit !== undefined || g.hp >= 14) return;
      w.__firstHit = { hp: g.hp, atMs: g.time.now };
      g.invulnUntil = g.time.now + 99_999;
    });
  });
}

/** Waits for the hit `watchFirstHit` is watching for. */
async function firstHit(page: Page, timeout = GAME_WAIT_MS): Promise<FirstHit> {
  const handle = await page.waitForFunction(
    () => (window as unknown as { __firstHit?: FirstHit }).__firstHit ?? false,
    undefined,
    { timeout, polling: 'raf' },
  );
  const hit = await handle.jsonValue();
  if (!hit) throw new Error('No hit was recorded');
  return hit;
}

/** What `watchGumballs` records for each ground warning. */
interface WarningRecord {
  x: number;
  heroX: number;
  /** Was the ball still hidden when its warning was drawn? */
  hidden: boolean;
  atMs: number;
}

/**
 * Records every gumball warning by wrapping `gumballWarning`, and whether the hero's body and a
 * gumball's body ever overlapped. The wrapper only notes the call.
 */
async function watchGumballs(page: Page) {
  await page.evaluate(() => {
    const g = scene();
    const warnings: WarningRecord[] = [];
    const w = window as unknown as { __warnings: WarningRecord[]; __overlapped: boolean };
    w.__warnings = warnings;
    w.__overlapped = false;
    const warn = g.gumballWarning.bind(g);
    g.gumballWarning = (x: number, ms: number) => {
      const ball = g.enemies.getChildren().find((e) => e.kind === 'gumball' && e.active);
      warnings.push({ x, heroX: g.player.x, hidden: ball?.visible === false, atMs: g.time.now });
      warn(x, ms);
    };
    g.events.on('update', () => {
      const h = g.player.body;
      for (const e of g.enemies.getChildren()) {
        if (e.kind !== 'gumball' || !e.active) continue;
        const b = e.body;
        if (h.left < b.right && h.right > b.left && h.top < b.bottom && h.bottom > b.top)
          w.__overlapped = true;
      }
    });
  });
}

/**
 * Spawns one gumball above the floor `GUMBALL_OFFSET_PX` to the hero's right, as the level's
 * spawner does (it starts with its warning).
 */
async function dropGumballOnHero(page: Page) {
  await page.evaluate((offset) => {
    const g = scene();
    g.spawnEnemy('gumball', g.player.x + offset, -20);
  }, GUMBALL_OFFSET_PX);
}

async function noGumballLeft(page: Page) {
  await page.waitForFunction(
    () =>
      !scene()
        .enemies.getChildren()
        .some((e) => e.kind === 'gumball' && e.active),
    undefined,
    {
      timeout: GAME_WAIT_MS,
      polling: 'raf',
    },
  );
}

test('a gumball shows its warning, then drops and costs a hero without blue 1 hit', async ({
  page,
}) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await watchGumballs(page);
  await watchFirstHit(page);
  await dropGumballOnHero(page);

  const hit = await firstHit(page);
  const warnings = await page.evaluate(
    () => (window as unknown as { __warnings: WarningRecord[] }).__warnings,
  );

  expect(warnings).toHaveLength(1);
  expect(warnings[0].hidden).toBe(true);
  expect(warnings[0].x - warnings[0].heroX).toBeCloseTo(GUMBALL_OFFSET_PX, 0);
  expect(hit.atMs - warnings[0].atMs).toBeGreaterThanOrEqual(GUMBALL_WARN_MS);
  expect(hit.hp).toBe(HP_MAX - HIT);
});

test('a gumball lands on its warning, within the hero half-width', async ({ page }) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await keepSafe(page);
  await watchGumballs(page);
  // The ball's x in the update where it first counts a bounce. The scene's own update does the
  // counting, so a slow page can't skip past the first bounce.
  await page.evaluate(() => {
    const g = scene();
    const w = window as unknown as { __bounceX: number | null };
    w.__bounceX = null;
    g.events.on('update', () => {
      if (w.__bounceX !== null) return;
      const ball = g.enemies.getChildren().find((e) => e.kind === 'gumball' && e.active);
      if (ball && ball.data2.bounces >= 1) w.__bounceX = ball.x;
    });
  });
  await page.evaluate(() => {
    const g = scene();
    // Away from the hero, so any roll toward him shows as a gap.
    g.spawnEnemy('gumball', g.player.x + 300, -20);
  });

  await page.waitForFunction(
    () => (window as unknown as { __bounceX: number | null }).__bounceX !== null,
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );

  const { bounceX, warnings } = await page.evaluate(() => ({
    bounceX: (window as unknown as { __bounceX: number }).__bounceX,
    warnings: (window as unknown as { __warnings: WarningRecord[] }).__warnings,
  }));
  expect(warnings).toHaveLength(1);
  expect(Math.abs(bounceX - warnings[0].x)).toBeLessThanOrEqual(LANDING_SLACK_PX);
});

test('blue stops a gumball that lands on the hero costing hp', async ({ page }) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, { blue: true });
  await watchGumballs(page);
  const logFrom = await logLength(page);
  await dropGumballOnHero(page);

  await noGumballLeft(page);

  const overlapped = await page.evaluate(
    () => (window as unknown as { __overlapped: boolean }).__overlapped,
  );
  const removed = (await logSince(page, logFrom)).filter((e) => e.msg === 'gumball removed');
  // The ball did reach the hero, and still cost nothing.
  expect(overlapped).toBe(true);
  expect(removed).toHaveLength(1);
  expect(await heroHp(page)).toBe(HP_MAX);
});

test('a reindeer charging at a caramel pit turns back at its edge and stays out', async ({
  page,
}) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await keepSafe(page);
  const logFrom = await logLength(page);
  // Set-up shortcut: a reindeer 150 px before the pit and the hero beyond it. The reindeer is set
  // to paw at once, so its charge points at the pit without waiting for its own range check.
  await page.evaluate(
    ([ground]) => {
      const g = scene();
      const pit = g.def.pits[0];
      g.player.setPosition(pit.x + pit.w + 100, ground - 60);
      const deer = g.spawnEnemy('reindeer', pit.x - 150, ground - 50);
      deer.setState2('paw', g.time.now);
      const w = window as unknown as { __enteredPit: boolean };
      w.__enteredPit = false;
      g.events.on('update', () => {
        if (deer.active && deer.x > pit.x + 8 && deer.x < pit.x + pit.w - 8) w.__enteredPit = true;
      });
    },
    [GROUND_Y] as const,
  );

  // The charge ends at the edge one way or the other: a turn back, or a fall.
  await page.waitForFunction(
    (from) =>
      window.__log
        .entries()
        .slice(from)
        .some((e) => e.msg === 'reindeer pit edge'),
    logFrom,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );

  const edges = (await logSince(page, logFrom)).filter((e) => e.msg === 'reindeer pit edge');
  const enteredPit = await page.evaluate(
    () => (window as unknown as { __enteredPit: boolean }).__enteredPit,
  );
  expect(edges[0].data?.outcome).toBe('turned');
  expect(edges.some((e) => e.data?.outcome === 'fell')).toBe(false);
  expect(enteredPit).toBe(false);
});

/** The slowest frames the rules of play are promised for (ADR 0018). */
const SLOWEST_FRAME_MS = 100;

// Each start puts the edge at another point of a frame, because where the enemy last looked decides
// how far a slow frame can carry it.
test('on the slowest frames a reindeer charging on hard never gets its centre past a pit edge', async ({
  page,
}) => {
  await holdFrames(page, SLOWEST_FRAME_MS);
  await openGame(page, '?map=candy&level=1&char=penguin&diff=hard&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await keepSafe(page);
  // Without this, a hold that stopped working would let the journey pass at full speed.
  expect(await averageFrameMs(page, 10)).toBeGreaterThanOrEqual(SLOWEST_FRAME_MS - CLOCK_MARGIN_MS);

  for (const startPx of [130, 150, 170]) {
    const logFrom = await logLength(page);
    await page.evaluate(
      ([ground, before]) => {
        const g = scene();
        for (const e of g.enemies.getChildren()) e.destroy();
        const pit = g.def.pits[0];
        g.player.setPosition(pit.x + pit.w + 100, ground - 60);
        const deer = g.spawnEnemy('reindeer', pit.x - before, ground - 50);
        deer.setState2('paw', g.time.now);
        const w = window as unknown as { __pastEdge: number };
        w.__pastEdge = Number.NEGATIVE_INFINITY;
        // Read after every physics step, because a slow frame has several and draws only the last.
        g.physics.world.on('worldstep', () => {
          if (!deer.active) return;
          const centre = (deer.body.left + deer.body.right) / 2;
          w.__pastEdge = Math.max(w.__pastEdge, centre - pit.x);
        });
      },
      [GROUND_Y, startPx] as const,
    );
    await page.waitForFunction(
      (from) =>
        window.__log
          .entries()
          .slice(from)
          .some((e) => e.msg === 'reindeer pit edge'),
      logFrom,
      { timeout: GAME_WAIT_MS, polling: 'raf' },
    );
    // The turn is logged when the reindeer looks, and the frame after it shows the overshoot.
    await waitFrames(page, 3);

    const pastEdge = await page.evaluate(
      () => (window as unknown as { __pastEdge: number }).__pastEdge,
    );
    expect(pastEdge, `from ${startPx} px before the pit`).toBeLessThan(0);
    // It did reach the edge, so the check above means something.
    expect(pastEdge, `from ${startPx} px before the pit`).toBeGreaterThan(-REINDEER_LOOKAHEAD_PX);
  }
});

test('a reindeer walking at a caramel pit turns back at its edge and stays out', async ({
  page,
}) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await keepSafe(page);
  const logFrom = await logLength(page);
  // Set-up shortcut: a reindeer 150 px before the pit and the hero beyond it, so it walks at the
  // pit in the state it spawns in. Its next paw is put off for good.
  await page.evaluate(
    ([ground]) => {
      const g = scene();
      const pit = g.def.pits[0];
      g.player.setPosition(pit.x + pit.w + 100, ground - 60);
      const deer = g.spawnEnemy('reindeer', pit.x - 150, ground - 50);
      (deer as unknown as { nextAction: number }).nextAction = Number.POSITIVE_INFINITY;
      const w = window as unknown as { __enteredPit: boolean };
      w.__enteredPit = false;
      g.events.on('update', () => {
        if (deer.active && deer.x > pit.x + 8 && deer.x < pit.x + pit.w - 8) w.__enteredPit = true;
      });
    },
    [GROUND_Y] as const,
  );

  // It backs off and tries again, so it logs a turn more than once and never a fall.
  await page.waitForFunction(
    (from) =>
      window.__log
        .entries()
        .slice(from)
        .filter((e) => e.msg === 'reindeer pit edge' && e.data?.outcome === 'turned').length >= 2,
    logFrom,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );

  const edges = (await logSince(page, logFrom)).filter((e) => e.msg === 'reindeer pit edge');
  const enteredPit = await page.evaluate(
    () => (window as unknown as { __enteredPit: boolean }).__enteredPit,
  );
  expect(edges[0].data).toMatchObject({ outcome: 'turned', state: 'walk' });
  expect(edges.some((e) => e.data?.outcome === 'fell')).toBe(false);
  expect(enteredPit).toBe(false);
});

test('a whipped cream blob that lands on the hero costs 1 hit', async ({ page }) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await watchFirstHit(page);
  await page.evaluate(
    ([ground]) => {
      const g = scene();
      const textures: string[] = [];
      (window as unknown as { __shots: string[] }).__shots = textures;
      const shot = g.enemyShot.bind(g);
      g.enemyShot = (...a: unknown[]) => {
        textures.push(String(a[0]));
        return shot(...a);
      };
      g.spawnEnemy('creamshooter', g.player.x + 260, ground - 50);
    },
    [GROUND_Y] as const,
  );

  const hit = await firstHit(page);
  const shots = await page.evaluate(() => (window as unknown as { __shots: string[] }).__shots);

  expect(shots[0]).toBe('creamblob');
  expect(hit.hp).toBe(HP_MAX - HIT);
});

/** How far from the hero a marshmallow starts: inside its 260 px range, about one hop away (px). */
const MARSHMALLOW_FROM_PX = 110;

/** The least time a marshmallow squats before its hop (spec, Sugarplum Peaks enemies). */
const SQUAT_WARNING_MS = 400;

/** The least time an evil elf stands still before its peppermint (spec, Sugarplum Peaks enemies). */
const THROW_WARNING_MS = 300;

/** The least time between two hops of a Gingerbread Mini (spec, Sugarplum Peaks enemies). */
const MINI_GAP_MS = 800;

test('a marshmallow squats, then hops at the hero and costs 1 hit', async ({ page }) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=normal');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await spawnWatched(page, 'marshmallow', MARSHMALLOW_FROM_PX, 40);

  const { states, leaps, hit } = await watchedHit(page);

  expect(states.map((s) => s.name)).toEqual(['squat', 'air']);
  expect(states[1].atMs - states[0].atMs).toBeGreaterThanOrEqual(SQUAT_WARNING_MS);
  expect(leaps[0]?.isTowardHero).toBe(true);
  expect(hit).toEqual({ hp: HP_MAX - HIT, cause: 'enemy', state: 'air', isFoeInAir: true });
});

test('an evil elf stops, then lobs a peppermint that costs the hero 1 hit', async ({ page }) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=normal');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await spawnWatched(page, 'evilelf', 300, 40);

  const { states, shots, hit } = await watchedHit(page);

  expect(states.slice(0, 2).map((s) => s.name)).toEqual(['throw', 'run']);
  expect(states[1].atMs - states[0].atMs).toBeGreaterThanOrEqual(THROW_WARNING_MS);
  // Only the first attack: on slow frames the next one can start before the first shot lands.
  expect(shots.filter((s) => s.after.length <= 2)).toEqual([
    { tex: 'peppermint', after: ['throw', 'run'] },
  ]);
  expect(hit).toMatchObject({ hp: HP_MAX - HIT, cause: 'shot' });
});

/** How far from the hero a Gingerbread Mini starts, so that it needs its second hop (px). */
const MINI_FROM_PX = 160;

test('a Gingerbread Mini hops at the hero, no sooner than its gap, and costs 1 hit', async ({
  page,
}) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=normal');
  await waitForScene(page, 'Game');
  await hazardSetUp(page);
  await spawnWatched(page, 'gingermini', MINI_FROM_PX, 40);

  const { leaps, hit } = await watchedHit(page);

  expect(leaps.map((l) => l.isTowardHero)).toEqual([true, true]);
  expect(leaps[1].atMs - leaps[0].atMs).toBeGreaterThanOrEqual(MINI_GAP_MS);
  expect(hit).toMatchObject({ hp: HP_MAX - HIT, cause: 'enemy', isFoeInAir: true });
});

/** Blue on, a hero in the middle of the floor, and a way to read which shots reached him. */
async function blueHeroSetUp(page: Page) {
  await page.evaluate(
    ([ground, arena, max]) => {
      const g = scene();
      g.nextSpawn = Number.POSITIVE_INFINITY;
      // A slow page can pass the boss's intro before this set-up runs. His run is a contact hit,
      // not under test, so the hero is safe while it lasts and starts whole.
      g.invulnUntil = g.boss.state === 'run' ? g.time.now + 1000 : 0;
      g.hp = max;
      g.powers.blue = g.time.now + 999_999;
      g.player.setPosition(arena / 2, ground - 60);
      const reached: string[] = [];
      (window as unknown as { __reached: string[] }).__reached = reached;
      const hits = g.enemyShotHits.bind(g);
      g.enemyShotHits = (s) => {
        reached.push(s.texture.key);
        hits(s);
      };
    },
    [GROUND_Y, W, HP_MAX] as const,
  );
}

test('blue stops a cream blob, a peppermint and a walnut that reach the hero', async ({ page }) => {
  test.setTimeout(BOSS_PASS_TIMEOUT_MS);
  await openGame(page, '?map=candy&level=6&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await blueHeroSetUp(page);
  // Set-up shortcut: a cream shooter on one side and an evil elf on the other, both held in place
  // every update (the elf runs at the hero and would hit him on contact), and the Nutcracker
  // cracking walnuts at him. The shots are the game's own.
  await page.evaluate(
    ([ground]) => {
      const g = scene();
      const hx = g.player.x;
      const shooter = g.spawnEnemy('creamshooter', hx + 260, ground - 50);
      const elf = g.spawnEnemy('evilelf', hx - 300, ground - 50);
      g.events.on('update', () => {
        shooter.setPosition(hx + 260, ground - 50);
        elf.setPosition(hx - 300, ground - 50);
        // Cracks only after a first run. A slow page can pass his intro before this set-up runs,
        // and the run (a contact hit, not under test) must not reach the hero.
        if (g.boss.queue.length < 2) g.boss.queue.push('crack');
        if (g.boss.state === 'run') g.invulnUntil = g.time.now + 1000;
      });
      g.boss.queue = ['crack', 'crack'];
    },
    [GROUND_Y] as const,
  );

  await page.waitForFunction(
    () => {
      const reached = (window as unknown as { __reached: string[] }).__reached;
      return ['creamblob', 'peppermint', 'walnut'].every((t) => reached.includes(t));
    },
    undefined,
    { timeout: BOSS_PASS_TIMEOUT_MS, polling: 'raf' },
  );

  expect(await heroHp(page)).toBe(HP_MAX);
});

test('blue does not stop a reindeer or a marshmallow touching the hero', async ({ page }) => {
  await openGame(page, '?map=candy&level=1&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  await hazardSetUp(page, { blue: true });
  await watchFirstHit(page);
  await page.evaluate(
    ([ground]) => {
      const g = scene();
      g.spawnEnemy('reindeer', g.player.x + 120, ground - 50);
    },
    [GROUND_Y] as const,
  );
  expect((await firstHit(page)).hp).toBe(HP_MAX - HIT);

  // Same again with a marshmallow: the set-up heals the hero and removes the reindeer.
  await hazardSetUp(page, { blue: true });
  await watchFirstHit(page);
  await page.evaluate(
    ([ground]) => {
      const g = scene();
      g.spawnEnemy('marshmallow', g.player.x + 120, ground - 50);
    },
    [GROUND_Y] as const,
  );
  expect((await firstHit(page)).hp).toBe(HP_MAX - HIT);
});

/** Tracks how far the hero's box overlaps the candy cane's, and how many updates it sat against it. */
async function trackCane(page: Page) {
  await page.evaluate(() => {
    const g = scene();
    const w = window as unknown as { __cane: { maxOverlap: number; pressedUpdates: number } };
    w.__cane = { maxOverlap: 0, pressedUpdates: 0 };
    g.events.on('update', () => {
      const cane = g.enemies.getChildren().find((e) => e.kind === 'candycane' && e.active);
      if (!cane) return;
      const h = g.player.body;
      const overlap = Math.min(h.right, cane.body.right) - Math.max(h.left, cane.body.left);
      w.__cane.maxOverlap = Math.max(w.__cane.maxOverlap, overlap);
      if (Math.abs(h.right - cane.body.left) <= 2) w.__cane.pressedUpdates++;
    });
  });
}

/**
 * Puts the hero 150 px left of the level's candy cane, with one power-up or none, and clears
 * everything else.
 */
async function standBeforeCane(page: Page, power: 'pink' | 'rainbow' | null) {
  await hazardSetUp(page, { keep: 'candycane' });
  await page.evaluate(
    ([on, ground]) => {
      const g = scene();
      const cane = g.enemies.getChildren().find((e) => e.kind === 'candycane' && e.active);
      if (!cane) throw new Error('Level 1 has no candy cane');
      g.invulnUntil = g.time.now + 99_999;
      g.powers.pink = on === 'pink' ? g.time.now + 99_999 : 0;
      g.powers.rainbow = on === 'rainbow' ? g.time.now + 99_999 : 0;
      g.player.setPosition(cane.x - 150, ground - 60);
      g.player.body.velocity.y = 0;
    },
    [power, GROUND_Y] as const,
  );
}

test('a candy cane blocks a walking hero', async ({ page }) => {
  await openGame(page, '?map=candy&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  await standBeforeCane(page, null);
  await trackCane(page);

  // Held against the cane: the hero's edge sits on the cane's for several updates in a row.
  await holdUntil(
    page,
    'd',
    () => (window as unknown as { __cane: { pressedUpdates: number } }).__cane.pressedUpdates >= 10,
    GAME_WAIT_MS,
  );

  const cane = await page.evaluate(
    () => (window as unknown as { __cane: { maxOverlap: number } }).__cane,
  );
  expect(cane.maxOverlap).toBeLessThanOrEqual(2);
});

for (const power of ['pink', 'rainbow'] as const) {
  test(`${power} lets a hero walk through a candy cane`, async ({ page }) => {
    await openGame(page, '?map=candy&level=1&char=ant&diff=easy');
    await waitForScene(page, 'Game');
    await standBeforeCane(page, power);
    await trackCane(page);

    await holdUntil(
      page,
      'd',
      () => {
        const g = scene();
        const cane = g.enemies.getChildren().find((e) => e.kind === 'candycane' && e.active);
        return cane !== undefined && g.player.x > cane.x + 60;
      },
      GAME_WAIT_MS,
    );

    const cane = await page.evaluate(
      () => (window as unknown as { __cane: { maxOverlap: number } }).__cane,
    );
    // The hero was inside the cane's box on the way through.
    expect(cane.maxOverlap).toBeGreaterThan(10);
  });
}

// Gingerbread Nutcracker (spec, Boss moves). His queue is run, crack, minis, hop, rain, run, crack,
// elves, hop.

/** What `watchBossShots` records, in the order the game made them. */
interface BossShotRecord {
  kind: 'warning' | 'shot';
  /** The boss's move when it happened. */
  move: string;
  /** The hero's x when it happened, since the hero moves on while the test reads. */
  heroX: number;
  /** The warning's x, or the shot's x. */
  x: number;
  tex: string;
}

/**
 * Records every gumball warning and boss shot the game makes, by wrapping the Game scene methods
 * that create them, plus whether the boss was on the floor when the rain began and the least height
 * he reached during his hop. The wrappers only note the call.
 */
async function watchBoss(page: Page) {
  await page.evaluate(() => {
    const g = scene();
    const seen: BossShotRecord[] = [];
    const w = window as unknown as {
      __bossSeen: BossShotRecord[];
      __hop: { startY: number; minY: number; rainOnFloor: boolean | null };
    };
    w.__bossSeen = seen;
    w.__hop = { startY: Number.NaN, minY: Number.POSITIVE_INFINITY, rainOnFloor: null };
    const warn = g.gumballWarning.bind(g);
    g.gumballWarning = (x: number, ms: number) => {
      seen.push({ kind: 'warning', move: g.boss.state, heroX: g.player.x, x, tex: '' });
      warn(x, ms);
    };
    const shot = g.enemyShot.bind(g);
    g.enemyShot = (...a: unknown[]) => {
      seen.push({
        kind: 'shot',
        move: g.boss.state,
        heroX: g.player.x,
        x: Number(a[1]),
        tex: String(a[0]),
      });
      return shot(...a);
    };
    g.events.on('update', () => {
      const boss = g.boss;
      const floor = boss.body.blocked.down || boss.body.touching.down;
      if (boss.state === 'hop') {
        if (Number.isNaN(w.__hop.startY)) w.__hop.startY = boss.y;
        w.__hop.minY = Math.min(w.__hop.minY, boss.y);
      }
      if (boss.state === 'rain' && w.__hop.rainOnFloor === null) w.__hop.rainOnFloor = floor;
    });
  });
}

/** Waits until the diagnostics log holds `count` boss `move` entries for `move` since `from`. */
async function waitForMove(page: Page, move: string, from = 0, count = 1) {
  await page.waitForFunction(
    ([m, start, n]) =>
      window.__log
        .entries()
        .slice(start)
        .filter((e) => e.msg === 'move' && e.data?.kind === 'nutcracker' && e.data.move === m)
        .length >= n,
    [move, from, count] as const,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
}

test('the Nutcracker runs at the hero, cracks 3 shells, hops, then rains gumballs on the hero first', async ({
  page,
}) => {
  test.setTimeout(BOSS_PASS_TIMEOUT_MS);
  await openGame(page, '?map=candy&level=6&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  // Set-up shortcut: the hero stands in the middle of the floor from the start, hittable, before the
  // intro ends. He is far from the boss until the sprint, and the first hit is read in the update it
  // lands, so nothing depends on how fast the page answers the test.
  await page.evaluate(
    ([ground, arena]) => {
      const g = scene();
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.invulnUntil = 0;
      g.player.setPosition(arena / 2, ground - 60);
    },
    [GROUND_Y, W] as const,
  );
  await watchFirstHit(page);
  await watchBoss(page);
  await recordSpeech(page);
  // A fresh page, so every boss entry in the log belongs to this scene, even a first move logged
  // while a slow page was still answering the set-up above.
  const logFrom = 0;

  // Run: the hero is hit when he sprints through.
  const hpAfterRun = (await firstHit(page, BOSS_CYCLE_WAIT_MS)).hp;
  await page.waitForFunction(
    (from) =>
      window.__log
        .entries()
        .slice(from)
        .some((e) => e.msg === 'nutcracker run end'),
    logFrom,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );

  // Crack, minis, hop and rain, then the second run shows the rain is over.
  await waitForMove(page, 'run', logFrom, 2);
  const entries = await logSince(page, logFrom);
  const seen = await page.evaluate(
    () => (window as unknown as { __bossSeen: BossShotRecord[] }).__bossSeen,
  );
  const hop = await page.evaluate(
    () =>
      (
        window as unknown as {
          __hop: { startY: number; minY: number; rainOnFloor: boolean | null };
        }
      ).__hop,
  );

  const runEnd = entries.find((e) => e.msg === 'nutcracker run end');
  expect(runEnd?.data?.reason).toBe('wall');
  expect(runEnd?.data?.pinned).toBe(false);
  expect(hpAfterRun).toBe(HP_MAX - HIT);

  const moves = entries
    .filter((e) => e.msg === 'move' && e.data?.kind === 'nutcracker')
    .map((e) => String(e.data?.move));
  expect(moves.slice(0, 6)).toEqual(['run', 'crack', 'minis', 'hop', 'rain', 'run']);
  expect(seen.filter((r) => r.tex === 'walnut' && r.move === 'crack')).toHaveLength(3);

  // His shout is a warning, so he says nothing else. The second run's may still be showing.
  await waitForLine(page);
  const spoken = await spokenLines(page);
  expect(spoken.length).toBeGreaterThanOrEqual(1);
  // Yellow and in front of everything in play, because it warns of the run.
  const shout = { text: "CAN'T CATCH ME!", moves: ['run'], color: '#fee761', depth: 9 };
  for (const line of spoken) expect(line).toMatchObject(shout);

  // The hop leaves the floor, and he is back on it when the rain starts.
  expect(hop.startY - hop.minY).toBeGreaterThan(40);
  expect(hop.rainOnFloor).toBe(true);

  // Four warnings, the first at the hero, and each gumball falls at one of the warnings' x.
  const rain = seen.filter((r) => r.move === 'rain');
  const warnings = rain.filter((r) => r.kind === 'warning');
  const gumballs = rain.filter((r) => r.tex === 'gumball_0');
  expect(warnings).toHaveLength(4);
  expect(gumballs).toHaveLength(4);
  expect(rain[0].kind).toBe('warning');
  expect(Math.abs(warnings[0].x - warnings[0].heroX)).toBeLessThan(WARNING_X_SLACK_PX);
  expect(rain.findIndex((r) => r.kind === 'shot')).toBeGreaterThan(0);
  for (const ball of gumballs) expect(warnings.map((x) => x.x)).toContain(ball.x);
});

test('each rain gumball lands on its warning, and costs a hero on warning 0 without blue 1 hit', async ({
  page,
}) => {
  test.setTimeout(BOSS_PASS_TIMEOUT_MS * 2);
  await openGame(page, '?map=candy&level=6&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  // Set-up shortcut: the rain comes next, with blue off and the hero hittable, in the middle of the
  // floor where warning 0 falls. A slow page can pass the intro before this runs, so the boss's
  // first run (a contact hit, not under test) finds the hero safe, and only that run.
  await page.evaluate(
    ([ground, arena, runSafeMs, max]) => {
      const g = scene();
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.invulnUntil = g.boss.state === 'run' ? g.time.now + runSafeMs : 0;
      g.powers.blue = 0;
      g.hp = max;
      g.player.setPosition(arena / 2, ground - 60);
      g.boss.queue = ['rain'];
      // `watchFirstHit`, here in the set-up call: a second call is slow on a slowed page, and the
      // hero must be whole when the watch starts.
      const first = window as unknown as { __firstHit?: FirstHit };
      delete first.__firstHit;
      g.events.on('update', () => {
        if (first.__firstHit !== undefined || g.hp >= max) return;
        first.__firstHit = { hp: g.hp, atMs: g.time.now };
        g.invulnUntil = g.time.now + 99_999;
      });
      const w = window as unknown as { __rainWarnings: number[]; __rainLanded: number[] };
      w.__rainWarnings = [];
      w.__rainLanded = [];
      const warn = g.gumballWarning.bind(g);
      g.gumballWarning = (x: number, ms: number) => {
        w.__rainWarnings.push(x);
        warn(x, ms);
      };
      // Each ball's x as it leaves the shot group on reaching the floor or the hero. A shot keeps
      // its x in flight, so the last x seen is where it landed, however few updates a slow page
      // gets while it falls.
      const lastX = new Map<object, number>();
      g.events.on('update', () => {
        if (g.boss.state === 'run') g.invulnUntil = g.time.now + runSafeMs;
        const alive = new Set<object>(g.enemyShots.getChildren());
        for (const s of g.enemyShots.getChildren())
          if (s.texture.key === 'gumball_0') lastX.set(s, s.x);
        for (const [s, x] of lastX) {
          if (alive.has(s)) continue;
          lastX.delete(s);
          w.__rainLanded.push(x);
        }
      });
    },
    [GROUND_Y, W, RUN_SAFE_MS, HP_MAX] as const,
  );

  const hit = await firstHit(page, BOSS_PASS_TIMEOUT_MS / 2);
  await page.waitForFunction(
    (n) => (window as unknown as { __rainLanded: number[] }).__rainLanded.length >= n,
    4,
    { timeout: BOSS_PASS_TIMEOUT_MS / 2, polling: 'raf' },
  );
  const { warnings, landed } = await page.evaluate(() => ({
    warnings: (window as unknown as { __rainWarnings: number[] }).__rainWarnings,
    landed: (window as unknown as { __rainLanded: number[] }).__rainLanded,
  }));

  expect(hit.hp).toBe(HP_MAX - HIT);
  // The rain repeats, so a ball may belong to a later pass: any warning counts.
  expect(warnings.length).toBeGreaterThanOrEqual(4);
  expect(landed.length).toBeGreaterThanOrEqual(4);
  for (const x of landed) {
    const gap = Math.min(...warnings.map((w) => Math.abs(w - x)));
    expect(gap).toBeLessThanOrEqual(RAIN_LANDING_SLACK_PX);
  }
});

test('below half health the Nutcracker cracks 5 shells and rains 6 gumballs', async ({ page }) => {
  test.setTimeout(BOSS_PASS_TIMEOUT_MS);
  await openGame(page, '?map=candy&level=6&char=penguin&diff=easy');
  await waitForScene(page, 'Game');
  await watchBoss(page);
  // Set-up shortcut: just under half health, with the two moves next and the hero safe.
  await page.evaluate(() => {
    const g = scene();
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = g.time.now + 99_999;
    g.boss.hp = g.boss.maxHp / 2 - 1;
    g.boss.queue = ['crack', 'rain'];
  });

  // The move after the rain shows that both are over.
  await page.waitForFunction(
    () => {
      const moves = window.__log
        .entries()
        .filter((e) => e.msg === 'move' && e.data?.kind === 'nutcracker');
      const rainAt = moves.findIndex((e) => e.data?.move === 'rain');
      return rainAt >= 0 && moves.length > rainAt + 1;
    },
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  const seen = await page.evaluate(
    () => (window as unknown as { __bossSeen: BossShotRecord[] }).__bossSeen,
  );

  expect(seen.filter((r) => r.move === 'crack' && r.tex === 'walnut')).toHaveLength(5);
  const rain = seen.filter((r) => r.move === 'rain');
  expect(rain.filter((r) => r.kind === 'warning')).toHaveLength(6);
  expect(rain.filter((r) => r.tex === 'gumball_0')).toHaveLength(6);
});

test('the Nutcracker calls Minis, then Elves, each move adding exactly 2 of its own kind', async ({
  page,
}) => {
  test.setTimeout(BOSS_PASS_TIMEOUT_MS);
  await openGame(page, '?map=candy&level=6&char=penguin&diff=easy&log=debug');
  await waitForScene(page, 'Game');
  // Set-up shortcut: the two summon moves come right after the intro, instead of after a run, a
  // crack and a hop. The summons themselves are the real moves.
  await page.evaluate(() => {
    const g = scene();
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = g.time.now + 99_999;
    g.boss.queue = ['minis', 'elves'];
  });

  // Read the live enemies in the same frame the game logs a summon, so a slow page can't miss one.
  const aliveAfterSummon = async (nth: number) => {
    const handle = await page.waitForFunction(
      (n) => {
        const summons = window.__log
          .entries()
          .filter((e) => e.msg === 'summon' && e.data?.boss === 'nutcracker');
        if (summons.length < n) return false;
        const alive = scene()
          .enemies.getChildren()
          .filter((e) => e.active);
        return {
          minis: alive.filter((e) => e.kind === 'gingermini').length,
          elves: alive.filter((e) => e.kind === 'evilelf').length,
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

  const afterMinis = await aliveAfterSummon(1);
  const afterElves = await aliveAfterSummon(2);
  const entries = await logEntries(page);

  expect(afterMinis).toEqual({ minis: 2, elves: 0 });
  expect(afterElves.elves).toBe(2);
  const summons = entries.filter((e) => e.msg === 'summon' && e.data?.boss === 'nutcracker');
  expect(summons.slice(0, 2).map((e) => [e.data?.kind, e.data?.count])).toEqual([
    ['gingermini', 2],
    ['evilelf', 2],
  ]);
});

test('a real attack on the sixth world boss opens hero select, and a jump key does not skip it', async ({
  page,
}) => {
  // Five worlds are cleared, so the Nutcracker is the sixth clear. From a fresh dev URL start he
  // would be the first, and the win would go back to map select.
  await seedSaveV2(page, {
    character: 'penguin',
    difficulty: 'easy',
    // Not the map select order, so a list rebuilt or sorted on the way to the arena would show.
    cleared: ['forest', 'tundra', 'coral', 'desert', 'cloud'],
    map: 'candy',
    level: 6,
  });
  await openGame(page, '?map=candy&level=6&char=penguin&diff=easy');
  await waitForScene(page, 'Game');
  await keepSafe(page);
  await page.evaluate(() => {
    scene().nextSpawn = Number.POSITIVE_INFINITY;
  });
  // A score and a last life for the fight to carry over, or not.
  await setRunState(page, { score: 700, lives: 1 });
  // A fresh press in the frame the screen is built, sooner than a test could send one. It stays
  // down until the screen is ready, as `keyup` in the same frame would take the press back.
  // Phaser knows a key by its `keyCode`, so the events made here have to give one.
  const space = 32;
  await page.evaluate((keyCode) => {
    const select = window.__game.scene.getScene('Select');
    select.events.once('create', () => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated
      window.dispatchEvent(new KeyboardEvent('keydown', { keyCode }));
      (window as unknown as { __earlySpace: boolean }).__earlySpace =
        select.input.keyboard?.addKey(keyCode).isDown === true;
    });
  }, space);
  // Set-up shortcut: his intro makes him unhurtable, so wait for it, then leave him 1 hp. He runs
  // and hops about, so on every update the hero is put in front of him, facing him, on the side
  // with more room. The attack is the real key.
  await page.waitForFunction(() => scene().boss.state !== 'intro', undefined, {
    timeout: GAME_WAIT_MS,
    polling: 'raf',
  });
  await page.evaluate(
    ([ground, standoff, arena]) => {
      const g = scene();
      g.boss.hp = 1;
      g.events.on('update', () => {
        const side = g.boss.x >= arena / 2 ? -1 : 1;
        g.player.setPosition(g.boss.x + side * standoff, ground - 60);
        g.facing = -side;
      });
    },
    [GROUND_Y, ATTACK_STANDOFF_PX, W] as const,
  );

  // Waits on the log, so a screen that the early press skipped fails below and not on a timeout.
  await holdUntil(
    page,
    'q',
    () => window.__log.entries().some((e) => e.msg === 'final select open'),
    SCENE_WAIT_MS * 2,
  );

  // The press is read on the screen's first frames, long before it takes a confirm.
  await waitFrames(page);
  expect(await activeScenes(page)).toEqual(['Select']);
  await waitFinalSelect(page);
  await waitFrames(page);
  expect(
    await page.evaluate(() => (window as unknown as { __earlySpace: boolean }).__earlySpace),
    'the screen received the early Space',
  ).toBe(true);
  expect(await activeScenes(page)).toEqual(['Select']);
  expect(await storedSaveV2(page)).toMatchObject({ map: 'king', level: 6 });
  const carried = (await gameSnapshot(page)).score;
  expect(carried).toBeGreaterThan(700);

  await page.evaluate((keyCode) => {
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    window.dispatchEvent(new KeyboardEvent('keyup', { keyCode }));
  }, space);
  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  expect(await gameSnapshot(page)).toMatchObject({
    map: 'king',
    hero: 'penguin',
    lives: 3,
    score: carried,
  });
  expect(await storedSaveV2(page)).toMatchObject({
    map: 'king',
    level: 6,
    cleared: ['forest', 'tundra', 'coral', 'desert', 'cloud', 'candy'],
    difficulty: 'easy',
    character: 'penguin',
  });
});

test('the Baboon King returns to map select, and Sugarplum Peaks starts with only candy art', async ({
  page,
}) => {
  await openGame(page, '?map=forest&level=6&char=penguin');
  await waitForScene(page, 'Game');
  await expectArt(page, bgKeys('forest'));

  await defeatBoss(page);
  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['forest']);

  // Taken here, because starting the world removes the menu art.
  const menuTextures = await worldTextureCount(page, 'desert', 'tundra');

  await startWorld(page, 'candy');
  await expectArt(page, bgKeys('candy'));
  const g = await gameSnapshot(page);
  expect([g.map, g.level]).toEqual(['candy', 1]);
  expect(await storedSaveV2(page)).toMatchObject({ map: 'candy', level: 1, cleared: ['forest'] });
  expect((await worldArtLog(page)).at(-1)).toEqual({
    maps: 'candy',
    drawn: await worldTextureCount(page, 'candy'),
    removed: menuTextures,
  });
});

/** How much longer than asked a frame may take on average before the job tests something else. */
const FRAME_SLACK = 1.1;

// Guards the slow-frame job (.github/workflows/slow-frames.yml). If the slow-down stopped working,
// every other journey would pass there at full speed and the job would prove nothing.
test('each frame takes as long as E2E_FRAME_MS asks, and not much longer', async ({ page }) => {
  const frameMs = slowDownSetting('E2E_FRAME_MS');
  test.skip(frameMs === undefined, 'E2E_FRAME_MS is not set');

  await openGame(page, '?map=candy&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  const averageMs = await averageFrameMs(page);
  // The skip above doesn't narrow the type. Infinity is never reached, and would fail the check.
  expect(averageMs).toBeGreaterThanOrEqual((frameMs ?? Infinity) - CLOCK_MARGIN_MS);
  expect(averageMs, 'the runner is too slow for this check').toBeLessThanOrEqual(
    (frameMs ?? 0) * FRAME_SLACK,
  );
});
