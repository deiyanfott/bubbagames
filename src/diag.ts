// Diagnostics for bugs that only show on a real device (ADR 0010): listeners that watch a touch
// pass through the browser, Phaser and the touch controls, watchdogs that name the layer that
// lost it, and an on-screen panel switched on by `?diag=1`.
// Everything is in memory. Nothing is stored or sent, and no finger coordinates are read.
import type Phaser from 'phaser';
import { audioState } from './sfx';
import { errorName, log } from './log';
import type { CounterName, LogCategory, LogEntry } from './log';
import type { GameDiagState } from './scenes/GameScene';

/** How often the watchdogs and the panel refresh, in ms. One timer serves both. */
export const TICK_MS = 500;
/** A watchdog condition must hold on this many ticks in a row before it fires. */
export const CONFIRM_TICKS = 2;
/** The panel never shows more than this many lines. */
export const PANEL_MAX_LINES = 24;
/** The panel cuts every line to this many characters. */
export const PANEL_MAX_CHARS = 64;

/** A browser touch count that rose this far above Phaser's or the controls' means a lost touch. */
const MISSED_TOUCHES = 2;
/** How long a finger may stay in the browser's list without any touch event, in ms. */
const GHOST_FINGER_MS = 2000;
/** How long a Phaser slot may be up while the controls still own its finger, in ms. */
const STUCK_OWNER_MS = 500;
/** How long the hero may stay dying, in ms. A death normally takes 1300 ms. */
const STUCK_DYING_MS = 3000;
/** Longest error text kept, split over two data fields because a field holds 60 characters. */
const ERROR_TEXT_MAX = 120;
const ERROR_TEXT_HALF = 60;
/** The overlay scenes that may pause the Game scene. */
const OVERLAYS = ['Pause', 'Puzzle', 'Select'] as const;
/** The scene the panel line always names, running or not. */
const MAIN_SCENE = 'Game';
/** The `scenes` panel line stops here, and ends with `+n` for the scenes cut off. */
const SCENES_LINE_MAX = PANEL_MAX_CHARS - 'scenes '.length;

/**
 * Whether the page was opened with `?diag=1`. Only the exact value `1` counts, and nothing else
 * from the URL is read, shown or stored.
 */
export function isDiagRequested(search: string): boolean {
  return new URLSearchParams(search).get('diag') === '1';
}

/** What the panel and watchdogs know about one Phaser pointer slot. */
export interface SlotInfo {
  readonly id: number;
  readonly isDown: boolean;
  readonly wasTouch: boolean;
  readonly onCanvas: boolean;
  /** Milliseconds since the slot last went down, or null if it never has. */
  readonly sinceDownMs: number | null;
  /** Milliseconds the slot has been seen up, 0 while it is down. */
  readonly upMs: number;
}

/** What one scene is doing, for the panel. */
export interface SceneInfo {
  readonly key: string;
  readonly status: 'running' | 'paused' | 'sleeping' | 'stopped';
  readonly inputOn: boolean;
}

/** Everything the panel and the watchdogs read, as plain data so tests can build it by hand. */
export interface DiagSnapshot {
  readonly build: string;
  readonly upMs: number;
  readonly visible: boolean;
  readonly hasFocus: boolean;
  readonly innerW: number;
  readonly innerH: number;
  readonly rotated: boolean;
  readonly fullscreen: boolean;
  readonly canvasW: number;
  readonly canvasH: number;
  readonly audio: string;
  readonly scenes: readonly SceneInfo[];
  readonly inputManagerOn: boolean;
  readonly touchManagerOn: boolean;
  /** Every browser touchstart, whatever it hit. */
  readonly domTouchStart: number;
  /** Browser touchstarts whose target was the canvas. Taps on the letterbox are not in it. */
  readonly domTouchStartCanvas: number;
  readonly domTouchEnd: number;
  readonly domTouchCancel: number;
  readonly domPointerDown: number;
  readonly domPointerUp: number;
  readonly domPointerCancel: number;
  /** Fingers the browser says are down. */
  readonly touches: number;
  readonly lastTouchTarget: string;
  /** Milliseconds since the last browser touch event of any kind, or null if none yet. */
  readonly sinceTouchEventMs: number | null;
  readonly phaserDown: number;
  readonly phaserOutside: number;
  readonly phaserUp: number;
  readonly phaserGameDown: number;
  readonly sincePhaserDownMs: number | null;
  /** The canvas touchstart count when Phaser last reported a `POINTER_DOWN`. */
  readonly touchStartCanvasAtPhaserDown: number;
  /** The Game scene's down count recorded at the moment the controls last claimed a finger. */
  readonly gameDownAtClaim: number;
  readonly slots: readonly SlotInfo[];
  readonly game: GameDiagState | null;
  /** Milliseconds the hero has been seen dying. 0 when not dying. */
  readonly dyingMs: number;
}

/** The watchdogs. Each reads state and changes nothing. */
export const WATCHDOG_NAMES = [
  'phaserMissed',
  'controlsMissed',
  'stuckOwner',
  'heldNoFinger',
  'stuckSlot',
  'stuckDying',
  'orphanPause',
  'ghostFinger',
] as const;

/** The name of one watchdog. */
export type WatchdogName = (typeof WATCHDOG_NAMES)[number];

/** Which watchdogs are firing, and for how many ticks in a row each condition has held. */
export interface WatchdogState {
  readonly streak: Record<WatchdogName, number>;
  readonly active: Record<WatchdogName, boolean>;
  readonly detail: Record<WatchdogName, string>;
}

/** A watchdog that just fired or just cleared. */
export interface WatchdogChange {
  readonly name: WatchdogName;
  readonly active: boolean;
  readonly detail: string;
}

/**
 * One value per watchdog. Written out in full so the compiler fails here when a watchdog is added
 * and not listed, which an `Object.fromEntries` plus a cast would hide.
 */
function perWatchdog<T>(value: T): Record<WatchdogName, T> {
  return {
    phaserMissed: value,
    controlsMissed: value,
    stuckOwner: value,
    heldNoFinger: value,
    stuckSlot: value,
    stuckDying: value,
    orphanPause: value,
    ghostFinger: value,
  };
}

/** A fresh watchdog state with every watchdog quiet. */
export function createWatchdogState(): WatchdogState {
  return { streak: perWatchdog(0), active: perWatchdog(false), detail: perWatchdog('') };
}

/** The log category each watchdog reports under: the area it is about, not a generic one. */
export const WATCHDOG_CATEGORY: Readonly<Record<WatchdogName, LogCategory>> = {
  phaserMissed: 'pointer',
  controlsMissed: 'touchui',
  stuckOwner: 'touchui',
  heldNoFinger: 'touchui',
  stuckSlot: 'pointer',
  ghostFinger: 'pointer',
  stuckDying: 'life',
  orphanPause: 'scene',
};

/** The slot ids owned by the controls whose Phaser slot has been up for too long. */
function stuckOwners(snap: DiagSnapshot): number[] {
  const owners = snap.game?.controls?.owners ?? [];
  return owners
    .filter((o) => snap.slots.some((s) => s.id === o.id && !s.isDown && s.upMs >= STUCK_OWNER_MS))
    .map((o) => o.id);
}

/**
 * The text each watchdog would show right now, or null when its condition is false. The
 * conditions are in docs/decisions/0010-diagnostics-log.md.
 */
export function watchdogConditions(snap: DiagSnapshot): Record<WatchdogName, string | null> {
  const controls = snap.game?.controls ?? null;
  const stuckIds = stuckOwners(snap);
  const downSlots = snap.slots.filter((s) => s.isDown);
  // Phaser reports a touch that starts on the letterbox as outside, not as a down, so only canvas
  // touches can be missed.
  const phaserLag = snap.domTouchStartCanvas - snap.touchStartCanvasAtPhaserDown;
  const ownedIds = new Set(controls?.owners.map((o) => o.id));
  const ownedDown = downSlots.filter((s) => ownedIds.has(s.id)).length;
  const controlsLag = snap.phaserGameDown - snap.gameDownAtClaim;
  return {
    phaserMissed:
      snap.visible && phaserLag >= MISSED_TOUCHES
        ? `${phaserLag} canvas touches not seen by Phaser (outside ${snap.phaserOutside})`
        : null,
    controlsMissed:
      controls && controlsLag >= MISSED_TOUCHES ? `${controlsLag} downs not claimed` : null,
    stuckOwner: stuckIds.length ? `owner of slot ${stuckIds.join(',')} is up` : null,
    heldNoFinger:
      controls?.held.length && !controls.owners.length
        ? `held ${controls.held.join(',')} with no finger`
        : null,
    stuckSlot:
      snap.touches === 0 && downSlots.some((s) => s.wasTouch)
        ? `slot ${downSlots.map((s) => s.id).join(',')} down, browser has no touches`
        : null,
    stuckDying:
      snap.dyingMs > STUCK_DYING_MS ? `dying for ${(snap.dyingMs / 1000).toFixed(1)}s` : null,
    orphanPause:
      snap.scenes.some((s) => s.key === 'Game' && s.status === 'paused') &&
      !snap.scenes.some((s) => OVERLAYS.some((k) => k === s.key) && s.status === 'running')
        ? 'Game paused with no overlay'
        : null,
    ghostFinger:
      snap.touches > 0 &&
      snap.sinceTouchEventMs !== null &&
      snap.sinceTouchEventMs > GHOST_FINGER_MS &&
      ownedDown < snap.touches
        ? `${snap.touches} touches, ${downSlots.length} slots down, ${ownedDown} owned`
        : null,
  };
}

/**
 * Moves the watchdogs on by one tick and returns the ones that fired or cleared. A condition must
 * hold for CONFIRM_TICKS ticks before it fires, so a state that lasts one frame is ignored. It
 * clears as soon as it stops holding. Mutates `state` (the streaks, flags and detail text), so a
 * caller keeps one `WatchdogState` for the whole session.
 */
export function evaluateWatchdogs(snap: DiagSnapshot, state: WatchdogState): WatchdogChange[] {
  const conditions = watchdogConditions(snap);
  const changes: WatchdogChange[] = [];
  for (const name of WATCHDOG_NAMES) {
    const text = conditions[name];
    if (text !== null) {
      state.streak[name] += 1;
      state.detail[name] = text;
      if (state.streak[name] >= CONFIRM_TICKS && !state.active[name]) {
        state.active[name] = true;
        changes.push({ name, active: true, detail: text });
      }
    } else {
      state.streak[name] = 0;
      if (state.active[name]) {
        state.active[name] = false;
        changes.push({ name, active: false, detail: state.detail[name] });
      }
    }
  }
  return changes;
}

const seconds = (ms: number | null) => (ms === null ? 'never' : `${(ms / 1000).toFixed(1)}s`);
const yesNo = (v: boolean) => (v ? 'yes' : 'no');
const onOff = (v: boolean) => (v ? 'on' : 'off');

/**
 * The `scenes` line: Game always, then every other scene that is running or paused (Title, menus
 * and overlays too), as key and status only. It ends with `+n` when more would pass the limit.
 */
function scenesLine(scenes: readonly SceneInfo[]): string {
  const shown = scenes.filter(
    (s) => s.key === MAIN_SCENE || s.status === 'running' || s.status === 'paused',
  );
  shown.sort((a, b) => Number(b.key === MAIN_SCENE) - Number(a.key === MAIN_SCENE));
  const parts = shown.map((s) => `${s.key}:${s.status}`);
  let line = parts.join(' ');
  let cut = 0;
  while (line.length > SCENES_LINE_MAX && parts.length > 1) {
    parts.pop();
    cut += 1;
    line = `${parts.join(' ')} +${cut}`;
  }
  return `scenes ${line || '-'}`;
}

function slotText(s: SlotInfo): string {
  if (!s.isDown) return `${s.id}:up`;
  return `${s.id}:DOWN${s.onCanvas ? '' : '(off-canvas)'} ${seconds(s.sinceDownMs)}`;
}

function entryText(e: LogEntry): string {
  const data = e.data
    ? ` ${Object.entries(e.data)
        .map(([k, v]) => `${k}=${String(v)}`)
        .join(' ')}`
    : '';
  const flag = e.level === 'error' ? '!' : e.level === 'warn' ? '?' : ' ';
  return `${(e.tMs / 1000).toFixed(1)}${flag}${e.cat} ${e.msg}${data}`;
}

/** The status lines above the log tail. */
function statusLines(snap: DiagSnapshot): string[] {
  const lines = [
    `DIAG ${snap.build} up ${seconds(snap.upMs)} vis:${snap.visible ? 'visible' : 'hidden'} focus:${yesNo(snap.hasFocus)}`,
    `screen ${snap.innerW}x${snap.innerH} rot:${yesNo(snap.rotated)} fs:${yesNo(snap.fullscreen)} canvas ${snap.canvasW}x${snap.canvasH} audio:${snap.audio}`,
    scenesLine(snap.scenes),
    `input mgr:${onOff(snap.inputManagerOn)} touch:${onOff(snap.touchManagerOn)}`,
    `dom ts ${snap.domTouchStart} cv ${snap.domTouchStartCanvas} te ${snap.domTouchEnd} tc ${snap.domTouchCancel} pd ${snap.domPointerDown} pu ${snap.domPointerUp} pc ${snap.domPointerCancel}`,
    `    touches:${snap.touches} last:${snap.lastTouchTarget} ${seconds(snap.sinceTouchEventMs)} ago`,
    `phaser down ${snap.phaserDown} out ${snap.phaserOutside} up ${snap.phaserUp} last ${seconds(snap.sincePhaserDownMs)}`,
    `slots ${snap.slots.map(slotText).join(' ')}`,
  ];
  const c = snap.game?.controls;
  lines.push(
    c
      ? `ctrl owners {${c.owners.map((o) => `${o.id}:${o.control}`).join(',')}} held: ${c.held.join(',') || '-'} claims ${c.claims}`
      : 'ctrl none',
  );
  const g = snap.game;
  lines.push(
    g
      ? `game ${g.map} ${g.level} ${g.hero} lives ${g.lives} hp ${g.hp}/${g.hpMax} dying:${yesNo(g.dying)} done:${yesNo(g.levelDone)}`
      : 'game not running',
  );
  return lines;
}

/**
 * Builds the panel text: status lines, one line per firing watchdog, then the newest log entries
 * with the most recent at the bottom. At most PANEL_MAX_LINES lines of PANEL_MAX_CHARS characters.
 * The three counts on the `dom` and `phaser` lines are the verdict: the layer whose count stops
 * rising while the others keep rising is the one that lost the touch.
 */
export function formatPanel(
  snap: DiagSnapshot,
  state: WatchdogState,
  entries: readonly LogEntry[],
): string[] {
  const lines = statusLines(snap);
  for (const name of WATCHDOG_NAMES) {
    if (state.active[name]) lines.push(`WARN ${name}: ${state.detail[name]}`);
  }
  const room = PANEL_MAX_LINES - lines.length - 1;
  // room is always positive: 10 status lines plus at most 8 watchdog lines leave space in 24.
  lines.push(`--- last ${Math.min(room, entries.length)} ---`);
  for (const e of entries.slice(-room)) lines.push(entryText(e));
  return lines.slice(0, PANEL_MAX_LINES).map((l) => l.slice(0, PANEL_MAX_CHARS));
}

/** Names what a browser event hit without keeping the element. */
function targetKind(target: EventTarget | null): string {
  if (target instanceof HTMLCanvasElement) return 'canvas';
  if (target === document.body) return 'body';
  return 'other';
}

function hasDiagState(
  scene: Phaser.Scene | null,
): scene is Phaser.Scene & { diagState(): GameDiagState } {
  return scene !== null && 'diagState' in scene && typeof scene.diagState === 'function';
}

/** The file name of the running bundle, without its path. */
function buildName(): string {
  return import.meta.url.slice(import.meta.url.lastIndexOf('/') + 1).split('?')[0];
}

/** Cuts an error's text to ERROR_TEXT_MAX characters and splits it over two log fields. */
function errorText(text: string): { m1: string; m2: string } {
  const cut = text.slice(0, ERROR_TEXT_MAX);
  return { m1: cut.slice(0, ERROR_TEXT_HALF), m2: cut.slice(ERROR_TEXT_HALF) };
}

/** Passive, capture-phase listeners on the page. They count and record, and change nothing. */
function installBrowserListeners(track: { touches: number; lastEventMs: number; target: string }) {
  const opts = { capture: true, passive: true } as const;
  const touch = (name: 'touchstart' | 'touchend' | 'touchcancel', counter: CounterName) => {
    window.addEventListener(
      name,
      (e) => {
        log.count(counter);
        track.touches = e.touches.length;
        track.lastEventMs = performance.now();
        track.target = targetKind(e.target);
        if (name === 'touchstart' && track.target === 'canvas') log.count('dom.touchstart.canvas');
        if (name === 'touchcancel') {
          log.warn('dom', 'touchcancel', { touches: e.touches.length, target: track.target });
        } else if (log.on('debug')) {
          log.debug('dom', name, {
            touches: e.touches.length,
            changed: e.changedTouches.length,
            target: track.target,
          });
        }
      },
      opts,
    );
  };
  touch('touchstart', 'dom.touchstart');
  touch('touchend', 'dom.touchend');
  touch('touchcancel', 'dom.touchcancel');
  window.addEventListener(
    'touchmove',
    (e) => {
      // Only the time and count: a moving finger is alive, so it is not a ghost.
      track.touches = e.touches.length;
      track.lastEventMs = performance.now();
    },
    opts,
  );
  const pointer = (
    name: 'pointerdown' | 'pointerup' | 'pointercancel' | 'lostpointercapture',
    counter: CounterName,
  ) => {
    window.addEventListener(
      name,
      (e) => {
        log.count(counter);
        if (log.on('debug')) {
          log.debug('pointer', name, { type: e.pointerType, target: targetKind(e.target) });
        }
      },
      opts,
    );
  };
  pointer('pointerdown', 'dom.pointerdown');
  pointer('pointerup', 'dom.pointerup');
  pointer('pointercancel', 'dom.pointercancel');
  pointer('lostpointercapture', 'dom.lostcapture');
}

/** Page, focus, fullscreen and error events. */
function installPageListeners() {
  document.addEventListener('visibilitychange', () => {
    log.info('page', 'visibilitychange', { state: document.visibilityState });
  });
  window.addEventListener('pagehide', (e) => {
    log.info('page', 'pagehide', { persisted: e.persisted });
  });
  window.addEventListener('pageshow', (e) => {
    log.info('page', 'pageshow', { persisted: e.persisted });
  });
  window.addEventListener('blur', () => {
    log.info('page', 'window blur');
  });
  window.addEventListener('focus', () => {
    log.info('page', 'window focus');
  });
  document.addEventListener('fullscreenchange', () => {
    log.info('screen', 'fullscreenchange', { fullscreen: document.fullscreenElement !== null });
  });
  document.addEventListener('fullscreenerror', () => {
    log.info('screen', 'fullscreenerror', { fullscreen: document.fullscreenElement !== null });
  });
  // A thrown error inside an event handler can stop input handling without a visible crash.
  window.addEventListener('error', (e) => {
    log.error('error', 'window error', {
      ...errorText(e.message),
      file: e.filename.slice(e.filename.lastIndexOf('/') + 1),
      line: e.lineno,
      col: e.colno,
    });
  });
  window.addEventListener('unhandledrejection', (e) => {
    const reason: unknown = e.reason;
    const message = reason instanceof Error ? reason.message : '';
    log.error('error', 'unhandled rejection', { name: errorName(reason), ...errorText(message) });
  });
}

/**
 * Starts diagnostics. In production nothing is installed unless `showPanel` is true (the page
 * was opened with `?diag=1`). A dev build always installs the listeners and watchdogs, and shows
 * the panel only when asked. Call once, after the game is created.
 */
export function startDiagnostics(game: Phaser.Game, showPanel: boolean) {
  if (!showPanel && !import.meta.env.DEV) return;
  if (showPanel) log.setThreshold('debug');

  const track = { touches: 0, lastEventMs: -1, target: '-' };
  // One entry per Phaser pointer slot, sized from the input manager so a change to
  // `activePointers` in main.ts needs no edit here.
  const slotCount = game.input.pointers.length;
  const phaser: PhaserTrack = {
    lastDownMs: -1,
    touchStartCanvasAtDown: 0,
    lastDownAt: new Array<number>(slotCount).fill(0),
  };
  const upSince = new Array<number | null>(slotCount).fill(null);
  let dyingSince: number | null = null;
  const watchdogs = createWatchdogState();

  installBrowserListeners(track);
  installPageListeners();
  hookPhaser(game, phaser);

  const panel = showPanel ? createPanel() : null;

  const tick = () => {
    // Phaser creates its input manager and scenes while it boots, a moment after the constructor.
    if (!game.isBooted) return;
    const now = performance.now();
    const snap = collect(game, track, phaser, upSince, now);
    dyingSince = snap.game?.dying ? (dyingSince ?? now) : null;
    const withDying = { ...snap, dyingMs: dyingSince === null ? 0 : now - dyingSince };
    for (const change of evaluateWatchdogs(withDying, watchdogs)) {
      log.warn(
        WATCHDOG_CATEGORY[change.name],
        change.active ? `watchdog ${change.name}` : `clear ${change.name}`,
        {
          detail: change.detail,
        },
      );
    }
    // The panel never has room for more lines than this, so the rest isn't copied.
    if (panel)
      panel.textContent = formatPanel(withDying, watchdogs, log.tail(PANEL_MAX_LINES)).join('\n');
  };
  window.setInterval(tick, TICK_MS);
}

function createPanel(): HTMLElement {
  const el = document.createElement('pre');
  el.className = 'diag-panel';
  el.setAttribute('aria-hidden', 'true');
  document.body.appendChild(el);
  return el;
}

interface PhaserTrack {
  lastDownMs: number;
  touchStartCanvasAtDown: number;
  lastDownAt: number[];
}

/** Hooks every scene's lifecycle and input events once, so no scene needs its own log calls. */
function hookPhaser(game: Phaser.Game, phaser: PhaserTrack) {
  // Phaser is imported as a type only, so these are the string values of Phaser.Core.Events
  // BLUR, FOCUS, HIDDEN and VISIBLE. Keep them in step if Phaser renames them.
  for (const ev of ['blur', 'focus', 'hidden', 'visible']) {
    game.events.on(ev, () => {
      log.info('page', 'phaser event', { ev });
    });
  }
  let hooked = false;
  const hookScenes = () => {
    if (hooked) return;
    hooked = true;
    for (const scene of game.scene.scenes) hookScene(game, scene, phaser);
  };
  if (game.scene.scenes.length > 0) hookScenes();
  else game.events.once('ready', hookScenes);
}

/**
 * Whether Phaser's touch input manager is on. Phaser types `game.input.touch` as always present,
 * but it is null on a device with no touch support (most laptops and desktops), so read it through
 * a nullable type.
 */
function touchManagerOn(game: Phaser.Game): boolean {
  return isEnabled(game.input.touch);
}

/** Reads `enabled` from a manager that may be null, whatever its declared type says. */
function isEnabled(manager: { enabled: boolean } | null): boolean {
  return manager?.enabled ?? false;
}

function inputFlags(game: Phaser.Game, scene: Phaser.Scene) {
  return {
    key: scene.sys.settings.key,
    gameIn: game.input.enabled,
    sceneIn: scene.input.enabled,
    mgrTouch: touchManagerOn(game),
    mgrMouse: isEnabled(game.input.mouse),
  };
}

function hookScene(game: Phaser.Game, scene: Phaser.Scene, phaser: PhaserTrack) {
  const key = scene.sys.settings.key;
  const events = scene.sys.events;
  const lifecycle = (ev: string, withInput: boolean) => {
    events.on(ev, () => {
      const dataKeys = ev === 'start' ? Object.keys(scene.sys.settings.data).join(',') : '';
      log.info('scene', ev, withInput ? { ...inputFlags(game, scene), data: dataKeys } : { key });
    });
  };
  lifecycle('start', true);
  lifecycle('shutdown', false);
  lifecycle('pause', true);
  lifecycle('resume', true);
  lifecycle('sleep', false);
  lifecycle('wake', false);

  const onDown = (p: Phaser.Input.Pointer) => {
    log.count('phaser.down');
    if (key === 'Game') log.count('phaser.gameDown');
    phaser.lastDownMs = performance.now();
    phaser.touchStartCanvasAtDown = log.counter('dom.touchstart.canvas');
    if (p.id < phaser.lastDownAt.length) phaser.lastDownAt[p.id] = phaser.lastDownMs;
    if (log.on('debug')) {
      log.debug('pointer', 'phaser down', { key, id: p.id, canvas: true });
    }
  };
  const onOutside = (p: Phaser.Input.Pointer) => {
    log.count('phaser.outside');
    if (log.on('debug')) {
      log.debug('pointer', 'phaser outside', { key, id: p.id, canvas: false });
    }
  };
  const onUp = (p: Phaser.Input.Pointer) => {
    log.count('phaser.up');
    if (log.on('debug')) {
      log.debug('pointer', 'phaser up', { key, id: p.id, canceled: p.wasCanceled });
    }
  };
  // A scene's input plugin drops every listener when it shuts down, so attach again at each start.
  const attach = () => {
    const input = scene.input;
    input.off('pointerdown', onDown);
    input.off('pointerdownoutside', onOutside);
    input.off('pointerup', onUp);
    input.off('pointerupoutside', onUp);
    input.on('pointerdown', onDown);
    input.on('pointerdownoutside', onOutside);
    input.on('pointerup', onUp);
    input.on('pointerupoutside', onUp);
  };
  events.on('start', attach);
  if (scene.sys.isActive()) attach();
}

function sceneStatus(game: Phaser.Game, key: string): SceneInfo['status'] {
  if (game.scene.isActive(key)) return 'running';
  if (game.scene.isPaused(key)) return 'paused';
  if (game.scene.isSleeping(key)) return 'sleeping';
  return 'stopped';
}

function collect(
  game: Phaser.Game,
  track: { touches: number; lastEventMs: number; target: string },
  phaser: PhaserTrack,
  upSince: (number | null)[],
  now: number,
): DiagSnapshot {
  const gameScene = game.scene.getScene('Game');
  const state =
    hasDiagState(gameScene) && sceneStatus(game, 'Game') !== 'stopped'
      ? gameScene.diagState()
      : null;
  const slots: SlotInfo[] = game.input.pointers.map((p) => {
    // One guard for both arrays, which are sized from the same pointer list at start.
    const tracked = p.id < upSince.length;
    if (tracked) upSince[p.id] = p.isDown ? null : (upSince[p.id] ?? now);
    const downAt = tracked ? phaser.lastDownAt[p.id] : 0;
    const since = tracked ? upSince[p.id] : null;
    return {
      id: p.id,
      isDown: p.isDown,
      wasTouch: p.wasTouch,
      onCanvas: p.downElement instanceof HTMLCanvasElement,
      sinceDownMs: downAt > 0 ? now - downAt : null,
      upMs: p.isDown || since === null ? 0 : now - since,
    };
  });
  const rect = game.canvas;
  return {
    build: buildName(),
    upMs: now,
    visible: document.visibilityState === 'visible',
    hasFocus: document.hasFocus(),
    innerW: window.innerWidth,
    innerH: window.innerHeight,
    rotated: document.body.classList.contains('rotated'),
    fullscreen: document.fullscreenElement !== null,
    canvasW: Math.round(rect.clientWidth),
    canvasH: Math.round(rect.clientHeight),
    audio: audioState(),
    scenes: game.scene.scenes.map((scene) => {
      const key = scene.sys.settings.key;
      return { key, status: sceneStatus(game, key), inputOn: scene.input.enabled };
    }),
    inputManagerOn: game.input.enabled,
    touchManagerOn: touchManagerOn(game),
    domTouchStart: log.counter('dom.touchstart'),
    domTouchStartCanvas: log.counter('dom.touchstart.canvas'),
    domTouchEnd: log.counter('dom.touchend'),
    domTouchCancel: log.counter('dom.touchcancel'),
    domPointerDown: log.counter('dom.pointerdown'),
    domPointerUp: log.counter('dom.pointerup'),
    domPointerCancel: log.counter('dom.pointercancel'),
    touches: track.touches,
    lastTouchTarget: track.target,
    sinceTouchEventMs: track.lastEventMs < 0 ? null : now - track.lastEventMs,
    phaserDown: log.counter('phaser.down'),
    phaserOutside: log.counter('phaser.outside'),
    phaserUp: log.counter('phaser.up'),
    phaserGameDown: log.counter('phaser.gameDown'),
    sincePhaserDownMs: phaser.lastDownMs < 0 ? null : now - phaser.lastDownMs,
    touchStartCanvasAtPhaserDown: phaser.touchStartCanvasAtDown,
    gameDownAtClaim: log.counter('ctrl.gameDownAtClaim'),
    slots,
    game: state,
    dyingMs: 0,
  };
}
