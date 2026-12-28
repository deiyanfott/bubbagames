import { afterEach, describe, expect, it } from 'vitest';
import { BOSS_LEVEL, GROUND_Y, HP_MAX, MAP_ORDER, T, W, type MapId } from '../constants';
import { buildLevel } from './level';
import { log } from '../log';
import {
  FLOOR_EDGE_PX,
  HERO_GAP_X_PX,
  HERO_GAP_Y_PX,
  ArenaSlot,
  ITEM_BLINK_MS,
  ITEM_LIFE_MS,
  itemShows,
  TIMED_ITEM_FIRST_MS,
  TIMED_ITEM_GAP_MAX_MS,
  TIMED_ITEM_GAP_MIN_MS,
  timedGapMs,
  timedItemKind,
  arenaItemSpot,
  attackDamage,
  kingLog,
  KING_HP,
  KING_PHASE_PERCENTS,
  MINI_HP,
  MINI_QUEUES,
  bossWorld,
  crossesHalf,
  farWallX,
  healedHp,
  isHeal,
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
  it('counts only the two heals as heals', () => {
    expect(isHeal('heal')).toBe(true);
    expect(isHeal('fullheal')).toBe(true);
    expect(isHeal('gold')).toBe(false);
  });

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
    const phases = [1, 2, 3, 4, 5, 6].filter((phase) => placesRainbow(phase));

    expect(phases).toEqual([2, 4, 6]);
  });
});

describe('the silver orb', () => {
  it('doubles the damage of a normal attack while it runs', () => {
    expect(attackDamage(1.8, true)).toBe(3.6);
  });

  it('changes nothing when it does not run', () => {
    expect(attackDamage(1.8, false)).toBe(1.8);
  });

  it.each([false, true])('never comes from the timer, with a rainbow running: %s', (rainbow) => {
    const kinds = new Set<string>();
    for (let roll = 0; roll < 1; roll += 0.001) kinds.add(timedItemKind(rainbow, () => roll));

    expect([...kinds].sort()).toEqual(
      rainbow ? ['fullheal', 'heal'] : ['fullheal', 'heal', 'rainbow'],
    );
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

  it('waits 4 to 8 s after an item has gone', () => {
    expect([TIMED_ITEM_FIRST_MS, TIMED_ITEM_GAP_MIN_MS, TIMED_ITEM_GAP_MAX_MS]).toEqual([
      8000, 4000, 8000,
    ]);
    expect(timedGapMs(roll(0))).toBe(4000);
    expect(timedGapMs(roll(0.5))).toBe(6000);
    expect(timedGapMs(roll(0.999999))).toBeCloseTo(8000, 0);
  });

  it.each([
    [0, 'heal'],
    [0.649, 'heal'],
    [0.651, 'rainbow'],
    [0.849, 'rainbow'],
    [0.851, 'fullheal'],
    [0.999999, 'fullheal'],
  ])('picks by its shares: roll %f is %s', (value, kind) => {
    expect(timedItemKind(false, roll(value))).toBe(kind);
  });

  it.each([
    [0, 'heal'],
    [0.81, 'heal'],
    [0.82, 'fullheal'],
    [0.999999, 'fullheal'],
  ])('picks only heals while a rainbow is active: roll %f is %s', (value, kind) => {
    expect(timedItemKind(true, roll(value))).toBe(kind);
  });

  it('uses Math.random when no roll is given', () => {
    const gap = timedGapMs();

    expect(gap).toBeGreaterThanOrEqual(TIMED_ITEM_GAP_MIN_MS);
    expect(gap).toBeLessThan(TIMED_ITEM_GAP_MAX_MS);
    expect(['heal', 'fullheal', 'rainbow']).toContain(timedItemKind(false));
  });
});

describe("the arena's one item slot", () => {
  const start = { kind: 'heal', source: 'start' } as const;
  const half = { kind: 'fullheal', source: 'half' } as const;
  const mini = { kind: 'heal', source: 'mini' } as const;
  const phase = { kind: 'rainbow', source: 'phase' } as const;
  const silver = { kind: 'silver', source: 'phase' } as const;
  const timedHeal = { kind: 'heal', source: 'timed' };
  /** A slot whose timer always picks a small heal after the shortest wait. */
  const slot = () => new ArenaSlot(0, () => 0);

  it('keeps an item for 10 s, then removes it', () => {
    const s = slot();
    s.bring(mini, 9000);

    expect(s.update(9000 + ITEM_LIFE_MS - 1, false)).toEqual({});
    expect(s.update(9000 + ITEM_LIFE_MS, false).expired).toBe('heal');
  });

  it('places the first timed item at 8 s when nothing waits', () => {
    const s = slot();

    expect(s.update(7999, false).placed).toBeUndefined();
    expect(s.update(8000, false).placed).toEqual(timedHeal);
  });

  it('places the first timed item at 8 s when the starting heal went early', () => {
    const s = slot();
    s.bring(start, 0);
    s.empty(2000);

    expect(s.update(7999, false).placed).toBeUndefined();
    expect(s.update(8000, false).placed).toEqual(timedHeal);
  });

  it('holds the first timed item until the starting heal is gone', () => {
    const s = slot();
    s.bring(start, 0);

    expect(s.update(8000, false)).toEqual({});
    expect(s.update(ITEM_LIFE_MS, false)).toEqual({ expired: 'heal', placed: timedHeal });
  });

  it.each([
    ['picked up', 12000],
    ['expired', 18000],
  ])('waits again after a timed item is %s', (how, gone) => {
    const s = slot();
    s.update(8000, false);
    if (how === 'expired') s.update(gone, false);
    else s.empty(gone);

    expect(s.update(gone + 3999, false).placed).toBeUndefined();
    expect(s.update(gone + 4000, false).placed).toEqual(timedHeal);
  });

  it.each([
    ['the starting heal', (s: ArenaSlot) => s.bring(start, 0)],
    ['a timed item', (s: ArenaSlot) => s.update(8000, false)],
  ])('gives %s up to an event item, which gets a fresh 10 s', (_, wait) => {
    const s = slot();
    wait(s);

    expect(s.bring(phase, 9000)).toEqual({ placed: true, replaced: 'heal' });
    expect(s.msLeft(9000)).toBe(ITEM_LIFE_MS);
  });

  it('gives a timed heal up to a silver orb', () => {
    const s = slot();
    s.update(8000, false);

    expect(s.bring(silver, 9000)).toEqual({ placed: true, replaced: 'heal' });
  });

  it('replaces nothing when the slot is empty', () => {
    expect(slot().bring(mini, 0)).toEqual({ placed: true, replaced: undefined });
  });

  it.each([
    ['a mini boss heal', mini, phase],
    ['a phase rainbow', phase, mini],
    ['a phase rainbow, even for the full heal', phase, half],
    ['the below-half full heal', half, mini],
    ['a silver orb', silver, mini],
    ['a full heal, even for a silver orb', half, silver],
  ])('queues an event item behind %s', (_, first, second) => {
    const s = slot();
    s.bring(first, 0);

    expect(s.bring(second, 100)).toEqual({ placed: false });
    expect(s.update(ITEM_LIFE_MS - 1, false)).toEqual({});
    expect(s.update(ITEM_LIFE_MS, false)).toEqual({ expired: first.kind, placed: second });
    expect(s.msLeft(ITEM_LIFE_MS)).toBe(ITEM_LIFE_MS);
  });

  it('places queued event items in the order they happened, one at a time', () => {
    const s = slot();
    s.bring(mini, 0);
    s.bring(phase, 100);
    s.bring(half, 200);

    s.empty(1000);
    expect(s.update(1000, false).placed).toEqual(phase);
    expect(s.update(1001, false).placed).toBeUndefined();
    s.empty(2000);
    expect(s.update(2000, false).placed).toEqual(half);
  });

  it('keeps the order for an event between a pickup and the next frame', () => {
    const s = slot();
    s.bring(mini, 0);
    s.bring(phase, 100);
    s.empty(1000);

    expect(s.bring(half, 1000)).toEqual({ placed: false });
    expect(s.update(1000, false).placed).toEqual(phase);
  });

  it('never replaces a waiting timed full heal', () => {
    // A roll of 0.9 picks the full heal.
    const s = new ArenaSlot(0, () => 0.9);
    s.update(8000, false);

    expect(s.bring(half, 9000)).toEqual({ placed: false });
  });

  it('puts a queued event item ahead of a timed item that is due', () => {
    const s = slot();
    s.bring(mini, 0);
    s.bring(phase, 100);

    expect(s.update(ITEM_LIFE_MS, false).placed).toEqual(phase);
  });

  it('picks no timed rainbow while one is active on the hero', () => {
    const s = new ArenaSlot(0, () => 0.7);

    expect(s.update(8000, true).placed?.kind).toBe('heal');
  });

  it('has nothing left to live when empty', () => {
    expect(slot().msLeft(500)).toBe(0);
  });

  it('uses Math.random when none is given', () => {
    expect(new ArenaSlot(0).update(8000, false).placed?.source).toBe('timed');
  });

  it('blinks an item for its last 3 s', () => {
    expect(ITEM_BLINK_MS).toBe(3000);
    expect([itemShows(3001, 0), itemShows(3001, 120)]).toEqual([true, true]);
    expect([itemShows(3000, 0), itemShows(3000, 120), itemShows(3000, 240)]).toEqual([
      false,
      true,
      false,
    ]);
  });
});

describe('arenaItemSpot', () => {
  const { plats } = buildLevel('king', BOSS_LEVEL);
  const hero = { x: 3 * T, y: GROUND_Y - 24 };
  const sideShelves = plats.filter((p) => p.y === GROUND_Y - 135);
  const tops = [GROUND_Y, GROUND_Y - 135];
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

    const left = arenaItemSpot(plats, nobody, rolls(0, 0));
    const right = arenaItemSpot(plats, nobody, rolls(0, 0.999999));

    expect(left).toEqual({ x: FLOOR_EDGE_PX, y: GROUND_Y - 19 });
    expect(right.x).toBeCloseTo(W - FLOOR_EDGE_PX, 2);
  });

  it.each([0, 1])('can pick side shelf %i, keeping the item wholly on it', (i) => {
    const shelf = sideShelves[i];
    const surface = (i + 1.5) / 3;

    const left = arenaItemSpot(plats, hero, rolls(surface, 0));
    const right = arenaItemSpot(plats, hero, rolls(surface, 0.999999));

    expect(left).toEqual({ x: shelf.x + 18, y: shelf.y - 19 });
    expect(right.x).toBeCloseTo(shelf.x + shelf.w - 18, 2);
  });

  it('never picks the top shelf, which the lowest jump can only just reach', () => {
    const random = seeded(3);

    const heights = new Set(
      Array.from({ length: 2000 }, () => arenaItemSpot(plats, hero, random).y),
    );

    expect([...heights].sort((a, b) => a - b)).toEqual([GROUND_Y - 154, GROUND_Y - 19]);
  });

  it('never puts an item on top of the hero', () => {
    const random = seeded(7);

    for (const top of tops) {
      const on = { x: top === GROUND_Y ? W / 2 : sideShelves[0].x + 72, y: top - 24 };
      for (let i = 0; i < 300; i++) {
        const spot = arenaItemSpot(plats, on, random);

        const near =
          Math.abs(spot.x - on.x) < HERO_GAP_X_PX && Math.abs(spot.y - on.y) < HERO_GAP_Y_PX;
        expect(near).toBe(false);
      }
    }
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
        kingLog.silverEnded(1, 10000);
      },
      'silver ended',
      { phase: 1, ms: 10000 },
    ],
    [
      () => {
        kingLog.itemPlaced({ kind: 'fullheal', source: 'half' }, 3, 300, 377);
      },
      'item placed',
      { kind: 'fullheal', source: 'half', phase: 3, x: 300, y: 377 },
    ],
    [
      () => {
        kingLog.itemQueued({ kind: 'heal', source: 'mini' });
      },
      'item queued',
      { kind: 'heal', source: 'mini' },
    ],
    [
      () => {
        kingLog.itemGone('rainbow', 'expired');
      },
      'item gone',
      { kind: 'rainbow', reason: 'expired' },
    ],
    [
      () => {
        kingLog.miniDefeated('baboon', 'queued');
      },
      'mini defeated',
      { kind: 'baboon', heal: 'queued' },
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
