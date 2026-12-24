// An in-memory diagnostics log. See docs/decisions/0010-diagnostics-log.md.
// It never touches storage or the network and holds no finger coordinates, so a screenshot of
// the on-screen panel is the only way its contents leave the device. This is the only file
// allowed to call `console.info` and `console.debug`.

/** Severity of an entry, most serious first. */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

/** The lowest severity that is recorded, or `off` to record nothing. */
export type LogThreshold = LogLevel | 'off';

/** Where an entry came from. */
export type LogCategory =
  | 'dom'
  | 'pointer'
  | 'touchui'
  | 'scene'
  | 'life'
  | 'page'
  | 'screen'
  | 'save'
  | 'audio'
  | 'error'
  | 'level'
  | 'boss'
  | 'reef'
  | 'swim'
  | 'forest'
  | 'candy'
  | 'king';

/** A value an entry may hold. Nothing nested, so an entry can't carry an object by accident. */
export type LogValue = number | boolean | string;

/** The extra fields of an entry: at most 8 keys, each string cut to 60 characters. */
export type LogData = Readonly<Record<string, LogValue>>;

/** One recorded event. `tMs` is whole milliseconds since the page loaded. */
export interface LogEntry {
  readonly tMs: number;
  readonly level: LogLevel;
  readonly cat: LogCategory;
  readonly msg: string;
  readonly data?: LogData;
}

/** Events too frequent to record one by one. Each is a fixed number, so counting allocates nothing. */
export type CounterName =
  | 'dom.touchstart'
  | 'dom.touchstart.canvas'
  | 'dom.touchend'
  | 'dom.touchcancel'
  | 'dom.pointerdown'
  | 'dom.pointerup'
  | 'dom.pointercancel'
  | 'dom.lostcapture'
  | 'phaser.down'
  | 'phaser.outside'
  | 'phaser.up'
  | 'phaser.gameDown'
  | 'ctrl.claim'
  | 'ctrl.gameDownAtClaim';

/** How many entries the ring buffer keeps (about 40 KB). */
export const LOG_CAPACITY = 400;
/** Longest string kept in an entry's data. */
export const LOG_STRING_MAX = 60;
/** Most keys kept in an entry's data. */
export const LOG_KEYS_MAX = 8;

const RANK: Readonly<Record<LogThreshold, number>> = {
  off: 0,
  error: 1,
  warn: 2,
  info: 3,
  debug: 4,
};

interface Slot {
  tMs: number;
  level: LogLevel;
  cat: LogCategory;
  msg: string;
  data: LogData | undefined;
}

// Preallocated, so recording an entry reuses a slot instead of growing the heap.
const slots: Slot[] = Array.from({ length: LOG_CAPACITY }, () => ({
  tMs: 0,
  level: 'info',
  cat: 'scene',
  msg: '',
  data: undefined,
}));
let head = 0;
let size = 0;

const counters: Record<CounterName, number> = {
  'dom.touchstart': 0,
  'dom.touchstart.canvas': 0,
  'dom.touchend': 0,
  'dom.touchcancel': 0,
  'dom.pointerdown': 0,
  'dom.pointerup': 0,
  'dom.pointercancel': 0,
  'dom.lostcapture': 0,
  'phaser.down': 0,
  'phaser.outside': 0,
  'phaser.up': 0,
  'phaser.gameDown': 0,
  'ctrl.claim': 0,
  'ctrl.gameDownAtClaim': 0,
};

/** Production records nothing until `?diag=1` turns it on. Dev records from `info` up. */
function initialThreshold(): LogThreshold {
  if (!import.meta.env.DEV) return 'off';
  const wantsDebug =
    typeof window !== 'undefined' &&
    'location' in window &&
    new URLSearchParams(window.location.search).get('log') === 'debug';
  return wantsDebug ? 'debug' : 'info';
}

let thresholdName = initialThreshold();
let rank = RANK[thresholdName];

/** Copies `data`, cutting strings and dropping keys beyond the limits. */
function clean(data: LogData): LogData {
  const out: Record<string, LogValue> = {};
  let n = 0;
  for (const key of Object.keys(data)) {
    if (n === LOG_KEYS_MAX) break;
    const v = data[key];
    out[key] = typeof v === 'string' ? v.slice(0, LOG_STRING_MAX) : v;
    n += 1;
  }
  return out;
}

/** Mirrors an entry to the browser console. Vite removes this from production builds. */
function mirror(level: LogLevel, cat: LogCategory, msg: string, data: LogData | undefined) {
  const args: unknown[] = [`[${cat}] ${msg}`];
  if (data) args.push(data);
  if (level === 'error') console.error(...args);
  else if (level === 'warn') console.warn(...args);
  else if (level === 'info') console.info(...args);
  else console.debug(...args);
}

function record(level: LogLevel, cat: LogCategory, msg: string, data?: LogData) {
  const slot = slots[head];
  slot.tMs = Math.round(performance.now());
  slot.level = level;
  slot.cat = cat;
  slot.msg = msg;
  slot.data = data ? clean(data) : undefined;
  head = (head + 1) % LOG_CAPACITY;
  if (size < LOG_CAPACITY) size += 1;
  if (import.meta.env.DEV) mirror(level, cat, msg, slot.data);
}

/**
 * The name of a caught value, for the log. Browsers throw a `DOMException` for blocked storage
 * or audio, and its name says which call failed. The message may hold detail we don't log.
 */
export function errorName(e: unknown): string {
  return e instanceof Error ? e.name : typeof e;
}

/** The diagnostics log. Every method returns after one comparison when its level is off. */
export const log = {
  /** Records an error. `data` is copied, so a caller may reuse its object. */
  error(cat: LogCategory, msg: string, data?: LogData) {
    if (rank >= RANK.error) record('error', cat, msg, data);
  },
  /** Records a warning: something that should not happen but the game carries on. */
  warn(cat: LogCategory, msg: string, data?: LogData) {
    if (rank >= RANK.warn) record('warn', cat, msg, data);
  },
  /** Records a normal event, such as a scene change or a death. */
  info(cat: LogCategory, msg: string, data?: LogData) {
    if (rank >= RANK.info) record('info', cat, msg, data);
  },
  /** Records a frequent or detailed event. Wrap the call in `if (log.on('debug'))` in busy paths. */
  debug(cat: LogCategory, msg: string, data?: LogData) {
    if (rank >= RANK.debug) record('debug', cat, msg, data);
  },
  /** True when an entry at `level` would be recorded. Lets a caller skip building `data`. */
  on(level: LogLevel): boolean {
    return rank >= RANK[level];
  },
  /** Adds one to a counter. Does nothing while the log is off. */
  count(name: CounterName) {
    if (rank > 0) counters[name] += 1;
  },
  /** Sets a counter to a value, for a reading taken at one moment. Does nothing while off. */
  setCounter(name: CounterName, value: number) {
    if (rank > 0) counters[name] = value;
  },
  /** The current value of a counter. */
  counter(name: CounterName): number {
    return counters[name];
  },
  /** Changes the threshold. Diagnostics call this once when `?diag=1` is present. */
  setThreshold(t: LogThreshold) {
    thresholdName = t;
    rank = RANK[t];
  },
  /** The current threshold. */
  threshold(): LogThreshold {
    return thresholdName;
  },
  /** A copy of the recorded entries, oldest first, for the panel, tests and `window.__log`. */
  entries(): LogEntry[] {
    return log.tail(size);
  },
  /** A copy of the newest `n` entries, oldest first, for callers that show only a few. */
  tail(n: number): LogEntry[] {
    const out: LogEntry[] = [];
    const start = size < LOG_CAPACITY ? 0 : head;
    for (let i = Math.max(0, size - n); i < size; i++) {
      const s = slots[(start + i) % LOG_CAPACITY];
      out.push({ tMs: s.tMs, level: s.level, cat: s.cat, msg: s.msg, data: s.data });
    }
    return out;
  },
  /** Empties the buffer and zeroes the counters. For tests and the dev console. */
  clear() {
    head = 0;
    size = 0;
    for (const name of Object.keys(counters) as CounterName[]) counters[name] = 0;
  },
};
