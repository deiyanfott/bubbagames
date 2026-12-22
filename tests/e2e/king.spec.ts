// King Karrot journeys (docs/decisions/0014-map-select-and-king-karrot.md, B5 journeys, and
// docs/spec/game-design.md, King Karrot). Item spots, timed kinds and gaps are random, so they are
// read from the `king` log entries. Every test stands alone (ADR 0011). His defeat leading to
// Victory is in menus.spec.ts.
import { expect, test, type Page } from '@playwright/test';
import { GROUND_Y } from '../../src/constants';
import {
  activeScenes,
  clearStorage,
  defeatBoss,
  GAME_WAIT_MS,
  mapSelectView,
  openGame,
  press,
  SCENE_WAIT_MS,
  seedSaveV2,
  storedSaveV2,
  throttleCpuFromEnv,
  titleRowText,
  waitFrames,
  waitForMap,
  waitForScene,
  waitGameMs,
} from './helpers';
import {
  beatMini,
  hitKing,
  installScene,
  keepSafe,
  logged,
  seedKing,
  startPhase,
  takeItem,
  takeUntil,
  waitForLog,
  waitIntro,
  waitingItem,
  type KingScene,
} from './king-helpers';

/** Runs in the page (see `installScene`). */
declare function scene(): KingScene;

/** King Karrot's health on hard (spec, King Karrot). */
const KING_HP = 195;

/** The heights an item's centre can appear at: the floor and the two low side shelves. */
const FLOOR_ITEM_Y = GROUND_Y - 19;
const SHELF_ITEM_Y = GROUND_Y - 135 - 19;

test.beforeEach(async ({ page }) => {
  await installScene(page);
  await clearStorage(page);
  await throttleCpuFromEnv(page);
});

/** Starts his arena from a save at him, with the hero kept safe. */
async function openArena(page: Page, cleared?: readonly string[]) {
  await seedKing(page, { cleared });
  await openGame(page, '?map=king&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  await keepSafe(page);
}

test('the sixth clear, on easy, opens King Karrot on hard and not Victory', async ({ page }) => {
  // The Coral Reef is the world still to clear, so the sixth clear is not the Nutcracker.
  const five = ['desert', 'tundra', 'cloud', 'forest', 'candy'];
  await seedSaveV2(page, {
    character: 'fairy',
    difficulty: 'easy',
    cleared: five,
    map: 'coral',
    level: 6,
  });
  await openGame(page, '?map=coral&level=6&char=fairy&diff=easy');
  await waitForScene(page, 'Game');

  await defeatBoss(page);
  await waitForMap(page, 'king');
  await waitForScene(page, 'Game');

  expect(await activeScenes(page)).toEqual(['Game']);
  expect((await logged(page, 'arena difficulty')).map((e) => e.data)).toEqual([
    { chosen: 'easy', used: 'hard' },
  ]);
  await expect
    .poll(() => page.evaluate(() => scene().hudText.diff.text), { timeout: GAME_WAIT_MS })
    .toContain('HARD');
  expect(await storedSaveV2(page)).toMatchObject({
    map: 'king',
    level: 6,
    difficulty: 'easy',
    cleared: [...five, 'coral'],
  });
});

test('his six phases follow the cleared order, each shielded, with no hit skipping one', async ({
  page,
}) => {
  await openArena(page, ['forest', 'coral', 'desert', 'candy', 'cloud', 'tundra']);
  await waitIntro(page);

  const first = await hitKing(page, 10);
  expect(first, 'a 10 hp hit does 75%').toEqual({ before: KING_HP, after: KING_HP - 7.5 });

  const thresholds = [166, 137, 108, 78, 49, 20];
  for (const [i, threshold] of thresholds.entries()) {
    const phase = i + 1;
    const hit = await hitKing(page, 999);
    expect(hit.after, `phase ${phase}: a heavy hit stops at the threshold`).toBe(threshold);
    await waitForLog(page, 'king', 'phase start', { phase });
    const shielded = await hitKing(page, 10);
    expect(shielded.after, `phase ${phase}: shielded while the mini boss lives`).toBe(threshold);
    const mini = await page.evaluate(() => {
      const m = scene().mini;
      const before = m?.hp ?? 0;
      m?.takeDamage(10);
      return [before, m?.hp];
    });
    expect(mini, `phase ${phase}: a mini boss takes full damage`).toEqual([26, 16]);
    await beatMini(page, phase);
  }

  const phases = (await logged(page, 'phase start')).map((e) => e.data?.mini);
  expect(phases).toEqual(['baboon', 'empress', 'lavaboss', 'nutcracker', 'stormking', 'queen']);
});

test('heals restore 6 hp up to 14 or the whole bar, and pass through a full one', async ({
  page,
}) => {
  await openArena(page);
  expect(await waitingItem(page)).toMatchObject({ kind: 'heal', source: 'start' });

  // A full bar passes through the starting heal.
  await page.evaluate(() => {
    const g = scene();
    const item = g.arenaPickup;
    if (item) g.player.setPosition(item.x, item.y);
  });
  await waitForLog(page, 'king', 'heal passed', { hp: 14 });
  await waitFrames(page);
  expect(await page.evaluate(() => [scene().hp, scene().pickups.getLength()])).toEqual([14, 1]);
  expect(await logged(page, 'heal passed'), 'logged once per pass').toHaveLength(1);

  await takeItem(page, 4);
  expect((await logged(page, 'heal picked up')).at(-1)?.data).toEqual({
    kind: 'heal',
    before: 4,
    after: 10,
  });

  // A beaten mini boss brings a small heal.
  await waitIntro(page);
  await startPhase(page, 1);
  await beatMini(page, 1);
  expect((await logged(page, 'mini defeated')).at(-1)?.data?.heal).toMatch(/^(placed|queued)$/);
  const mini = await takeUntil(page, 'mini');
  expect(mini.kind).toBe('heal');
  expect([FLOOR_ITEM_Y, SHELF_ITEM_Y]).toContain(mini.y);
  await takeItem(page, 11);
  expect((await logged(page, 'heal picked up')).at(-1)?.data).toMatchObject({
    before: 11,
    after: 14,
  });

  // The hit that first takes him below half health brings the full heal.
  await page.evaluate(() => {
    const boss = scene().boss;
    if (!boss) throw new Error('No King Karrot');
    boss.phase = 6;
    boss.hp = 100;
    boss.takeDamage(10);
  });
  const full = await takeUntil(page, 'half');
  expect(full.kind).toBe('fullheal');
  await takeItem(page, 2);
  expect((await logged(page, 'heal picked up')).at(-1)?.data).toEqual({
    kind: 'fullheal',
    before: 2,
    after: 14,
  });
});

test('one item waits at a time: 10 s of life, events replace timed items, later events queue', async ({
  page,
}) => {
  await openArena(page);
  // Set-up shortcut: the timer's picks are random. A fixed roll of 0 makes each timed item a
  // small heal, 4 s after the last one went.
  await page.evaluate(() => {
    const g = scene();
    if (g.arena) g.arena.random = () => 0;
    const w = window as unknown as { __mostPickups: number };
    w.__mostPickups = 0;
    g.events.on('update', () => {
      w.__mostPickups = Math.max(w.__mostPickups, g.pickups.getLength());
    });
  });
  await waitIntro(page);

  // The starting heal runs out, and as 8 s have passed a timed item follows at once.
  await waitForLog(page, 'king', 'item gone', { reason: 'expired' }, SCENE_WAIT_MS * 1.5);
  await waitForLog(page, 'king', 'item placed', { source: 'timed' });
  const [start, timed] = await logged(page, 'item placed');
  const [expired] = await logged(page, 'item gone');
  expect(expired.data).toEqual({ kind: 'heal', reason: 'expired' });
  expect(expired.tMs - start.tMs).toBeGreaterThan(9_500);
  expect(expired.tMs - start.tMs).toBeLessThan(11_000);
  expect(timed.tMs - expired.tMs).toBeLessThan(500);

  // An event item replaces the timed heal.
  await startPhase(page, 1);
  await beatMini(page, 1);
  expect((await logged(page, 'item gone')).at(-1)?.data).toEqual({
    kind: 'heal',
    reason: 'replaced',
  });
  expect(await waitingItem(page)).toMatchObject({ kind: 'heal', source: 'mini' });

  // Phase 2 brings a rainbow. The mini boss's heal then waits behind it.
  await takeItem(page);
  await startPhase(page, 2);
  await waitForLog(page, 'king', 'item placed', { kind: 'rainbow', source: 'phase' });
  await beatMini(page, 2);
  expect((await logged(page, 'item queued')).map((e) => e.data)).toEqual([
    { kind: 'heal', source: 'mini' },
  ]);
  expect((await logged(page, 'mini defeated')).at(-1)?.data?.heal).toBe('queued');
  expect(await waitingItem(page)).toMatchObject({ kind: 'rainbow' });
  await takeItem(page);
  expect(await waitingItem(page)).toMatchObject({ kind: 'heal', source: 'mini', phase: 2 });

  expect(
    await page.evaluate(() => (window as unknown as { __mostPickups: number }).__mostPickups),
  ).toBe(1);
});

test('a rainbow lasts 10 s in his arena, and a pause does not count', async ({ page }) => {
  // 17 s of game and pause time at 60 fps, so the default 60 s is under 4x.
  test.setTimeout(90_000);
  await openArena(page);
  await waitIntro(page);
  // Set-up shortcut: brings the rainbow without playing to phase 2.
  await page.evaluate(() => {
    const g = scene();
    g.placeRainbow();
    const w = window as unknown as { __rainbow: { from: number; to: number } };
    w.__rainbow = { from: 0, to: 0 };
    g.events.on('update', () => {
      const on = g.powers.rainbow > g.time.now;
      if (on && !w.__rainbow.from) w.__rainbow.from = g.time.now;
      if (!on && w.__rainbow.from && !w.__rainbow.to) w.__rainbow.to = g.time.now;
    });
  });
  await takeItem(page);
  const msLeft = () => page.evaluate(() => scene().powers.rainbow - scene().time.now);

  const before = await msLeft();
  await press(page, 'p');
  await waitForScene(page, 'Pause');
  await waitGameMs(page, 4_000);
  await press(page, 'p');
  await waitForScene(page, 'Game');
  expect(before - (await msLeft()), 'the pause took nothing off the rainbow').toBeLessThan(2_000);

  await waitForLog(page, 'king', 'rainbow ended', {}, SCENE_WAIT_MS * 1.5);
  const span = await page.evaluate(() => {
    const r = (window as unknown as { __rainbow: { from: number; to: number } }).__rainbow;
    return r.to - r.from;
  });
  expect(span).toBeGreaterThan(9_500);
  expect(span).toBeLessThan(11_000);
  expect((await logged(page, 'rainbow ended')).map((e) => e.data?.ms)).toEqual([10_000]);
});

test('a mini boss shot breaks on King Karrot, shielded or not, and costs him nothing', async ({
  page,
}) => {
  await openArena(page);
  await waitIntro(page);

  /** Fires a mini boss's bullet at him from his left and returns how far right it got. */
  const fireAtKing = async () => {
    const start = await page.evaluate(() => {
      const g = scene();
      const king = g.boss;
      if (!king) throw new Error('No King Karrot');
      // Holds him still, so the shot's path is known.
      king.stunnedUntil = g.time.now + 999_999;
      const shot = g.enemyShot('mini_bullet', king.x - 150, king.y, 400, 0, false);
      const w = window as unknown as { __shot: { maxX: number; gone: boolean } };
      w.__shot = { maxX: shot.x, gone: false };
      g.events.on('update', () => {
        if (w.__shot.gone) return;
        if (shot.active) w.__shot.maxX = Math.max(w.__shot.maxX, shot.x);
        else w.__shot.gone = true;
      });
      return { king: king.x, hp: king.hp, invulnerable: king.invulnerable };
    });
    await page.waitForFunction(
      () => (window as unknown as { __shot: { gone: boolean } }).__shot.gone,
      undefined,
      { timeout: GAME_WAIT_MS, polling: 'raf' },
    );
    const end = await page.evaluate(() => ({
      maxX: (window as unknown as { __shot: { maxX: number } }).__shot.maxX,
      hp: scene().boss?.hp,
      invulnerable: scene().boss?.invulnerable,
    }));
    expect(end.maxX, 'the shot stopped at his body').toBeLessThan(start.king);
    expect([end.hp, end.invulnerable]).toEqual([start.hp, start.invulnerable]);
  };

  await fireAtKing();
  await page.evaluate(() => {
    const king = scene().boss;
    if (king) king.stunnedUntil = 0;
  });
  await startPhase(page, 1);
  expect(await page.evaluate(() => scene().boss?.invulnerable)).toBe(true);
  await fireAtKing();
});

/** Takes the hero's last life and beats the boss in the same frame. */
async function beatBossWhileDying(page: Page) {
  await page.waitForFunction(
    () => scene().boss !== undefined && scene().boss?.state !== 'intro',
    undefined,
    { timeout: SCENE_WAIT_MS, polling: 'raf' },
  );
  await page.evaluate(() => {
    const g = scene();
    const boss = g.boss;
    if (!boss) throw new Error('No boss');
    g.lives = 1;
    g.loseLife('boss');
    boss.phase = 6;
    boss.hp = 1;
    boss.takeDamage(999);
  });
  await waitForLog(page, 'life', 'death timer', { next: 'boss end', lives: 0 });
}

test('a world boss beaten as the hero dies on the last life still clears the world', async ({
  page,
}) => {
  await openGame(page, '?map=coral&level=6&char=fairy');
  await waitForScene(page, 'Game');

  await beatBossWhileDying(page);

  await waitForScene(page, 'MapSelect');
  expect((await mapSelectView(page)).cleared).toEqual(['coral']);
});

test('King Karrot beaten as the hero dies on the last life still wins', async ({ page }) => {
  await openArena(page);

  await beatBossWhileDying(page);

  await waitForScene(page, 'Victory');
});

test('CONTINUE starts his arena, and his entrance plays in full after a wait on the menu', async ({
  page,
}) => {
  await openArena(page);
  await waitIntro(page);
  // The arena has run once, so its clock holds an old time while the player waits on the Title.
  await press(page, 'p');
  await waitForScene(page, 'Pause');
  await press(page, 'x');
  await waitForScene(page, 'Title');
  expect(await titleRowText(page, 'continue')).toContain('FINAL BOSS');
  await waitGameMs(page, 6_000, 10, SCENE_WAIT_MS);
  const seen = (await logged(page, 'move')).length;

  await press(page, 'Enter'); // CONTINUE is first when there is a save
  await waitForScene(page, 'Game');

  expect(await page.evaluate(() => [scene().map, scene().level])).toEqual(['king', 6]);
  expect(await page.evaluate(() => scene().boss?.state), 'still rising').toBe('intro');
  await page.waitForFunction(
    (n) => window.__log.entries().filter((e) => e.msg === 'move').length > n,
    seen,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  const arena = (await logged(page, 'arena difficulty')).at(-1);
  const move = (await logged(page, 'move')).at(seen);
  expect(move?.data?.kind).toBe('karrot');
  expect((move?.tMs ?? 0) - (arena?.tMs ?? 0), 'first move after the intro').toBeGreaterThan(1_900);
});

test('Game Over offers no MAP SELECT, and TRY AGAIN restarts his arena from the start', async ({
  page,
}) => {
  await openArena(page);
  await waitIntro(page);
  await startPhase(page, 1);
  // Set-up shortcut: two event items, so that at least one is waiting in the queue.
  await page.evaluate(() => {
    scene().placeFullHeal();
    scene().placeRainbow();
    scene().score = 700;
    scene().lives = 1;
    scene().loseLife('boss');
  });
  expect(await logged(page, 'item queued')).not.toHaveLength(0);
  await waitForScene(page, 'GameOver');
  const choices = await page.evaluate(
    () => (window.__game.scene.getScene('GameOver') as unknown as { choices: string[] }).choices,
  );
  expect(choices).toEqual(['again', 'title']);
  const queued = (await logged(page, 'item queued')).length;

  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  const restarted = await page.evaluate(() => {
    const g = scene();
    return {
      map: g.map,
      hp: g.hp,
      lives: g.lives,
      score: g.score,
      king: [g.boss?.hp, g.boss?.phase],
      mini: g.mini !== undefined,
      pickups: g.pickups.getLength(),
    };
  });
  expect(restarted).toEqual({
    map: 'king',
    hp: 14,
    lives: 3,
    score: 0,
    king: [KING_HP, 0],
    mini: false,
    pickups: 1,
  });
  expect(await waitingItem(page)).toMatchObject({ kind: 'heal', source: 'start', phase: 0 });
  // Nothing from the lost fight waits behind the starting heal.
  await keepSafe(page);
  await takeItem(page);
  await waitFrames(page);
  expect(await page.evaluate(() => scene().pickups.getLength())).toBe(0);
  expect(await logged(page, 'item queued')).toHaveLength(queued);
});
