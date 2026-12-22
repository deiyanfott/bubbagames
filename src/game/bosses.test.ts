import { describe, expect, it, vi } from 'vitest';

// Phaser needs a browser. The boss module only extends a sprite class at load time.
vi.mock('phaser', () => ({
  default: {
    Math: { Clamp: (v: number, min: number, max: number) => Math.min(max, Math.max(min, v)) },
    Physics: { Arcade: { Sprite: vi.fn() } },
    TintModes: { FILL: 1, MULTIPLY: 0 },
  },
}));

const {
  Boss,
  BOSS_QUEUES,
  DRUM_FALL_LEAD_MS,
  RAIN_FALL_LEAD_MS,
  baboonSummon,
  crackCount,
  fallTimeMs,
  nutcrackerSummon,
  rainCount,
  rainTiming,
  runReachedWall,
  runTimedOut,
  poundTimedOut,
  summonPair,
} = await import('./bosses');
type Host = Parameters<typeof summonPair>[0];

function fakeHost(active: number) {
  const spawned: { kind: string; x: number; y: number }[] = [];
  const host = {
    enemies: { countActive: () => active + spawned.length },
    spawnEnemy: (kind: string, x: number, y: number) => {
      const e = { kind, x, y };
      spawned.push(e);
      return e;
    },
  } as unknown as Host;
  return { host, spawned };
}

describe('boss move queues', () => {
  it('keeps the Lava Monster order', () => {
    expect(BOSS_QUEUES.lavaboss).toEqual([
      'throw',
      'walk',
      'erupt',
      'walk',
      'summon',
      'throw',
      'erupt',
    ]);
  });

  it('keeps the Evil Pirate Queen order', () => {
    expect(BOSS_QUEUES.queen).toEqual([
      'dash',
      'shoot',
      'cannon',
      'summon',
      'jump',
      'dash',
      'shoot',
      'cannon',
    ]);
  });

  it('keeps the Storm King order', () => {
    expect(BOSS_QUEUES.stormking).toEqual([
      'drift',
      'bolts',
      'swoop',
      'wind',
      'hail',
      'drift',
      'summon',
      'swoop',
      'bolts',
    ]);
  });

  it('keeps the Driftlight Empress order: two pulses, two stings, one summon', () => {
    expect(BOSS_QUEUES.empress).toEqual([
      'drift',
      'pulse',
      'sting',
      'pull',
      'drift',
      'summon',
      'pulse',
      'sting',
    ]);
  });

  it('keeps the Baboon King order: toss, bark, chimps, pound, drum, toss, bark, fairies, pound', () => {
    expect(BOSS_QUEUES.baboon).toEqual([
      'toss',
      'bark',
      'chimps',
      'pound',
      'drum',
      'toss',
      'bark',
      'fairies',
      'pound',
    ]);
  });

  it('has one summon in each older queue and a Chimps and a Fairies move for the Baboon King', () => {
    const summons = new Set(['summon', 'chimps', 'fairies', 'minis', 'elves']);
    for (const [boss, q] of Object.entries(BOSS_QUEUES)) {
      expect(
        q.filter((m) => summons.has(m)),
        boss,
      ).toHaveLength(boss === 'karrot' ? 0 : boss === 'baboon' || boss === 'nutcracker' ? 2 : 1);
    }
    expect(BOSS_QUEUES.baboon.filter((m) => m === 'chimps')).toHaveLength(1);
    expect(BOSS_QUEUES.baboon.filter((m) => m === 'fairies')).toHaveLength(1);
  });

  it('alternates the helpers: Chimps comes before Fairies in the queue', () => {
    expect(BOSS_QUEUES.baboon.indexOf('chimps')).toBeLessThan(
      BOSS_QUEUES.baboon.indexOf('fairies'),
    );
  });
});

describe('Nutcracker move queue', () => {
  it('keeps the order: run, crack, minis, hop, rain, run, crack, elves, hop', () => {
    expect(BOSS_QUEUES.nutcracker).toEqual([
      'run',
      'crack',
      'minis',
      'hop',
      'rain',
      'run',
      'crack',
      'elves',
      'hop',
    ]);
  });

  it('has Minis before Elves, one of each', () => {
    expect(BOSS_QUEUES.nutcracker.filter((m) => m === 'minis')).toHaveLength(1);
    expect(BOSS_QUEUES.nutcracker.filter((m) => m === 'elves')).toHaveLength(1);
    expect(BOSS_QUEUES.nutcracker.indexOf('minis')).toBeLessThan(
      BOSS_QUEUES.nutcracker.indexOf('elves'),
    );
  });
});

describe('nutcrackerSummon', () => {
  it('adds only gingerbread minis on a Minis move, 2 of them', () => {
    const { host, spawned } = fakeHost(0);
    expect(nutcrackerSummon(host, 'minis')).toHaveLength(2);
    expect(spawned.map((e) => e.kind)).toEqual(['gingermini', 'gingermini']);
  });

  it('adds only evil elves on an Elves move, 2 of them', () => {
    const { host, spawned } = fakeHost(0);
    expect(nutcrackerSummon(host, 'elves')).toHaveLength(2);
    expect(spawned.map((e) => e.kind)).toEqual(['evilelf', 'evilelf']);
  });

  it.each(['minis', 'elves'] as const)('adds nothing on %s with 4 enemies active', (move) => {
    const { host, spawned } = fakeHost(4);
    expect(nutcrackerSummon(host, move)).toEqual([]);
    expect(spawned).toEqual([]);
  });
});

describe('Nutcracker rain timing', () => {
  const FRAME_MS = 1000 / 60;
  const SPEED = 380;
  const GRAVITY = 1500;
  const DROP_Y = -20;
  const FLOOR_Y = 396;

  /** Ms until a gumball released at time 0 reaches the floor, as arcade physics steps it. */
  function landingMs(): number {
    let y = DROP_Y;
    let vy = SPEED;
    let ms = 0;
    while (y < FLOOR_Y) {
      vy += (GRAVITY * FRAME_MS) / 1000;
      y += (vy * FRAME_MS) / 1000;
      ms += FRAME_MS;
    }
    return ms;
  }

  it('takes its lead from the fall time', () => {
    expect(RAIN_FALL_LEAD_MS).toBeCloseTo(fallTimeMs(SPEED, GRAVITY, DROP_Y, FLOOR_Y), 5);
  });

  it.each([0, 1, 2, 3, 4, 5])('lands gumball %i within 17 ms of its warning end', (i) => {
    const { warnMs, releaseMs } = rainTiming(i);

    expect(Math.abs(releaseMs + landingMs() - warnMs)).toBeLessThanOrEqual(17);
  });

  it('warns 900 ms plus 150 ms per gumball', () => {
    expect(rainTiming(0).warnMs).toBe(900);
    expect(rainTiming(3).warnMs).toBe(1350);
  });

  it('drops 4 gumballs, 6 below half health', () => {
    expect(rainCount(false)).toBe(4);
    expect(rainCount(true)).toBe(6);
  });
});

describe('Nutcracker run and crack helpers', () => {
  it('spits 3 shells, 5 below half health', () => {
    expect(crackCount(false)).toBe(3);
    expect(crackCount(true)).toBe(5);
  });

  it('stops at x 110 running left and at 850 running right', () => {
    expect(runReachedWall(111, -1)).toBe(false);
    expect(runReachedWall(109, -1)).toBe(true);
    expect(runReachedWall(849, 1)).toBe(false);
    expect(runReachedWall(851, 1)).toBe(true);
  });

  it('times the sprint out in physics steps, at 2500 ms', () => {
    expect(runTimedOut(149)).toBe(false);
    expect(runTimedOut(151)).toBe(true);
  });
});

describe('summonPair', () => {
  it('spawns two of one kind, one at each wall', () => {
    const { host, spawned } = fakeHost(0);
    const out = summonPair(host, 'queen', 'deckhand', 300);
    expect(out).toHaveLength(2);
    expect(spawned.map((e) => e.kind)).toEqual(['deckhand', 'deckhand']);
    expect(spawned[0]?.x).toBeLessThan(spawned[1]?.x ?? 0);
  });

  it('returns the left helper first, so the Empress can point each eel inward', () => {
    // Boss.update gives the first eel dir 1 (swim right) and the second dir -1 (swim left).
    const { host } = fakeHost(0);

    const [first, second] = summonPair(host, 'empress', 'eel', 300);

    expect(first.x).toBeLessThan(480);
    expect(second.x).toBeGreaterThan(480);
  });

  it('spawns nothing when 4 or more enemies are active', () => {
    const { host, spawned } = fakeHost(4);
    expect(summonPair(host, 'lavaboss', 'imp', 300)).toEqual([]);
    expect(spawned).toHaveLength(0);
  });

  it('still spawns at 3 active', () => {
    const { host, spawned } = fakeHost(3);
    expect(summonPair(host, 'lavaboss', 'imp', 300)).toHaveLength(2);
    expect(spawned).toHaveLength(2);
  });

  it('adds at most 2 enemies in one move even when BOSS_SUMMONS lists two kinds', () => {
    // A future boss lists two helper kinds. One summon move still uses only the one it is given.
    const kinds = ['eel', 'imp'] as const;
    const { host, spawned } = fakeHost(0);
    summonPair(host, 'empress', kinds[0], 300);
    expect(spawned).toHaveLength(2);
    expect(new Set(spawned.map((e) => e.kind))).toEqual(new Set(['eel']));
  });
});

describe('baboonSummon', () => {
  it('a Chimps move adds only chimpanzees, two of them, on the floor', () => {
    const { host, spawned } = fakeHost(0);
    const out = baboonSummon(host, 'chimps');
    expect(out).toHaveLength(2);
    expect(spawned.map((e) => e.kind)).toEqual(['chimp', 'chimp']);
    expect(spawned[0]?.y).toBeGreaterThan(300);
  });

  it('a Fairies move adds only evil fairies, two of them, in the air', () => {
    const { host, spawned } = fakeHost(0);
    const out = baboonSummon(host, 'fairies');
    expect(out).toHaveLength(2);
    expect(spawned.map((e) => e.kind)).toEqual(['evilfairy', 'evilfairy']);
    expect(spawned[0]?.y).toBeLessThan(300);
  });

  it('puts one helper at each wall', () => {
    const { host, spawned } = fakeHost(0);
    baboonSummon(host, 'chimps');
    expect(spawned[0]?.x).toBe(40);
    expect(spawned[1]?.x).toBe(920);
  });

  it('adds nothing when 4 enemies are active, for either move', () => {
    for (const move of ['chimps', 'fairies'] as const) {
      const { host, spawned } = fakeHost(4);
      expect(baboonSummon(host, move)).toEqual([]);
      expect(spawned).toHaveLength(0);
    }
  });
});

describe('drum branch timing', () => {
  const FRAME_MS = 1000 / 60;
  const SPEED = 380;
  const GRAVITY = 1500;
  const DROP_Y = -20;
  const FLOOR_Y = 396;

  /** Frames until a branch released at time 0 reaches the floor, as arcade physics steps it. */
  function landingMs(): number {
    let y = DROP_Y;
    let vy = SPEED;
    let ms = 0;
    while (y < FLOOR_Y) {
      vy += (GRAVITY * FRAME_MS) / 1000;
      y += (vy * FRAME_MS) / 1000;
      ms += FRAME_MS;
    }
    return ms;
  }

  it('works the fall time out from speed, gravity and drop height', () => {
    expect(fallTimeMs(SPEED, GRAVITY, DROP_Y, FLOOR_Y)).toBeCloseTo(DRUM_FALL_LEAD_MS, 5);
    expect(fallTimeMs(0, 1000, 0, 500)).toBeCloseTo(1000, 5);
  });

  it.each([
    ['first branch', 800],
    ['last branch at rage', 800 + 4 * 160],
  ])('lands the %s within one frame of its warning end', (_name, warnMs) => {
    const releasedAt = warnMs - DRUM_FALL_LEAD_MS;

    const landedAt = releasedAt + landingMs();

    expect(Math.abs(landedAt - warnMs)).toBeLessThanOrEqual(17);
  });
});

describe('poundTimedOut', () => {
  it('counts physics time, not the clock', () => {
    expect(poundTimedOut(179)).toBe(false);
    expect(poundTimedOut(181)).toBe(true);
  });
});

describe('a defeat mid-bark', () => {
  it('logs bark push end once through the shared path', () => {
    const barkPush = vi.fn();
    const onBossDefeated = vi.fn();
    const boss = Object.create(Boss.prototype) as InstanceType<typeof Boss>;
    Object.assign(boss, {
      hp: 1,
      state: 'bark',
      step: 1,
      game2: { barkPush, onBossDefeated },
      setTint: () => ({ setTintMode: vi.fn() }),
      scene: { time: { delayedCall: vi.fn() } },
    });
    expect(boss.takeDamage(5)).toBe(true);
    expect(barkPush).toHaveBeenCalledExactlyOnceWith('end');
    expect(onBossDefeated).toHaveBeenCalled();
  });

  it('logs nothing when the bark push has not started', () => {
    const barkPush = vi.fn();
    const boss = Object.create(Boss.prototype) as InstanceType<typeof Boss>;
    Object.assign(boss, {
      hp: 1,
      state: 'bark',
      step: 0,
      game2: { barkPush, onBossDefeated: vi.fn() },
      setTint: () => ({ setTintMode: vi.fn() }),
      scene: { time: { delayedCall: vi.fn() } },
    });
    boss.takeDamage(5);
    expect(barkPush).not.toHaveBeenCalled();
  });
});

describe('a defeat mid-run', () => {
  function runningBoss(step: number, log: () => void) {
    const boss = Object.create(Boss.prototype) as InstanceType<typeof Boss>;
    Object.assign(boss, {
      hp: 1,
      state: 'run',
      step,
      dir: 1,
      x: 700,
      game2: { player: { x: 800 }, onBossDefeated: vi.fn() },
      setTint: () => ({ setTintMode: vi.fn() }),
      scene: { time: { delayedCall: vi.fn() } },
    });
    Object.assign(boss, { endRun: log });
    return boss;
  }

  it('logs the run end once through the shared path', () => {
    const endRun = vi.fn();
    expect(runningBoss(2, endRun).takeDamage(5)).toBe(true);
    expect(endRun).toHaveBeenCalledExactlyOnceWith('defeat');
  });

  it('logs nothing while he is still shouting or crouching', () => {
    const endRun = vi.fn();
    runningBoss(1, endRun).takeDamage(5);
    expect(endRun).not.toHaveBeenCalled();
  });
});

describe("King Karrot's hits", () => {
  function karrot(over: Record<string, unknown>) {
    const g = { onBossDefeated: vi.fn(), placeFullHeal: vi.fn() };
    const boss = Object.create(Boss.prototype) as InstanceType<typeof Boss>;
    const startPhase = vi.fn();
    Object.assign(boss, {
      bossKind: 'karrot',
      hp: 195,
      maxHp: 195,
      phase: 0,
      state: 'volley',
      invulnerable: false,
      game2: g,
      startPhase,
      setTint: () => ({ setTintMode: vi.fn() }),
      scene: { time: { delayedCall: vi.fn() } },
      ...over,
    });
    return { boss, g, startPhase };
  }

  it('takes three quarters of each hit', () => {
    const { boss, startPhase } = karrot({});

    boss.takeDamage(10);

    expect(boss.hp).toBe(187.5);
    expect(startPhase).not.toHaveBeenCalled();
  });

  it('stops a huge hit at the next threshold and starts that phase', () => {
    const { boss, startPhase } = karrot({});

    boss.takeDamage(999);

    expect(boss.hp).toBe(166);
    expect(startPhase).toHaveBeenCalledOnce();
  });

  it('takes no damage while shielded', () => {
    const { boss } = karrot({ invulnerable: true });

    boss.takeDamage(999);

    expect(boss.hp).toBe(195);
  });

  it('places the full heal when he first falls below half', () => {
    const { boss, g } = karrot({ hp: 108, phase: 3 });

    boss.takeDamage(20);

    expect(g.placeFullHeal).toHaveBeenCalledOnce();
  });
});

describe("a hip shake in King Karrot's intro", () => {
  const RISE_MS = 2000;
  const VOLLEY_GAP_MS = 400;
  const FRAME_MS = 16;

  it('does not stun him, so his first volley keeps its gaps', () => {
    const enemyShot = vi.fn();
    const boss = Object.create(Boss.prototype) as InstanceType<typeof Boss>;
    Object.assign(boss, {
      bossKind: 'karrot',
      mini: false,
      state: 'intro',
      stateAt: 0,
      step: 0,
      hp: 195,
      maxHp: 195,
      x: 790,
      queue: [],
      // As Elfvis's special leaves it: still running 900 ms after the rise ends.
      stunnedUntil: RISE_MS + 900,
      stepMeter: { take: () => 0 },
      texture: { key: 'karrot_0' },
      body: { reset: vi.fn(), setVelocityX: vi.fn() },
      game2: { player: { x: 200 }, diff: { enemySpeed: 1 }, physicsSteps: 0, enemyShot },
      setTexture: vi.fn(),
      setCrop: vi.fn(),
      setFlipX: vi.fn(),
    });
    const risenAt = RISE_MS + 1;
    boss.update(risenAt);

    boss.update(risenAt + FRAME_MS);
    expect(enemyShot).toHaveBeenCalledOnce();
    expect(enemyShot.mock.calls[0]?.[0]).toBe('babycarrot');

    boss.update(risenAt + VOLLEY_GAP_MS);
    expect(enemyShot).toHaveBeenCalledOnce();

    boss.update(risenAt + VOLLEY_GAP_MS + 1);
    expect(enemyShot).toHaveBeenCalledTimes(2);
  });
});
