import { afterEach, describe, expect, it } from 'vitest';
import { BOSS_LEVEL, GROUND_Y, HP_MAX, MAP_ORDER, T, W, type MapId } from '../constants';
import { buildLevel } from './level';
import { log } from '../log';
import {
  FLOOR_EDGE_PX,
  HERO_GAP_X_PX,
  HERO_GAP_Y_PX,
  ITEM_GAP_PX,
  TIMED_ITEM_FIRST_MS,
  TIMED_ITEM_GAP_MAX_MS,
  TIMED_ITEM_GAP_MIN_MS,
  TIMED_ITEM_MAX_WAITING,
  timedGapMs,
  timedItemKind,
  arenaItemSpot,
  kingLog,
  KING_HP,
  KING_PHASE_PERCENTS,
  MINI_HP,
  MINI_QUEUES,
  bossWorld,
  crossesHalf,
  farWallX,
  healedHp,
  hitKing,
  miniOrder,
  phaseThreshold,
  placesRainbow,
  rootWarnMs,
  rootXs,
  shotCount,
  stopsAtKing,
} from './king';

describe("King Karrot's health", () => {
  it('has 195 hp and his mini bosses 26', () => {
    expect([KING_HP, MINI_HP]).toEqual([195, 26]);
  });

  it('starts the phases at 166, 137, 108, 78, 49 and 20 hp', () => {
    const thresholds = KING_PHASE_PERCENTS.map((_, i) => phaseThreshold(KING_HP, i));

    expect(thresholds).toEqual([166, 137, 108, 78, 49, 20]);
  });

  it('takes 7.5 from a 10 hp hit', () => {
    expect(hitKing(195, 10, KING_HP, 0)).toEqual({ hp: 187.5, startsPhase: false });
  });

  it.each([0, 1, 2, 3, 4, 5])('stops a huge hit at the threshold of phase index %i', (i) => {
    const hit = hitKing(phaseThreshold(KING_HP, i) + 1, 999, KING_HP, i);

    expect(hit).toEqual({ hp: phaseThreshold(KING_HP, i), startsPhase: true });
  });

  it('starts a phase on a hit that lands exactly on its threshold', () => {
    expect(hitKing(172, 8, KING_HP, 0)).toEqual({ hp: 166, startsPhase: true });
  });

  it('can be beaten once all six phases have started', () => {
    const hit = hitKing(20, 999, KING_HP, 6);

    expect(hit.hp).toBeLessThanOrEqual(0);
    expect(hit.startsPhase).toBe(false);
  });

  it('crosses half health only once', () => {
    expect(crossesHalf(108, 97, KING_HP)).toBe(true);
    expect(crossesHalf(97, 90, KING_HP)).toBe(false);
    expect(crossesHalf(120, 108, KING_HP)).toBe(false);
  });
});

describe('mini bosses', () => {
  it('come in the order the worlds were cleared', () => {
    const cleared: MapId[] = ['candy', 'desert', 'coral', 'cloud', 'forest', 'tundra'];

    expect(miniOrder(cleared)).toEqual([
      'nutcracker',
      'lavaboss',
      'empress',
      'stormking',
      'baboon',
      'queen',
    ]);
  });

  it('fill in the rest in map order when the dev URL starts with fewer cleared', () => {
    expect(miniOrder(['coral'])).toEqual([
      'empress',
      'lavaboss',
      'queen',
      'stormking',
      'baboon',
      'nutcracker',
    ]);
  });

  it.each(MAP_ORDER)('know that the boss of %s comes from it', (map) => {
    expect(bossWorld(miniOrder([map])[0])).toBe(map);
  });

  it('give King Karrot his own world', () => {
    expect(bossWorld('karrot')).toBe('king');
  });

  it('keep only their two moves, in order', () => {
    expect(MINI_QUEUES).toEqual({
      lavaboss: ['throw', 'walk'],
      queen: ['dash', 'shoot'],
      stormking: ['drift', 'bolts'],
      empress: ['drift', 'pulse'],
      baboon: ['toss', 'pound'],
      nutcracker: ['run', 'crack'],
    });
  });

  it('fire half the full count, rounded up, even when a full boss would rage', () => {
    expect(shotCount(3, 5, true, true)).toBe(2);
    expect(shotCount(3, 5, true, false)).toBe(5);
    expect(shotCount(3, 5, false, false)).toBe(3);
  });

  it('appear by the wall farther from the hero', () => {
    expect(farWallX(W / 2 - 1)).toBe(W - 100);
    expect(farWallX(W / 2)).toBe(100);
  });
});

describe('roots', () => {
  it("bursts 3 roots, the first at the hero's x, and 5 in rage", () => {
    expect(rootXs(false, 300, () => 0.5)).toEqual([300, W / 2, W / 2]);
    expect(rootXs(true, 300)).toHaveLength(5);
  });

  it('warns for 800 ms plus 150 ms a root', () => {
    expect([0, 1, 4].map(rootWarnMs)).toEqual([800, 950, 1400]);
  });
});

describe('heals and rainbows', () => {
  it('adds 6 hp with a small heal, capped at a full bar', () => {
    expect(healedHp('heal', 4)).toBe(10);
    expect(healedHp('heal', 11)).toBe(HP_MAX);
  });

  it('refills the bar with a full heal', () => {
    expect(healedHp('fullheal', 1)).toBe(HP_MAX);
  });

  it.each(['heal', 'fullheal'] as const)('leaves a %s lying at a full bar', (kind) => {
    expect(healedHp(kind, HP_MAX)).toBeNull();
  });

  it('places a rainbow as the mini bosses of phases 2, 4 and 6 appear', () => {
    const phases = [1, 2, 3, 4, 5, 6].filter((phase) => placesRainbow(phase, false));

    expect(phases).toEqual([2, 4, 6]);
  });

  it('places no rainbow while one is waiting', () => {
    expect(placesRainbow(2, true)).toBe(false);
  });
});

describe("shots at King Karrot's body", () => {
  it.each(['lavaball', 'bullet', 'bolt', 'shock', 'rock', 'quake', 'walnut'])(
    "stops a mini boss's %s",
    (shot) => {
      expect(stopsAtKing(`mini_${shot}`)).toBe(true);
    },
  );

  it.each(['babycarrot', 'root', 'soilwave'])('lets his own %s leave him', (shot) => {
    expect(stopsAtKing(shot)).toBe(false);
  });
});

describe("King Karrot's item timer", () => {
  const roll = (value: number) => () => value;

  it('first runs after 8 s, then every 8 to 12 s', () => {
    expect([TIMED_ITEM_FIRST_MS, TIMED_ITEM_GAP_MIN_MS, TIMED_ITEM_GAP_MAX_MS]).toEqual([
      8000, 8000, 12000,
    ]);
    expect(timedGapMs(roll(0))).toBe(8000);
    expect(timedGapMs(roll(0.5))).toBe(10000);
    expect(timedGapMs(roll(0.999999))).toBeCloseTo(12000, 0);
  });

  it.each([
    [0, 'heal'],
    [0.649, 'heal'],
    [0.651, 'rainbow'],
    [0.849, 'rainbow'],
    [0.851, 'fullheal'],
    [0.999999, 'fullheal'],
  ])('picks by its shares: roll %f is %s', (value, kind) => {
    expect(timedItemKind(0, false, roll(value))).toBe(kind);
  });

  it.each([
    [0, 'heal'],
    [0.81, 'heal'],
    [0.82, 'fullheal'],
    [0.999999, 'fullheal'],
  ])('picks only heals when a rainbow is blocked: roll %f is %s', (value, kind) => {
    expect(timedItemKind(0, true, roll(value))).toBe(kind);
  });

  it('places nothing once three items are waiting', () => {
    expect(timedItemKind(TIMED_ITEM_MAX_WAITING - 1, false, roll(0))).toBe('heal');
    expect(timedItemKind(3, false, roll(0))).toBeNull();
    expect(timedItemKind(9, false, roll(0))).toBeNull();
  });

  it('uses Math.random when no roll is given', () => {
    const gap = timedGapMs();

    expect(gap).toBeGreaterThanOrEqual(TIMED_ITEM_GAP_MIN_MS);
    expect(gap).toBeLessThan(TIMED_ITEM_GAP_MAX_MS);
    expect(['heal', 'fullheal', 'rainbow']).toContain(timedItemKind(0, false));
  });
});

describe('arenaItemSpot', () => {
  const { plats } = buildLevel('king', BOSS_LEVEL);
  const hero = { x: 3 * T, y: GROUND_Y - 24 };
  const sideShelves = plats.filter((p) => p.y === GROUND_Y - 135);
  const tops = [GROUND_Y, GROUND_Y - 135];
  /**
   * The most that can be waiting at once: the timer's three, then every heal and rainbow still to
   * come from the fight (one heal per mini boss, the full heal and one rainbow).
   */
  const MOST_ITEMS = TIMED_ITEM_MAX_WAITING + KING_PHASE_PERCENTS.length + 1 + 1;

  /** Plays back the given numbers in turn. */
  const rolls = (...values: number[]) => {
    let i = 0;
    return () => values[i++ % values.length];
  };
  /** A repeatable stand-in for Math.random. */
  const seeded = (seed: number) => () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };

  it('picks the floor first, away from both edges', () => {
    const nobody = { x: -999, y: -999 };

    const left = arenaItemSpot(plats, nobody, [], rolls(0, 0));
    const right = arenaItemSpot(plats, nobody, [], rolls(0, 0.999999));

    expect(left).toEqual({ x: FLOOR_EDGE_PX, y: GROUND_Y - 19 });
    expect(right.x).toBeCloseTo(W - FLOOR_EDGE_PX, 2);
  });

  it.each([0, 1])('can pick side shelf %i, keeping the item wholly on it', (i) => {
    const shelf = sideShelves[i];
    const surface = (i + 1.5) / 3;

    const left = arenaItemSpot(plats, hero, [], rolls(surface, 0));
    const right = arenaItemSpot(plats, hero, [], rolls(surface, 0.999999));

    expect(left).toEqual({ x: shelf.x + 18, y: shelf.y - 19 });
    expect(right.x).toBeCloseTo(shelf.x + shelf.w - 18, 2);
  });

  it('never picks the top shelf, which the lowest jump can only just reach', () => {
    const random = seeded(3);

    const heights = new Set(
      Array.from({ length: 2000 }, () => arenaItemSpot(plats, hero, [], random).y),
    );

    expect([...heights].sort((a, b) => a - b)).toEqual([GROUND_Y - 154, GROUND_Y - 19]);
  });

  it('never puts an item on top of the hero', () => {
    const random = seeded(7);

    for (const top of tops) {
      const on = { x: top === GROUND_Y ? W / 2 : sideShelves[0].x + 72, y: top - 24 };
      for (let i = 0; i < 300; i++) {
        const spot = arenaItemSpot(plats, on, [], random);

        const near =
          Math.abs(spot.x - on.x) < HERO_GAP_X_PX && Math.abs(spot.y - on.y) < HERO_GAP_Y_PX;
        expect(near).toBe(false);
      }
    }
  });

  it('keeps every item a fight can leave waiting partly clear and off the hero', () => {
    expect(MOST_ITEMS).toBe(11);
    for (let seed = 1; seed <= 500; seed++) {
      const random = seeded(seed);
      const waiting: { x: number; y: number }[] = [];
      for (let i = 0; i < MOST_ITEMS; i++) {
        const at = { x: random() * W, y: GROUND_Y - random() * 300 };
        const spot = arenaItemSpot(plats, at, waiting, random);
        const clash = waiting.some(
          (w) => w.y === spot.y && Math.abs(w.x - spot.x) < ITEM_GAP_PX / 2 - 1e-6,
        );
        const onHero =
          Math.abs(spot.x - at.x) < HERO_GAP_X_PX - 1e-6 && Math.abs(spot.y - at.y) < HERO_GAP_Y_PX;
        expect([clash, onHero], `seed ${String(seed)} item ${String(i)}`).toEqual([false, false]);
        waiting.push(spot);
      }
    }
  });

  it('halves the gap when no spot is the full gap clear of the other items', () => {
    const nobody = { x: -999, y: -999 };
    // An item every 60 px leaves no point 40 px from all of them, and room 20 px from each.
    const waiting = [GROUND_Y - 19, GROUND_Y - 154].flatMap((y) =>
      Array.from({ length: 17 }, (_, i) => ({ x: i * 60, y })),
    );

    for (const value of [0, 0.25, 0.5, 0.75, 0.999999]) {
      const spot = arenaItemSpot(plats, nobody, waiting, rolls(value, value));

      const nearest = Math.min(
        ...waiting.filter((w) => w.y === spot.y).map((w) => Math.abs(w.x - spot.x)),
      );
      expect(nearest).toBeGreaterThanOrEqual(ITEM_GAP_PX / 2 - 1e-6);
      expect(nearest).toBeLessThan(ITEM_GAP_PX);
    }
  });

  it('still returns a spot when every surface is crowded', () => {
    const crowd = tops.flatMap((top) =>
      Array.from({ length: 30 }, (_, i) => ({ x: i * 32, y: top - 19 })),
    );

    const spot = arenaItemSpot(plats, hero, crowd, rolls(0, 0.5));

    expect(spot.y).toBe(GROUND_Y - 19);
    expect(spot.x).toBeGreaterThanOrEqual(FLOOR_EDGE_PX);
  });
});

describe('kingLog', () => {
  const last = () => {
    const entry = log.entries().at(-1);
    return [entry?.cat, entry?.level, entry?.msg, entry?.data];
  };

  afterEach(() => {
    log.setThreshold('info');
  });

  it.each([
    [
      () => {
        kingLog.difficulty('easy', 'hard');
      },
      'arena difficulty',
      { chosen: 'easy', used: 'hard' },
    ],
    [
      () => {
        kingLog.phaseStart(2, 'queen', 137);
      },
      'phase start',
      { phase: 2, mini: 'queen', hp: 137 },
    ],
    [
      () => {
        kingLog.shield(true, 1, false);
      },
      'shield on',
      { phase: 1, miniAlive: false },
    ],
    [
      () => {
        kingLog.shield(false, 1, false);
      },
      'shield off',
      { phase: 1, miniAlive: false },
    ],
    [
      () => {
        kingLog.healPicked('heal', 4, 10);
      },
      'heal picked up',
      { kind: 'heal', before: 4, after: 10 },
    ],
    [
      () => {
        kingLog.healPassed('fullheal', 14);
      },
      'heal passed',
      { kind: 'fullheal', hp: 14, result: 'full' },
    ],
    [
      () => {
        kingLog.rainbowPlaced(2, 10000, 300, 377);
      },
      'rainbow placed',
      { phase: 2, ms: 10000, x: 300, y: 377 },
    ],
    [
      () => {
        kingLog.rainbowEnded(2, 10000);
      },
      'rainbow ended',
      { phase: 2, ms: 10000 },
    ],
    [
      () => {
        kingLog.timedItemPlaced('fullheal', 3, 300, 377);
      },
      'timed item placed',
      { kind: 'fullheal', phase: 3, x: 300, y: 377 },
    ],
    [
      () => {
        kingLog.miniDefeated('baboon', 500, 127);
      },
      'mini defeated',
      { kind: 'baboon', heal: 'dropped', healX: 500, healY: 127 },
    ],
  ])('records %#: %s', (write, msg, data) => {
    write();

    expect(last()).toEqual(['king', 'info', msg, data]);
  });

  it('records a threshold clamp only at debug level', () => {
    log.setThreshold('info');
    kingLog.shield(true, 1, false);
    kingLog.clamp(40, 29, 166);
    const atInfo = last()[2];

    log.setThreshold('debug');
    kingLog.clamp(40, 29, 166);

    expect(atInfo).toBe('shield on');
    expect(last()).toEqual([
      'king',
      'debug',
      'threshold clamp',
      { asked: 40, taken: 29, threshold: 166 },
    ]);
  });
});
