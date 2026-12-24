import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { DiagSnapshot, SlotInfo } from './diag';
import type { LogEntry } from './log';
import type { GameDiagState } from './scenes/GameScene';

// diag.ts only imports Phaser as a type, so no Phaser mock is needed. The page and the game are
// small stand-ins in the startDiagnostics tests below.
const diag = await import('./diag');
const { log } = await import('./log');
const {
  CONFIRM_TICKS,
  PANEL_MAX_CHARS,
  PANEL_MAX_LINES,
  WATCHDOG_CATEGORY,
  WATCHDOG_NAMES,
  createWatchdogState,
  evaluateWatchdogs,
  formatPanel,
  isDiagRequested,
  startDiagnostics,
  watchdogConditions,
} = diag;

const slot = (id: number, over: Partial<SlotInfo> = {}): SlotInfo => ({
  id,
  isDown: false,
  wasTouch: true,
  onCanvas: true,
  sinceDownMs: null,
  upMs: 0,
  ...over,
});

const gameState = (over: Partial<GameDiagState> = {}): GameDiagState => ({
  map: 'desert',
  level: 1,
  hero: 'ant',
  lives: 7,
  hp: 7,
  hpMax: 7,
  dying: false,
  levelDone: false,
  controls: { owners: [], held: [], claims: 0 },
  ...over,
});

const quiet = (over: Partial<DiagSnapshot> = {}): DiagSnapshot => ({
  build: 'index-abc.js',
  upMs: 12_300,
  visible: true,
  hasFocus: true,
  innerW: 844,
  innerH: 390,
  rotated: false,
  fullscreen: false,
  canvasW: 693,
  canvasH: 390,
  audio: 'running',
  scenes: [
    { key: 'Game', status: 'running', inputOn: true },
    { key: 'Pause', status: 'stopped', inputOn: true },
  ],
  inputManagerOn: true,
  touchManagerOn: true,
  domTouchStart: 10,
  domTouchStartCanvas: 10,
  domTouchEnd: 10,
  domTouchCancel: 0,
  domPointerDown: 10,
  domPointerUp: 10,
  domPointerCancel: 0,
  touches: 0,
  lastTouchTarget: 'canvas',
  sinceTouchEventMs: 800,
  phaserDown: 10,
  phaserOutside: 0,
  phaserUp: 10,
  phaserGameDown: 10,
  sincePhaserDownMs: 800,
  touchStartCanvasAtPhaserDown: 10,
  gameDownAtClaim: 10,
  slots: [slot(1), slot(2), slot(3), slot(4)],
  game: gameState(),
  dyingMs: 0,
  ...over,
});

const entry = (over: Partial<LogEntry> = {}): LogEntry => ({
  tMs: 1500,
  level: 'info',
  cat: 'scene',
  msg: 'start',
  ...over,
});

describe('isDiagRequested', () => {
  it('turns on for ?diag=1, alone or among other parameters', () => {
    expect(isDiagRequested('?diag=1')).toBe(true);
    expect(isDiagRequested('?map=tundra&diag=1')).toBe(true);
  });

  it.each(['', '?', '?diag=0', '?diag=true', '?diag=', '?diag=11', '?diag=<b>x</b>', '?diagx=1'])(
    'stays off for %j',
    (search) => {
      expect(isDiagRequested(search)).toBe(false);
    },
  );
});

describe('watchdogConditions', () => {
  it('is quiet for a healthy snapshot', () => {
    expect(Object.values(watchdogConditions(quiet())).every((v) => v === null)).toBe(true);
  });

  const cases: [string, Partial<DiagSnapshot>, string][] = [
    [
      'phaserMissed',
      { domTouchStartCanvas: 13, touchStartCanvasAtPhaserDown: 10, phaserOutside: 1 },
      '3 canvas touches not seen by Phaser (outside 1)',
    ],
    ['controlsMissed', { phaserGameDown: 14, gameDownAtClaim: 10 }, '4 downs not claimed'],
    [
      'stuckOwner',
      {
        game: gameState({ controls: { owners: [{ id: 2, control: 'joy' }], held: [], claims: 1 } }),
        slots: [slot(1), slot(2, { upMs: 600 })],
      },
      'slot 2',
    ],
    [
      'heldNoFinger',
      { game: gameState({ controls: { owners: [], held: ['special'], claims: 1 } }) },
      'held special',
    ],
    ['stuckSlot', { slots: [slot(1, { isDown: true })], touches: 0 }, 'slot 1 down'],
    ['stuckDying', { dyingMs: 3500 }, 'dying for 3.5s'],
    [
      'orphanPause',
      {
        scenes: [
          { key: 'Game', status: 'paused', inputOn: true },
          { key: 'Pause', status: 'stopped', inputOn: true },
        ],
      },
      'no overlay',
    ],
    [
      'ghostFinger',
      { touches: 1, sinceTouchEventMs: 2500, slots: [slot(1), slot(2)] },
      '1 touches, 0 slots down, 0 owned',
    ],
  ];

  it.each(cases)('%s fires on its condition', (name, over, text) => {
    const result = watchdogConditions(quiet(over));

    expect(result[name as keyof typeof result]).toContain(text);
    const others = Object.entries(result).filter(([k, v]) => k !== name && v !== null);
    expect(others).toEqual([]);
  });

  it('does not report missed touches while the page is hidden', () => {
    const r = watchdogConditions(quiet({ visible: false, domTouchStartCanvas: 20 }));

    expect(r.phaserMissed).toBeNull();
  });

  it('allows one missed touch before it counts as lost', () => {
    const r = watchdogConditions(
      quiet({ domTouchStartCanvas: 11, phaserGameDown: 11, touchStartCanvasAtPhaserDown: 10 }),
    );

    expect(r.phaserMissed).toBeNull();
    expect(r.controlsMissed).toBeNull();
  });

  it('does not call a held action a stuck one while a finger owns it', () => {
    const controls = { owners: [{ id: 1, control: 'joy' }], held: ['left'], claims: 1 };

    expect(watchdogConditions(quiet({ game: gameState({ controls }) })).heldNoFinger).toBeNull();
  });

  it('keeps a stuck owner quiet while its slot is down or only just up', () => {
    const controls = { owners: [{ id: 2, control: 'joy' }], held: [], claims: 1 };
    const game = gameState({ controls });

    expect(
      watchdogConditions(quiet({ game, slots: [slot(2, { isDown: true })] })).stuckOwner,
    ).toBeNull();
    expect(
      watchdogConditions(quiet({ game, slots: [slot(2, { upMs: 200 })] })).stuckOwner,
    ).toBeNull();
  });

  describe('ghostFinger', () => {
    const owning = (ids: number[]) =>
      gameState({
        controls: { owners: ids.map((id) => ({ id, control: 'joy' })), held: [], claims: 1 },
      });

    it('fires when a touchend was dropped: two touches, two slots down, none owned', () => {
      const slots = [slot(1, { isDown: true }), slot(2, { isDown: true })];

      const r = watchdogConditions(quiet({ touches: 2, sinceTouchEventMs: 2500, slots }));

      expect(r.ghostFinger).toBe('2 touches, 2 slots down, 0 owned');
    });

    it('stays quiet when both touches are down in Phaser and owned by the controls', () => {
      const slots = [slot(1, { isDown: true }), slot(2, { isDown: true })];
      const game = owning([1, 2]);

      const r = watchdogConditions(quiet({ touches: 2, sinceTouchEventMs: 2500, slots, game }));

      expect(r.ghostFinger).toBeNull();
    });

    it('fires when only one of two touches is owned', () => {
      const slots = [slot(1, { isDown: true }), slot(2, { isDown: true })];
      const game = owning([1]);

      const r = watchdogConditions(quiet({ touches: 2, sinceTouchEventMs: 2500, slots, game }));

      expect(r.ghostFinger).toBe('2 touches, 2 slots down, 1 owned');
    });

    it('does not count an owner whose slot is up as an owned slot', () => {
      const game = owning([1]);

      const r = watchdogConditions(
        quiet({ touches: 1, sinceTouchEventMs: 2500, slots: [slot(1)], game }),
      );

      expect(r.ghostFinger).toBe('1 touches, 0 slots down, 0 owned');
    });

    it('fires when the browser has a touch and no Phaser slot is down', () => {
      const r = watchdogConditions(quiet({ touches: 1, sinceTouchEventMs: 2500 }));

      expect(r.ghostFinger).toBe('1 touches, 0 slots down, 0 owned');
    });

    it('stays quiet for a touch event under 2 s ago, and at exactly 2 s', () => {
      const base = { touches: 1 };

      expect(
        watchdogConditions(quiet({ ...base, sinceTouchEventMs: 1500 })).ghostFinger,
      ).toBeNull();
      expect(
        watchdogConditions(quiet({ ...base, sinceTouchEventMs: 2000 })).ghostFinger,
      ).toBeNull();
    });

    it('stays quiet with no touches or before any touch event', () => {
      expect(
        watchdogConditions(quiet({ touches: 0, sinceTouchEventMs: 5000 })).ghostFinger,
      ).toBeNull();
      expect(
        watchdogConditions(quiet({ touches: 1, sinceTouchEventMs: null })).ghostFinger,
      ).toBeNull();
    });
  });

  describe('phaserMissed', () => {
    it('ignores taps on the letterbox: all touchstarts rose, the canvas count did not', () => {
      const r = watchdogConditions(
        quiet({ domTouchStart: 40, domTouchStartCanvas: 10, touchStartCanvasAtPhaserDown: 10 }),
      );

      expect(r.phaserMissed).toBeNull();
    });

    it('fires for two canvas touches with no Phaser down, and names the outside count', () => {
      const r = watchdogConditions(
        quiet({ domTouchStartCanvas: 12, touchStartCanvasAtPhaserDown: 10, phaserOutside: 7 }),
      );

      expect(r.phaserMissed).toBe('2 canvas touches not seen by Phaser (outside 7)');
    });
  });

  describe('controlsMissed', () => {
    it('is measured from the downs counted at the last claim, not from zero', () => {
      const claimed = quiet({ phaserGameDown: 51, gameDownAtClaim: 50 });
      const unclaimed = quiet({ phaserGameDown: 52, gameDownAtClaim: 50 });

      expect(watchdogConditions(claimed).controlsMissed).toBeNull();
      expect(watchdogConditions(unclaimed).controlsMissed).toBe('2 downs not claimed');
    });
  });

  it('reports each watchdog under the category of the area it is about', () => {
    expect(WATCHDOG_CATEGORY).toEqual({
      phaserMissed: 'pointer',
      controlsMissed: 'touchui',
      stuckOwner: 'touchui',
      heldNoFinger: 'touchui',
      stuckSlot: 'pointer',
      ghostFinger: 'pointer',
      stuckDying: 'life',
      orphanPause: 'scene',
    });
  });

  it('does not call a down mouse slot stuck', () => {
    const r = watchdogConditions(quiet({ slots: [slot(0, { isDown: true, wasTouch: false })] }));

    expect(r.stuckSlot).toBeNull();
  });

  it('does not flag a paused Game scene while an overlay runs', () => {
    const r = watchdogConditions(
      quiet({
        scenes: [
          { key: 'Game', status: 'paused', inputOn: true },
          { key: 'Puzzle', status: 'running', inputOn: true },
        ],
      }),
    );

    expect(r.orphanPause).toBeNull();
  });

  it('needs no Game scene for the control watchdogs', () => {
    const r = watchdogConditions(quiet({ game: null, phaserGameDown: 50 }));

    expect(r.controlsMissed).toBeNull();
    expect(r.heldNoFinger).toBeNull();
    expect(r.stuckOwner).toBeNull();
  });
});

describe('evaluateWatchdogs', () => {
  const firing: Record<string, Partial<DiagSnapshot>> = Object.fromEntries([
    ['phaserMissed', { domTouchStartCanvas: 13 }],
    ['controlsMissed', { phaserGameDown: 14 }],
    [
      'stuckOwner',
      {
        game: gameState({
          controls: { owners: [{ id: 2, control: 'joy' }], held: [], claims: 1 },
        }),
        slots: [slot(2, { upMs: 600 })],
      },
    ],
    ['heldNoFinger', { game: gameState({ controls: { owners: [], held: ['left'], claims: 1 } }) }],
    ['stuckSlot', { slots: [slot(1, { isDown: true })] }],
    ['stuckDying', { dyingMs: 4000 }],
    ['orphanPause', { scenes: [{ key: 'Game', status: 'paused', inputOn: true }] }],
    ['ghostFinger', { touches: 2, sinceTouchEventMs: 3000 }],
  ] as const);

  it('has a case for every watchdog', () => {
    expect(Object.keys(firing).sort()).toEqual([...WATCHDOG_NAMES].sort());
  });

  it.each(WATCHDOG_NAMES)('%s fires once after 2 ticks and once on clearing', (name) => {
    const state = createWatchdogState();
    const bad = quiet(firing[name]);
    const changes = [];

    changes.push(evaluateWatchdogs(bad, state));
    changes.push(evaluateWatchdogs(bad, state));
    changes.push(evaluateWatchdogs(bad, state));
    changes.push(evaluateWatchdogs(quiet(), state));
    changes.push(evaluateWatchdogs(quiet(), state));

    expect(CONFIRM_TICKS).toBe(2);
    expect(changes[0]).toEqual([]);
    expect(changes[1]).toHaveLength(1);
    expect(changes[1][0]).toMatchObject({ name, active: true });
    expect(changes[2]).toEqual([]);
    expect(changes[3]).toHaveLength(1);
    expect(changes[3][0]).toMatchObject({ name, active: false });
    expect(changes[3][0].detail).toBe(changes[1][0].detail);
    expect(changes[4]).toEqual([]);
  });

  it('ignores a condition that lasts a single tick', () => {
    const state = createWatchdogState();

    const a = evaluateWatchdogs(quiet({ dyingMs: 4000 }), state);
    const b = evaluateWatchdogs(quiet(), state);
    const c = evaluateWatchdogs(quiet({ dyingMs: 4000 }), state);

    expect([a, b, c]).toEqual([[], [], []]);
  });

  it('reports two watchdogs that fire on the same tick', () => {
    const state = createWatchdogState();
    const bad = quiet({ dyingMs: 4000, domTouchStartCanvas: 15 });

    evaluateWatchdogs(bad, state);
    const names = evaluateWatchdogs(bad, state).map((c) => c.name);

    expect(names.sort()).toEqual(['phaserMissed', 'stuckDying']);
  });
});

describe('formatPanel', () => {
  const lines = (snap = quiet(), entries: LogEntry[] = [], state = createWatchdogState()) =>
    formatPanel(snap, state, entries);

  const fire = (snap: DiagSnapshot) => {
    const state = createWatchdogState();
    evaluateWatchdogs(snap, state);
    evaluateWatchdogs(snap, state);
    return state;
  };

  it('shows the build, screen, scenes, counts and game state', () => {
    const text = lines().join('\n');

    expect(text).toContain('DIAG index-abc.js up 12.3s vis:visible focus:yes');
    expect(text).toContain('screen 844x390 rot:no fs:no canvas 693x390 audio:running');
    expect(text).toContain('scenes Game:running\n');
    expect(text).toContain('dom ts 10 cv 10 te 10 tc 0');
    expect(text).toContain('phaser down 10 out 0 up 10 last 0.8s');
    expect(text).toContain('game desert 1 ant lives 7 hp 7/7');
    expect(text).toContain('ctrl owners {} held: - claims 0');
  });

  it('says so when no game or controls are running', () => {
    const none = lines(quiet({ game: null })).join('\n');
    const desktop = lines(quiet({ game: gameState({ controls: null }) })).join('\n');

    expect(none).toContain('ctrl none');
    expect(none).toContain('game not running');
    expect(desktop).toContain('ctrl none');
  });

  it('writes a held slot with its age, and an off-canvas one', () => {
    const snap = quiet({
      slots: [
        slot(1, { isDown: true, sinceDownMs: 41_200 }),
        slot(2, { isDown: true, onCanvas: false }),
        slot(3),
      ],
    });

    expect(lines(snap).join('\n')).toContain('slots 1:DOWN 41.2s 2:DOWN(off-canvas) never 3:up');
  });

  it('shows a dash when the game has no scenes at all', () => {
    expect(lines(quiet({ scenes: [] }))).toContain('scenes -');
  });

  it('names Game even when it is stopped, so the line is never empty', () => {
    const snap = quiet({ scenes: [{ key: 'Game', status: 'stopped', inputOn: false }] });

    expect(lines(snap)).toContain('scenes Game:stopped');
  });

  it('names the menu scene that is running while Game is stopped', () => {
    const snap = quiet({
      scenes: [
        { key: 'Title', status: 'running', inputOn: true },
        { key: 'Game', status: 'stopped', inputOn: false },
        { key: 'Pause', status: 'stopped', inputOn: false },
      ],
    });

    expect(lines(snap)).toContain('scenes Game:stopped Title:running');
  });

  it('lists running and paused scenes with Game first, and leaves sleeping ones out', () => {
    const snap = quiet({
      scenes: [
        { key: 'Pause', status: 'paused', inputOn: true },
        { key: 'Puzzle', status: 'sleeping', inputOn: true },
        { key: 'Game', status: 'running', inputOn: true },
        { key: 'Select', status: 'stopped', inputOn: false },
      ],
    });

    expect(lines(snap)).toContain('scenes Game:running Pause:paused');
  });

  it('cuts a long scenes line with +n and keeps it inside the panel width', () => {
    const scenes = ['Game', 'TitleScreen', 'SettingsMenu', 'CharacterSelect', 'DifficultyPick'].map(
      (key) => ({ key, status: 'running' as const, inputOn: true }),
    );

    const line = lines(quiet({ scenes })).find((l) => l.startsWith('scenes '));

    expect(line).toMatch(/^scenes Game:running .* \+\d$/);
    expect(line?.length).toBeLessThanOrEqual(PANEL_MAX_CHARS);
    expect(line).not.toContain('DifficultyPick');
  });

  it('puts the newest log entries last, flagged by level', () => {
    const entries = [
      entry({ msg: 'first' }),
      entry({ level: 'warn', cat: 'touchui', msg: 'second', data: { a: 1, b: 'x' } }),
      entry({ level: 'error', cat: 'error', msg: 'third', tMs: 61_000 }),
    ];

    const out = lines(quiet(), entries);

    expect(out.slice(-3)).toEqual([
      '1.5 scene first',
      '1.5?touchui second a=1 b=x',
      '61.0!error third',
    ]);
  });

  it('keeps the most recent entries when there are too many', () => {
    const entries = Array.from({ length: 100 }, (_, i) => entry({ msg: `m${i}` }));

    const out = lines(quiet(), entries);

    expect(out).toHaveLength(PANEL_MAX_LINES);
    expect(out[out.length - 1]).toContain('m99');
    expect(out.join('\n')).not.toContain('m0 ');
  });

  it('stays within 24 lines of 64 characters with long messages and data', () => {
    const long = 'x'.repeat(200);
    const entries = Array.from({ length: 50 }, (_, i) =>
      entry({
        level: i % 2 ? 'warn' : 'error',
        msg: `screen layout w=844 h=390 rotated=false canvasW=693 canvasH=${long}`,
        data: { a: long, b: long, c: 123456789, d: true, e: long, f: 1, g: 2, h: 3 },
      }),
    );
    const everything = quiet({
      domTouchStart: 99,
      phaserGameDown: 99,
      touches: 3,
      sinceTouchEventMs: 9000,
      dyingMs: 9000,
      game: gameState({
        controls: {
          owners: [
            { id: 1, control: 'joy' },
            { id: 2, control: 'special' },
          ],
          held: ['left', 'special', 'attack'],
          claims: 99,
        },
      }),
      scenes: [
        { key: 'Game', status: 'paused', inputOn: true },
        { key: 'Pause', status: 'sleeping', inputOn: false },
        { key: 'Puzzle', status: 'running', inputOn: false },
        { key: 'Select', status: 'paused', inputOn: true },
        { key: 'GameOver', status: 'running', inputOn: true },
      ],
      slots: [1, 2, 3, 4].map((id) => slot(id, { isDown: true, sinceDownMs: 123456.7 })),
    });

    const out = lines(everything, entries, fire(everything));

    expect(out.length).toBeLessThanOrEqual(PANEL_MAX_LINES);
    expect(Math.max(...out.map((l) => l.length))).toBeLessThanOrEqual(PANEL_MAX_CHARS);
    expect(out.some((l) => l.startsWith('WARN '))).toBe(true);
  });

  it('cuts the 844 by 390 layout message that ran past the panel on a phone', () => {
    const msg = 'screen layout w=844 h=390 rotated=false canvasW=693 canvasH=390 extra';

    const out = lines(quiet(), [entry({ cat: 'screen', msg, data: { w: 844, h: 390 } })]);

    const last = out[out.length - 1];
    expect(last).toHaveLength(PANEL_MAX_CHARS);
    expect(last.startsWith(`1.5 screen ${msg}`.slice(0, PANEL_MAX_CHARS))).toBe(true);
  });

  it('shows no log section when the status lines fill the panel', () => {
    const snap = quiet();
    const state = createWatchdogState();
    for (const n of WATCHDOG_NAMES) {
      state.active[n] = true;
      state.detail[n] = 'd';
    }

    const out = formatPanel(snap, state, [entry()]);

    expect(out.length).toBeLessThanOrEqual(PANEL_MAX_LINES);
  });

  describe('verdict for each layer', () => {
    it('Phaser lost it: browser touches rose and Phaser stayed behind', () => {
      const snap = quiet({
        domTouchStart: 15,
        domTouchStartCanvas: 15,
        domTouchEnd: 15,
        touchStartCanvasAtPhaserDown: 10,
      });

      const out = lines(snap, [], fire(snap));

      // The panel cuts a line at 64 characters, so the end of the detail is not shown.
      expect(out).toContain('WARN phaserMissed: 5 canvas touches not seen by Phaser (outside ');
      expect(out.join('\n')).toContain('dom ts 15 cv 15 te 15');
      expect(out.join('\n')).toContain('phaser down 10');
      expect(out.some((l) => l.includes('controlsMissed'))).toBe(false);
    });

    it('controls lost it: Phaser downs rose and the controls claimed none', () => {
      const snap = quiet({
        phaserDown: 16,
        phaserGameDown: 16,
        domTouchStart: 16,
        domTouchStartCanvas: 16,
      });

      const out = lines(snap, [], fire({ ...snap, touchStartCanvasAtPhaserDown: 16 }));

      expect(out).toContain('WARN controlsMissed: 6 downs not claimed');
      expect(out.some((l) => l.includes('phaserMissed'))).toBe(false);
    });

    it('browser lost it: a finger stays down in the browser and no touch event arrives', () => {
      const snap = quiet({ touches: 1, sinceTouchEventMs: 4000 });

      const out = lines(snap, [], fire(snap));

      expect(out).toContain('WARN ghostFinger: 1 touches, 0 slots down, 0 owned');
      expect(out.join('\n')).toContain('touches:1 last:canvas 4.0s ago');
      expect(out.some((l) => l.includes('phaserMissed') || l.includes('controlsMissed'))).toBe(
        false,
      );
    });

    it('shows no warning when every layer is healthy', () => {
      expect(lines().some((l) => l.startsWith('WARN'))).toBe(false);
    });
  });
});

// A small stand-in for the page and for Phaser, enough to run startDiagnostics.
class Emitter {
  handlers = new Map<string, ((...a: unknown[]) => void)[]>();
  on(ev: string, fn: (...a: unknown[]) => void) {
    this.handlers.set(ev, [...(this.handlers.get(ev) ?? []), fn]);
    return this;
  }
  once(ev: string, fn: (...a: unknown[]) => void) {
    return this.on(ev, fn);
  }
  off(ev: string, fn: (...a: unknown[]) => void) {
    this.handlers.set(
      ev,
      (this.handlers.get(ev) ?? []).filter((h) => h !== fn),
    );
    return this;
  }
  emit(ev: string, ...a: unknown[]) {
    for (const h of this.handlers.get(ev) ?? []) h(...a);
  }
  count(ev: string) {
    return (this.handlers.get(ev) ?? []).length;
  }
}

class FakeCanvas {
  clientWidth = 693.4;
  clientHeight = 390;
}

function fakeScene(key: string, withState?: () => GameDiagState, active = true) {
  const events = new Emitter();
  const input = Object.assign(new Emitter(), { enabled: true });
  return {
    sys: { settings: { key, data: { from: 1 } }, events, isActive: () => active },
    input,
    events,
    diagState: withState,
  };
}

function setUpPage() {
  const win = new Emitter() as Emitter & Record<string, unknown>;
  const doc = new Emitter() as Emitter & Record<string, unknown>;
  const panel = { className: '', textContent: '', setAttribute: vi.fn() };
  const body = { appendChild: vi.fn(), classList: { contains: () => false } };
  Object.assign(win, {
    innerWidth: 844,
    innerHeight: 390,
    addEventListener: win.on.bind(win),
    setInterval: (fn: () => void, ms: number) => setInterval(fn, ms),
  });
  Object.assign(doc, {
    addEventListener: doc.on.bind(doc),
    createElement: () => panel,
    body,
    visibilityState: 'visible',
    hasFocus: () => true,
    fullscreenElement: null,
  });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('HTMLCanvasElement', FakeCanvas);
  return { win, doc, panel, body };
}

function fakeGame(scenes: ReturnType<typeof fakeScene>[]) {
  const events = new Emitter();
  const pointers = [0, 1, 2, 3, 4].map((id) => ({
    id,
    isDown: false,
    wasTouch: true,
    downElement: null,
    wasCanceled: false,
  }));
  const statuses = new Map<string, string>(scenes.map((s) => [s.sys.settings.key, 'running']));
  const byKey = (k: string) => scenes.find((s) => s.sys.settings.key === k) ?? scenes[0];
  return {
    events,
    isBooted: true,
    canvas: new FakeCanvas(),
    input: { enabled: true, touch: { enabled: true }, pointers },
    scene: {
      scenes,
      getScene: byKey,
      isActive: (k: string) => statuses.get(k) === 'running',
      isPaused: (k: string) => statuses.get(k) === 'paused',
      isSleeping: (k: string) => statuses.get(k) === 'sleeping',
    },
    statuses,
  };
}

describe('startDiagnostics', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    log.setThreshold('info');
    log.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    log.setThreshold('info');
  });

  const start = (showPanel: boolean, over: { dying?: boolean } = {}) => {
    const page = setUpPage();
    const game = fakeGame(
      ['Game', 'Pause', 'Puzzle', 'Select', 'GameOver'].map((k) =>
        fakeScene(k, k === 'Game' ? () => gameState({ dying: over.dying ?? false }) : undefined),
      ),
    );
    startDiagnostics(game as never, showPanel);
    return { ...page, game };
  };

  it('installs nothing in production without ?diag=1', () => {
    vi.stubEnv('DEV', false);
    const page = setUpPage();
    const scene = fakeScene('Game');
    const game = fakeGame([scene]);

    startDiagnostics(game as never, false);

    expect(page.win.handlers.size).toBe(0);
    expect(page.doc.handlers.size).toBe(0);
    expect(game.events.handlers.size).toBe(0);
    expect(scene.sys.events.handlers.size).toBe(0);
    expect(scene.input.handlers.size).toBe(0);
    expect(page.body.appendChild).not.toHaveBeenCalled();
    expect(log.threshold()).toBe('info');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not touch storage or the network, with ?diag=1 and several ticks', () => {
    const page = setUpPage();
    const storageApi = () => ({
      getItem: vi.fn(),
      setItem: vi.fn(),
      removeItem: vi.fn(),
      clear: vi.fn(),
    });
    const local = storageApi();
    const session = storageApi();
    const fetchSpy = vi.fn();
    const beacon = vi.fn();
    const xhr = vi.fn();
    const socket = vi.fn();
    Object.assign(page.win, { localStorage: local, sessionStorage: session });
    vi.stubGlobal('localStorage', local);
    vi.stubGlobal('sessionStorage', session);
    vi.stubGlobal('fetch', fetchSpy);
    vi.stubGlobal('navigator', { sendBeacon: beacon });
    vi.stubGlobal('XMLHttpRequest', xhr);
    vi.stubGlobal('WebSocket', socket);
    const game = fakeGame([fakeScene('Game', () => gameState())]);

    startDiagnostics(game as never, true);
    page.win.emit('touchstart', { touches: [1], changedTouches: [1], target: new FakeCanvas() });
    page.win.emit('error', { message: 'x', filename: 'a.js', lineno: 1, colno: 1 });
    game.scene.scenes[0].input.emit('pointerdown', { id: 1 });
    vi.advanceTimersByTime(500 * 10);

    for (const api of [local, session]) {
      expect(api.getItem).not.toHaveBeenCalled();
      expect(api.setItem).not.toHaveBeenCalled();
      expect(api.removeItem).not.toHaveBeenCalled();
      expect(api.clear).not.toHaveBeenCalled();
    }
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(beacon).not.toHaveBeenCalled();
    expect(xhr).not.toHaveBeenCalled();
    expect(socket).not.toHaveBeenCalled();
    expect(page.panel.textContent).toContain('DIAG');
  });

  it('installs listeners but no panel in dev without ?diag=1', () => {
    const { win, body } = start(false);

    expect(win.count('touchstart')).toBe(1);
    expect(body.appendChild).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
  });

  it('turns the log to debug and adds a passive panel with ?diag=1', () => {
    const { panel, body } = start(true);

    expect(log.threshold()).toBe('debug');
    expect(body.appendChild).toHaveBeenCalledWith(panel);
    expect(panel.className).toBe('diag-panel');
    expect(panel.setAttribute).toHaveBeenCalledWith('aria-hidden', 'true');
  });

  it('counts browser touches and notes a cancel as a warning', () => {
    const { win } = start(true);
    const touchEvent = { touches: [1], changedTouches: [1], target: null };

    win.emit('touchstart', touchEvent);
    win.emit('touchend', { ...touchEvent, touches: [] });
    win.emit('touchcancel', touchEvent);
    win.emit('touchmove', touchEvent);
    win.emit('pointerdown', { pointerType: 'touch', target: null });
    win.emit('pointerup', { pointerType: 'touch', target: null });
    win.emit('pointercancel', { pointerType: 'touch', target: null });
    win.emit('lostpointercapture', { pointerType: 'touch', target: null });

    expect(log.counter('dom.touchstart')).toBe(1);
    expect(log.counter('dom.touchend')).toBe(1);
    expect(log.counter('dom.touchcancel')).toBe(1);
    expect(log.counter('dom.pointerdown')).toBe(1);
    expect(log.counter('dom.pointerup')).toBe(1);
    expect(log.counter('dom.pointercancel')).toBe(1);
    expect(log.counter('dom.lostcapture')).toBe(1);
    const cancel = log.entries().find((e) => e.msg === 'touchcancel');
    expect(cancel?.level).toBe('warn');
    expect(cancel?.data).toMatchObject({ touches: 1, target: 'other' });
  });

  it('records page, focus, fullscreen and error events', () => {
    const { win, doc } = start(true);

    doc.emit('visibilitychange');
    win.emit('pagehide', { persisted: true });
    win.emit('pageshow', { persisted: false });
    win.emit('blur');
    win.emit('focus');
    doc.emit('fullscreenchange');
    doc.emit('fullscreenerror');
    win.emit('error', {
      message: 'm'.repeat(150),
      filename: 'https://host/assets/index-1.js',
      lineno: 4,
      colno: 9,
    });
    const reason = new Error('r'.repeat(90));
    win.emit('unhandledrejection', { reason });
    win.emit('unhandledrejection', { reason: 'plain' });

    const msgs = log.entries().map((e) => e.msg);
    expect(msgs).toEqual(
      expect.arrayContaining([
        'visibilitychange',
        'pagehide',
        'pageshow',
        'window blur',
        'window focus',
        'fullscreenchange',
        'fullscreenerror',
        'window error',
        'unhandled rejection',
      ]),
    );
    const fsErr = log.entries().find((e) => e.msg === 'fullscreenerror');
    expect(fsErr?.data).toEqual({ fullscreen: false });
    const err = log.entries().find((e) => e.msg === 'window error');
    expect(err?.level).toBe('error');
    expect(err?.data).toEqual({
      m1: 'm'.repeat(60),
      m2: 'm'.repeat(60),
      file: 'index-1.js',
      line: 4,
      col: 9,
    });
    const rej = log.entries().filter((e) => e.msg === 'unhandled rejection');
    expect(rej[0].data).toMatchObject({ name: 'Error', m1: 'r'.repeat(60), m2: 'r'.repeat(30) });
    expect(rej[1].data).toMatchObject({ name: 'string', m1: '' });
  });

  it('mirrors Phaser focus events and each scene lifecycle event', () => {
    const { game } = start(true);
    const scene = game.scene.scenes[0];

    game.events.emit('blur');
    scene.sys.events.emit('start');
    scene.sys.events.emit('pause');
    scene.sys.events.emit('shutdown');
    scene.sys.events.emit('sleep');

    const msgs = log.entries().map((e) => e.msg);
    expect(msgs).toEqual(
      expect.arrayContaining(['phaser event', 'start', 'pause', 'shutdown', 'sleep']),
    );
    const startEntry = log.entries().find((e) => e.msg === 'start');
    expect(startEntry?.data).toMatchObject({ key: 'Game', data: 'from', sceneIn: true });
    expect(startEntry?.data).not.toHaveProperty('scene');
    const shutdown = log.entries().find((e) => e.msg === 'shutdown');
    expect(shutdown?.data).toEqual({ key: 'Game' });
  });

  it('counts Phaser downs, outside downs and ups, and re-attaches at each scene start', () => {
    const { game } = start(true);
    const scene = game.scene.scenes[0];
    const pointer = { id: 1, wasCanceled: false };

    scene.input.emit('pointerdown', pointer);
    scene.input.emit('pointerdownoutside', pointer);
    scene.input.emit('pointerup', pointer);
    scene.input.emit('pointerupoutside', pointer);
    // A scene restart: Phaser drops the input listeners, the start event puts them back.
    scene.input.handlers.clear();
    scene.sys.events.emit('start');
    scene.input.emit('pointerdown', pointer);

    expect(log.counter('phaser.down')).toBe(2);
    expect(log.counter('phaser.gameDown')).toBe(2);
    expect(log.counter('phaser.outside')).toBe(1);
    expect(log.counter('phaser.up')).toBe(2);
    expect(scene.input.count('pointerdown')).toBe(1);
  });

  it('hooks the scenes at the ready event when none exist yet', () => {
    setUpPage();
    const game = fakeGame([]);
    startDiagnostics(game as never, true);
    const scene = fakeScene('Game');
    game.scene.scenes.push(scene);

    game.events.emit('ready');
    scene.input.emit('pointerdown', { id: 1 });

    expect(log.counter('phaser.down')).toBe(1);
  });

  it('refreshes the panel every 500 ms with the status text', () => {
    const { panel } = start(true);

    expect(panel.textContent).toBe('');
    vi.advanceTimersByTime(500);

    expect(panel.textContent).toContain('DIAG ');
    expect(panel.textContent.split('\n').length).toBeLessThanOrEqual(PANEL_MAX_LINES);
    expect(panel.textContent).toContain('canvas 693x390');
  });

  it('fills the panel with the newest entries when there are more than it can show', () => {
    const { panel } = start(true);
    for (let i = 0; i < 30; i++) log.info('boss', `e${i}`);

    vi.advanceTimersByTime(500);

    const lines = panel.textContent.split('\n');
    expect(lines).toHaveLength(PANEL_MAX_LINES);
    expect(lines.at(-1)).toContain('e29');
  });

  it('logs a watchdog once it holds for two ticks, and its clearing', () => {
    const { game } = start(true, { dying: true });

    vi.advanceTimersByTime(500 * 10);
    const fired = log.entries().filter((e) => e.msg === 'watchdog stuckDying');

    expect(fired).toHaveLength(1);
    expect(fired[0].level).toBe('warn');

    game.scene.getScene('Game').diagState = () => gameState({ dying: false });
    vi.advanceTimersByTime(500);
    expect(log.entries().some((e) => e.msg === 'clear stuckDying')).toBe(true);
  });

  it('does nothing on a tick before Phaser has booted', () => {
    const page = setUpPage();
    const game = { ...fakeGame([fakeScene('Game')]), isBooted: false };
    startDiagnostics(game as never, true);

    vi.advanceTimersByTime(1000);

    expect(page.panel.textContent).toBe('');
  });

  it('reads no game state while the Game scene is stopped', () => {
    const { game, panel } = start(true);
    game.statuses.set('Game', 'stopped');

    vi.advanceTimersByTime(500);

    expect(panel.textContent).toContain('game not running');
  });

  it('records nothing below info and still counts, when the log is not at debug', () => {
    // Dev without ?diag=1 and without ?log=debug: counters run, debug entries are skipped.
    const { win, game } = start(false);
    const scene = game.scene.scenes[0];

    win.emit('touchstart', { touches: [1], changedTouches: [1], target: null });
    win.emit('pointerdown', { pointerType: 'touch', target: null });
    scene.input.emit('pointerdown', { id: 1 });
    scene.input.emit('pointerdownoutside', { id: 1 });
    scene.input.emit('pointerup', { id: 1, wasCanceled: false });
    vi.advanceTimersByTime(500);

    expect(log.counter('dom.touchstart')).toBe(1);
    expect(log.counter('phaser.outside')).toBe(1);
    expect(log.entries().filter((e) => e.level === 'debug')).toEqual([]);
  });

  it('names the target of a touch as canvas, body or other', () => {
    const { win, doc } = start(true);
    const on = (target: unknown) => {
      win.emit('touchstart', { touches: [], changedTouches: [], target });
    };

    on(new FakeCanvas());
    on(doc.body);
    on({});

    const targets = log
      .entries()
      .filter((e) => e.msg === 'touchstart')
      .map((e) => e.data?.target);
    expect(targets).toEqual(['canvas', 'body', 'other']);
  });

  it('reports a Phaser slot that is down, with its age and where it started', () => {
    const { game, panel, win } = start(true);
    const scene = game.scene.scenes[0];
    vi.advanceTimersByTime(100);
    win.emit('touchstart', { touches: [1], changedTouches: [1], target: null });
    scene.input.emit('pointerdown', { id: 2 });
    scene.input.emit('pointerdown', { id: 9 });
    Object.assign(game.input.pointers[2], { isDown: true, downElement: new FakeCanvas() });
    Object.assign(game.input.pointers[3], { isDown: true });

    vi.advanceTimersByTime(500);
    const text = panel.textContent;

    expect(text).toMatch(/2:DOWN \d\.\ds/);
    expect(text).toContain('3:DOWN(off-canvas) never');
    expect(text).not.toContain('last never');
  });

  it('measures controls missed from the downs counted at the claim, not at the tick', () => {
    const { game, panel } = start(true);
    const scene = game.scene.scenes[0];
    // The controls claim the finger inside the same Game down, then one more down goes unclaimed.
    scene.input.emit('pointerdown', { id: 1 });
    log.setCounter('ctrl.gameDownAtClaim', log.counter('phaser.gameDown'));
    scene.input.emit('pointerdown', { id: 1 });
    vi.advanceTimersByTime(500 * 4);

    expect(panel.textContent).not.toContain('controlsMissed');

    scene.input.emit('pointerdown', { id: 1 });
    vi.advanceTimersByTime(500 * 3);
    expect(panel.textContent).toContain('WARN controlsMissed: 2 downs not claimed');
  });

  it('fires controls missed when two downs follow a claim before the next tick', () => {
    const { game } = start(true);
    const scene = game.scene.scenes[0];
    scene.input.emit('pointerdown', { id: 1 });
    log.setCounter('ctrl.gameDownAtClaim', log.counter('phaser.gameDown'));
    scene.input.emit('pointerdown', { id: 1 });
    scene.input.emit('pointerdown', { id: 1 });

    vi.advanceTimersByTime(500 * 3);

    const fired = log.entries().find((e) => e.msg === 'watchdog controlsMissed');
    expect(fired).toMatchObject({ cat: 'touchui', level: 'warn' });
  });

  it('fires ghostFinger for a dropped touchend: a touch, a slot down and unowned, quiet 2 s', () => {
    const { game, win } = start(true);
    win.emit('touchstart', { touches: [1], changedTouches: [1], target: new FakeCanvas() });
    Object.assign(game.input.pointers[1], { isDown: true });

    vi.advanceTimersByTime(1500);
    expect(log.entries().some((e) => e.msg === 'watchdog ghostFinger')).toBe(false);
    vi.advanceTimersByTime(2000);

    const fired = log.entries().find((e) => e.msg === 'watchdog ghostFinger');
    expect(fired).toMatchObject({ cat: 'pointer', level: 'warn' });
    expect(fired?.data).toEqual({ detail: '1 touches, 1 slots down, 0 owned' });
  });

  it('raises no phaserMissed for taps on the letterbox', () => {
    const { win } = start(true);

    for (let i = 0; i < 5; i++) {
      win.emit('touchstart', { touches: [1], changedTouches: [1], target: {} });
      win.emit('touchend', { touches: [], changedTouches: [1], target: {} });
    }
    vi.advanceTimersByTime(500 * 6);

    expect(log.counter('dom.touchstart')).toBe(5);
    expect(log.counter('dom.touchstart.canvas')).toBe(0);
    expect(log.entries().some((e) => e.msg.includes('phaserMissed'))).toBe(false);
  });

  it('raises phaserMissed for two canvas touches Phaser never saw', () => {
    const { win } = start(true);

    for (let i = 0; i < 2; i++) {
      win.emit('touchstart', { touches: [1], changedTouches: [1], target: new FakeCanvas() });
      win.emit('touchend', { touches: [], changedTouches: [1], target: new FakeCanvas() });
    }
    vi.advanceTimersByTime(500 * 3);

    const fired = log.entries().find((e) => e.msg === 'watchdog phaserMissed');
    expect(fired).toMatchObject({ cat: 'pointer' });
    expect(fired?.data).toEqual({ detail: '2 canvas touches not seen by Phaser (outside 0)' });
  });

  it('shows the running menu scene on the scenes line while Game is stopped', () => {
    const page = setUpPage();
    const game = fakeGame([fakeScene('Game'), fakeScene('Title')]);
    game.statuses.set('Game', 'stopped');
    startDiagnostics(game as never, true);

    vi.advanceTimersByTime(500);

    expect(page.panel.textContent).toContain('scenes Game:stopped Title:running');
  });

  it('puts the diag lines inside 64 characters and the dom line shows the canvas count', () => {
    const { win, panel } = start(true);
    win.emit('touchstart', { touches: [1], changedTouches: [1], target: new FakeCanvas() });
    win.emit('touchstart', { touches: [1], changedTouches: [1], target: {} });

    vi.advanceTimersByTime(500);

    const lines = panel.textContent.split('\n');
    expect(lines.some((l) => l.startsWith('dom ts 2 cv 1 '))).toBe(true);
    expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(PANEL_MAX_CHARS);
  });

  it('logs the stuckDying watchdog under the life category', () => {
    start(true, { dying: true });

    vi.advanceTimersByTime(500 * 10);

    expect(log.entries().find((e) => e.msg === 'watchdog stuckDying')?.cat).toBe('life');
  });

  it('shows paused and sleeping scenes and tolerates a Game scene with no diagState', () => {
    const page = setUpPage();
    const game = fakeGame([fakeScene('Game'), fakeScene('Pause'), fakeScene('Puzzle')]);
    game.statuses.set('Pause', 'paused');
    game.statuses.set('Puzzle', 'sleeping');
    startDiagnostics(game as never, true);

    vi.advanceTimersByTime(500);

    expect(page.panel.textContent).toContain('Game:running Pause:paused');
    expect(page.panel.textContent).not.toContain('Puzzle');
    expect(page.panel.textContent).toContain('game not running');
  });

  it('shows a pointer that appeared after start without tracking its age', () => {
    const { game, panel } = start(true);
    // The tracking arrays are sized from the pointer list at start, so a later extra pointer is
    // shown as a slot but has no age to track.
    game.input.pointers.push({
      id: 9,
      isDown: false,
      wasTouch: true,
      downElement: null,
      wasCanceled: false,
    });

    vi.advanceTimersByTime(500);

    expect(panel.textContent).toContain('9:up');
  });

  it('records no counter value while the log is off', () => {
    log.setThreshold('off');

    log.setCounter('ctrl.gameDownAtClaim', 5);

    expect(log.counter('ctrl.gameDownAtClaim')).toBe(0);
  });

  it('shows a hidden page', () => {
    const page = setUpPage();
    page.doc.visibilityState = 'hidden';
    startDiagnostics(fakeGame([fakeScene('Game')]) as never, true);

    vi.advanceTimersByTime(500);

    expect(page.panel.textContent).toContain('vis:hidden');
  });

  it('hooks scenes only once however often ready fires, and waits for a scene to start', () => {
    setUpPage();
    const game = fakeGame([]);
    startDiagnostics(game as never, true);
    const scene = fakeScene('Game', undefined, false);
    game.scene.scenes.push(scene);

    game.events.emit('ready');
    game.events.emit('ready');
    expect(scene.input.count('pointerdown')).toBe(0);
    scene.sys.events.emit('start');

    expect(scene.input.count('pointerdown')).toBe(1);
    expect(scene.sys.events.count('start')).toBe(2);
  });

  it('counts a down in a scene other than Game without counting it for the controls', () => {
    const { game } = start(true);
    const pause = game.scene.getScene('Pause');

    pause.input.emit('pointerdown', { id: 1 });

    expect(log.counter('phaser.down')).toBe(1);
    expect(log.counter('phaser.gameDown')).toBe(0);
  });

  // Regression: Phaser leaves game.input.touch null on a device with no touch support, and diag.ts
  // once read game.input.touch.enabled unguarded (inputFlags and collect). That threw on every
  // laptop or desktop in dev, and with ?diag=1 in production. It now reads it through a null guard.
  it('copes with a game that has no touch input manager (laptops and desktops)', () => {
    const page = setUpPage();
    const game = fakeGame([fakeScene('Game')]);
    game.input.touch = null as never;
    startDiagnostics(game as never, true);

    game.scene.scenes[0].sys.events.emit('start');
    vi.advanceTimersByTime(500);

    expect(page.panel.textContent).toContain('DIAG');
  });
});
