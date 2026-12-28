import { describe, expect, it, vi } from 'vitest';
import { DIFFICULTIES, W } from '../constants';
import { FRAME_MS, FakeFight } from '../test-support/fake-boss-host';
import { KING_HP, MINI_HP, type PastBoss } from './king';
import { BOSS_SPEECH, LINE_GAP_MS, LINE_MS } from './speech';
import { runsToWall } from './step-guard';

// Phaser needs a browser. The boss tests run the real class against a stand-in.
vi.mock('phaser', async () => ({
  default: (await import('../test-support/fake-boss-host')).fakePhaser,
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

  it('names the dash, the run and the charge, and no other move, as runs to a wall', () => {
    const moves = new Set(Object.values(BOSS_QUEUES).flat());

    expect([...moves].filter(runsToWall).sort()).toEqual(['charge', 'dash', 'run']);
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

describe('stopAtWall', () => {
  /** Moves exactly 10 px in one physics step (1/60 s). */
  const TEN_PX_A_STEP = 600;
  /** The Evil Pirate Queen, whose body's centre is left of the place where she is drawn. */
  const FULL_SIZE = { offsetX: 28, halfWidth: 40, displayOriginX: 72 };
  const MINI = { offsetX: 14, halfWidth: 20, displayOriginX: 36 };

  /** A queen at `bodyLeft`. Returns the speed she has after the guard looked at her. */
  function speedAfterGuard(
    size: typeof FULL_SIZE,
    bodyLeft: number,
    speed: number,
    over: Record<string, unknown> = {},
  ) {
    const boss = Object.create(Boss.prototype) as InstanceType<typeof Boss>;
    const velocity = { x: speed };
    Object.assign(boss, {
      active: true,
      state: 'dash',
      displayOriginX: size.displayOriginX,
      body: {
        position: { x: bodyLeft },
        offset: { x: size.offsetX },
        halfWidth: size.halfWidth,
        velocity,
        setVelocityX: (x: number) => {
          velocity.x = x;
        },
      },
      ...over,
    });
    boss.stopAtWall();
    return velocity.x;
  }

  // Judged from the body's centre, each of these four would go the other way.
  it.each([
    ['full size', 'drawn at 904', FULL_SIZE, 860],
    ['mini', 'drawn at 903', MINI, 881],
  ])('stops a %s queen, %s, before she is drawn past 912', (_size, _at, size, bodyLeft) => {
    expect(speedAfterGuard(size, bodyLeft, TEN_PX_A_STEP)).toBe(0);
  });

  it.each([
    ['full size', 'drawn at 60', FULL_SIZE, 16],
    ['mini', 'drawn at 59', MINI, 37],
  ])('lets a %s queen, %s, run on to the left', (_size, _at, size, bodyLeft) => {
    expect(speedAfterGuard(size, bodyLeft, -TEN_PX_A_STEP)).toBe(-TEN_PX_A_STEP);
  });

  it('leaves a move that is not a run alone', () => {
    expect(speedAfterGuard(FULL_SIZE, 860, TEN_PX_A_STEP, { state: 'shoot' })).toBe(TEN_PX_A_STEP);
  });

  it('leaves a boss who is no longer active alone', () => {
    expect(speedAfterGuard(FULL_SIZE, 860, TEN_PX_A_STEP, { active: false })).toBe(TEN_PX_A_STEP);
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

/** An action happens on the first frame at or after its time. */
const near = (actual: number, expected: number) => {
  expect(actual).toBeGreaterThanOrEqual(expected - 0.01);
  expect(actual).toBeLessThanOrEqual(expected + FRAME_MS + 0.01);
};

/** King Karrot on hard, risen and on the first frame of `move`. */
function karrotIn(move: string, rage = false) {
  const fight = new FakeFight(DIFFICULTIES.hard.enemySpeed);
  const boss = new Boss(fight.host, 'karrot', KING_HP);
  if (rage) boss.hp = KING_HP * 0.4;
  fight.runUntil(() => boss.state === move);
  fight.shots.length = 0;
  return { fight, boss, body: boss.body as Phaser.Physics.Arcade.Body };
}

it('brings a silver orb and a rainbow in turns with the six mini bosses of King Karrot', () => {
  const { fight, boss } = karrotIn('volley');

  for (let phase = 1; phase <= 6; phase++) {
    boss.takeDamage(999);
    fight.runUntil(() => boss.state === 'shield');
    fight.mini = undefined;
    fight.runUntil(() => boss.state !== 'shield');
  }

  expect(fight.orbs).toEqual(['silver', 'rainbow', 'silver', 'rainbow', 'silver', 'rainbow']);
});

/** The moves a boss goes through from the one it is in, until there are `count` of them. */
function movesMade(fight: InstanceType<typeof FakeFight>, boss: { state: string }, count: number) {
  const moves = [boss.state];
  fight.runUntil(() => {
    if (boss.state !== moves.at(-1)) moves.push(boss.state);
    return moves.length === count;
  });
  return moves;
}

describe("King Karrot's moves", () => {
  it('runs his queue in order and starts it again', () => {
    const { fight, boss } = karrotIn('volley');

    const moves = movesMade(fight, boss, 8);

    const queue = ['volley', 'roots', 'charge', 'stomp', 'volley', 'roots', 'stomp'];
    expect(moves).toEqual([...queue, 'volley']);
  });

  it.each([
    ['3 carrots, 320 ms apart', false, 3, 320],
    ['5 carrots in rage', true, 5, 400 / (1.25 * 1.3)],
  ])('throws a volley of %s', (_case, rage, count, gapMs) => {
    const { fight, boss } = karrotIn('volley', rage);
    const startedAt = boss.stateAt;

    fight.runUntil(() => boss.state !== 'volley');

    expect(fight.shots.map((s) => s.name)).toEqual(Array<string>(count).fill('babycarrot'));
    fight.shots.forEach((shot, i) => {
      near(shot.at - startedAt, i * gapMs);
    });
  });

  it.each([
    ['3 roots', false, [800, 950, 1100]],
    ['5 roots in rage', true, [800, 950, 1100, 1250, 1400]],
  ])('bursts %s, each after its ground warning', (_case, rage, warnings) => {
    const { fight, boss } = karrotIn('roots', rage);

    fight.runUntil(() => boss.state !== 'roots');

    expect(fight.warnings.map((w) => w.ms)).toEqual(warnings);
    expect(fight.shots).toHaveLength(warnings.length);
    fight.shots.forEach((root, i) => {
      expect(root.name).toBe('root');
      expect(root.x).toBe(fight.warnings[i].x);
      near(root.at - fight.warnings[i].at, warnings[i]);
      expect(root.noSolid).toBe(true);
      expect(root.size).toEqual([24, 70]);
      expect(root.expireAt).toBeCloseTo(root.at + 600, 5);
    });
  });

  it('bursts no root once the pending casts are cancelled', () => {
    const { fight, boss } = karrotIn('roots');
    fight.frame();

    boss.cancelPending();
    fight.run(1500);

    expect(fight.warnings).toHaveLength(3);
    expect(fight.shots).toEqual([]);
  });

  it.each([
    ['left to x 110', 790, -1],
    ['right to 110 short of the far wall', 150, 1],
  ])('charges %s after a 450 ms warning', (_case, fromX, dir) => {
    const { fight, boss, body } = karrotIn('roots');
    fight.runUntil(() => boss.state === 'charge');
    boss.x = fromX;
    const chargeAt = boss.stateAt;

    fight.runUntil(() => body.velocity.x !== 0);
    const spedAt = fight.now;
    const speed = body.velocity.x;
    fight.runUntil(() => boss.state !== 'charge');

    near(spedAt - chargeAt, 450);
    expect(speed).toBe(dir * 750);
    expect(body.velocity.x).toBe(0);
    const pastTheStop = dir < 0 ? 110 - boss.x : boss.x - 850;
    expect(pastTheStop).toBeGreaterThan(0);
    expect(pastTheStop).toBeLessThanOrEqual(750 / 60);
  });

  it('gives up a charge on time when he never reaches the wall', () => {
    const { fight, boss, body } = karrotIn('charge');
    fight.pinned = true;
    const chargeAt = boss.stateAt;

    fight.runUntil(() => boss.state !== 'charge');

    near(fight.now - chargeAt, 2500);
    expect(body.velocity.x).toBe(0);
  });

  it('sends a soil wave each way when his stomp lands', () => {
    const { fight, boss } = karrotIn('stomp');
    const startedAt = boss.stateAt;

    fight.runUntil(() => boss.state !== 'stomp');

    expect(fight.shots.map((s) => [s.name, s.vx])).toEqual([
      ['soilwave', -400],
      ['soilwave', 400],
    ]);
    expect(fight.shots[0].grounded).toBe(true);
    expect(fight.shots[0].at - startedAt).toBeGreaterThan(300);
  });

  it('lobs one carrot every 3000 ms while a mini boss lives', () => {
    const { fight, boss } = karrotIn('volley');
    boss.takeDamage(999);
    fight.runUntil(() => boss.state === 'shield');
    const shieldAt = boss.stateAt;
    fight.shots.length = 0;

    fight.run(9100);

    expect(fight.shots.map((s) => s.name)).toEqual(['babycarrot', 'babycarrot', 'babycarrot']);
    fight.shots.forEach((shot, i) => {
      near(shot.at - shieldAt, (i + 1) * 3000);
    });
  });
});

describe('mini bosses', () => {
  function mini(kind: PastBoss) {
    const fight = new FakeFight(DIFFICULTIES.hard.enemySpeed);
    const boss = new Boss(fight.host, kind, MINI_HP, 800);
    // Below half health a world boss rages. A mini boss keeps the smaller counts.
    boss.hp = 1;
    boss.begin();
    return { fight, boss };
  }

  it.each<[PastBoss, string, string, Record<string, number>]>([
    ['lavaboss', 'throw', 'walk', { mini_lavaball: 2 }],
    ['queen', 'dash', 'shoot', { mini_bullet: 2 }],
    ['stormking', 'drift', 'bolts', { mini_bolt: 2 }],
    ['empress', 'drift', 'pulse', { mini_shock: 6 }],
    ['baboon', 'toss', 'pound', { mini_rock: 2, mini_quake: 2 }],
    ['nutcracker', 'run', 'crack', { mini_walnut: 2 }],
  ])('%s runs only %s and %s, with its own smaller shots', (kind, first, second, expected) => {
    const { fight, boss } = mini(kind);

    const moves = movesMade(fight, boss, 3);

    expect(moves).toEqual([first, second, first]);
    const counts: Record<string, number> = {};
    for (const shot of fight.shots) counts[shot.name] = (counts[shot.name] ?? 0) + 1;
    expect(counts).toEqual(expected);
  });

  it("drops none of the Storm King's bolts once the pending casts are cancelled", () => {
    const { fight, boss } = mini('stormking');
    fight.runUntil(() => fight.warnings.length > 0);

    boss.cancelPending();
    fight.run(1200);

    expect(fight.shots).toEqual([]);
  });
});

describe('random boss lines', () => {
  type Talker = keyof typeof BOSS_QUEUES;
  const TALKERS = Object.keys(BOSS_SPEECH) as Talker[];

  function fightWith(kind: Talker, enemySpeed = DIFFICULTIES.hard.enemySpeed) {
    const fight = new FakeFight(enemySpeed);
    const boss = new Boss(fight.host, kind, KING_HP);
    const plan = BOSS_SPEECH[kind];
    if (!plan) throw new Error(`${kind} has no lines`);
    return { fight, boss, plan, speech: fight.speeches[0] };
  }

  /** The same, on the first frame of a line. */
  function speaking(kind: Talker, enemySpeed?: number) {
    const all = fightWith(kind, enemySpeed);
    all.fight.runUntil(() => all.speech.visible);
    return all;
  }

  it.each(TALKERS)('%s says his own lines, only on his speaking move', (kind) => {
    const { fight, boss, plan, speech } = fightWith(kind);
    const said: { text: string; at: number }[] = [];
    let wasVisible = false;

    for (let i = 0; i < 40_000 / FRAME_MS; i++) {
      fight.frame();
      if (speech.visible) {
        expect(boss.state).toBe(plan.move);
        expect(fight.now - boss.stateAt).toBeLessThan(LINE_MS);
        expect(speech.x - speech.width / 2).toBeGreaterThanOrEqual(8);
        expect(speech.x + speech.width / 2).toBeLessThanOrEqual(W - 8);
        expect(speech.y).toBeGreaterThanOrEqual(128);
        if (!wasVisible) said.push({ text: speech.text, at: fight.now });
      }
      wasVisible = speech.visible;
    }

    expect(fight.speeches).toHaveLength(1);
    expect(speech.use).toBe('line');
    expect(said.length).toBeGreaterThanOrEqual(2);
    said.forEach(({ text, at }, i) => {
      expect(plan.lines).toContain(text);
      if (i === 0) return;
      expect(text).not.toBe(said[i - 1].text);
      expect(at - said[i - 1].at).toBeGreaterThanOrEqual(LINE_GAP_MS - 0.01);
    });
  });

  it('follows the boss while he moves', () => {
    const { fight, boss, speech } = speaking('lavaboss');
    const from = speech.x;

    fight.run(500);

    expect(speech.visible).toBe(true);
    expect(speech.x).toBeLessThan(from);
    expect(speech.x).toBe(boss.x);
  });

  it('holds the Baboon King back while the banner is up', () => {
    const { fight, boss } = speaking('baboon');

    expect(boss.state).toBe('toss');
    expect(fight.now).toBeGreaterThan(2500);
  });

  it('ends a line at once when the boss is stunned, and it does not come back', () => {
    const { fight, boss, speech } = speaking('stormking');

    boss.stunnedUntil = fight.now + 200;
    fight.frame();
    expect(speech.visible).toBe(false);

    fight.run(600);
    expect(speech.visible).toBe(false);
  });

  it('ends a line at once when the boss is beaten', () => {
    const { boss, speech } = speaking('queen');

    boss.takeDamage(999);

    expect(speech.visible).toBe(false);
  });

  it("ends King Karrot's line at once when a phase starts", () => {
    const { boss, speech } = speaking('karrot');

    boss.takeDamage(999);

    expect(boss.state).toBe('call');
    expect(speech.visible).toBe(false);
  });

  // On easy these two moves outlast a line, so only the time limit can end it.
  it.each(['queen', 'baboon'] as const)('ends a line of the %s after 1600 ms', (kind) => {
    const { fight, boss, plan, speech } = speaking(kind, DIFFICULTIES.easy.enemySpeed);
    const from = fight.now;

    fight.runUntil(() => !speech.visible);

    near(fight.now - from, 1600);
    expect(boss.state).toBe(plan.move);
  });

  it('ends a line at once when the hero loses a life', () => {
    const { boss, speech } = speaking('empress');

    boss.hushLines();

    expect(speech.visible).toBe(false);
  });

  it('stays quiet for 6 s from a lost life, not from the last line', () => {
    const { fight, boss, speech } = speaking('empress');
    fight.run(3000);

    boss.hushLines();
    const hushedAt = fight.now;
    fight.runUntil(() => speech.visible);

    expect(fight.now - hushedAt).toBeGreaterThanOrEqual(6000 - 0.01);
  });

  it('takes the text away with the boss', () => {
    const { boss, speech } = fightWith('lavaboss');

    boss.destroy();

    expect(speech.destroyed).toBe(true);
  });

  it.each(TALKERS.filter((k): k is PastBoss => k !== 'karrot'))(
    'gives a mini %s nothing to say',
    (kind) => {
      const fight = new FakeFight(DIFFICULTIES.hard.enemySpeed);

      new Boss(fight.host, kind, MINI_HP, 800).begin();
      fight.run(5000);

      expect(fight.speeches).toEqual([]);
    },
  );
});

describe.each([
  ['world boss', undefined],
  ['mini boss', 800],
])("the Nutcracker's shout as a %s", (_case, miniAt) => {
  function nutcracker() {
    const fight = new FakeFight(DIFFICULTIES.hard.enemySpeed);
    const boss = new Boss(fight.host, 'nutcracker', KING_HP, miniAt);
    if (miniAt !== undefined) boss.begin();
    return { fight, boss, speech: fight.speeches[0] };
  }

  function shouting() {
    const all = nutcracker();
    all.fight.runUntil(() => all.speech.visible);
    return all;
  }

  it('is all he says, for 900 ms of each run', () => {
    const { fight, boss, speech } = shouting();
    const from = fight.now;
    expect([boss.state, speech.text, speech.use]).toEqual(['run', "CAN'T CATCH ME!", 'warning']);
    boss.hushLines();
    expect(speech.visible).toBe(true);
    fight.runUntil(() => !speech.visible);

    near(fight.now - from, 900);
  });

  it('keeps its 900 ms when a stun lands as the run starts', () => {
    const { fight, boss, speech } = nutcracker();
    fight.runUntil(() => boss.state === 'run');
    expect(speech.visible).toBe(false);

    boss.stunnedUntil = fight.now + 900;
    fight.run(800);
    expect(speech.visible).toBe(false);
    fight.runUntil(() => speech.visible);
    const from = fight.now;
    fight.runUntil(() => !speech.visible);

    near(fight.now - from, 900);
  });

  it('is not cut by a stun', () => {
    const { fight, boss, speech } = shouting();
    const from = fight.now;

    boss.stunnedUntil = from + 2000;
    fight.runUntil(() => !speech.visible);

    near(fight.now - from, 900);
  });

  it('ends at once when he is beaten', () => {
    const { boss, speech } = shouting();

    boss.takeDamage(999);

    expect(speech.visible).toBe(false);
  });
});
