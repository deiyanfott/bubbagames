// Shared helpers for the gameplay journeys. They read game state through window.__game, which
// only the dev server exposes (see src/main.ts).
import { expect, type Page } from '@playwright/test';
import type Phaser from 'phaser';
import { GROUND_Y, MAP_ORDER, type MapId } from '../../src/constants';
import type { GameScene } from '../../src/scenes/GameScene';

declare global {
  interface Window {
    __game: Phaser.Game;
    /** Scratch state for waitUntilStill. Test use only. */
    __still?: { x: number; count: number };
    /** What noteBannerAtResume saw. Test use only. */
    __banner?: Banner;
  }
}

/** Whether the level name shows, and how faded it is. */
export interface Banner {
  visible: boolean;
  alpha: number;
}

/** The level name on the Game scene. */
export async function levelBanner(page: Page): Promise<Banner> {
  return page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as { banner: Banner };
    return { visible: g.banner.visible, alpha: g.banner.alpha };
  });
}

/**
 * Shows the level name again with a long stay, so it is still up when the test pauses. The name the
 * level opens with fades after 2 s of game time, which a slow machine spends before the pause.
 */
export async function holdLevelBanner(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      banner: { text: string };
      showBanner: (text: string, ms: number) => void;
    };
    g.showBanner(g.banner.text, 600_000);
  });
  await page.waitForFunction(() => {
    const g = window.__game.scene.getScene('Game') as unknown as { banner: Banner };
    return g.banner.visible && g.banner.alpha > 0;
  });
}

/**
 * Notes the level name on the Game scene's next resume, before the game's clock moves on and fades
 * it. Call while the game is paused. The scene's own resume handler is registered first, so it has
 * run by then.
 */
export async function noteBannerAtResume(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      events: { once: (name: string, fn: () => void) => void };
      banner: Banner;
    };
    g.events.once('resume', () => {
      window.__banner = { visible: g.banner.visible, alpha: g.banner.alpha };
    });
  });
}

/** What `noteBannerAtResume` saw, or null if there was no resume. */
export async function bannerAtResume(page: Page): Promise<Banner | null> {
  return page.evaluate(() => window.__banner ?? null);
}

/**
 * Budget for a scene to start. Some scenes start after a game delay plus start-up work (Victory
 * appears 3400 ms of game time after the boss falls), and CI runners are slow. It stays well
 * inside the 60 s Playwright test timeout.
 */
export const SCENE_WAIT_MS = 30_000;

/**
 * Budget for anything the game does on its own clock: a respawn, a hit landing, the hero moving
 * or jumping, a shot appearing, a puzzle's feedback ending, a level change or a frame count.
 * Slow CI runners and the 12x throttle measurement need it, and it stays well inside the 60 s
 * Playwright test timeout.
 */
export const GAME_WAIT_MS = 20_000;

/** Keys of the scenes that are running (paused scenes are left out). */
export async function activeScenes(page: Page): Promise<string[]> {
  return page.evaluate(() => window.__game.scene.getScenes(true).map((s) => s.scene.key));
}

/**
 * Waits until the given scene is running, then a little longer so its key and tap handlers are
 * set up. A player can't press a key in the same frame a scene appears, but a test can.
 */
export async function waitForScene(page: Page, key: string) {
  await page.waitForFunction((k) => window.__game.scene.isActive(k), key, {
    timeout: SCENE_WAIT_MS,
  });
  await page.waitForTimeout(150);
}

/** The parts of the Game scene the journeys check. */
export interface GameSnapshot {
  map: string;
  level: number;
  hero: string;
  hp: number;
  lives: number;
  score: number;
  /** True from losing the last hit point until the respawn. */
  dying: boolean;
  gateSolved: boolean;
  playerX: number;
  bossHp: number | null;
}

/** Reads the Game scene's current state. */
export async function gameSnapshot(page: Page): Promise<GameSnapshot> {
  return page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    return {
      map: g.map,
      level: g.level,
      hero: g.charDef.id,
      hp: g.hp,
      lives: g.lives,
      score: g.score,
      dying: g.dying,
      gateSolved: g.gateSolved,
      playerX: Math.round(g.player.x),
      bossHp: g.boss?.active ? g.boss.hp : null,
    };
  });
}

/** Opens the page, waits for the game, and gives it keyboard focus. */
export async function openGame(page: Page, query = '') {
  await page.goto(`/${query}`);
  await page.waitForFunction(() => window.__game.scene.getScenes(true).length > 0);
  await page.locator('canvas').click({ position: { x: 5, y: 5 } });
}

/** Opens the page on a touch device and waits for the game. No click: taps are the input. */
export async function openTouchGame(page: Page, query = '') {
  await page.goto(`/${query}`);
  await page.waitForFunction(() => window.__game.scene.getScenes(true).length > 0);
}

/** Frames a pressed key stays down, so the game's input read sees it at any frame rate. */
const HELD_FRAMES = 2;

/**
 * Presses a key the way a player does: held across a few frames, so the game sees it even when
 * frames are slow (CI runners draw much more slowly than a laptop). The hold counts frames as well
 * as time. A menu, Pause or Sound key released inside one frame is never seen as pressed, and a
 * throttled page can take longer than the time hold for a single frame.
 */
export async function press(page: Page, key: string) {
  const start = await page.evaluate(() => window.__game.loop.frame);
  await page.keyboard.down(key);
  await page.waitForFunction(
    ([s, n]) => window.__game.loop.frame >= s + n,
    [start, HELD_FRAMES] as const,
    {
      timeout: GAME_WAIT_MS,
    },
  );
  await page.waitForTimeout(120);
  await page.keyboard.up(key);
  await page.waitForTimeout(60);
}

/** Holds a key until something happens in the game, instead of for a fixed time. */
export async function holdUntil(
  page: Page,
  key: string,
  done: () => boolean,
  timeout = GAME_WAIT_MS,
) {
  await page.keyboard.down(key);
  try {
    await page.waitForFunction(done, undefined, { timeout, polling: 100 });
  } finally {
    await page.keyboard.up(key);
  }
}

/** Clears saves and key bindings so every test starts from a fresh browser. */
export async function clearStorage(page: Page) {
  await page.goto('/');
  await page.evaluate(() => {
    localStorage.clear();
  });
}

/** Whether a game action is held, through the keyboard or the touch controls. */
export async function actionHeld(page: Page, action: string): Promise<boolean> {
  return page.evaluate(
    (a) =>
      (
        window.__game.scene.getScene('Game') as unknown as {
          ctl: { isDown: (name: string) => boolean };
        }
      ).ctl.isDown(a),
    action,
  );
}

/** Waits until the hero's x position has not changed for several checks in a row. */
export async function waitUntilStill(page: Page) {
  await page.evaluate(() => {
    delete window.__still;
  });
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as { player: { x: number } };
      const x = Math.round(g.player.x);
      const s = window.__still;
      window.__still = s?.x === x ? { x, count: s.count + 1 } : { x, count: 0 };
      return window.__still.count >= 5;
    },
    undefined,
    { timeout: GAME_WAIT_MS, polling: 100 },
  );
}

/** Waits until the hero has moved right by at least `px` from where it is now. */
export async function waitForMoveRight(page: Page, px: number) {
  const start = (await gameSnapshot(page)).playerX;
  await page.waitForFunction(
    ([x0, d]) =>
      (window.__game.scene.getScene('Game') as unknown as { player: { x: number } }).player.x >
      x0 + d,
    [start, px],
    { timeout: GAME_WAIT_MS },
  );
}

/** Game position of a Title menu row, read from the scene so layout changes don't break tests. */
export async function titleRow(page: Page, key: string): Promise<{ x: number; y: number }> {
  return page.evaluate((k) => {
    const t = window.__game.scene.getScene('Title') as unknown as {
      items: { key: string; text: { x: number; y: number } }[];
    };
    const row = t.items.find((it) => it.key === k);
    if (!row) throw new Error(`No Title row "${k}"`);
    return { x: row.text.x, y: row.text.y };
  }, key);
}

/** A saved game in the shape `src/save.ts` stores. */
export interface SeedSave {
  map: string;
  level: number;
  character: string;
  difficulty?: string;
}

/** Writes a save before the game loads, as if the player had reached that level. */
export async function seedSave(page: Page, save: SeedSave) {
  await page.goto('/');
  await page.evaluate((s) => {
    localStorage.setItem('bubbagames.biomebound.v1', JSON.stringify(s));
  }, save);
}

/** Whether a save is stored. */
export async function hasSave(page: Page): Promise<boolean> {
  // A seeded v1 save counts until the game migrates it to v2.
  return page.evaluate(
    () =>
      localStorage.getItem('bubbagames.biomebound.v2') !== null ||
      localStorage.getItem('bubbagames.biomebound.v1') !== null,
  );
}

/** Centre of the first text in a scene that starts with `prefix`, in game pixels. */
export async function textAt(
  page: Page,
  sceneKey: string,
  prefix: string,
): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([key, start]) => {
      const scene = window.__game.scene.getScene(key);
      for (const o of scene.children.list) {
        if (o.type !== 'Text') continue;
        const t = o as unknown as {
          text: string;
          getBounds: () => { centerX: number; centerY: number };
        };
        if (!t.text.startsWith(start)) continue;
        const b = t.getBounds();
        return { x: b.centerX, y: b.centerY };
      }
      throw new Error(`No text starting "${start}" in ${key}`);
    },
    [sceneKey, prefix] as const,
  );
}

/**
 * Problems with the tap targets in the active scenes: a target smaller than `min` game pixels,
 * one off the 960 by 540 screen, or two that overlap. Only targets a finger can reach count:
 * hidden ones, and ones under a full-screen blocking layer (the RESET prompt's dim layer) are
 * left out.
 */
export async function tapTargetProblems(page: Page, min = 61): Promise<string[]> {
  return page.evaluate((m) => {
    interface Box {
      x: number;
      y: number;
      width: number;
      height: number;
      label: string;
    }
    const problems: string[] = [];
    for (const scene of window.__game.scene.getScenes(true)) {
      let reachable: Box[] = [];
      for (const o of scene.children.list) {
        const obj = o as unknown as {
          type: string;
          visible: boolean;
          input?: { enabled: boolean } | null;
          x: number;
          y: number;
          width: number;
          height: number;
          originX: number;
          originY: number;
        };
        if (!obj.visible || !obj.input?.enabled) continue;
        const left = obj.x - obj.width * obj.originX,
          top = obj.y - obj.height * obj.originY;
        // A full-screen interactive layer takes every tap, so targets drawn before it are
        // unreachable.
        if (left <= 0 && top <= 0 && obj.width >= 960 && obj.height >= 540) {
          reachable = [];
          continue;
        }
        if (obj.type !== 'Zone') continue;
        const label = `${scene.scene.key} ${Math.round(obj.x)},${Math.round(obj.y)}`;
        if (obj.width < m || obj.height < m)
          problems.push(`${label} is ${obj.width}x${obj.height}`);
        if (left < 0 || top < 0 || left + obj.width > 960 || top + obj.height > 540)
          problems.push(`${label} is off screen`);
        reachable.push({ x: left, y: top, width: obj.width, height: obj.height, label });
      }
      reachable.forEach((a, n) => {
        for (const b of reachable.slice(n + 1)) {
          const overlap =
            a.x < b.x + b.width &&
            b.x < a.x + a.width &&
            a.y < b.y + b.height &&
            b.y < a.y + a.height;
          if (overlap) problems.push(`${a.label} overlaps ${b.label}`);
        }
      });
    }
    return problems;
  }, min);
}

/**
 * Waits until the game has drawn `frames` more frames. Use it to show that nothing happened:
 * a frame count holds on a slow CI runner where a fixed time might cover only one or two frames.
 */
export async function waitFrames(page: Page, frames = 10) {
  const start = await page.evaluate(() => window.__game.loop.frame);
  await page.waitForFunction(
    ([s, n]) => window.__game.loop.frame >= s + n,
    [start, frames] as const,
    { timeout: GAME_WAIT_MS },
  );
}

/**
 * The average real time between two frames, in milliseconds, measured over `frames` frames. It
 * counts from the start of one frame to the start of another, after any hold by `E2E_FRAME_MS`.
 */
export async function averageFrameMs(page: Page, frames = 30): Promise<number> {
  return page.evaluate(
    (count) =>
      new Promise<number>((resolve) => {
        const { events } = window.__game;
        let startMs: number | undefined;
        let drawn = 0;
        const onFrame = () => {
          startMs ??= performance.now();
          if (drawn++ < count) return;
          events.off('prestep', onFrame);
          resolve((performance.now() - startMs) / count);
        };
        events.on('prestep', onFrame);
      }),
    frames,
  );
}

/**
 * Waits until the game has run for `ms` more milliseconds of its own clock and drawn at least
 * `minFrames` frames. Use it when the rule under test works on time (a log written at most every
 * 2 s, say), where a frame count covers a different span of game time at every frame rate.
 */
export async function waitGameMs(page: Page, ms: number, minFrames = 10, timeout = GAME_WAIT_MS) {
  const start = await page.evaluate(() => ({
    time: window.__game.loop.time,
    frame: window.__game.loop.frame,
  }));
  await page.waitForFunction(
    ([t, f, span, frames]) =>
      window.__game.loop.time >= t + span && window.__game.loop.frame >= f + frames,
    [start.time, start.frame, ms, minFrames] as const,
    { timeout },
  );
}

/** The Select scene's state the tests check: the highlighted hero, the step and the detail text. */
export async function selectState(
  page: Page,
): Promise<{ index: number; step: string; detail: string }> {
  return page.evaluate(() => {
    const s = window.__game.scene.getScene('Select') as unknown as {
      index: number;
      step: string;
      info: { text: string };
    };
    return { index: s.index, step: s.step, detail: s.info.text };
  });
}

/** Centre of the Select hero card at `index`, read from the scene. */
export async function heroCard(page: Page, index: number): Promise<{ x: number; y: number }> {
  return page.evaluate((i) => {
    const s = window.__game.scene.getScene('Select') as unknown as {
      cards: ({ x: number; y: number } | undefined)[];
    };
    const card = s.cards[i];
    if (!card) throw new Error(`No hero card ${i}`);
    return { x: card.x, y: card.y };
  }, index);
}

/** Centre of a riddle or teaser answer: the right one, or a wrong one. */
export async function puzzleOption(
  page: Page,
  correct: boolean,
): Promise<{ x: number; y: number }> {
  return page.evaluate((right) => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      puzzle: { answer: number };
      optionTexts: { x: number; y: number; width: number }[];
    };
    const n = p.optionTexts.length;
    const option = p.optionTexts[right ? p.puzzle.answer : (p.puzzle.answer + 1) % n];
    return { x: option.x + option.width / 2, y: option.y };
  }, correct);
}

/** The first letter of the hangman word, which is always a right guess. */
export async function hangmanLetter(page: Page): Promise<string> {
  return page.evaluate(
    () => (window.__game.scene.getScene('Puzzle') as unknown as { word: string }).word[0],
  );
}

/**
 * Centre of a hangman key, read from the keyboard itself. Searching texts by first letter would
 * also match the help line or feedback (a word starting with T finds "Tap letters...").
 */
export async function hangmanKey(page: Page, letter: string): Promise<{ x: number; y: number }> {
  return page.evaluate((ch) => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      letterKeys: Map<string, { box: { x: number; y: number } }>;
    };
    const key = p.letterKeys.get(ch);
    if (!key) throw new Error(`No hangman key ${ch}`);
    return { x: key.box.x, y: key.box.y };
  }, letter);
}

/** The Puzzle scene's state that the tests check. */
export async function puzzleState(
  page: Page,
): Promise<{ mistakes: number; guessed: number; feedback: string }> {
  return page.evaluate(() => {
    const p = window.__game.scene.getScene('Puzzle') as unknown as {
      mistakes: number;
      guessed?: Set<string>;
      feedback: { text: string };
    };
    return { mistakes: p.mistakes, guessed: p.guessed?.size ?? 0, feedback: p.feedback.text };
  });
}

/**
 * Budget for a boss to reach a given move. The Driftlight Empress's queue is about 16 s of game
 * time (intro, then eight moves), so this covers one full queue, waiting for the same move to come
 * round a second time, and margin for a slow CI runner. It stays inside the 60 s Playwright test
 * timeout.
 */
export const BOSS_CYCLE_WAIT_MS = 40_000;

/** Keys of the background textures (`bg_<map>_<layer>`) that are in memory, sorted. */
export async function backgroundKeys(page: Page): Promise<string[]> {
  return page.evaluate(() =>
    window.__game.textures
      .getTextureKeys()
      .filter((k) => k.startsWith('bg_'))
      .sort(),
  );
}

/** The three background keys of a map, sorted the way `backgroundKeys` returns them. */
export function bgKeys(...maps: string[]): string[] {
  return maps.flatMap((m) => ['far', 'near', 'sky'].map((layer) => `bg_${m}_${layer}`)).sort();
}

/**
 * Problems with the textures that objects in the active scenes show, including objects inside
 * Containers (the hero cards on the Select scene). It reports two cases: an object showing
 * Phaser's missing-texture placeholder (black and green, key `__MISSING`), and an object whose
 * texture key is no longer in the texture manager, which is a background freed while still shown.
 * Each entry names the scene key, the object type and the texture key. An empty list is the pass.
 */
export async function missingTextures(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    interface Shown {
      type: string;
      texture?: { key: string };
      list?: Shown[];
    }
    const found: string[] = [];
    const check = (sceneKey: string, objects: Shown[]) => {
      for (const o of objects) {
        const key = o.texture?.key;
        if (key !== undefined && (key === '__MISSING' || !window.__game.textures.exists(key))) {
          found.push(`${sceneKey} ${o.type} ${key}`);
        }
        if (o.type === 'Container' && o.list) check(sceneKey, o.list);
      }
    };
    for (const scene of window.__game.scene.getScenes(true)) {
      check(scene.scene.key, scene.children.list);
    }
    return found;
  });
}

/** What the `world art` log entries recorded: the maps kept and how many layers were drawn. */
export interface WorldArtEntry {
  maps: string;
  drawn: number;
  removed: number;
}

/** One entry of the dev diagnostics log, as the page holds it. */
export interface LogEntry {
  level: string;
  msg: string;
  data?: Record<string, unknown>;
}

/** Every entry in the dev diagnostics log (`window.__log`), oldest first. */
export async function logEntries(page: Page): Promise<LogEntry[]> {
  return page.evaluate(() =>
    (window as unknown as { __log: { entries: () => LogEntry[] } }).__log.entries(),
  );
}

/** The `world art` entries in the diagnostics log, oldest first. Counts are textures of any kind. */
export async function worldArtLog(page: Page): Promise<WorldArtEntry[]> {
  return (await logEntries(page))
    .filter((e) => e.msg === 'world art')
    .map((e) => ({
      maps: String(e.data?.maps),
      drawn: Number(e.data?.drawn),
      removed: Number(e.data?.removed),
    }));
}

/** How many textures are marked as belonging to each of these worlds right now. */
export async function worldTextureCount(page: Page, ...maps: string[]): Promise<number> {
  return page.evaluate((wanted) => {
    let count = 0;
    for (const key of window.__game.textures.getTextureKeys()) {
      const world: unknown = Reflect.get(window.__game.textures.get(key).customData, 'world');
      if (typeof world === 'string' && wanted.includes(world)) count++;
    }
    return count;
  }, maps);
}

/**
 * Pixels held by the textures the game made. `backgrounds` is `bg_` keys, `world` is other keys
 * marked with a world, `shared` is the rest except Phaser's `__` keys, and `worlds` is the sorted
 * list of world marks present.
 */
export async function texturePixels(
  page: Page,
): Promise<{ backgrounds: number; world: number; shared: number; worlds: string[] }> {
  return page.evaluate(() => {
    let backgrounds = 0;
    let world = 0;
    let shared = 0;
    const worlds = new Set<string>();
    for (const key of window.__game.textures.getTextureKeys()) {
      // Phaser's own three placeholder textures are not game art.
      if (key.startsWith('__')) continue;
      const texture = window.__game.textures.get(key);
      const source = texture.getSourceImage();
      const pixels = source.width * source.height;
      const value: unknown = Reflect.get(texture.customData, 'world');
      const mark = typeof value === 'string' ? value : undefined;
      if (mark !== undefined) worlds.add(mark);
      if (key.startsWith('bg_')) backgrounds += pixels;
      else if (mark !== undefined) world += pixels;
      else shared += pixels;
    }
    return { backgrounds, world, shared, worlds: [...worlds].sort() };
  });
}

/** Pixels in the three 960 by 540 layers of one world (B1a measurement). */
export const WORLD_BACKGROUND_PIXELS = 1_555_200;

/** Asserts the world art on screen: exactly these backgrounds and no missing textures. */
export async function expectArt(page: Page, keys: string[]) {
  expect(await backgroundKeys(page)).toEqual(keys);
  expect(await missingTextures(page)).toEqual([]);
}

/**
 * Defeats the boss of the current level: waits out its intro (it can't be hurt then), then deals
 * lethal damage. A set-up shortcut that skips the fight.
 */
export async function defeatBoss(page: Page) {
  await page.waitForFunction(
    () =>
      (window.__game.scene.getScene('Game') as unknown as { boss: { state: string } }).boss
        .state !== 'intro',
    undefined,
    { timeout: GAME_WAIT_MS },
  );
  await page.evaluate(() => {
    (
      window.__game.scene.getScene('Game') as unknown as {
        boss: { takeDamage: (n: number) => void };
      }
    ).boss.takeDamage(999);
  });
}

/** One line a boss spoke: every move it showed in, and the box that holds it in every frame. */
export interface SpokenLine {
  text: string;
  moves: string[];
  left: number;
  right: number;
  top: number;
  bottom: number;
  color: string;
  depth: number;
  /** True once it has gone from the screen. */
  over: boolean;
}

/** Records everything the world boss, or King Karrot, says from now on. Checked on every frame. */
export async function recordSpeech(page: Page) {
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as {
      events: { on: (event: string, fn: () => void) => void };
      boss: {
        state: string;
        speech: {
          text: string;
          visible: boolean;
          active: boolean;
          depth: number;
          style: { color: string };
          getBounds: () => { left: number; right: number; top: number; bottom: number };
        };
      };
    };
    const spoken: SpokenLine[] = [];
    (window as unknown as { __spoken: SpokenLine[] }).__spoken = spoken;
    g.events.on('postupdate', () => {
      const { state, speech } = g.boss;
      let line = spoken.at(-1);
      if (!speech.active || !speech.visible) {
        if (line) line.over = true;
        return;
      }
      const { left, right, top, bottom } = speech.getBounds();
      if (!line || line.over) {
        const { text, depth, style } = speech;
        const look = { text, depth, color: style.color };
        line = { ...look, moves: [], left, right, top, bottom, over: false };
        spoken.push(line);
      }
      if (!line.moves.includes(state)) line.moves.push(state);
      line.left = Math.min(line.left, left);
      line.right = Math.max(line.right, right);
      line.top = Math.min(line.top, top);
      line.bottom = Math.max(line.bottom, bottom);
    });
  });
}

/** What `recordSpeech` has recorded so far. */
export async function spokenLines(page: Page): Promise<SpokenLine[]> {
  return page.evaluate(() => (window as unknown as { __spoken: SpokenLine[] }).__spoken);
}

/** Waits until a line has come and gone. */
export async function waitForLine(page: Page) {
  await page.waitForFunction(
    () => (window as unknown as { __spoken: SpokenLine[] }).__spoken.some((l) => l.over),
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
}

/** Waits until the Game scene is on the given map. */
export async function waitForMap(page: Page, map: string) {
  await page.waitForFunction(
    (m) => (window.__game.scene.getScene('Game') as unknown as { map: string }).map === m,
    map,
    { timeout: GAME_WAIT_MS },
  );
}

/**
 * A slow-down setting from the environment, or undefined when it is unset. A value that isn't a
 * number of 1 or more throws, because skipping it would give a green run at full speed.
 */
export function slowDownSetting(name: 'E2E_FRAME_MS' | 'E2E_CPU_THROTTLE'): number | undefined {
  const raw = process.env[name];
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 1)
    throw new Error(`${name} must be a number of 1 or more, not "${raw}".`);
  return value;
}

/**
 * How long the frames took since the last page load, kept while frames are held, by `holdFrames` or
 * `E2E_FRAME_MS`.
 */
interface FrameTimes {
  frames: number;
  totalMs: number;
  longestMs: number;
}

/**
 * The frame times since the last page load as text for the report, or undefined when there are none
 * or the page can't be read. The report shows them only with `E2E_FRAME_MS`.
 */
export async function frameTimesText(page: Page): Promise<string | undefined> {
  if (slowDownSetting('E2E_FRAME_MS') === undefined || page.isClosed()) return undefined;
  // A crashed or closing page can't answer. The error is dropped on purpose, because a note for the
  // report must never decide whether a test passes.
  const times = await page
    .evaluate(() => (window as unknown as { __frameTimes?: FrameTimes }).__frameTimes)
    .catch(() => undefined);
  if (!times?.frames) return undefined;
  const averageMs = Math.round(times.totalMs / times.frames);
  return `average ${averageMs} ms, longest ${Math.round(times.longestMs)} ms`;
}

/** The slowest frames the rules of play are promised for (ADR 0018). */
export const SLOWEST_FRAME_MS = 100;

/**
 * How far below the setting the average may fall (ms). Each hold lasts the full time, but the
 * average reads its own clock a moment later, so a late first reading makes it slightly short.
 */
export const CLOCK_MARGIN_MS = 0.5;

/**
 * Makes every game frame last `frameMs`, the machine's own time included, from the next page load
 * on. A journey calls it before `openGame` to check a rule on slow frames in every run, whatever
 * `E2E_FRAME_MS` says. The longer of the two then counts.
 */
export async function holdFrames(page: Page, frameMs: number) {
  await page.addInitScript((ms) => {
    const wait = setInterval(() => {
      const game = (window as Partial<Window>).__game;
      if (!game?.events) return;
      clearInterval(wait);
      // Counted from the end of the last hold, so the machine's own work is part of the frame. The
      // first frame only starts the count, or the page's start-up would count as a frame.
      let lastMs: number | undefined;
      const times: FrameTimes = { frames: 0, totalMs: 0, longestMs: 0 };
      (window as unknown as { __frameTimes: FrameTimes }).__frameTimes = times;
      game.events.on('prestep', () => {
        if (lastMs === undefined) {
          lastMs = performance.now();
          return;
        }
        while (performance.now() < lastMs + ms);
        const nowMs = performance.now();
        times.frames++;
        times.totalMs += nowMs - lastMs;
        times.longestMs = Math.max(times.longestMs, nowMs - lastMs);
        lastMs = nowMs;
      });
    }, 1);
  }, frameMs);
}

/** Taps that must fall within one frame. */
const TAPS = 3;
/** Tries before the journey gives up on getting that many. */
const MAX_TRIES = 10;
/** Rising faster than this means a jump began (px/s). A tapped jump is cut to 260 at once. */
const RISING_PX_S = 200;

/** Forgets the last tap. A frame of -1 means that no such event arrived. */
async function clearTap(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __tap: Tap }).__tap = {
      downFrame: -1,
      upFrame: -1,
      jumped: false,
      attacked: false,
      usedSpecial: false,
    };
  });
}

/** Notes the frame of each tap event, and the first jump, attack and special since `clearTap`. */
async function watchTaps(page: Page, events: TapEvents) {
  await clearTap(page);
  await page.evaluate(
    ([rising, [down, up]]) => {
      const g = window.__game.scene.getScene('Game') as unknown as GameScene;
      g.nextSpawn = Number.POSITIVE_INFINITY;
      for (const e of g.enemies.getChildren()) e.destroy();
      const w = window as unknown as { __tap: Tap };
      // Capture, so the frame is noted before the game hears the tap.
      window.addEventListener(down, () => (w.__tap.downFrame = window.__game.loop.frame), true);
      window.addEventListener(up, () => (w.__tap.upFrame = window.__game.loop.frame), true);
      g.events.on('postupdate', () => {
        if ((g.player.body?.velocity.y ?? 0) < -rising) w.__tap.jumped = true;
        if (g.attackReadyAt > 0) w.__tap.attacked = true;
        if (g.specialReadyAt > 0) w.__tap.usedSpecial = true;
      });
    },
    [RISING_PX_S, events] as const,
  );
}

/** The browser events that start and end a tap. */
type TapEvents = readonly [down: string, up: string];

interface Tap {
  downFrame: number;
  upFrame: number;
  jumped: boolean;
  attacked: boolean;
  usedSpecial: boolean;
}

/** Stands the hero on the ground at the start of the level with every action ready. */
async function readyHero(page: Page) {
  await page.evaluate((y) => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    g.player.setPosition(200, y).setVelocity(0, 0);
    // Still true from the last step otherwise, and the hero would seem to have landed already.
    (g.player.body as unknown as { blocked: { down: boolean } }).blocked.down = false;
    g.slideUntil = 0;
    g.invulnUntil = g.time.now + 99_999;
  }, GROUND_Y - 60);
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as GameScene;
      return (g.player.body as unknown as { blocked: { down: boolean } }).blocked.down;
    },
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as GameScene;
    g.attackReadyAt = 0;
    g.specialReadyAt = 0;
  });
  await clearTap(page);
}

/**
 * Checks on the slowest frames that every tap which starts and ends within one frame does its action
 * and is then over. Call `holdFrames` with `SLOWEST_FRAME_MS` before the page opens.
 * @param done What each tap must do.
 * @param events The events that start and end the tap.
 * @param tap Sends one tap, as short as it can be.
 */
export async function expectQuickTapsCount(
  page: Page,
  done: 'jumped' | 'attacked' | 'usedSpecial',
  events: TapEvents,
  tap: () => Promise<void>,
) {
  expect(await averageFrameMs(page)).toBeGreaterThanOrEqual(SLOWEST_FRAME_MS - CLOCK_MARGIN_MS);
  await watchTaps(page, events);

  let withinOneFrame = 0;
  for (let i = 0; i < MAX_TRIES && withinOneFrame < TAPS; i++) {
    await readyHero(page);
    await tap();
    await waitFrames(page, 3);
    const seen = await page.evaluate(() => (window as unknown as { __tap: Tap }).__tap);
    // Split over two frames, or never heard.
    if (seen.downFrame !== seen.upFrame || seen.downFrame === -1) continue;
    withinOneFrame++;
    expect(seen[done], `tap ${withinOneFrame}`).toBe(true);
    expect(await actionHeld(page, 'attack'), `attack after tap ${withinOneFrame}`).toBe(false);
  }
  expect(withinOneFrame, 'set-up: taps that fell within one frame').toBe(TAPS);
}

/**
 * Slows the page's CPU when `E2E_CPU_THROTTLE` is set (for example 80), to check by hand that a
 * journey does not depend on a fast frame rate. 80 is the example because 4 did not slow the
 * game enough to show a frame-rate dependency. Does nothing when the variable is unset. The
 * setting stays for the page's later navigations.
 *
 * `E2E_FRAME_MS` (for example 66, about 15 fps) instead makes every game frame take that long, the
 * machine's own time included. A machine that needs longer takes longer. CPU throttling barely
 * changes the frame time, so this is the way to check a journey at a low frame rate, where Phaser's
 * timers can fall a little behind its frame timestamps (ADR 0017).
 *
 * Throws when either variable is set to anything but a number of 1 or more.
 */
export async function throttleCpuFromEnv(page: Page) {
  const frameMs = slowDownSetting('E2E_FRAME_MS');
  const rate = slowDownSetting('E2E_CPU_THROTTLE') ?? 1;
  if (frameMs !== undefined) {
    await holdFrames(page, frameMs);
  }
  if (rate === 1) return;
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate });
}

/** A version 2 save in the shape `src/save.ts` stores. `map` and `level` null means map select. */
export interface SeedSaveV2 {
  character: string;
  difficulty?: string;
  cleared: string[];
  map: string | null;
  level: number | null;
}

/** Writes a version 2 save before the game loads. */
export async function seedSaveV2(page: Page, save: SeedSaveV2) {
  await page.goto('/');
  await page.evaluate((s) => {
    localStorage.setItem(
      'bubbagames.biomebound.v2',
      JSON.stringify({ v: 2, difficulty: 'normal', ...s }),
    );
  }, save);
}

/** The stored version 2 save, parsed, or null when there is none. */
export async function storedSaveV2(page: Page): Promise<Record<string, unknown> | null> {
  const raw = await page.evaluate(() => localStorage.getItem('bubbagames.biomebound.v2'));
  return raw === null ? null : (JSON.parse(raw) as Record<string, unknown>);
}

/** Whether the version 1 key is still in storage. */
export async function hasV1Key(page: Page): Promise<boolean> {
  return page.evaluate(() => localStorage.getItem('bubbagames.biomebound.v1') !== null);
}

/**
 * Map select as the player sees it: the highlighted card, the worlds marked CLEARED, the worlds
 * marked STRONG or WEAK, and the heading line with the hero and difficulty. Cards are matched to
 * their marks by position, so a layout change does not break the tests.
 */
export interface MapSelectView {
  index: number;
  cleared: MapId[];
  strong: MapId[];
  weak: MapId[];
  subtitle: string;
}

export async function mapSelectView(page: Page): Promise<MapSelectView> {
  const raw = await page.evaluate(() => {
    const s = window.__game.scene.getScene('MapSelect') as unknown as {
      index: number;
      frames: { x: number; y: number }[];
      children: { list: { type: string; text?: string; x: number; y: number }[] };
    };
    const nearest = (x: number, y: number) =>
      s.frames.reduce(
        (best, f, i) =>
          Math.hypot(f.x - x, f.y - y) < Math.hypot(s.frames[best].x - x, s.frames[best].y - y)
            ? i
            : best,
        0,
      );
    const texts = s.children.list.filter((o) => o.type === 'Text');
    const marked = (word: string) =>
      texts.filter((t) => t.text === word).map((t) => nearest(t.x, t.y));
    return {
      index: s.index,
      cleared: marked('CLEARED'),
      strong: marked('STRONG'),
      weak: marked('WEAK'),
      subtitle: texts.find((t) => t.y < 100 && t.y > 60)?.text ?? '',
    };
  });
  const names = (list: number[]) => list.map((i) => MAP_ORDER[i]);
  return {
    index: raw.index,
    cleared: names(raw.cleared),
    strong: names(raw.strong),
    weak: names(raw.weak),
    subtitle: raw.subtitle,
  };
}

/** Centre of the map select card for `map`, read from the scene. */
export async function mapCard(page: Page, map: MapId): Promise<{ x: number; y: number }> {
  const index = MAP_ORDER.indexOf(map);
  return page.evaluate((i) => {
    const s = window.__game.scene.getScene('MapSelect') as unknown as {
      frames: ({ x: number; y: number } | undefined)[];
    };
    const f = s.frames[i];
    if (!f) throw new Error(`No map card ${i}`);
    return { x: f.x, y: f.y };
  }, index);
}

/** Moves the map select highlight to `map` with the arrow keys, the way a player does. */
export async function moveToMap(page: Page, map: MapId) {
  const target = MAP_ORDER.indexOf(map);
  const { index } = await mapSelectView(page);
  const COLS = 3;
  if (Math.floor(index / COLS) !== Math.floor(target / COLS)) await press(page, 'ArrowDown');
  const steps = ((((target % COLS) - (index % COLS)) % COLS) + COLS) % COLS;
  for (let i = 0; i < steps; i++) await press(page, 'ArrowRight');
  expect((await mapSelectView(page)).index).toBe(target);
}

/** On map select, highlights `map` and presses Enter, then waits for its level 1. */
export async function startWorld(page: Page, map: MapId) {
  await waitForScene(page, 'MapSelect');
  await moveToMap(page, map);
  await press(page, 'Enter');
  await waitForScene(page, 'Game');
  await waitForMap(page, map);
}

/** The text of a Title menu row, as the player reads it. */
export async function titleRowText(page: Page, rowKey: string): Promise<string> {
  return page.evaluate((k) => {
    const t = window.__game.scene.getScene('Title') as unknown as {
      items: { key: string; text: { text: string } }[];
    };
    const row = t.items.find((it) => it.key === k);
    if (!row) throw new Error(`No Title row "${k}"`);
    return row.text.text;
  }, rowKey);
}

/** Makes localStorage reads and writes throw before the page loads, as blocked storage does. */
export async function blockStorage(page: Page) {
  await page.addInitScript(() => {
    const fail = () => {
      throw new DOMException('blocked', 'SecurityError');
    };
    Storage.prototype.getItem = fail;
    Storage.prototype.setItem = fail;
  });
}

/** Whether the game log has an entry with this category and message and the given data. */
export async function logHas(
  page: Page,
  cat: string,
  msg: string,
  data: Record<string, unknown>,
): Promise<boolean> {
  return page.evaluate(
    ([c, m, d]) =>
      window.__log
        .entries()
        .some(
          (e) =>
            e.cat === c &&
            e.msg === m &&
            Object.entries(d).every(([name, v]) => e.data?.[name] === v),
        ),
    [cat, msg, data] as const,
  );
}

/** Sets the Game scene's score and lives. A set-up shortcut to give a run a known state. */
export async function setRunState(page: Page, state: { score?: number; lives?: number }) {
  await page.evaluate((s) => {
    const g = window.__game.scene.getScene('Game') as unknown as { score: number; lives: number };
    if (s.score !== undefined) g.score = s.score;
    if (s.lives !== undefined) g.lives = s.lives;
  }, state);
}

/** What `spawnWatched` records about one enemy, in the game's own updates and calls. */
export interface WatchedFoe {
  /**
   * Every state it entered up to the first hit, in order, with the game time. `readyAtMs` is the
   * time from which it could act again, as the game had it on entering the state.
   */
  states: { name: string; atMs: number; readyAtMs: number }[];
  /**
   * Each leap or hop up to the first hit: when it left the floor, and whether it went toward the hero.
   * Means nothing for a flyer, which also moves up when it only climbs.
   */
  leaps: { atMs: number; isTowardHero: boolean }[];
  /** The first hit the hero took from anything. */
  hit?: { hp: number; cause: string; state: string; isFoeInAir: boolean };
  /** Each shot fired up to the first hit, with the states the enemy had entered by then. */
  shots: { tex: string; after: string[] }[];
}

/**
 * Spawns one enemy `dx` px right of the hero and `rise` px above the floor, ready to act at once, and
 * makes the hero hittable. The game's own calls do the recording, so a slow page can't miss a short
 * state. The hero is safe again after the first hit, so a second one can't change what is read.
 * With `isHeroSafe` nothing hits the hero, so the recording goes on past the first attack.
 */
export async function spawnWatched(
  page: Page,
  kind: string,
  dx: number,
  rise: number,
  isHeroSafe = false,
) {
  await page.evaluate(
    ([foeKind, offset, y, isSafe]) => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        player: { x: number };
        hp: number;
        invulnUntil: number;
        time: { now: number };
        spawnEnemy: (
          kind: string,
          x: number,
          y: number,
        ) => {
          active: boolean;
          x: number;
          state: string;
          nextAction: number;
          setState2: (s: string, t: number) => void;
          body: { blocked: { down: boolean }; setVelocity: (x: number, y: number) => unknown };
        };
        hurtPlayer: (hits?: number, fromX?: number, cause?: string) => void;
        enemyShot: (...args: unknown[]) => unknown;
      };
      const foe = g.spawnEnemy(foeKind, g.player.x + offset, y);
      foe.nextAction = 0;
      g.invulnUntil = isSafe ? g.time.now + 99_999 : 0;
      const seen: WatchedFoe = { states: [], leaps: [], shots: [] };
      (window as unknown as { __foe: WatchedFoe }).__foe = seen;

      const setState2 = foe.setState2.bind(foe);
      foe.setState2 = (s, t) => {
        if (!seen.hit) seen.states.push({ name: s, atMs: t, readyAtMs: foe.nextAction });
        setState2(s, t);
      };
      const enemyShot = g.enemyShot.bind(g);
      g.enemyShot = (...args) => {
        if (!seen.hit)
          seen.shots.push({ tex: String(args[0]), after: seen.states.map((s) => s.name) });
        return enemyShot(...args);
      };
      const hurtPlayer = g.hurtPlayer.bind(g);
      g.hurtPlayer = (hits, fromX, cause = 'enemy') => {
        const before = g.hp;
        hurtPlayer(hits, fromX, cause);
        if (g.hp >= before || seen.hit) return;
        const isFoeInAir = foe.active && !foe.body.blocked.down;
        seen.hit = { hp: g.hp, cause, state: foe.state, isFoeInAir };
        g.invulnUntil = g.time.now + 99_999;
      };
      const setVelocity = foe.body.setVelocity.bind(foe.body);
      foe.body.setVelocity = (x, y) => {
        // Noted in the call itself, so it has the hop's own game time and a slow page can't miss one.
        if (y < 0 && !seen.hit)
          seen.leaps.push({
            atMs: g.time.now,
            isTowardHero: Math.sign(x) === Math.sign(g.player.x - foe.x),
          });
        return setVelocity(x, y);
      };
    },
    [kind, dx, GROUND_Y - rise, isHeroSafe] as const,
  );
}

/** Waits until the hero is hit, and returns everything `spawnWatched` recorded up to then. */
export async function watchedHit(
  page: Page,
): Promise<WatchedFoe & { hit: NonNullable<WatchedFoe['hit']> }> {
  await page.waitForFunction(
    () => (window as unknown as { __foe: WatchedFoe }).__foe.hit !== undefined,
    undefined,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
  const foe = await page.evaluate(() => (window as unknown as { __foe: WatchedFoe }).__foe);
  if (!foe.hit) throw new Error('No hit was recorded');
  return { ...foe, hit: foe.hit };
}
