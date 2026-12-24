// What the bosses say and when (docs/spec/game-design.md, Boss speech). No Phaser here, so it is unit
// tested. `Boss` shows the lines.
import type { BossKind, BossMove } from './bosses';

/** What one boss says, and the move he says it on. */
export interface SpeechPlan {
  /** A move with no warning on his body, so a line never draws the eye from an attack. */
  readonly move: BossMove;
  readonly lines: readonly string[];
  /** Quiet time after he spawns, for a boss who would speak under the world's banner. */
  readonly firstAfterMs: number;
}

/** Every boss that says random lines. The Nutcracker only shouts, because his shout is a warning. */
export const BOSS_SPEECH: Readonly<Partial<Record<BossKind, SpeechPlan>>> = {
  lavaboss: {
    move: 'walk',
    lines: [
      'I RUN HOT TODAY',
      'MIND THE PUDDLES',
      'WHO BROUGHT THE ICE?',
      'MY BELLY IS BUBBLING',
      'I SNEEZE SPARKS',
    ],
    firstAfterMs: 0,
  },
  queen: {
    move: 'shoot',
    lines: [
      'MY HAT OUTRANKS YOU',
      'THIS SNOW IS MY LOOT',
      'YOU OWE ME A SHIP',
      'MY PARROT AIMS BETTER',
      'POLISH MY CANNONS',
    ],
    firstAfterMs: 0,
  },
  stormking: {
    move: 'drift',
    lines: [
      'MY CROWN CRACKLES',
      'FORECAST: ME',
      'YOU FORGOT A RAINCOAT',
      'I KEEP HAIL IN MY SOCKS',
      'CLOUDS BOW TO ME',
    ],
    firstAfterMs: 0,
  },
  empress: {
    move: 'drift',
    lines: [
      'I GLOW, YOU SINK',
      'KEEP OFF MY TENTACLES',
      'THE TIDE WORKS FOR ME',
      'BOW, LITTLE BUBBLE',
      'MY GOWN STINGS',
    ],
    firstAfterMs: 0,
  },
  baboon: {
    move: 'toss',
    lines: [
      'THAT IS MY BRANCH',
      'WHO ATE MY FIGS?',
      'THE TREES VOTED FOR ME',
      'BRUSH MY MANE FIRST',
      'NO SHOES ON MY MOSS',
    ],
    firstAfterMs: 2500,
  },
  karrot: {
    move: 'volley',
    lines: [
      'I HAVE DEEP ROOTS',
      'YOU WOKE MY GARDEN',
      'BOW TO THE TOP LEAF',
      'NO RABBITS ALLOWED',
      'MY CAPE IS FRESH LETTUCE',
      'SOUP IS NOT ON THE MENU',
    ],
    firstAfterMs: 0,
  },
};

/** The longest a random line shows. It goes sooner when the move ends. */
export const LINE_MS = 1600;
/** The least time from the start of one line to the start of the next. */
export const LINE_GAP_MS = 6000;

/** A line's centre is never higher than this, so it stays clear of the boss bar and SPECIAL. */
const LINE_TOP_Y = 128;
/** Space kept between a line and the sides of the screen. */
const LINE_SIDE_PX = 8;

/** Where a line `width` px wide is centred when its boss would have it at `x`, `y`. */
export function linePlace(x: number, y: number, width: number, screenWidth: number) {
  const edge = width / 2 + LINE_SIDE_PX;
  return {
    x: Math.min(screenWidth - edge, Math.max(edge, x)),
    y: Math.max(LINE_TOP_Y, y),
  };
}

/** A random index below `count` that is never `last`. Pass -1 when nothing was said yet. */
export function nextLineIndex(count: number, last: number, random: () => number = Math.random) {
  if (last < 0) return Math.floor(random() * count);
  // One place fewer, then a step over the last line, so the others are equally likely.
  const place = Math.floor(random() * (count - 1));
  return place >= last ? place + 1 : place;
}

/** Decides when one boss speaks and what he says. */
export class BossSpeech {
  private last = -1;
  private quietUntil: number;

  constructor(
    private readonly plan: SpeechPlan,
    spawnedAt: number,
    private readonly random: () => number = Math.random,
  ) {
    this.quietUntil = spawnedAt + plan.firstAfterMs;
  }

  /** The line to show as `move` starts, or undefined to stay quiet. */
  onMove(move: BossMove, now: number): string | undefined {
    if (move !== this.plan.move || now < this.quietUntil) return undefined;
    this.last = nextLineIndex(this.plan.lines.length, this.last, this.random);
    this.hold(now);
    return this.plan.lines[this.last];
  }

  /** Keeps him quiet for a whole gap from now, as after the hero loses a life. */
  hold(now: number) {
    this.quietUntil = now + LINE_GAP_MS;
  }
}
