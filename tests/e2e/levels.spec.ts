import type { Page } from '@playwright/test';
import { COMMON_POWERS, GROUND_Y, H, HP_MAX, T } from '../../src/constants';
import type { GameScene } from '../../src/scenes/GameScene';
import { expect, test } from './fixtures';
import {
  averageFrameMs,
  BOSS_CYCLE_WAIT_MS,
  bgKeys,
  clearStorage,
  CLOCK_MARGIN_MS,
  defeatBoss,
  expectArt,
  expectQuickTapsCount,
  GAME_WAIT_MS,
  gameSnapshot,
  holdFrames,
  holdUntil,
  logEntries,
  mapSelectView,
  openGame,
  press,
  puzzleState,
  setRunState,
  SLOWEST_FRAME_MS,
  startWorld,
  storedSaveV2,
  waitForScene,
  waitFrames,
  waitGameMs,
  worldArtLog,
  worldTextureCount,
} from './helpers';

/**
 * Clears the enemies and their shots and stops new ones, so only the level itself can hurt or move the
 * hero. An enemy may have hit the hero before this, so give `hp` or read the hit points after it. New
 * enemies come again after the hero loses a life.
 */
async function keepEnemiesAway(page: Page, hp?: number) {
  await page.evaluate((full) => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    if (full !== undefined) g.hp = full;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.enemies.clear(true, true);
    g.enemyShots.clear(true, true);
  }, hp);
}

/**
 * Keeps the hit points of the level's first frame on `window`, before any enemy can hit the hero. Call it
 * before the game opens.
 */
async function recordStartHp(page: Page) {
  await page.addInitScript(() => {
    const look = () => {
      const game = (window as { __game?: Phaser.Game }).__game;
      if (!game?.scene.isActive('Game')) {
        requestAnimationFrame(look);
        return;
      }
      (window as unknown as { __startHp: number }).__startHp = (
        game.scene.getScene('Game') as unknown as GameScene
      ).hp;
    };
    requestAnimationFrame(look);
  });
}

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
  await recordStartHp(page);
  await openGame(page, '?map=desert&level=1&char=penguin');
  await waitForScene(page, 'Game');
  const startHp = () =>
    page.evaluate(() => (window as unknown as { __startHp?: number }).__startHp);
  await expect.poll(startHp, { timeout: GAME_WAIT_MS }).toBe(14);
  await keepEnemiesAway(page, HP_MAX);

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
  await keepEnemiesAway(page, HP_MAX);

  await hitHero(page);

  expect((await gameSnapshot(page)).hp).toBe(13);
});

/**
 * Puts the hero over the first pit, falling at `speedY` px/s, with the feet `above` px over the place that
 * hurts. Enemies are kept away: a whirlwind, for example, can throw the hero clear of the pit. Returns the
 * hit points the fall starts with.
 */
async function placeOverPit(
  page: Page,
  fall: { above: number; speedY: number; hp?: number },
): Promise<number> {
  await keepEnemiesAway(page, fall.hp);
  return page.evaluate(({ above, speedY }) => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      def: { pits: readonly { x: number; w: number }[] };
      player: Phaser.Physics.Arcade.Sprite;
      hazards: { getChildren: () => readonly { body: { top: number } }[] };
      hazardCooldownUntil: number;
      hp: number;
    };
    g.hazardCooldownUntil = 0;
    const pit = g.def.pits[0];
    const { body } = g.player;
    if (!body) throw new Error('The hero has no body');
    const feet = body.bottom - g.player.y;
    const surface = g.hazards.getChildren()[0].body.top;
    g.player.setPosition(pit.x + pit.w / 2, surface - feet - above);
    g.player.setVelocity(0, speedY);
    return g.hp;
  }, fall);
}

/** A fall that starts well above the floor. */
const LAVA_FALL = { above: 126, speedY: 400 };

/**
 * Drops the hero into the first lava pit once and waits until the lava has hurt. There is no second
 * try, so a fall that costs nothing fails the journey.
 */
async function fallIntoLava(page: Page, hp?: number) {
  const hpBefore = await placeOverPit(page, { ...LAVA_FALL, hp });
  await page.waitForFunction(
    (before) => (window.__game.scene.getScene('Game') as unknown as { hp: number }).hp < before,
    hpBefore,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
}

test('lava costs three hits, so a weak hero loses a life on the second fall', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=penguin');
  await waitForScene(page, 'Game');
  // 3 hits of the Penguin's 3 hp each on a weak world.
  await fallIntoLava(page, HP_MAX);
  expect(await gameSnapshot(page)).toMatchObject({ hp: 5, lives: 3 });

  await fallIntoLava(page);
  expect(await gameSnapshot(page)).toMatchObject({ lives: 2 });
});

test('a fall into lava on the last life leads to GAME OVER', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=penguin');
  await waitForScene(page, 'Game');
  // Set-up shortcut: one life left. The damage that takes it is the lava's own.
  await setRunState(page, { lives: 1 });

  await fallIntoLava(page, HP_MAX);
  await fallIntoLava(page);
  await waitForScene(page, 'GameOver');

  const deaths = (await logEntries(page)).filter((e) => e.msg === 'loseLife');
  expect(deaths.map((e) => [e.data?.cause, e.data?.lives])).toEqual([['hazard', 0]]);
});

/** How far a hero falling at `FALL_SPEED` moves in one physics step of a 60th of a second (px). */
const FALL_STEP_PX = 12;
const FALL_SPEED = 700;
/** The physics steps in one of the slowest frames. */
const STEPS_IN_SLOWEST_FRAME = 6;
/** Long enough for a hero who sinks through the floor to be hurt a second time. */
const SECOND_HIT_MS = 1_200;

// Only the slow pair can catch a hero put back inside the floor. At full speed a frame's fall is shorter
// than the 20 px the hero is put back above it, so that pair checks that a pit hurts once and puts the
// hero back on the ground.
for (const map of ['desert', 'cloud'] as const) {
  for (const { speed, frameMs, falls } of [
    { speed: 'at full speed', frameMs: 0, falls: 2 },
    { speed: 'on the slowest frames', frameMs: SLOWEST_FRAME_MS, falls: STEPS_IN_SLOWEST_FRAME },
  ]) {
    test(`one fall into a ${map} pit costs one hazard hit ${speed}`, async ({ page }) => {
      if (frameMs) await holdFrames(page, frameMs);
      await openGame(page, `?map=${map}&level=1&char=fairy`);
      await waitForScene(page, 'Game');
      if (frameMs) {
        // Without this, a hold that stopped working would let the journey pass at full speed.
        expect(await averageFrameMs(page)).toBeGreaterThanOrEqual(frameMs - CLOCK_MARGIN_MS);
      }
      const hits = async () => (await logEntries(page)).filter((e) => e.msg === 'hazardHit').length;

      // Each fall starts one physics step higher, so the hit comes at a different step of a slow frame.
      for (let fall = 0; fall < falls; fall++) {
        const before = await hits();
        const above = FALL_STEP_PX * (fall + 0.5);
        await placeOverPit(page, { above, speedY: FALL_SPEED, hp: HP_MAX });
        await waitGameMs(page, SECOND_HIT_MS);

        expect((await hits()) - before, `hits of fall ${fall + 1}`).toBe(1);
        await waitForGrounded(page, true);
      }
    });
  }
}

/** Below the line where the game catches a falling hero (`H + 40`), and clear of the pit's own hazard. */
const BELOW_WORLD_Y = H + 60;
/** Where the hero stands before the fall: this far before the first pit, which is always solid ground. */
const BEFORE_PIT_PX = 2 * T;
/** The first pit starts at tile 11 or later, so the hero stands at least this far from the level start. */
const AWAY_FROM_START_PX = 5 * T;

test('on the slowest frames, falling off the bottom of the world costs one hazard hit', async ({
  page,
}) => {
  await holdFrames(page, SLOWEST_FRAME_MS);
  await openGame(page, '?map=desert&level=1&char=penguin');
  await waitForScene(page, 'Game');
  expect(await averageFrameMs(page)).toBeGreaterThanOrEqual(SLOWEST_FRAME_MS - CLOCK_MARGIN_MS);
  await keepEnemiesAway(page, HP_MAX);

  const heroX = () =>
    page.evaluate(() => (window.__game.scene.getScene('Game') as unknown as GameScene).player.x);
  const startX = await heroX();
  await page.evaluate(
    ({ before, y }) => {
      const g = window.__game.scene.getScene('Game') as unknown as GameScene;
      g.player.setPosition(g.def.pits[0].x - before, y);
    },
    { before: BEFORE_PIT_PX, y: GROUND_Y - 40 },
  );
  // The hero still counts as standing until the next physics step, so let some frames pass first.
  await waitFrames(page);
  await waitForGrounded(page, true);

  const safeX = await page.evaluate(
    ({ y, speedY }) => {
      const g = window.__game.scene.getScene('Game') as unknown as GameScene;
      const standX = g.player.x;
      const pit = g.def.pits[0];
      g.player.setPosition(pit.x + pit.w / 2, y);
      g.player.setVelocity(0, speedY);
      return standX;
    },
    { y: BELOW_WORLD_Y, speedY: FALL_SPEED },
  );
  // Otherwise a hero sent back to the level start would pass too.
  expect(safeX - startX).toBeGreaterThan(AWAY_FROM_START_PX);
  await waitGameMs(page, SECOND_HIT_MS);

  // Counted before the wait for the landing, so a hero caught later than `SECOND_HIT_MS` fails too.
  const hits = (await logEntries(page)).filter((e) => e.msg === 'hazardHit');
  expect(hits).toHaveLength(1);
  await waitForGrounded(page, true);
  // 3 hits of the Penguin's 3 hp each on a weak world.
  expect(await gameSnapshot(page)).toMatchObject({ hp: 5, lives: 3 });
  expect(Math.abs((await heroX()) - safeX)).toBeLessThan(1);
});

/** A roll that gives a solved puzzle a common power-up and a beaten enemy nothing (spec, Power-ups). */
const PUZZLE_ONLY_ROLL = 0.5;

/** A roll under an enemy's 10% for a common power-up (spec, Power-ups). */
const ENEMY_DROP_ROLL = 0.05;

/** Fixes every random roll until `freeRolls`, which must come before the next call. */
async function fixRolls(page: Page, roll: number) {
  await page.evaluate((r) => {
    (window as unknown as { __realRandom: () => number }).__realRandom = Math.random;
    Math.random = () => r;
  }, roll);
}

/**
 * Gives the game its real random rolls back. Phaser gives each new text a random texture name, so the
 * puzzle's texts would clash and it would never open.
 */
async function freeRolls(page: Page) {
  await page.evaluate(() => {
    Math.random = (window as unknown as { __realRandom: () => number }).__realRandom;
  });
}

/** Spawns a scorpion in the hero's line of fire and keeps it on `window`. */
async function spawnScorpion(page: Page) {
  await page.evaluate((ground) => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    g.spawnEnemy('scorpion', g.player.x + 150, ground - 40);
    const scorpion = g.enemies.getChildren().at(-1);
    (window as unknown as { __scorpion: unknown }).__scorpion = scorpion;
  }, GROUND_Y);
}

/** Attacks until no enemy is left. */
async function beatEnemies(page: Page) {
  await holdUntil(page, 'Shift', () => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    return g.enemies.getLength() === 0;
  });
}

test('a beaten enemy and a solved puzzle each drop by their own odds', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  // Set-up shortcut: an empty level with one enemy beside a safe hero.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = g.time.now + 99_999;
    g.enemies.clear(true, true);
    g.pickups.clear(true, true);
  });
  const pickups = (from: 'scorpion' | 'totem') =>
    page.evaluate((place) => {
      const g = window.__game.scene.getScene('Game') as unknown as GameScene;
      // A destroyed sprite keeps its last x.
      const scorpion = (window as unknown as { __scorpion: { x: number } }).__scorpion;
      const fromX = place === 'totem' ? g.def.totemX : scorpion.x;
      return g.pickups.getChildren().map((p) => ({
        kind: String(p.getData('kind')),
        awayPx: (p as unknown as { x: number }).x - fromX,
      }));
    }, from);

  await spawnScorpion(page);
  await fixRolls(page, PUZZLE_ONLY_ROLL);

  const scoreBefore = (await gameSnapshot(page)).score;
  await beatEnemies(page);
  // The score shows that the enemy was beaten and not just removed.
  expect((await gameSnapshot(page)).score).toBeGreaterThan(scoreBefore);
  expect(await pickups('scorpion')).toEqual([]);
  await freeRolls(page);

  await spawnScorpion(page);
  await fixRolls(page, ENEMY_DROP_ROLL);
  await beatEnemies(page);
  expect(await pickups('scorpion')).toEqual([{ kind: COMMON_POWERS.desert[0], awayPx: 0 }]);
  await freeRolls(page);
  await page.evaluate(() => {
    (window.__game.scene.getScene('Game') as unknown as GameScene).pickups.clear(true, true);
  });

  await placeHero(page, 'totem');
  await holdUntil(page, 'd', () => window.__game.scene.isActive('Puzzle'));
  await waitForScene(page, 'Puzzle');
  await fixRolls(page, PUZZLE_ONLY_ROLL);
  await press(page, String((await riddleState(page)).answer + 1));
  await waitForScene(page, 'Game');

  expect(await pickups('totem')).toEqual([{ kind: COMMON_POWERS.desert[0], awayPx: T * 1.5 }]);
});

/** How long the simulated hidden tab lasts, in real time (ms). Three times the slack below. */
const HIDDEN_MS = 1_500;

/** The most game time a hidden tab may use up: the frames around it on a slow machine (ms). */
const HIDDEN_SLACK_MS = 500;

test('time in a hidden tab takes nothing off a power-up', async ({ page }) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  // A real hidden tab gets no animation frames, and Phaser counts on that: its own handler doesn't stop
  // the loop. So the simulated one holds the frames back as well.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.powers.blue = g.time.now + 60_000;
    const w = window as unknown as { __held: FrameRequestCallback[]; __showTab: () => void };
    const held: FrameRequestCallback[] = [];
    w.__held = held;
    const realFrame = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => held.push(callback);
    const setHidden = (isHidden: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: isHidden });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    setHidden(true);
    w.__showTab = () => {
      window.requestAnimationFrame = realFrame;
      setHidden(false);
      for (const callback of held) realFrame(callback);
    };
  });
  // One frame was already on its way when the tab was hidden. It is over once it asks for the next one.
  // Polled by time, because no frames run now.
  await page.waitForFunction(
    () => (window as unknown as { __held: unknown[] }).__held.length > 0,
    undefined,
    { timeout: GAME_WAIT_MS, polling: 100 },
  );
  const read = () =>
    page.evaluate(() => {
      const g = window.__game.scene.getScene('Game') as unknown as GameScene;
      return { frame: window.__game.loop.frame, blueLeftMs: g.powers.blue - g.time.now };
    });
  const hidden = await read();
  await page.waitForTimeout(HIDDEN_MS);
  expect((await read()).frame, 'set-up: no frames while hidden').toBe(hidden.frame);

  // The time left is read in the first update after the tab is back, before more of it runs down.
  const blueLeftMs = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const g = window.__game.scene.getScene('Game') as unknown as GameScene;
        g.events.once('update', () => {
          resolve(g.powers.blue - g.time.now);
        });
        (window as unknown as { __showTab: () => void }).__showTab();
      }),
  );

  expect(hidden.blueLeftMs - blueLeftMs).toBeGreaterThanOrEqual(0);
  expect(hidden.blueLeftMs - blueLeftMs).toBeLessThan(HIDDEN_SLACK_MS);
});

/** How long each frame is held up to play a slow device, about 25 fps (ms). */
const SLOW_FRAME_MS = 33;
/** Fewer than the 120 frames for which Phaser would cap the time after a return. */
const RETURN_FRAMES = 60;
/** Phaser gives physics nothing like the full time of a frame longer than this (ms, `fps.min` 5). */
const DROPPED_FRAME_MS = 200;
/**
 * The least of the game time that physics has to keep up with. It is a little under 1,
 * because Phaser averages 10 frames and starts from short ones (measured: 0.95 to 0.96, ADR 0017).
 * With the cap it is 0.5 at most.
 */
const KEEPS_UP = 0.8;

test('on slow frames, movement keeps up with the clock right after a return to the game', async ({
  page,
}) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  const { focused, gameMs, physicsMs } = await page.evaluate(
    ([frameMs, frames, droppedFrameMs]) =>
      new Promise<{ focused: boolean; gameMs: number; physicsMs: number }>((resolve) => {
        const game = window.__game;
        const g = game.scene.getScene('Game') as unknown as GameScene;
        g.nextSpawn = Number.POSITIVE_INFINITY;
        game.events.on('prestep', () => {
          const until = performance.now() + frameMs;
          while (performance.now() < until);
        });
        let focused = false;
        game.events.once('focus', () => {
          focused = true;
        });
        window.dispatchEvent(new Event('focus'));
        let start: { ms: number; steps: number } | undefined;
        let count = 0;
        // A stall of the machine is no fault of the game, so its frame is left out.
        let droppedMs = 0;
        const onUpdate = () => {
          if (start && game.loop.rawDelta > droppedFrameMs) droppedMs += game.loop.rawDelta;
          start ??= { ms: g.time.now, steps: g.physicsSteps };
          if (count++ < frames) return;
          g.events.off('update', onUpdate);
          // Arcade physics runs 60 steps for each second it is given.
          const physicsMs = ((g.physicsSteps - start.steps) * 1000) / 60;
          resolve({ focused, gameMs: g.time.now - start.ms - droppedMs, physicsMs });
        };
        g.events.on('update', onUpdate);
      }),
    [SLOW_FRAME_MS, RETURN_FRAMES, DROPPED_FRAME_MS] as const,
  );

  expect(focused, 'set-up: Phaser heard the focus event').toBe(true);
  expect(gameMs, 'set-up: the frames were slow').toBeGreaterThan(SLOW_FRAME_MS * RETURN_FRAMES);
  expect(physicsMs / gameMs).toBeGreaterThan(KEEPS_UP);
});

/** Each key, what one tap of it must do and where `expectQuickTapsCount` looks for that. */
const TAPPED_KEYS = [
  ['Space', 'jumps', 'jumped'],
  ['q', 'attacks', 'attacked'],
  ['e', 'uses the special move', 'usedSpecial'],
] as const;

for (const [key, does, done] of TAPPED_KEYS) {
  test(`on the slowest frames a quick tap of ${key} always ${does}`, async ({ page }) => {
    await holdFrames(page, SLOWEST_FRAME_MS);
    await openGame(page, '?map=desert&level=1&char=penguin&diff=easy');
    await waitForScene(page, 'Game');
    await expectQuickTapsCount(page, done, ['keydown', 'keyup'], async () => {
      // Sent together, so the key comes up as soon as the page can take it.
      await Promise.all([page.keyboard.down(key), page.keyboard.up(key)]);
    });
  });
}

test('solving the riddle opens the gate, a wrong answer costs one hit and held keys answer nothing', async ({
  page,
}) => {
  await openGame(page, '?map=desert&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  await keepEnemiesAway(page);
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
