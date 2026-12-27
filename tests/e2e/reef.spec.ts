// Coral Reef journeys (docs/spec/game-design.md, "Coral Reef (world 4)", ADR 0009). The hero
// swims the whole world, so these check the swim rules, undertow, trenches, blue and the boss.
//
// `quiet`, `placeHero`, `holdUntilStroke` and the spawn calls are set-up shortcuts. They stop the
// level's own spawns from hitting the hero mid-test and put the hero where the rule under test
// applies. The keys pressed are real.
import type { JSHandle, Page } from '@playwright/test';
import {
  GROUND_Y,
  HAZARD_HITS,
  HIT,
  HP_MAX,
  JELLY_SPAWN_Y,
  SEA_SURFACE_Y,
  T,
} from '../../src/constants';
import { expect, test } from './fixtures';
import {
  BOSS_CYCLE_WAIT_MS,
  clearStorage,
  GAME_WAIT_MS,
  gameSnapshot,
  holdUntil,
  openGame,
  press,
  waitForScene,
  waitFrames,
  waitGameMs,
} from './helpers';

/** The game logs a saved respawn point at most this often, so this long without one means none. */
const SAVE_LOG_WINDOW_MS = 2500;

/** How far from the seaweed's edge the hero may come to rest (px). */
const SEAWEED_EDGE_SLACK_PX = 4;

/** Rising faster than this means that a stroke has begun (px/s). A stroke starts at `-SWIM_STROKE`. */
const STROKE_SPEED = -100;

/** How many updates in a row the hero pushes against the seaweed. */
const SEAWEED_PUSH_UPDATES = 30;

/** The private parts of the Game scene these journeys read or set. */
interface ReefScene {
  events: {
    on: (event: string, fn: () => void) => unknown;
    off: (event: string, fn: () => void) => unknown;
  };
  def: {
    pits: { x: number; w: number }[];
    winds: { x: number; w: number; dir: number }[];
    totemX: number;
    exitX: number;
  };
  player: {
    x: number;
    y: number;
    setPosition: (x: number, y: number) => void;
    body: {
      right: number;
      top: number;
      velocity: { x: number; y: number };
      blocked: { down: boolean; right: boolean };
    };
  };
  boss?: {
    x: number;
    y: number;
    state: string;
    hp: number;
    maxHp: number;
    takeDamage: (n: number) => void;
  };
  enemies: {
    getChildren: () => {
      kind: string;
      x: number;
      y: number;
      body: { left: number };
      destroy: () => void;
    }[];
  };
  enemyShots: { getChildren: () => { texture: { key: string } }[] };
  powers: { pink: number; blue: number };
  invulnUntil: number;
  nextSpawn: number;
  gateSolved: boolean;
  hp: number;
  /** True from losing the last hit point until the respawn. */
  dying: boolean;
  level: number;
  inWater: boolean;
  time: { now: number };
  spawnEnemy: (kind: string, x: number, y: number) => void;
}

/** How far the pull must move the hero toward the Empress to count as a drift. */
const PULL_DRIFT_PX = 15;

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

interface StartOptions {
  diff?: 'easy' | 'normal' | 'hard';
  /** Adds `log=debug` to the dev URL, for the entries the game only logs at debug level. */
  debug?: boolean;
}

async function startReef(page: Page, level: number, hero = 'ant', opts: StartOptions = {}) {
  const log = opts.debug ? '&log=debug' : '';
  await openGame(
    page,
    `?map=coral&level=${level}&char=${hero}&diff=${opts.diff ?? 'normal'}${log}`,
  );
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

/**
 * Keeps the hero at `x`, `y` until a stroke begins, then lets go. On slow frames a key press takes
 * seconds, and the hero would sink out of reach before it. Letting go adds 1 to `strokeCount`.
 */
async function holdUntilStroke(page: Page, x: number, y: number) {
  await page.evaluate(
    ([px, py, strokeSpeed]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      const place = () => {
        g.player.setPosition(px, py);
        g.player.body.velocity.y = 0;
      };
      const hold = () => {
        if (g.player.body.velocity.y >= strokeSpeed) {
          place();
          return;
        }
        g.events.off('update', hold);
        const w = window as unknown as { __strokes?: number };
        w.__strokes = (w.__strokes ?? 0) + 1;
      };
      // Placed once before the first check, or the end of an earlier stroke would count as this one.
      place();
      g.events.on('update', hold);
    },
    [x, y, STROKE_SPEED] as const,
  );
}

/** How many strokes `holdUntilStroke` has seen begin on this page. */
const strokeCount = (page: Page) =>
  page.evaluate(() => (window as unknown as { __strokes?: number }).__strokes ?? 0);

const heroY = (page: Page) =>
  page.evaluate(() => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.y);

/**
 * Waits until the diagnostics log holds an entry with this message whose data has every field in
 * `where`, and returns that entry's data.
 */
async function waitForLog(page: Page, msg: string, where: Record<string, string | number> = {}) {
  const handle = await page.waitForFunction(
    ([m, fields]) => {
      const e = window.__log.entries().find((x) => {
        const d = (x.data ?? {}) as Record<string, unknown>;
        return x.msg === m && Object.entries(fields).every(([k, v]) => d[k] === v);
      });
      return e ? (e.data ?? {}) : null;
    },
    [msg, where] as const,
    { timeout: GAME_WAIT_MS },
  );
  return (await handle.jsonValue()) as Record<string, unknown>;
}

/** The value a finished `waitForFunction` returned. It is never null, because null means keep waiting. */
async function resultOf<T>(handle: JSHandle<T | null>): Promise<T> {
  const value = await handle.jsonValue();
  if (value === null) throw new Error('waitForFunction finished with no value');
  return value;
}

/**
 * Waits until the Empress has sent `waves` rings of shock orbs and returns the size of each. A
 * ring appears in one frame, so the orbs not seen before are one ring.
 */
async function orbRings(page: Page, waves: number): Promise<number[]> {
  const handle = await page.waitForFunction(
    (n) => {
      const w = window as unknown as {
        __rings?: { seen: WeakSet<object>; sizes: number[] };
      };
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      const rings = (w.__rings ??= { seen: new WeakSet(), sizes: [] });
      const fresh = g.enemyShots
        .getChildren()
        .filter((s) => s.texture.key === 'shock' && !rings.seen.has(s));
      for (const s of fresh) rings.seen.add(s);
      if (fresh.length > 0) rings.sizes.push(fresh.length);
      return rings.sizes.length >= n ? rings.sizes : null;
    },
    waves,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  return resultOf(handle);
}

/**
 * Puts the hero on the floor under the Empress as her sting begins, with the hero's safety off,
 * then waits for the log entry. Returns the hp from before the sting and in the frame the entry
 * was logged, and the foe that stung. The level must be started with `debug`, for the hurt entry.
 */
async function standUnderSting(page: Page, logged: 'sting hit' | 'sting resisted') {
  const handle = await page.waitForFunction(
    ([msg, floorY]) => {
      const w = window as unknown as { __sting?: { before: number } };
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      if (!w.__sting) {
        if (g.boss?.state !== 'sting') return null;
        // Set-up shortcut: safety off and the hero under her, so only her sting acts on it.
        g.invulnUntil = 0;
        g.player.setPosition(g.boss.x, floorY - 40);
        g.player.body.velocity.x = 0;
        g.player.body.velocity.y = 0;
        w.__sting = { before: g.hp };
      }
      const e = window.__log.entries().find((x) => x.msg === msg);
      if (!e) return null;
      // The hp is taken from the entry logged as the hit lands. A slow frame can pass the whole
      // invulnerable time before this check runs, and she stings again under a hero who stays.
      const hurt = window.__log.entries().find((x) => x.msg === 'hurt');
      const landed = (hurt?.data as { hp?: number } | undefined)?.hp;
      return {
        before: w.__sting.before,
        after: landed ?? g.hp,
        kind: String((e.data as { kind?: string } | undefined)?.kind),
      };
    },
    [logged, GROUND_Y] as const,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  return resultOf(handle);
}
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
  // The body's top is a fixed distance above the sprite's y. Measured here, mid-water, where the
  // body and sprite agree.
  const topAboveSprite = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    return g.player.body.top - g.player.y;
  });
  await press(page, 'Space');
  await page.waitForFunction(
    (y) => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.y < y - 40,
    sunk,
    { timeout: GAME_WAIT_MS },
  );

  // A recorder keeps the highest point the hero reaches in every frame. A stroke peaks and the hero
  // sinks again between the test's checks, and on a slow page one check can fall anywhere in that
  // arc, so the top is read from the recorder and not from the moment of a check. The game moves
  // the sprite back under the line and the body follows on the next frame, so the top is worked
  // out from the sprite.
  await page.evaluate((above) => {
    const w = window as unknown as { __minTop: number };
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    w.__minTop = Number.POSITIVE_INFINITY;
    const record = () => {
      w.__minTop = Math.min(w.__minTop, g.player.y + above);
      requestAnimationFrame(record);
    };
    record();
  }, topAboveSprite);
  const highestTop = () =>
    page.evaluate(() => (window as unknown as { __minTop: number }).__minTop);

  // A stroke from just below carries the hero up to the surface line.
  await holdUntilStroke(page, 3 * T, SEA_SURFACE_Y + 40);
  await press(page, 'ArrowUp');
  await page.waitForFunction(
    (line) => (window as unknown as { __minTop: number }).__minTop <= line,
    SEA_SURFACE_Y + 4,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );

  // More strokes, each from right at the line, never carry the hero over it. The game puts the hero
  // back at the line in the same frame, so the hero's place looks the same with and without a
  // stroke. The counter shows that each one happened. The 1 px keeps rounding from putting the hero
  // over the line before the stroke.
  const atLine = SEA_SURFACE_Y + 1 - topAboveSprite;
  for (let i = 0; i < 5; i++) {
    const before = await strokeCount(page);
    await holdUntilStroke(page, 3 * T, atLine);
    await page.evaluate(() => {
      (window as unknown as { __minTop: number }).__minTop = Number.POSITIVE_INFINITY;
    });
    await press(page, 'ArrowUp');
    await page.waitForFunction(
      (count) => ((window as unknown as { __strokes?: number }).__strokes ?? 0) > count,
      before,
      { timeout: GAME_WAIT_MS, polling: 'raf' },
    );
    await waitFrames(page);
    expect(await highestTop()).toBeGreaterThanOrEqual(SEA_SURFACE_Y - 1);
  }
});

test('undertow pushes the hero toward the trench and no respawn point is saved in it', async ({
  page,
}) => {
  await startReef(page, 2, 'ant', { debug: true });
  await quiet(page);
  const wind = await page.evaluate(() => {
    const w = (window.__game.scene.getScene('Game') as unknown as ReefScene).def.winds[0];
    return { x: w.x, w: w.w, dir: w.dir };
  });

  // Control: on the floor outside the undertow, a respawn point is saved (logged at debug level).
  await placeHero(page, wind.x - 3 * T, GROUND_Y - 40);
  await page.waitForFunction(
    (x) =>
      window.__log
        .entries()
        .some((e) => e.msg === 'respawn point saved' && (e.data as { x: number }).x >= x),
    wind.x - 5 * T,
    { timeout: GAME_WAIT_MS },
  );

  // Standing in the undertow, the point is refused and none is saved inside the stretch.
  await placeHero(page, wind.x + 2 * T, GROUND_Y - 40);
  const refused = await waitForLog(page, 'respawn point refused', {
    reason: 'undertow',
  });
  // The save is logged at most every 2 s of game time, so a time span (not a frame count) is what
  // shows that none was saved. A frame count would take 4 times as long at 15 fps.
  await waitGameMs(page, SAVE_LOG_WINDOW_MS);
  const savedInside = await page.evaluate(
    ([from, to]) =>
      window.__log.entries().filter((e) => {
        const x = (e.data as { x?: number } | undefined)?.x ?? -1;
        return e.msg === 'respawn point saved' && x >= from && x <= to;
      }).length,
    [wind.x, wind.x + wind.w],
  );

  expect(refused).toEqual({ reason: 'undertow' });
  expect(savedInside).toBe(0);

  // A surge pushes the idle hero along the stretch, toward the trench. The wait above can run long
  // on a slow machine, and every surge in it carries the hero into the trench (the hazard ignores
  // invulnerability), so the hero can be dying or already respawned at the start of the level. In
  // one step, so nothing can come between: wait until the hero isn't dying, clear what could hit
  // the hero, and place the hero at the start of the stretch.
  const placed = await page.waitForFunction(
    ([x, y, fullHp]) => {
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      if (g.dying) return null;
      for (const e of g.enemies.getChildren()) e.destroy();
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.hp = fullHp;
      g.invulnUntil = g.time.now + 99_999;
      g.player.setPosition(x, y);
      g.player.body.velocity.y = 0;
      return { x: g.player.x };
    },
    [wind.x + T, GROUND_Y - 40, HP_MAX] as const,
    { timeout: GAME_WAIT_MS },
  );
  const start = (await resultOf(placed)).x;
  await page.waitForFunction(
    ([x0, dir]) =>
      ((window.__game.scene.getScene('Game') as unknown as ReefScene).player.x - x0) * dir > 30,
    [start, wind.dir],
    { timeout: GAME_WAIT_MS },
  );
});

/** The hero in the frame of a trench hit, with what the game logged. */
interface TrenchHit {
  data: { kind: string; backX: number; backY: number };
  hp: number;
  x: number;
  y: number;
}

test('a trench hit costs hazard damage and sends the hero back to the last safe ground', async ({
  page,
}) => {
  // Elfvis is neither strong nor weak on the reef, so a hit costs the plain amount.
  await startReef(page, 1, 'elfvis', { debug: true });
  await quiet(page);
  const pit = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).def.pits[0],
  );

  // Stand on the floor just before the trench so a respawn point is saved there.
  const standX = pit.x - 2 * T;
  await placeHero(page, standX, GROUND_Y - 40);
  await page.waitForFunction(
    (x) =>
      window.__log
        .entries()
        .some((e) => e.msg === 'respawn point saved' && (e.data as { x: number }).x > x),
    pit.x - 150,
    { timeout: GAME_WAIT_MS },
  );
  const hpBefore = (await gameSnapshot(page)).hp;
  // The place is kept from the end of the frame with the hit. Read any later, the hero has already
  // sunk, by more on slow frames.
  const standY = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    const keepHit = () => {
      const e = window.__log.entries().find((x) => x.msg === 'hazard hit');
      if (!e) return;
      g.events.off('postupdate', keepHit);
      (window as unknown as { __trenchHit: TrenchHit }).__trenchHit = {
        data: e.data as TrenchHit['data'],
        hp: g.hp,
        x: g.player.x,
        y: g.player.y,
      };
    };
    g.events.on('postupdate', keepHit);
    return g.player.y;
  });
  await placeHero(page, pit.x + pit.w / 2, GROUND_Y + T);
  const handle = await page.waitForFunction(
    () => (window as unknown as { __trenchHit?: TrenchHit }).__trenchHit ?? null,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  const hit = await resultOf(handle);

  expect(hit.data.kind).toBe('trench');
  expect(hit.hp).toBe(hpBefore - HAZARD_HITS * HIT);
  // The saved point is where the hero stood. The game's own log can't show that, because a point
  // that is saved wrong is logged wrong too.
  expect(Math.abs(hit.data.backX - standX), 'the saved point, sideways').toBeLessThanOrEqual(2);
  expect(Math.abs(hit.data.backY - standY), 'the saved point, in height').toBeLessThanOrEqual(8);
  expect(Math.abs(hit.x - hit.data.backX)).toBeLessThanOrEqual(2);
  // The hero is put 20 px above the saved point.
  expect(Math.abs(hit.y - (hit.data.backY - 20))).toBeLessThanOrEqual(8);
  expect((await gameSnapshot(page)).lives).toBe(3);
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

for (const diff of ['normal', 'hard'] as const) {
  test(`a box jellyfish sinks to the hero's height on ${diff}`, async ({ page }) => {
    await startReef(page, 4, 'ant', { diff });
    await quiet(page);
    await page.waitForFunction(
      () => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.body.blocked.down,
      undefined,
      { timeout: GAME_WAIT_MS },
    );

    // Set-up shortcut: one jellyfish, up at its spawn height and 300 px ahead of the hero.
    await page.evaluate((spawnY) => {
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      g.spawnEnemy('boxjelly', g.player.x + 300, spawnY);
    }, JELLY_SPAWN_Y);

    await page.waitForFunction(
      () => {
        const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
        const jelly = g.enemies.getChildren().find((e) => e.kind === 'boxjelly');
        return !!jelly && Math.abs(jelly.y - g.player.y) < 40;
      },
      undefined,
      { timeout: GAME_WAIT_MS },
    );
  });
}

/**
 * Spawns one seaweed 150 px ahead of the hero, and returns its x. Set-up shortcut: the level's
 * own seaweed is somewhere along the way, and the test needs one at a known place.
 */
async function seaweedAhead(page: Page, pink: boolean): Promise<number> {
  await quiet(page);
  await page.waitForFunction(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).player.body.blocked.down,
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  return page.evaluate((withPink) => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    if (withPink) g.powers.pink = g.time.now + 60_000;
    const x = g.player.x + 150;
    g.spawnEnemy('seaweed', x, g.player.y);
    return x;
  }, pink);
}

test('seaweed stops a hero without pink and does no damage', async ({ page }) => {
  await startReef(page, 2);
  const seaweedX = await seaweedAhead(page, false);
  const hpBefore = (await gameSnapshot(page)).hp;

  let largestGapPx: number;
  await page.keyboard.down('d');
  try {
    await page.waitForFunction(
      () =>
        (window.__game.scene.getScene('Game') as unknown as ReefScene).player.body.blocked.right,
      undefined,
      { timeout: GAME_WAIT_MS, polling: 100 },
    );
    // Every update counts while the key is down, so a hero who jitters at the edge can't pass.
    largestGapPx = await page.evaluate(
      ([x, updates]) =>
        new Promise<number>((resolve, reject) => {
          const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
          const weed = g.enemies.getChildren().find((e) => e.kind === 'seaweed' && e.x === x);
          if (!weed) {
            reject(new Error('The seaweed is gone'));
            return;
          }
          let largest = 0;
          let left = updates;
          const measure = () => {
            largest = Math.max(largest, Math.abs(weed.body.left - g.player.body.right));
            if (--left > 0) return;
            g.events.off('update', measure);
            resolve(largest);
          };
          g.events.on('update', measure);
        }),
      [seaweedX, SEAWEED_PUSH_UPDATES] as const,
    );
  } finally {
    await page.keyboard.up('d');
  }

  const g = await gameSnapshot(page);
  expect(g.playerX).toBeLessThan(seaweedX);
  // It stops at the seaweed's edge, not somewhere before it or partly inside.
  expect(largestGapPx).toBeLessThanOrEqual(SEAWEED_EDGE_SLACK_PX);
  expect(g.hp).toBe(hpBefore);
});

test('a hero with pink swims through seaweed', async ({ page }) => {
  await startReef(page, 2);
  const seaweedX = await seaweedAhead(page, true);

  await page.evaluate((x) => {
    (window as unknown as { __pastX: number }).__pastX = x + 60;
  }, seaweedX);

  await holdUntil(
    page,
    'd',
    () =>
      (window.__game.scene.getScene('Game') as unknown as ReefScene).player.x >
      (window as unknown as { __pastX: number }).__pastX,
  );

  expect((await gameSnapshot(page)).playerX).toBeGreaterThan(seaweedX);
});

test('the Driftlight Empress follows her moves in order, summons eels, and beating her returns to map select', async ({
  page,
}) => {
  await startReef(page, 6, 'fairy');
  await quiet(page);

  // The game logs each move as it starts, so the list is complete even when the page was slow to
  // reach this point and her first drift was over before the test looked. Watching her state from
  // here would miss it (CI ran at about 15 frames a second and started after the drift had ended).
  // Wait until the first summon adds eels.
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __maxEels?: number };
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      w.__maxEels = Math.max(
        w.__maxEels ?? 0,
        g.enemies.getChildren().filter((e) => e.kind === 'eel').length,
      );
      return (
        w.__maxEels >= 2 &&
        window.__log.entries().some((e) => e.cat === 'boss' && e.data?.move === 'summon')
      );
    },
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
  const seen = await page.evaluate(() => ({
    moves: window.__log
      .entries()
      .filter((e) => e.cat === 'boss' && e.msg === 'move' && e.data?.kind === 'empress')
      .map((e) => String(e.data?.move)),
  }));
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as ReefScene).boss?.takeDamage(999);
  });
  await waitForScene(page, 'MapSelect');

  expect(seen.moves.filter((m) => m !== 'intro').slice(0, 6)).toEqual([
    'drift',
    'pulse',
    'sting',
    'pull',
    'drift',
    'summon',
  ]);
});

test('the Empress sends 8 shock orbs at full health and 12 below half health', async ({ page }) => {
  await startReef(page, 6, 'fairy');
  await quiet(page);
  const first = await orbRings(page, 1);

  // Set-up shortcut: damage in place of the many hits it would take to bring her below half.
  await page.evaluate(() => {
    const boss = (window.__game.scene.getScene('Game') as unknown as ReefScene).boss;
    boss?.takeDamage(boss.maxHp * 0.6);
  });
  const rings = await orbRings(page, 2);

  expect(first).toEqual([8]);
  expect(rings).toEqual([8, 12]);
});

test('the Empress stings a hero without blue for exactly one hit', async ({ page }) => {
  // Elfvis is neither strong nor weak on the reef, so a hit costs the plain amount.
  await startReef(page, 6, 'elfvis', { debug: true });
  await quiet(page);

  const sting = await standUnderSting(page, 'sting hit');

  // The log names every Boss 'boss', so this is the Empress only because she is the one on screen.
  expect(sting.kind).toBe('boss');
  expect(sting.after).toBe(sting.before - HIT);
});

test('blue resists the Empress sting and the hero keeps its hp', async ({ page }) => {
  await startReef(page, 6, 'elfvis', { debug: true });
  await quiet(page);
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    g.powers.blue = g.time.now + 60_000;
  });

  const sting = await standUnderSting(page, 'sting resisted');

  // The log names every Boss 'boss', so this is the Empress only because she is the one on screen.
  expect(sting.kind).toBe('boss');
  expect(sting.after).toBe(sting.before);
  expect(await page.evaluate(() => window.__log.entries().some((e) => e.msg === 'sting hit'))).toBe(
    false,
  );
});

test('blue resists the Empress shock orbs and the hero keeps its hp', async ({ page }) => {
  await startReef(page, 6, 'elfvis', { debug: true });
  await quiet(page);
  const hpBefore = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    g.powers.blue = g.time.now + 60_000;
    g.invulnUntil = 0;
    return g.hp;
  });

  // Set-up shortcut: while she pulses, keep the hero level with her and in the path of an orb.
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      if (g.boss?.state === 'pulse') {
        const side = g.boss.x > 480 ? -1 : 1;
        g.player.setPosition(g.boss.x + side * 160, g.boss.y);
        g.player.body.velocity.x = 0;
        g.player.body.velocity.y = 0;
      }
      return window.__log.entries().some((e) => e.msg === 'shock resisted');
    },
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );

  expect((await gameSnapshot(page)).hp).toBe(hpBefore);
  expect(await page.evaluate(() => window.__log.entries().some((e) => e.msg === 'shock hit'))).toBe(
    false,
  );
});

test('the Empress pull drifts the hero toward her from both sides', async ({ page }) => {
  await startReef(page, 6, 'fairy');
  await quiet(page);

  // Set-up shortcut: put the hero left of her on one pull and right of her on the next, and keep
  // what has been seen across pulls. A pull is short, so at a low frame rate one side can use most
  // of it. A pull that ends early is not a failure: the same side is tried again on the next pull,
  // and the wait below is the only timeout. Her x is read each time, because she drifts toward the
  // hero before the pull.
  const handle = await page.waitForFunction(
    ({ driftPx }) => {
      const w = window as unknown as {
        __pull?: { active: boolean; side: number; from: number; left: boolean; right: boolean };
      };
      const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
      const boss = g.boss;
      if (!boss) return false;
      const seen = (w.__pull ??= { active: false, side: 0, from: 0, left: false, right: false });
      if (boss.state !== 'pull') {
        seen.active = false;
        return seen.left && seen.right;
      }
      if (!seen.active) {
        seen.active = true;
        seen.side = seen.left ? 1 : -1;
        seen.from = seen.side < 0 ? Math.max(boss.x - 80, 24) : boss.x + 80;
        g.player.setPosition(seen.from, boss.y);
        g.player.body.velocity.x = 0;
        g.player.body.velocity.y = 0;
        return false;
      }
      if (seen.side < 0 && g.player.x > seen.from + driftPx) seen.left = true;
      if (seen.side > 0 && g.player.x < seen.from - driftPx) seen.right = true;
      return seen.left && seen.right;
    },
    { driftPx: PULL_DRIFT_PX },
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );

  expect(await handle.jsonValue()).toBe(true);
});

test('swimming high above the totem still opens its puzzle', async ({ page }) => {
  await startReef(page, 1);
  await quiet(page);
  const totemX = await page.evaluate(
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).def.totemX,
  );

  await placeHero(page, totemX - 100, SEA_SURFACE_Y + 30);
  await holdUntil(page, 'd', () => window.__game.scene.isActive('Puzzle'));

  await waitForScene(page, 'Puzzle');
});

test('swimming high through the exit with the gate open starts the next level', async ({
  page,
}) => {
  await startReef(page, 1);
  await quiet(page);
  const exitX = await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as ReefScene;
    g.gateSolved = true;
    return g.def.exitX;
  });

  await placeHero(page, exitX - 100, SEA_SURFACE_Y + 30);
  await holdUntil(
    page,
    'd',
    () => (window.__game.scene.getScene('Game') as unknown as ReefScene).level === 2,
  );

  expect((await gameSnapshot(page)).level).toBe(2);
});
