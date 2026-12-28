// King Karrot journeys (docs/decisions/0014-map-select-and-king-karrot.md, B5 journeys, and
// docs/spec/game-design.md, King Karrot). Item spots, timed kinds and gaps are random, so they are
// read from the `king` log entries. Every test stands alone (ADR 0011). The Victory screen's art
// and the erased save are checked in world-art.spec.ts.
import type { Page } from '@playwright/test';
import { CHARACTERS, GROUND_Y, HP_MAX, MAP_ORDER, POWERS, T, W } from '../../src/constants';
import { expect, test } from './fixtures';
import {
  activeScenes,
  averageFrameMs,
  bgKeys,
  blockStorage,
  clearStorage,
  defeatBoss,
  expectArt,
  GAME_WAIT_MS,
  gameSnapshot,
  holdFrames,
  mapSelectView,
  openGame,
  press,
  SCENE_WAIT_MS,
  seedSaveV2,
  selectState,
  storedSaveV2,
  texturePixels,
  titleRowText,
  waitFrames,
  waitForScene,
  waitGameMs,
  SLOWEST_FRAME_MS,
  CLOCK_MARGIN_MS,
} from './helpers';
import {
  beatMini,
  defeatKing,
  finalSelect,
  hitKing,
  installScene,
  keepSafe,
  logged,
  miniHits,
  recordShotLooks,
  seedKing,
  shotLooks,
  standMiniInRange,
  standOnItem,
  startPhase,
  takeItem,
  takeUntil,
  waitFinalSelect,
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

/** How far in front of Santa a gift comes down on a mini boss, after it has risen and fallen (px). */
const GIFT_RANGE_PX = 180;

/** Where each hero's card is on hero select, left to right. */
const HERO_IDS = CHARACTERS.map((c) => c.id);
const FAIRY = HERO_IDS.indexOf('fairy');

/** Every text object on hero select, including those inside the hero cards. */
async function selectTexts(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    interface Shown {
      type: string;
      text?: string;
      list?: Shown[];
    }
    const texts = (objects: Shown[]): string[] =>
      objects.flatMap((o) => {
        if (o.type === 'Container') return texts(o.list ?? []);
        return o.type === 'Text' ? [o.text ?? ''] : [];
      });
    return texts(window.__game.scene.getScene('Select').children.list);
  });
}

/** What the page saw of an orb: when it started and ended, and what a pause cost it. */
interface OrbSeen {
  from: number;
  to: number;
  lostToPause?: number;
}

test.beforeEach(async ({ page }) => {
  await installScene(page);
  await clearStorage(page);
});

/** Starts his arena from a save at him, with the hero kept safe. */
async function openArena(page: Page, cleared?: readonly string[], character = 'fairy') {
  await seedKing(page, { cleared, character });
  await openGame(page, `?map=king&char=${character}&diff=easy`);
  await waitForScene(page, 'Game');
  await keepSafe(page);
}

test('the sixth clear, on easy, saves and opens hero select, then King Karrot on hard', async ({
  page,
}) => {
  // Two page loads, a boss defeat, six hero cards and two entrances, at any frame rate.
  test.setTimeout(90_000);
  // The Coral Reef is the world still to clear, so the sixth clear is not the Nutcracker.
  const five = ['desert', 'tundra', 'cloud', 'forest', 'candy'];
  const atKing = {
    character: 'fairy',
    difficulty: 'easy',
    cleared: [...five, 'coral'],
    map: 'king',
    level: 6,
  };
  await seedSaveV2(page, { ...atKing, cleared: five, map: 'coral' });
  await openGame(page, '?map=coral&level=6&char=fairy&diff=easy');
  await waitForScene(page, 'Game');

  // A player still running and jumping as the screen opens. A second `down` of a held key is the
  // browser's key repeat.
  const repeatHeldKeys = async () => {
    await page.keyboard.down('ArrowRight');
    await page.keyboard.down('Space');
  };
  await repeatHeldKeys();
  // Counts the repeats that reach the screen, so that it can't pass for want of any.
  await page.evaluate(() => {
    const repeats: Record<string, number> = { ArrowRight: 0, Space: 0 };
    (window as unknown as { __repeats: typeof repeats }).__repeats = repeats;
    window.addEventListener('keydown', (e) => {
      if (e.repeat && window.__game.scene.isActive('Select')) repeats[e.code]++;
    });
  });
  await defeatBoss(page);
  await expect
    .poll(
      async () => {
        await repeatHeldKeys();
        return page.evaluate(
          () =>
            window.__game.scene.isActive('Select') &&
            (window.__game.scene.getScene('Select') as unknown as { confirmReady: boolean })
              .confirmReady,
        );
      },
      { timeout: SCENE_WAIT_MS, intervals: [50] },
    )
    .toBe(true);
  // Repeats after the confirm delay has passed, so the delay can't be what holds the screen.
  for (let i = 0; i < 5; i++) {
    await repeatHeldKeys();
    await waitFrames(page, 2);
  }
  await page.keyboard.up('ArrowRight');
  await page.keyboard.up('Space');

  const repeats = await page.evaluate(
    () => (window as unknown as { __repeats: Record<string, number> }).__repeats,
  );
  expect(repeats.ArrowRight).toBeGreaterThan(0);
  expect(repeats.Space).toBeGreaterThan(0);
  expect(await activeScenes(page)).toEqual(['Select']);
  expect(await finalSelect(page)).toMatchObject({ mode: 'final', current: 'fairy', index: FAIRY });
  expect(await storedSaveV2(page)).toMatchObject(atKing);
  await expectArt(page, bgKeys('desert'));
  expect((await texturePixels(page)).worlds).toEqual(['desert']);

  // He stays a surprise, whichever hero's details are showing. Those details describe the final
  // fight, where no world is strong or weak and there is no ice or water.
  const seen: string[] = [];
  for (const step of HERO_IDS.keys()) {
    const index = (FAIRY + step) % HERO_IDS.length;
    expect((await finalSelect(page)).index).toBe(index);
    const { detail } = await selectState(page);
    const hero = CHARACTERS[index];
    expect(detail.split('\n'), hero.id).toEqual(
      expect.arrayContaining([
        hero.finalBlurb ?? hero.blurb,
        'No hero is strong or weak in this fight.',
      ]),
    );
    expect(detail, hero.id).not.toMatch(/Speed on ice|Speed in water|Strong in:/);
    seen.push(...(await selectTexts(page)));
    await press(page, 'ArrowRight');
  }
  expect(seen).toEqual(
    expect.arrayContaining([
      'FAIRY (NOW)',
      'ONE LAST FIGHT. CHOOSE YOUR HERO',
      'You start with a full life bar and full lives. Take your time.',
      'LEFT / RIGHT to choose    ENTER to start    ESC to go to the title',
    ]),
  );
  expect(seen.filter((t) => /\b(KARROT|CARROT|KING|BOSS)\b/i.test(t))).toEqual([]);

  // Closing the tab on the screen loses nothing.
  await openGame(page);
  await waitForScene(page, 'Title');
  // DIFFICULTY is below CONTINUE and NEW GAME. The Title's choice wins over the save's.
  await press(page, 'ArrowDown');
  await press(page, 'ArrowDown');
  await press(page, 'ArrowRight');
  expect(await titleRowText(page, 'diff')).toContain('NORMAL');
  await press(page, 'ArrowUp');
  await press(page, 'ArrowUp');
  await press(page, 'Enter'); // CONTINUE is first when there is a save
  await waitFinalSelect(page);
  expect(await finalSelect(page)).toMatchObject({ current: 'fairy', index: FAIRY });
  await press(page, 'ArrowRight');
  const picked = HERO_IDS[FAIRY + 1];
  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  expect(await page.evaluate(() => [scene().map, scene().level])).toEqual(['king', 6]);
  expect((await gameSnapshot(page)).hero).toBe(picked);
  expect((await logged(page, 'arena difficulty')).map((e) => e.data)).toEqual([
    { chosen: 'normal', used: 'hard' },
  ]);
  await expect
    .poll(() => page.evaluate(() => scene().hudText.diff.text), { timeout: GAME_WAIT_MS })
    .toContain('HARD');
  expect(await storedSaveV2(page)).toMatchObject({
    ...atKing,
    character: picked,
    difficulty: 'normal',
  });
});

test('the sixth clear with storage blocked still reaches the arena with the chosen hero', async ({
  page,
}) => {
  const five = ['desert', 'tundra', 'cloud', 'forest', 'candy'];
  await blockStorage(page);
  await openGame(page, '?map=coral&level=6&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  await keepSafe(page);
  // Set-up shortcut: with no storage there is no save to bring five cleared worlds from.
  await page.evaluate((cleared) => {
    (scene() as unknown as { cleared: string[] }).cleared = cleared;
  }, five);

  await defeatBoss(page);
  await waitFinalSelect(page);
  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  expect(await gameSnapshot(page)).toMatchObject({ map: 'king', hero: HERO_IDS[FAIRY + 1] });
  expect(await page.evaluate(() => (scene() as unknown as { cleared: string[] }).cleared)).toEqual([
    ...five,
    'coral',
  ]);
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
    if (phase === 1) {
      await expect
        .poll(() => page.evaluate(() => [scene().hudText.boss.text, scene().hudText.mini.text]))
        .toEqual(['KING KARROT', 'THE BABOON KING']);
    }
    await beatMini(page, phase);
  }

  // An item waits, so finding none after the last hit means the defeat took it.
  expect(await page.evaluate(() => scene().pickups.getLength())).toBe(1);
  await hitKing(page, 999);
  await waitForLog(page, 'boss', 'defeated', { kind: 'karrot' });
  expect(await page.evaluate(() => scene().pickups.getLength())).toBe(0);

  const phases = (await logged(page, 'phase start')).map((e) => e.data?.mini);
  expect(phases).toEqual(['baboon', 'empress', 'lavaboss', 'nutcracker', 'stormking', 'queen']);
});

test('heals restore 6 hp up to 14 or the whole bar, and pass through a full one', async ({
  page,
}) => {
  await openArena(page);
  expect(await waitingItem(page)).toMatchObject({ kind: 'heal', source: 'start' });

  // A full bar passes through the starting heal.
  await standOnItem(page);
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

  // Phase 1 brings a silver orb, an event item, which replaces the timed heal. The mini boss's heal
  // then waits behind it.
  await startPhase(page, 1);
  await waitForLog(page, 'king', 'item placed', { kind: 'silver', source: 'phase' });
  expect((await logged(page, 'item gone')).at(-1)?.data).toEqual({
    kind: 'heal',
    reason: 'replaced',
  });
  await beatMini(page, 1);
  expect(await waitingItem(page)).toMatchObject({ kind: 'silver', source: 'phase' });
  await takeItem(page);
  expect(await waitingItem(page)).toMatchObject({ kind: 'heal', source: 'mini', phase: 1 });

  // Phase 2 brings a rainbow, with the same rules.
  await takeItem(page);
  await startPhase(page, 2);
  await waitForLog(page, 'king', 'item placed', { kind: 'rainbow', source: 'phase' });
  await beatMini(page, 2);
  expect((await logged(page, 'item queued')).map((e) => e.data)).toEqual([
    { kind: 'heal', source: 'mini' },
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

test('a rainbow and a silver orb run together for 10 s each, and a pause does not count', async ({
  page,
}) => {
  // 18 s of game and pause time at 60 fps, so the default 60 s is under 4x.
  test.setTimeout(90_000);
  await openArena(page);
  await waitIntro(page);
  // Set-up shortcut: brings both orbs without playing to phase 2. The silver one queues.
  await page.evaluate(() => {
    const g = scene();
    g.placeRainbow();
    g.placeSilver();
    const orbs = ['rainbow', 'silver'] as const;
    const seen: Record<(typeof orbs)[number], OrbSeen> = {
      rainbow: { from: 0, to: 0 },
      silver: { from: 0, to: 0 },
    };
    (window as unknown as { __orbs: typeof seen }).__orbs = seen;
    let last = { realMs: performance.now(), rainbow: 0, silver: 0 };
    g.events.on('update', () => {
      const { now } = g.time;
      const left = { rainbow: g.powers.rainbow - now, silver: g.powers.silver - now };
      const realMs = performance.now();
      for (const orb of orbs) {
        const s = seen[orb];
        // No update runs while paused, so the pause is the long real gap between two of them.
        if (s.from && realMs - last.realMs > 3_000) s.lostToPause = last[orb] - left[orb];
        if (left[orb] > 0 && !s.from) s.from = now;
        if (left[orb] <= 0 && s.from && !s.to) s.to = now;
      }
      last = { realMs, ...left };
    });
  });
  // Counts the frames with and without a silver ring, by the time left on the orb.
  await page.evaluate(
    ({ silver, blinkMs, edgeMs }) => {
      const rings = {
        steady: { on: 0, off: 0 },
        blinking: { on: 0, off: 0 },
        over: { on: 0, off: 0 },
      };
      (window as unknown as { __rings: typeof rings }).__rings = rings;
      const g = scene();
      g.events.on('postupdate', () => {
        if (!g.powers.silver) return;
        const left = g.powers.silver - g.time.now;
        // The two sides of the 2 s mark are left out, so the check isn't on the edge.
        let when: keyof typeof rings | undefined;
        if (left <= 0) when = 'over';
        else if (left < blinkMs - edgeMs) when = 'blinking';
        else if (left > blinkMs + edgeMs) when = 'steady';
        if (!when) return;
        // What Graphics draws from. A ring is LINE_STYLE (6), width, colour, alpha, BEGIN_PATH,
        // ARC (0), x, y, radius (Phaser's graphics/Commands.js).
        const drawn = g.aura.commandBuffer;
        const ring = drawn.some(
          (c, i) => c === 6 && drawn[i + 2] === silver && drawn[i + 5] === 0 && drawn[i + 8] === 32,
        );
        rings[when][ring ? 'on' : 'off']++;
      });
    },
    { silver: POWERS.silver.color, blinkMs: 2_000, edgeMs: 100 },
  );
  await takeItem(page);
  expect(await waitingItem(page)).toMatchObject({ kind: 'silver' });
  await takeItem(page);
  await waitFrames(page);
  expect(await page.evaluate(() => scene().hudText.powers.text)).toMatch(
    /^RAINBOW \d+s {3}SILVER \d+s$/,
  );

  await press(page, 'p');
  await waitForScene(page, 'Pause');
  await waitGameMs(page, 4_000);
  await press(page, 'p');
  await waitForScene(page, 'Game');

  await waitForLog(page, 'king', 'rainbow ended', { ms: 10_000 }, SCENE_WAIT_MS * 1.5);
  await waitForLog(page, 'king', 'silver ended', { ms: 10_000 });
  const seen = await page.evaluate(
    () => (window as unknown as { __orbs: Record<string, OrbSeen> }).__orbs,
  );
  for (const [orb, { from, to, lostToPause }] of Object.entries(seen)) {
    // At most the one frame that starts the game again.
    expect(lostToPause, `the pause took nothing off the ${orb}`).toBeLessThan(500);
    expect(to - from, orb).toBeGreaterThan(9_500);
    expect(to - from, orb).toBeLessThan(11_000);
  }

  const rings = await page.evaluate(
    () =>
      (
        window as unknown as {
          __rings: Record<'steady' | 'blinking' | 'over', { on: number; off: number }>;
        }
      ).__rings,
  );
  expect(rings.steady.on, 'frames with a ring before the last 2 s').toBeGreaterThan(0);
  expect(rings.steady.off, 'frames with no ring before the last 2 s').toBe(0);
  expect(rings.blinking.on, 'frames with a ring in the last 2 s').toBeGreaterThan(0);
  expect(rings.blinking.off, 'frames with no ring in the last 2 s').toBeGreaterThan(0);
  expect(rings.over.on, 'frames with a ring after the orb').toBe(0);
  expect(rings.over.off, 'frames with no ring after the orb').toBeGreaterThan(0);
});

test('the timer brings only heals while a rainbow is active on the hero', async ({ page }) => {
  await openArena(page);
  // Set-up shortcuts: a roll that means a rainbow when none is active and a small heal when one
  // is, and a rainbow that doesn't run out by itself.
  await page.evaluate(() => {
    const g = scene();
    if (!g.arena) throw new Error('No item slot');
    g.arena.random = () => 0.7;
    g.powers.rainbow = g.time.now + 999_999;
  });

  const during = await takeUntil(page, 'timed');
  expect(during.kind, 'while the rainbow is active').toBe('heal');

  await page.evaluate(() => {
    scene().powers.rainbow = scene().time.now;
  });
  await takeItem(page);
  const after = await takeUntil(page, 'timed');
  expect(after.kind, 'the same roll once it has ended').toBe('rainbow');
});

test('a blast that beats the mini boss spares King Karrot, and the next one hurts him', async ({
  page,
}) => {
  await openArena(page);
  await waitIntro(page);
  await startPhase(page, 1);

  /**
   * Set-up shortcut: sets off one of Santa's gifts directly, 20 px from King Karrot. A mini boss on
   * the field is put on 1 hp, 20 px to the other side of the gift. Both are then well inside the
   * 90 px that `explode` reaches. It all happens in one step, so nobody can move away first.
   */
  const blast = () =>
    page.evaluate(() => {
      const g = scene();
      const { boss: king, mini } = g;
      if (!king) throw new Error('No King Karrot');
      const before = king.hp;
      if (mini) {
        mini.hp = 1;
        mini.setPosition(king.x + 40, king.y);
      }
      const gift = g.playerShot('gift', 0, 0, 3, { explode: true });
      gift.setPosition(king.x + 20, king.y);
      g.explode(gift);
      return { before, after: king.hp, miniHp: mini?.hp };
    });

  const first = await blast();
  expect(first.miniHp, 'the blast beat the mini boss').toBeLessThanOrEqual(0);
  expect(first.after, 'he was still shielded').toBe(first.before);

  // The same blast in the same place, so the first one did reach him.
  await waitForLog(page, 'king', 'shield off', { phase: 1 });
  const second = await blast();
  expect(second.miniHp).toBeUndefined();
  expect(second.before, 'nothing hurt him in between').toBe(first.after);
  // The Fairy's attack multiplier is 1, so the gift's 3 hp arrive unchanged. He takes 75% of them.
  expect(second.after, 'a 3 hp blast does 75%').toBe(second.before - 2.25);
});

/** What one gift takes off a boss: 3 for the gift, times 1.6 for Santa's attack of 5. */
const GIFT_DAMAGE = 4.8;

/** One gift going off. */
interface GiftBlast {
  /** The gift touched the mini boss, and didn't just land beside him. */
  hitMini: boolean;
  /** The mini boss's health at the end of the frame with the blast. */
  miniHp: number;
}

/**
 * Opens the arena as Santa, with a mini boss standing where a thrown gift comes down, and records
 * every blast.
 */
async function openGiftRange(page: Page) {
  // The Baboon King comes first, because he stands on the floor.
  await openArena(page, ['forest', 'coral', 'desert', 'candy', 'cloud', 'tundra'], 'santa');
  await waitIntro(page);
  await startPhase(page, 1);
  // Set-up shortcut: the mini boss stands still where the gift comes down.
  await standMiniInRange(page, GIFT_RANGE_PX);
  await page.evaluate(() => {
    const g = scene();
    const { mini } = g;
    if (!mini) throw new Error('No mini boss');
    const blasts: GiftBlast[] = [];
    (window as unknown as { __blasts: typeof blasts }).__blasts = blasts;
    const explode = g.explode.bind(g);
    g.explode = (gift) => {
      const hitMini = gift.hitSet.has(mini);
      explode(gift);
      // Read at the end of the frame, so a second hit just after the blast counts too.
      g.events.once('postupdate', () => {
        blasts.push({ hitMini, miniHp: mini.hp });
      });
    };
  });
}

/** The first gift that went off, once one has. */
async function firstBlast(page: Page) {
  const handle = await page.waitForFunction(
    () => (window as unknown as { __blasts: GiftBlast[] }).__blasts.at(0) ?? null,
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  const blast = await handle.jsonValue();
  if (!blast) throw new Error('No gift went off');
  return blast;
}

test('a gift Santa throws goes off on the mini boss it hits and beats him', async ({ page }) => {
  await openGiftRange(page);
  await page.evaluate(() => {
    const { mini } = scene();
    if (mini) mini.hp = 1;
  });
  expect(await page.evaluate(() => scene().mini?.hp), 'he waits for the gift').toBe(1);

  await press(page, 'q');

  await waitForLog(page, 'king', 'mini defeated');
  // A direct hit without a blast would beat him too, and so would a gift that lands beside him.
  expect((await firstBlast(page)).hitMini, 'the gift went off because it hit him').toBe(true);
});

test("one of Santa's gifts takes its damage off a mini boss on full health once", async ({
  page,
}) => {
  await openGiftRange(page);
  const health = await page.evaluate(() => {
    const { mini } = scene();
    if (!mini) throw new Error('No mini boss');
    return { hp: mini.hp, maxHp: mini.maxHp };
  });
  expect(health.hp, 'set-up: he is on full health').toBe(health.maxHp);

  await press(page, 'q');

  const blast = await firstBlast(page);
  expect(blast.hitMini, 'the gift went off because it hit him').toBe(true);
  expect(health.maxHp - blast.miniHp).toBeCloseTo(GIFT_DAMAGE);
});

/** What the Mermaid's shots take off a mini boss: 1.5 and 3, times 1.2 for her attack of 3. */
const BUBBLE_DAMAGE = 1.8;
const TIDAL_WAVE_DAMAGE = 3.6;
/** More health than every shot of the journey can take off a mini boss. */
const SPARE_HP = 200;
/** How a shot looks with a silver orb (`tintMode` 1 is FILL), and how it looks without. */
const SILVER_LOOK = { tint: POWERS.silver.color, tintMode: 1 };
const PLAIN_LOOK = { tint: 0xffffff, tintMode: 0 };

/** Waits until none of the hero's shots is in the air. */
async function waitNoShots(page: Page) {
  await page.waitForFunction(() => scene().playerShots.getLength() === 0, undefined, {
    timeout: GAME_WAIT_MS,
    polling: 'raf',
  });
}

test('a silver orb doubles normal attacks but not specials, up to the last one thrown', async ({
  page,
}) => {
  // The Baboon King comes first, because he stands on the floor.
  await openArena(page, ['forest', 'coral', 'desert', 'candy', 'cloud', 'tundra'], 'mermaid');
  await waitIntro(page);
  await startPhase(page, 1);
  expect((await takeUntil(page, 'phase')).kind).toBe('silver');
  await takeItem(page);
  // Set-up shortcuts: the orb doesn't run out by itself, and the mini boss stands still with health
  // to spare, because on slow frames one press can throw several bubbles.
  await page.evaluate((health) => {
    const g = scene();
    if (g.powers.silver <= g.time.now) throw new Error('The silver orb does not run');
    g.powers.silver = g.time.now + 999_999;
    if (g.mini) g.mini.hp = health;
  }, SPARE_HP);
  await standMiniInRange(page, 140);
  await recordShotLooks(page);

  // Each check reads its own hit, whatever else the same press threw.
  await press(page, 'q');
  const [bubble] = await miniHits(page, 1);
  expect(bubble, 'a bubble').toBeCloseTo(BUBBLE_DAMAGE * 2);
  await waitNoShots(page);

  const before = (await miniHits(page, 1)).length;
  await press(page, 'e');
  const tidal = (await miniHits(page, before + 1))[before];
  expect(tidal, 'her tidal wave').toBeCloseTo(TIDAL_WAVE_DAMAGE);
  await waitNoShots(page);

  // The orb ends while a bubble is in the air.
  await page.evaluate(() => {
    const g = scene();
    const endWithShot = () => {
      if (g.playerShots.getLength() > 0 && g.powers.silver > g.time.now) {
        g.powers.silver = g.time.now;
      }
    };
    g.events.on('postupdate', endWithShot);
  });
  const thrown = (await miniHits(page, 1)).length;
  await press(page, 'q');
  await waitForLog(page, 'king', 'silver ended', { phase: 1 });
  const last = (await miniHits(page, thrown + 1))[thrown];
  expect(last, 'a bubble thrown before the end').toBeCloseTo(BUBBLE_DAMAGE * 2);
  await press(page, 'q');
  const hits = await miniHits(page, thrown + 2);
  expect(hits[thrown + 1], 'the next bubble').toBeCloseTo(BUBBLE_DAMAGE);

  const looks = await shotLooks(page);
  const wave = looks.findIndex((s) => s.key === 'tidal');
  expect(wave, 'bubbles before the wave').toBeGreaterThan(0);
  for (const s of looks.slice(0, wave)) expect(s).toEqual({ key: 'bubble', ...SILVER_LOOK });
  expect(looks[wave]).toEqual({ key: 'tidal', ...PLAIN_LOOK });
  expect(looks[wave + 1], 'the bubble thrown before the end').toMatchObject(SILVER_LOOK);
  const after = looks.slice(wave + 2);
  expect(after, 'bubbles after the end').not.toHaveLength(0);
  for (const s of after) expect(s).toEqual({ key: 'bubble', ...PLAIN_LOOK });

  // Read in one step, so a hit can't land between the two.
  const { left, dealt } = await page.evaluate(() => {
    const { mini } = scene();
    if (!mini) throw new Error('The mini boss is gone');
    const all = (window as unknown as { __hits: number[] }).__hits;
    return { left: mini.hp, dealt: all.reduce((sum, n) => sum + n, 0) };
  });
  expect(left, 'every hit came off his health').toBeCloseTo(SPARE_HP - dealt);
});

/** The first hit of each hero's normal attack with a silver orb: twice what it does without. */
const SILVER_HITS = [
  { hero: 'ant', shot: 'bite', damage: 5.6 },
  { hero: 'penguin', shot: 'fish', damage: 3.6 },
  { hero: 'fairy', shot: 'sparkle', damage: 2 },
  { hero: 'santa', shot: 'gift', damage: 9.6 },
  { hero: 'mermaid', shot: 'bubble', damage: 3.6 },
  { hero: 'elfvis', shot: 'wave', damage: 4.8 },
];

test('a silver orb doubles the normal attack of every hero, and shows on it', async ({ page }) => {
  // The Baboon King comes first, because he stands on the floor.
  await openArena(page, ['forest', 'coral', 'desert', 'candy', 'cloud', 'tundra'], 'ant');
  await waitIntro(page);
  await startPhase(page, 1);

  // Unlike a heal, the orb can be taken at a full bar.
  await takeUntil(page, 'phase');
  await takeItem(page, HP_MAX);
  const readOrb = () =>
    page.evaluate(() => {
      const g = scene();
      return { hp: g.hp, until: g.powers.silver, left: g.powers.silver - g.time.now };
    });
  const first = await readOrb();
  expect(first.hp).toBe(HP_MAX);
  expect(first.left).toBeGreaterThan(0);

  await page.evaluate(() => {
    scene().placeSilver();
  });
  await takeUntil(page, 'phase');
  await takeItem(page, HP_MAX);
  const second = await readOrb();
  expect(second.until, 'a second orb starts the time again').toBeGreaterThan(first.until);
  expect(second.left, 'and adds nothing to it').toBeLessThanOrEqual(10_000);

  // Set-up shortcuts: the orb doesn't run out by itself, and the mini boss stands still with health
  // to spare. At 60 px the Ant's bite reaches him and the two don't touch.
  await page.evaluate((health) => {
    const g = scene();
    g.powers.silver = g.time.now + 999_999;
    if (g.mini) g.mini.hp = health;
  }, SPARE_HP);
  await standMiniInRange(page, 60);
  await recordShotLooks(page);

  for (const { hero, damage } of SILVER_HITS) {
    // The game's own hero switch, from the gold power-up. It cuts the safe time to 1.5 s.
    await page.evaluate((id) => {
      scene().finishGoldSwitch(id);
    }, hero);
    await keepSafe(page);
    const before = (await miniHits(page, 0)).length;
    // Held, because a short press can fall inside the last hero's cooldown.
    await page.keyboard.down('q');
    const hits = await miniHits(page, before + 1);
    await page.keyboard.up('q');
    expect(hits[before], hero).toBeCloseTo(damage);
    await waitNoShots(page);
  }
  const looks = await shotLooks(page);
  expect(new Set(looks.map((s) => s.key))).toEqual(new Set(SILVER_HITS.map((h) => h.shot)));
  for (const s of looks) expect(s).toMatchObject(SILVER_LOOK);

  // Last, because the hip shake replaces the mini boss's long stun with a short one.
  const before = (await miniHits(page, 0)).length;
  await press(page, 'e');
  expect((await miniHits(page, before + 1))[before], "Elfvis's hip shake").toBe(1);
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
      // Each call has its own record. The first call's listener stays registered, and must not
      // write to the second call's.
      const seen = { maxX: shot.x, gone: false };
      (window as unknown as { __shot: typeof seen }).__shot = seen;
      // Read after every physics step, because on a slow frame the shot flies up to him and breaks
      // between two drawn places.
      g.physics.world.on('worldstep', () => {
        if (seen.gone) return;
        if (shot.active) seen.maxX = Math.max(seen.maxX, (shot.body.left + shot.body.right) / 2);
        else seen.gone = true;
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
    // Fired from 150 px to his left. The lower bound shows it flew up to him before it broke.
    expect(end.maxX, 'the shot reached his body').toBeGreaterThan(start.king - 100);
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

/** A run starts to stop this far from the wall, so a run that got here did cross the arena. */
const RUN_MARGIN_PX = 110;

/**
 * Has King Karrot or the mini boss do `move` three times in a row, and returns the furthest left
 * and right the boss was drawn. Each run starts at another point of a frame, because where the
 * boss last looked decides how far a slow frame can carry it.
 */
async function reachOfThreeRuns(page: Page, who: 'boss' | 'mini', move: string) {
  const RUNS = 3;
  const from = (await logged(page, 'move')).length;
  await page.evaluate(
    ([w, m, n]) => {
      const runner = scene()[w];
      if (!runner) throw new Error(`No ${w}`);
      runner.queue = Array.from({ length: n }, () => m);
      const reach = { left: Infinity, right: -Infinity };
      (window as unknown as { __reach: typeof reach }).__reach = reach;
      // The sprite has its place for the frame by now. A run goes one way within a frame, so this is
      // its furthest point. The move is not checked, because a run can end in its furthest frame.
      scene().events.on('postupdate', () => {
        reach.left = Math.min(reach.left, runner.x);
        reach.right = Math.max(reach.right, runner.x);
      });
    },
    [who, move, RUNS] as const,
  );
  // The move after the last run is logged once that run is over.
  await page.waitForFunction(
    ([skip, m, n, isMini]) => {
      const moves = window.__log
        .entries()
        .filter((e) => e.msg === 'move')
        .slice(skip)
        .filter((e) => e.data?.mini === isMini)
        .map((e) => e.data?.move);
      return moves.filter((k) => k === m).length >= n && moves.at(-1) !== m;
    },
    [from, move, RUNS, who === 'mini'] as const,
    { timeout: SCENE_WAIT_MS, polling: 'raf' },
  );
  return page.evaluate(
    () => (window as unknown as { __reach: { left: number; right: number } }).__reach,
  );
}

/** Checks that the runs crossed the arena and stayed off both walls. */
function expectBetweenWalls(reach: { left: number; right: number }) {
  expect(reach.left, 'he ran to the left wall').toBeLessThan(RUN_MARGIN_PX);
  expect(reach.right, 'he ran to the right wall').toBeGreaterThan(W - RUN_MARGIN_PX);
  expect(reach.left).toBeGreaterThanOrEqual(T);
  expect(reach.right).toBeLessThanOrEqual(W - T);
}

test('on the slowest frames King Karrot stays on the screen when he charges below half health', async ({
  page,
}) => {
  await holdFrames(page, SLOWEST_FRAME_MS);
  await openArena(page);
  await waitIntro(page);
  // Without this, a hold that stopped working would let the journey pass at full speed.
  expect(await averageFrameMs(page)).toBeGreaterThanOrEqual(SLOWEST_FRAME_MS - CLOCK_MARGIN_MS);
  // Below half health he is at his fastest.
  await page.evaluate(() => {
    const king = scene().boss;
    if (king) king.hp = king.maxHp * 0.4;
  });

  const reach = await reachOfThreeRuns(page, 'boss', 'charge');

  expectBetweenWalls(reach);
});

for (const [name, world, move] of [
  ['Evil Pirate Queen', 'tundra', 'dash'],
  ['Gingerbread Nutcracker', 'candy', 'run'],
] as const)
  test(`on the slowest frames a mini ${name} stays on the screen in the ${move}`, async ({
    page,
  }) => {
    await holdFrames(page, SLOWEST_FRAME_MS);
    // Mini bosses come in the order the worlds were cleared in.
    await openArena(page, [world, ...MAP_ORDER.filter((m) => m !== world)]);
    await waitIntro(page);
    expect(await averageFrameMs(page)).toBeGreaterThanOrEqual(SLOWEST_FRAME_MS - CLOCK_MARGIN_MS);
    await startPhase(page, 1);
    await page.waitForFunction(() => scene().mini?.active, undefined, {
      timeout: GAME_WAIT_MS,
      polling: 'raf',
    });

    const reach = await reachOfThreeRuns(page, 'mini', move);

    expectBetweenWalls(reach);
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

test('ESC on the Victory screen goes back to the title', async ({ page }) => {
  await openArena(page);
  await defeatKing(page);
  await waitForScene(page, 'Victory');

  await press(page, 'Escape');

  await waitForScene(page, 'Title');
});

test('CONTINUE opens hero select, ESC writes nothing, and his entrance then plays in full', async ({
  page,
}) => {
  await openArena(page);
  await waitIntro(page);
  // The arena has run once, so its clock holds an old time while the player waits on the Title.
  await press(page, 'p');
  await waitForScene(page, 'Pause');
  await press(page, 'x');
  await waitForScene(page, 'Title');
  expect(await titleRowText(page, 'continue')).toContain('LAST FIGHT');
  // Longer than the 2000 ms intro, so an old clock would have time to cut the entrance short.
  await waitGameMs(page, 3_000, 10, SCENE_WAIT_MS);
  const saved = await storedSaveV2(page);

  await press(page, 'Enter'); // CONTINUE is first when there is a save
  await waitForScene(page, 'Select');
  // Another hero is highlighted, so a save written on the way out would show.
  await press(page, 'ArrowRight');
  expect((await finalSelect(page)).index).toBe(FAIRY + 1);
  await press(page, 'Escape');
  await waitForScene(page, 'Title');
  expect(await storedSaveV2(page)).toEqual(saved);

  await press(page, 'Enter');
  await waitFinalSelect(page);
  const seen = (await logged(page, 'move')).length;
  await press(page, 'Enter');
  await waitForScene(page, 'Game');

  expect(await page.evaluate(() => [scene().map, scene().level])).toEqual(['king', 6]);
  // His entrance is checked by its length in the log. A live look comes too late on a slow page.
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

test('a respawn drops the roots lined up before it', async ({ page }) => {
  await openArena(page);
  await waitIntro(page);
  // Phaser's timers and his move clock drift apart at low frame rates, so no step here depends on
  // one finishing before the other. The life, the 1300 ms death timer, `respawn` and its
  // `cancelPending` calls are the game's own.
  await page.evaluate(() => {
    const g = scene();
    const boss = g.boss;
    if (!boss) throw new Error('No King Karrot');
    const seen = { roots: new Set<object>(), allDue: false };
    (window as unknown as { __after: typeof seen }).__after = seen;
    const respawn = g.respawn.bind(g);
    g.respawn = () => {
      // Set-up shortcut: lines roots up just before the respawn, and holds him still so that he
      // casts no more afterwards.
      boss.startRoots();
      boss.stunnedUntil = g.time.now + 999_999;
      respawn();
      g.events.on('update', () => {
        for (const s of g.enemyShots.getChildren()) if (s.texture.key === 'root') seen.roots.add(s);
      });
      // On the same timer clock as the root warnings (800 to 1100 ms), so every one is due first.
      g.time.delayedCall(2000, () => {
        seen.allDue = true;
      });
    };
    g.loseLife('boss');
  });

  await page.waitForFunction(
    () => (window as unknown as { __after: { allDue: boolean } }).__after.allDue,
    undefined,
    { timeout: SCENE_WAIT_MS, polling: 'raf' },
  );
  expect(
    await page.evaluate(
      () => (window as unknown as { __after: { roots: Set<object> } }).__after.roots.size,
    ),
  ).toBe(0);

  // Set-up shortcut: casts roots again, to show that they stand on the floor when nothing has
  // cancelled them. A root the floor broke, like a thrown shot, would go before its time was up.
  await keepSafe(page);
  await page.evaluate(() => {
    const g = scene();
    const stood = new Map<{ expireAt: number }, number>();
    (window as unknown as { __stood: typeof stood }).__stood = stood;
    g.boss?.startRoots();
    g.events.on('update', () => {
      for (const s of g.enemyShots.getChildren()) {
        if (s.texture.key === 'root') stood.set(s, g.time.now);
      }
    });
  });
  await page.waitForFunction(
    () => {
      const stood = (window as unknown as { __stood: Map<object, number> }).__stood;
      const up = scene().enemyShots.getChildren();
      return stood.size === 3 && !up.some((s) => s.texture.key === 'root');
    },
    undefined,
    { timeout: SCENE_WAIT_MS, polling: 'raf' },
  );
  // The listener runs before the game removes expired shots, so it last sees a root on the frame
  // that removes it, at any frame rate.
  const early = await page.evaluate(() => {
    const w = window as unknown as { __stood: Map<{ expireAt: number }, number> };
    return [...w.__stood].filter(([root, lastSeen]) => lastSeen < root.expireAt).length;
  });
  expect(early, 'roots that went before their 600 ms were up').toBe(0);
});

test('Game Over offers no MAP SELECT, and TRY AGAIN restarts his arena with the chosen hero', async ({
  page,
}) => {
  // Not the map select order, so a list rebuilt or sorted on the way back would show.
  const cleared = ['forest', 'coral', 'desert', 'candy', 'cloud', 'tundra'];
  await openArena(page, cleared);
  await waitIntro(page);
  await startPhase(page, 1);
  // Phase 1's silver orb is taken, so the slot is free and the orb runs through the lost life.
  await takeUntil(page, 'phase');
  await takeItem(page);
  const silverUntil = await page.evaluate(() => scene().powers.silver);
  expect(silverUntil).toBeGreaterThan(0);
  // Set-up shortcut: a hurt mini boss, a waiting full heal with a rainbow queued behind it, and
  // two lives.
  const before = await page.evaluate(() => {
    const g = scene();
    g.mini?.takeDamage(10);
    g.placeFullHeal();
    g.placeRainbow();
    g.score = 700;
    g.lives = 2;
    (window as unknown as { __item: unknown }).__item = g.arenaPickup;
    const fight = [g.boss?.hp, g.boss?.phase, g.boss?.invulnerable, g.mini?.hp];
    g.loseLife('boss');
    return fight;
  });
  expect(before).toEqual([166, 1, true, 16]);
  expect(await logged(page, 'item queued')).not.toHaveLength(0);
  await waitForLog(page, 'life', 'respawn');
  const after = await page.evaluate(() => {
    const g = scene();
    return {
      lives: g.lives,
      fight: [g.boss?.hp, g.boss?.phase, g.boss?.invulnerable, g.mini?.hp],
      sameItem: g.arenaPickup === (window as unknown as { __item: unknown }).__item,
      silverUntil: g.powers.silver,
    };
  });
  expect(after).toEqual({ lives: 1, fight: before, sameItem: true, silverUntil });
  expect((await logged(page, 'item placed')).at(-1)?.data?.kind).toBe('fullheal');

  await page.evaluate(() => {
    scene().loseLife('boss');
  });
  await waitForScene(page, 'GameOver');
  const choices = await page.evaluate(
    () => (window.__game.scene.getScene('GameOver') as unknown as { choices: string[] }).choices,
  );
  expect(choices).toEqual(['again', 'title']);
  const queued = (await logged(page, 'item queued')).length;

  await press(page, 'Enter');
  await waitFinalSelect(page);
  expect(await finalSelect(page)).toMatchObject({ current: 'fairy', index: FAIRY });
  await press(page, 'ArrowRight');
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
      silver: g.powers.silver,
    };
  });
  expect((await gameSnapshot(page)).hero).toBe(HERO_IDS[FAIRY + 1]);
  expect(restarted).toEqual({
    map: 'king',
    hp: 14,
    lives: 3,
    score: 0,
    king: [KING_HP, 0],
    mini: false,
    pickups: 1,
    silver: 0,
  });
  expect(await storedSaveV2(page)).toMatchObject({
    map: 'king',
    level: 6,
    cleared,
    difficulty: 'easy',
    character: HERO_IDS[FAIRY + 1],
  });
  expect(await waitingItem(page)).toMatchObject({ kind: 'heal', source: 'start', phase: 0 });
  // Nothing from the lost fight waits behind the starting heal.
  await keepSafe(page);
  await takeItem(page);
  await waitFrames(page);
  expect(await page.evaluate(() => scene().pickups.getLength())).toBe(0);
  expect(await logged(page, 'item queued')).toHaveLength(queued);
});
