// Shared set-up for the King Karrot journeys (docs/decisions/0014-map-select-and-king-karrot.md,
// B5 journeys). Waits are on log entries or game state, checked every frame, so nothing here
// depends on the frame rate.
//
// Setting his health or phase, beating a mini boss with one hit, keeping the hero safe and placing
// the hero on an item are set-up shortcuts. The rule under test then runs in the real game.
import { type Page } from '@playwright/test';
import type { LogEntry } from '../../src/log';
import { GROUND_Y, MAP_ORDER, W } from '../../src/constants';
import { GAME_WAIT_MS, SCENE_WAIT_MS, seedSaveV2, waitForScene } from './helpers';

/** The private parts of the Game scene the King Karrot journeys read or set. */
export interface KingScene {
  map: string;
  level: number;
  hp: number;
  lives: number;
  score: number;
  facing: number;
  invulnUntil: number;
  time: { now: number; delayedCall: (ms: number, fn: () => void) => unknown };
  powers: { rainbow: number; silver: number };
  events: {
    on: (event: string, fn: () => void) => unknown;
    once: (event: string, fn: () => void) => unknown;
  };
  physics: { world: { on: (event: string, fn: () => void) => unknown } };
  player: {
    x: number;
    y: number;
    setPosition: (x: number, y: number) => void;
    body: { blocked: { down: boolean }; setVelocity: (x: number, y: number) => void };
  };
  boss?: KingBoss;
  mini?: KingBoss;
  arenaPickup?: { x: number; y: number };
  arena?: { random: () => number };
  pickups: { getLength: () => number };
  playerShots: {
    getLength: () => number;
    getChildren: () => readonly {
      texture: { key: string };
      tintTopLeft: number;
      tintMode: number;
    }[];
  };
  /** What the rings around the hero are drawn with. */
  aura: { commandBuffer: readonly unknown[] };
  finishGoldSwitch: (id: string) => void;
  enemyShots: {
    getChildren: () => readonly { texture: { key: string }; expireAt: number }[];
  };
  enemyShot: (
    key: string,
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: boolean,
  ) => { x: number; active: boolean; body: Sides };
  playerShot: (
    key: string,
    vx: number,
    vy: number,
    dmg: number,
    opts: { explode: boolean },
  ) => KingShot;
  explode: (shot: KingShot) => void;
  hudText: {
    powers: { text: string };
    diff: { text: string };
    boss: { text: string };
    mini: { text: string };
  };
  loseLife: (cause: string) => void;
  respawn: () => void;
  placeFullHeal: () => void;
  placeRainbow: () => void;
  placeSilver: () => void;
}

/** The left and right edges of a physics body, which move with every physics step. */
export interface Sides {
  left: number;
  right: number;
}

/** One of the hero's shots. */
export interface KingShot {
  /** Everything the shot has touched so far. */
  hitSet: ReadonlySet<unknown>;
  setPosition: (x: number, y: number) => void;
}

export interface KingBoss {
  active: boolean;
  body: { setVelocity: (x: number, y: number) => void };
  x: number;
  y: number;
  setPosition: (x: number, y: number) => void;
  hp: number;
  maxHp: number;
  phase: number;
  state: string;
  queue: string[];
  startRoots: () => void;
  invulnerable: boolean;
  stunnedUntil: number;
  takeDamage: (n: number) => void;
}

/** Runs in the page, where `installScene` has defined it. */
declare function scene(): KingScene;

/** Gives page functions a `scene()` that returns the Game scene. Call before the page loads. */
export async function installScene(page: Page) {
  await page.addInitScript(() => {
    (window as unknown as { scene: () => unknown }).scene = () =>
      window.__game.scene.getScene('Game');
  });
}

/** Writes a save at King Karrot, which needs all six worlds cleared. */
export async function seedKing(
  page: Page,
  opts: { character?: string; cleared?: readonly string[] } = {},
) {
  await seedSaveV2(page, {
    character: opts.character ?? 'fairy',
    difficulty: 'easy',
    cleared: [...(opts.cleared ?? MAP_ORDER)],
    map: 'king',
    level: 6,
  });
}

/** Hero select before the final fight, as it stands now. */
export async function finalSelect(page: Page) {
  return page.evaluate(() => {
    const s = window.__game.scene.getScene('Select') as unknown as {
      data2: { mode: string; current?: string };
      index: number;
      confirmReady: boolean;
    };
    const { mode, current } = s.data2;
    return { mode, current, index: s.index, confirmReady: s.confirmReady };
  });
}

/**
 * Waits for hero select before the final fight to take a confirm. The screen refuses one for a
 * short time after it opens, which lasts longer on a slow page, so no fixed wait will do.
 */
export async function waitFinalSelect(page: Page) {
  await waitForScene(page, 'Select');
  await page.waitForFunction(
    () => {
      const s = window.__game.scene.getScene('Select') as unknown as {
        data2: { mode: string };
        confirmReady: boolean;
      };
      return s.data2.mode === 'final' && s.confirmReady;
    },
    undefined,
    { timeout: GAME_WAIT_MS },
  );
}

/** Waits for a log entry with this category, message and data. Checked on every frame. */
export async function waitForLog(
  page: Page,
  cat: string,
  msg: string,
  data: Record<string, unknown> = {},
  timeout = GAME_WAIT_MS,
) {
  await page.waitForFunction(
    ([c, m, d]) =>
      window.__log
        .entries()
        .some(
          (e) =>
            e.cat === c && e.msg === m && Object.entries(d).every(([k, v]) => e.data?.[k] === v),
        ),
    [cat, msg, data] as const,
    { timeout, polling: 'raf' },
  );
}

/** Log entries with this message, oldest first. */
export async function logged(page: Page, msg: string): Promise<LogEntry[]> {
  return page.evaluate(
    (m) =>
      window.__log
        .entries()
        .filter((e) => e.msg === m)
        .map((e) => ({ ...e })),
    msg,
  );
}

/** Makes the hero unhittable, so only the thing under test acts on the hero. */
export async function keepSafe(page: Page) {
  await page.evaluate(() => {
    scene().invulnUntil = scene().time.now + 999_999;
  });
}

/** Waits until King Karrot has risen and can be hurt. */
export async function waitIntro(page: Page) {
  await page.waitForFunction(
    () => scene().boss !== undefined && scene().boss?.state !== 'intro',
    undefined,
    { timeout: SCENE_WAIT_MS, polling: 'raf' },
  );
}

/** Deals one hit to King Karrot and returns his health before and after. */
export async function hitKing(page: Page, amount: number) {
  return page.evaluate((n) => {
    const boss = scene().boss;
    if (!boss) throw new Error('No King Karrot');
    const before = boss.hp;
    boss.takeDamage(n);
    return { before, after: boss.hp };
  }, amount);
}

/** Starts phase `phase` with one heavy hit, and waits for its mini boss. */
export async function startPhase(page: Page, phase: number) {
  await hitKing(page, 999);
  await waitForLog(page, 'king', 'phase start', { phase });
}

/** Beats the mini boss on the field and waits for King Karrot's shield to drop. */
export async function beatMini(page: Page, phase: number) {
  await page.evaluate(() => {
    scene().mini?.takeDamage(999);
  });
  await waitForLog(page, 'king', 'shield off', { phase });
}

/**
 * Beats King Karrot from any point: waits out his intro, then lands a last hit with all six phases
 * counted as done.
 */
export async function defeatKing(page: Page) {
  await waitIntro(page);
  await page.evaluate(() => {
    const boss = scene().boss;
    if (!boss) throw new Error('No King Karrot');
    boss.phase = 6;
    boss.invulnerable = false;
    boss.hp = 1;
    boss.takeDamage(999);
  });
}

/** A safe place for the hero: the floor by the left wall, clear of every item spot. */
export const HOME = { x: 96, y: GROUND_Y - 40 };

/** How far the centre of a standing hero is above the centre of an item on the same surface. */
const STAND_ABOVE_ITEM_PX = 5;

/** Where King Karrot starts, well beyond the reach of a gift thrown from `HOME`. */
const KING_START_X = W - 170;

/**
 * Stands the hero at `HOME`, facing right, with the mini boss `range` px in front. Both bosses stand
 * still, King Karrot far away, because his shield would break a shot. Every hit on the mini boss is
 * recorded for `miniHits`.
 */
export async function standMiniInRange(page: Page, range: number) {
  await page.evaluate(
    ({ home, kingX, ahead }) => {
      const g = scene();
      const { boss: king, mini } = g;
      if (!king || !mini) throw new Error('A boss is missing');
      king.stunnedUntil = mini.stunnedUntil = g.time.now + 999_999;
      // A stun stops a boss only at his next update. On slow frames, a run or a leap under way would
      // carry him tens of pixels before that.
      king.body.setVelocity(0, 0);
      mini.body.setVelocity(0, 0);
      king.setPosition(kingX, king.y);
      mini.setPosition(home.x + ahead, home.y);
      g.player.setPosition(home.x, home.y);
      g.player.body.setVelocity(0, 0);
      g.facing = 1;
      const hits: number[] = [];
      (window as unknown as { __hits: number[] }).__hits = hits;
      const takeDamage = mini.takeDamage.bind(mini);
      mini.takeDamage = (n) => {
        hits.push(n);
        takeDamage(n);
      };
    },
    { home: HOME, kingX: KING_START_X, ahead: range },
  );
  await page.waitForFunction(() => scene().player.body.blocked.down, undefined, {
    timeout: GAME_WAIT_MS,
    polling: 'raf',
  });
}

/** The damage of each hit on the mini boss since `standMiniInRange`, once there are `count`. */
export async function miniHits(page: Page, count: number): Promise<number[]> {
  await page.waitForFunction(
    (n) => (window as unknown as { __hits: number[] }).__hits.length >= n,
    count,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  return page.evaluate(() => [...(window as unknown as { __hits: number[] }).__hits]);
}

/** One of the hero's shots as it was drawn. */
export interface ShotLook {
  key: string;
  tint: number;
  tintMode: number;
}

/**
 * Records the look of every shot the hero throws from now on, as it was on the shot's last frame.
 * A shot is thrown in the scene's update and can hit from the next physics step at the earliest, so
 * each one is seen, however short its life.
 */
export async function recordShotLooks(page: Page) {
  await page.evaluate(() => {
    const looks = new Map<unknown, ShotLook>();
    (window as unknown as { __looks: typeof looks }).__looks = looks;
    scene().events.on('postupdate', () => {
      for (const s of scene().playerShots.getChildren()) {
        looks.set(s, { key: s.texture.key, tint: s.tintTopLeft, tintMode: s.tintMode });
      }
    });
  });
}

/** The shots since `recordShotLooks`, in the order they were thrown. */
export async function shotLooks(page: Page): Promise<ShotLook[]> {
  return page.evaluate(() => [
    ...(window as unknown as { __looks: Map<unknown, ShotLook> }).__looks.values(),
  ]);
}

/**
 * Stands the hero on the waiting item. An item floats lower than the hero's centre when standing, so
 * at its own height the feet are 5 px inside the floor. Phaser pushes a body out from 4 px at most,
 * so the hero would sink through the floor and take the damage of a fall. With `hp`, the life bar is
 * set in the same step, because a hero already on a heal takes it as soon as the bar isn't full.
 */
export async function standOnItem(page: Page, hp?: number) {
  await page.evaluate(
    ({ rise, bar }) => {
      const g = scene();
      const item = g.arenaPickup;
      if (!item) throw new Error('No item is waiting');
      if (bar !== undefined) g.hp = bar;
      (window as unknown as { __item: unknown }).__item = item;
      g.player.setPosition(item.x, item.y - rise);
      g.player.body.setVelocity(0, 0);
    },
    { rise: STAND_ABOVE_ITEM_PX, bar: hp },
  );
}

/**
 * Puts the hero on the waiting item and waits until it is picked up. A heal can't be taken at a
 * full bar, so the bar is emptied to `hp` first.
 */
export async function takeItem(page: Page, hp = 1) {
  await standOnItem(page, hp);
  await page.waitForFunction(
    () => scene().arenaPickup !== (window as unknown as { __item: unknown }).__item,
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  await page.evaluate((home) => {
    scene().player.setPosition(home.x, home.y);
  }, HOME);
}

/** Waits until an item is waiting and returns the log data of its placing. */
export async function waitingItem(page: Page) {
  await page.waitForFunction(() => scene().arenaPickup !== undefined, undefined, {
    timeout: GAME_WAIT_MS,
    polling: 'raf',
  });
  const placed = (await logged(page, 'item placed')).at(-1)?.data;
  if (!placed) throw new Error('No "item placed" entry');
  return placed;
}

/**
 * Takes whatever is waiting until the item from `source` is the one in the arena, and returns its
 * log data. Timed items are random, so one may be in the way.
 */
export async function takeUntil(page: Page, source: string) {
  for (let i = 0; i < 6; i++) {
    const item = await waitingItem(page);
    if (item.source === source) return item;
    await takeItem(page);
  }
  throw new Error(`No item from "${source}" after 6 pickups`);
}
