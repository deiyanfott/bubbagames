import { describe, expect, it } from 'vitest';
import { BOSS_LEVEL, COMMON_POWERS, GROUND_Y, MAP_ORDER, NORMAL_LEVELS, T, W } from '../constants';
import type { MapId, PowerId } from '../constants';
import {
  ARENA_SPOTS,
  BOSS_SUMMONS,
  ENEMY_TEX,
  WORLD_BOSS,
  buildLevel,
  levelSeed,
  solidAt,
  worldEnemyKinds,
} from './level';
import type { LevelDef } from './level';

const NORMAL = Array.from({ length: NORMAL_LEVELS }, (_, i) => i + 1);
const EVERY_LEVEL: [MapId, number][] = MAP_ORDER.flatMap((map) =>
  NORMAL.map((level): [MapId, number] => [map, level]),
);

/** Ground pieces (solid, pits, lakes, cracked ice) as [start, end] tile ranges, in order. */
function groundPieces(def: LevelDef): [number, number][] {
  const pieces: [number, number][] = [
    ...def.segs.map((s): [number, number] => [s.x / T, (s.x + s.w) / T]),
    ...def.pits.map((p): [number, number] => [p.x / T, (p.x + p.w) / T]),
    ...def.lakes.map((l): [number, number] => [l.x / T, (l.x + l.w) / T]),
    ...def.cracks.map((x): [number, number] => [x / T, x / T + 1]),
  ];
  return pieces.sort((a, b) => a[0] - b[0]);
}

describe('buildLevel', () => {
  it('builds the same level every time for the same map and level', () => {
    expect(buildLevel('tundra', 3)).toEqual(buildLevel('tundra', 3));
  });

  it('makes each level longer than the one before', () => {
    for (const map of MAP_ORDER) {
      const lengths = NORMAL.map((level) => buildLevel(map, level).length);
      expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
      expect(new Set(lengths).size).toBe(lengths.length);
    }
  });

  it('spawns enemies faster and allows more of them as levels go up', () => {
    const defs = NORMAL.map((level) => buildLevel('desert', level));
    const every = defs.map((d) => d.spawnEveryMs);
    const most = defs.map((d) => d.maxAlive);

    expect(every).toEqual([...every].sort((a, b) => b - a));
    expect(most).toEqual([...most].sort((a, b) => a - b));
  });

  it.each(EVERY_LEVEL)(
    '%s level %i covers the whole floor once, with no gaps or overlaps',
    (map, level) => {
      const def = buildLevel(map, level);

      const pieces = groundPieces(def);

      expect(pieces[0][0]).toBe(0);
      for (let i = 1; i < pieces.length; i++)
        expect(pieces[i][0], `piece ${i}`).toBe(pieces[i - 1][1]);
      expect(pieces[pieces.length - 1][1]).toBe(def.length / T);
    },
  );

  it.each(EVERY_LEVEL)(
    '%s level %i places checkpoint, puzzle totem, gate and exit in order',
    (map, level) => {
      const def = buildLevel(map, level);

      expect(def.checkpointX).toBeGreaterThan(0);
      expect(def.totemX).toBeGreaterThan(def.checkpointX);
      expect(def.gateX).toBeGreaterThan(def.totemX);
      expect(def.exitX).toBeGreaterThan(def.gateX);
      expect(def.exitX).toBeLessThan(def.length);
    },
  );

  it.each(EVERY_LEVEL)(
    '%s level %i keeps solid ground at the checkpoint, totem, gate and exit',
    (map, level) => {
      const def = buildLevel(map, level);

      for (const x of [def.checkpointX, def.totemX, def.gateX, def.exitX])
        expect(solidAt(def, x), `x=${x}`).toBe(true);
    },
  );

  it.each(EVERY_LEVEL)(
    '%s level %i has no pit wider than 3 tiles, so every hero can jump it',
    (map, level) => {
      for (const pit of buildLevel(map, level).pits) expect(pit.w / T).toBeLessThanOrEqual(3);
    },
  );

  it.each(EVERY_LEVEL)('%s level %i has a high platform for placed power-ups', (map, level) => {
    expect(buildLevel(map, level).plats.some((p) => p.y < GROUND_Y - 200)).toBe(true);
  });

  it('places a starter power-up on level 1 only', () => {
    const near = (def: LevelDef) => def.pickups.filter((p) => p.x === 7 * T);

    expect(near(buildLevel('desert', 1))).toHaveLength(1);
    expect(near(buildLevel('desert', 2))).toHaveLength(0);
  });

  it('places gold on levels 2 and 4 and rainbow on levels 3 and 5', () => {
    for (const map of MAP_ORDER) {
      const kinds = NORMAL.map((level) => buildLevel(map, level).pickups.map((p) => p.kind));
      expect(kinds.map((k) => k.includes('gold'))).toEqual([false, true, false, true, false]);
      expect(kinds.map((k) => k.includes('rainbow'))).toEqual([false, false, true, false, true]);
    }
  });

  it("drops only the map's common power-ups at the checkpoint", () => {
    for (const [map, level] of EVERY_LEVEL) {
      const def = buildLevel(map, level);
      const atCheckpoint = def.pickups.find((p) => p.x === def.checkpointX + 2 * T);
      expect(atCheckpoint && COMMON_POWERS[map].includes(atCheckpoint.kind)).toBe(true);
    }
  });

  it('puts wind before a two-tile gap in the Cloud Palace', () => {
    for (const level of NORMAL) {
      const def = buildLevel('cloud', level);
      expect(def.winds.length).toBeGreaterThan(0);
      for (const w of def.winds) expect(def.pits).toContainEqual({ x: w.x + w.w, w: 2 * T });
    }
  });

  it('uses map-specific obstacles', () => {
    const kinds = (map: MapId) =>
      new Set(NORMAL.flatMap((l) => buildLevel(map, l).statics.map((s) => s.kind)));

    expect([...kinds('desert')]).toEqual(['cactus']);
    expect([...kinds('cloud')]).toEqual(['statue']);
    expect(kinds('tundra')).toEqual(new Set(['seal', 'snowman']));
    expect(kinds('forest')).toEqual(new Set(['boulder', 'flytrap']));
  });

  it('only builds lakes in the desert', () => {
    for (const [map, level] of EVERY_LEVEL) {
      if (map !== 'desert') expect(buildLevel(map, level).lakes, `${map} ${level}`).toHaveLength(0);
    }
  });
});

describe('Coral Reef levels', () => {
  const reef = (level: number) => buildLevel('coral', level);
  const count = (level: number, kind: string) =>
    reef(level).statics.filter((s) => s.kind === kind).length;

  it('uses its own seed, 4000 + level x 37', () => {
    expect(levelSeed('coral', 1)).toBe(4037);
    expect(levelSeed('coral', 5)).toBe(4185);
    expect(levelSeed('desert', 1)).toBe(1037);
    expect(levelSeed('tundra', 1)).toBe(2037);
  });

  it('is shaped differently from the Cloud Palace', () => {
    expect(reef(3).segs).not.toEqual(buildLevel('cloud', 3).segs);
  });

  it('follows the spawn table in the spec', () => {
    expect(reef(1).spawnTable).toEqual([
      ['crab', 4],
      ['shark', 1],
    ]);
    expect(reef(5).spawnTable).toEqual([
      ['crab', 3],
      ['shark', 3],
      ['boxjelly', 3],
      ['eel', 2],
    ]);
  });

  it('adds box jellyfish and electric eels on levels 4 and 5 only', () => {
    for (const level of NORMAL) {
      const kinds = reef(level).spawnTable.map(([k]) => k);
      expect(kinds.includes('boxjelly'), `level ${level}`).toBe(level >= 4);
      expect(kinds.includes('eel'), `level ${level}`).toBe(level >= 4);
    }
  });

  it('has the same length, spawn rate and enemy cap as the other worlds', () => {
    for (const level of NORMAL) {
      expect(reef(level).length).toBe(buildLevel('desert', level).length);
      expect(reef(level).spawnEveryMs).toBe(buildLevel('desert', level).spawnEveryMs);
      expect(reef(level).maxAlive).toBe(buildLevel('desert', level).maxAlive);
    }
  });

  it('places seaweed and urchins as obstacles, and nothing else', () => {
    const kinds = new Set(NORMAL.flatMap((l) => reef(l).statics.map((s) => s.kind)));
    expect(kinds).toEqual(new Set(['seaweed', 'urchin']));
  });

  it('builds trenches and undertow, with no lakes and no cracked ice', () => {
    for (const level of NORMAL) {
      expect(reef(level).pits.length, `level ${level} trenches`).toBeGreaterThan(0);
      expect(reef(level).lakes).toHaveLength(0);
      expect(reef(level).cracks).toHaveLength(0);
    }
  });

  it('keeps every undertow stretch in front of a two-tile trench', () => {
    for (const level of NORMAL) {
      for (const w of reef(level).winds)
        expect(reef(level).pits).toContainEqual({ x: w.x + w.w, w: 2 * T });
    }
  });

  it('asks for the feature counts in the spec when the level has room', () => {
    // Trenches include the one that ends each undertow stretch.
    const wanted = [
      { undertow: 0, seaweed: 1, urchins: 2 },
      { undertow: 1, seaweed: 2, urchins: 2 },
      { undertow: 2, seaweed: 2, urchins: 3 },
      { undertow: 2, seaweed: 3, urchins: 3 },
      { undertow: 3, seaweed: 3, urchins: 4 },
    ];
    NORMAL.forEach((level, i) => {
      expect(reef(level).winds.length, `undertow ${level}`).toBeLessThanOrEqual(wanted[i].undertow);
      expect(count(level, 'seaweed'), `seaweed ${level}`).toBeLessThanOrEqual(wanted[i].seaweed);
      expect(count(level, 'urchin'), `urchins ${level}`).toBeLessThanOrEqual(wanted[i].urchins);
    });
    // Levels 1 and 2 have plenty of room, so they get exactly what the spec lists.
    expect(count(1, 'seaweed')).toBe(1);
    expect(count(1, 'urchin')).toBe(2);
    expect(reef(2).winds).toHaveLength(1);
  });

  it('has seaweed and urchins on every level, and no more trenches than the spec table', () => {
    // Trenches per level from the Coral Reef level table, not counting the one ending each undertow.
    const maxTrenches = [1, 2, 2, 3, 3];
    NORMAL.forEach((level, i) => {
      const def = reef(level);
      expect(count(level, 'seaweed'), `seaweed ${level}`).toBeGreaterThanOrEqual(1);
      expect(count(level, 'urchin'), `urchins ${level}`).toBeGreaterThanOrEqual(1);
      expect(def.pits.length - def.winds.length, `trenches ${level}`).toBeLessThanOrEqual(
        maxTrenches[i],
      );
    });
  });

  it('opens the boss arena with blue on the top shelf', () => {
    const arena = buildLevel('coral', BOSS_LEVEL);
    expect(arena.pickups).toEqual([{ x: W / 2, y: GROUND_Y - 290, kind: 'blue' }]);
  });

  it('starts level 1 with pink', () => {
    expect(reef(1).pickups.find((p) => p.x === 7 * T)?.kind).toBe('pink');
  });
});

describe('wind and undertow stretches', () => {
  // GameScene.activeGust returns the first stretch that matches, which is only right if no two overlap.
  it.each(EVERY_LEVEL)('%s level %i has no overlapping stretches', (map, level) => {
    const winds = [...buildLevel(map, level).winds].sort((a, b) => a.x - b.x);

    winds.slice(1).forEach((w, i) => {
      expect(w.x, `stretch ${i + 1}`).toBeGreaterThanOrEqual(winds[i].x + winds[i].w);
    });
  });
});

describe('boss arena', () => {
  it.each(MAP_ORDER)('%s boss level is a single flat screen with three platforms', (map) => {
    const def = buildLevel(map, BOSS_LEVEL);

    expect(def.boss).toBe(true);
    expect(def.length).toBe(W);
    expect(def.segs).toEqual([{ x: 0, w: W }]);
    expect(def.pits).toHaveLength(0);
    expect(def.plats).toHaveLength(3);
    expect(def.spawnTable).toHaveLength(0);
  });
});

describe('solidAt', () => {
  it('is false over a pit and true just before it', () => {
    const def = buildLevel('desert', 3);
    const pit = def.pits[0];

    expect(solidAt(def, pit.x + 1)).toBe(false);
    expect(solidAt(def, pit.x - 1)).toBe(true);
  });

  it('is false past the end of the level', () => {
    const def = buildLevel('desert', 1);

    expect(solidAt(def, def.length + 10)).toBe(false);
  });
});

describe('worldEnemyKinds', () => {
  it.each(MAP_ORDER)(
    'equals the spawn table kinds, both placed obstacles and boss summons of %s',
    (map) => {
      const boss = WORLD_BOSS[map];
      const expected = new Set<string>(BOSS_SUMMONS[boss]);
      for (const level of [...NORMAL, BOSS_LEVEL]) {
        const def = buildLevel(map, level);
        for (const [kind] of def.spawnTable) expected.add(kind);
        for (const s of def.statics) expected.add(s.kind);
      }

      const kinds = worldEnemyKinds(map);

      expect(new Set(kinds)).toEqual(expected);
      expect(new Set(kinds).size).toBe(kinds.length);
    },
  );

  it('no enemy kind is used by two worlds', () => {
    const owner = new Map<string, MapId>();
    for (const map of MAP_ORDER) {
      for (const kind of worldEnemyKinds(map)) {
        expect(owner.get(kind), `${kind} in ${map}`).toBeUndefined();
        owner.set(kind, map);
      }
    }
  });
});

describe('cracked ice', () => {
  it.each(
    MAP_ORDER.flatMap((map) => [...NORMAL, BOSS_LEVEL].map((l): [MapId, number] => [map, l])),
  )('only %s level %i may have cracks when it is on tundra or cloud', (map, level) => {
    if (buildLevel(map, level).cracks.length > 0) expect(['tundra', 'cloud']).toContain(map);
  });
});

describe('Mossvine Wilds levels', () => {
  const forest = (level: number) => buildLevel('forest', level);
  const count = (level: number, kind: string) =>
    forest(level).statics.filter((s) => s.kind === kind).length;
  /** The spec's counts: ravines and boulders ceil((level + 1) / 2), flytraps 1 + ceil(level / 2). */
  const wanted = [
    { ravines: 1, boulders: 1, flytraps: 2 },
    { ravines: 2, boulders: 2, flytraps: 2 },
    { ravines: 2, boulders: 2, flytraps: 3 },
    { ravines: 3, boulders: 3, flytraps: 3 },
    { ravines: 3, boulders: 3, flytraps: 4 },
  ];

  it('uses its own seed, 5000 + level x 37', () => {
    expect(levelSeed('forest', 1)).toBe(5037);
    expect(levelSeed('forest', 5)).toBe(5185);
  });

  it('follows the spawn table in the spec', () => {
    expect(forest(1).spawnTable).toEqual([
      ['fireant', 3],
      ['mosquito', 1],
      ['branch', 2],
    ]);
    expect(forest(5).spawnTable).toEqual([
      ['fireant', 3],
      ['mosquito', 3],
      ['branch', 4],
      ['chimp', 2],
      ['evilfairy', 2],
    ]);
  });

  it('adds chimpanzees and evil fairies on levels 4 and 5 only', () => {
    for (const level of NORMAL) {
      const kinds = forest(level).spawnTable.map(([k]) => k);
      expect(kinds.includes('chimp'), `level ${level}`).toBe(level >= 4);
      expect(kinds.includes('evilfairy'), `level ${level}`).toBe(level >= 4);
    }
  });

  it('never spawns flytraps, boulders or evil fairies as a Desert fallback', () => {
    for (const level of NORMAL) {
      const kinds = forest(level).spawnTable.map(([k]) => k);
      expect(kinds, `level ${level}`).not.toContain('scorpion');
      expect(kinds, `level ${level}`).not.toContain('flytrap');
      expect(kinds, `level ${level}`).not.toContain('boulder');
      if (level <= 3) expect(kinds, `level ${level}`).not.toContain('evilfairy');
    }
  });

  it('has the same length, spawn rate and enemy cap as the other worlds', () => {
    for (const level of NORMAL) {
      expect(forest(level).length).toBe(buildLevel('desert', level).length);
      expect(forest(level).spawnEveryMs).toBe(buildLevel('desert', level).spawnEveryMs);
      expect(forest(level).maxAlive).toBe(buildLevel('desert', level).maxAlive);
    }
  });

  it('builds ravines only: no lakes, cracked ice or wind', () => {
    for (const level of NORMAL) {
      expect(forest(level).pits.length, `level ${level} ravines`).toBeGreaterThan(0);
      expect(forest(level).lakes).toHaveLength(0);
      expect(forest(level).cracks).toHaveLength(0);
      expect(forest(level).winds).toHaveLength(0);
    }
  });

  it('is shaped differently from the Coral Reef and the Cloud Palace', () => {
    expect(forest(3).segs).not.toEqual(buildLevel('coral', 3).segs);
    expect(forest(3).segs).not.toEqual(buildLevel('cloud', 3).segs);
  });

  it.each(NORMAL)(
    'level %i has every feature type at least once, and no more than the spec',
    (level) => {
      const w = wanted[level - 1];
      expect(forest(level).pits.length, 'ravines').toBeGreaterThanOrEqual(1);
      expect(forest(level).pits.length, 'ravines').toBeLessThanOrEqual(w.ravines);
      expect(count(level, 'boulder'), 'boulders').toBeGreaterThanOrEqual(1);
      expect(count(level, 'boulder'), 'boulders').toBeLessThanOrEqual(w.boulders);
      expect(count(level, 'flytrap'), 'flytraps').toBeGreaterThanOrEqual(1);
      expect(count(level, 'flytrap'), 'flytraps').toBeLessThanOrEqual(w.flytraps);
    },
  );

  it('gets exactly the spec counts on every level with the seeded layout', () => {
    for (const level of NORMAL) {
      const w = wanted[level - 1];
      expect(forest(level).pits, `ravines ${level}`).toHaveLength(w.ravines);
      expect(count(level, 'boulder'), `boulders ${level}`).toBe(w.boulders);
      expect(count(level, 'flytrap'), `flytraps ${level}`).toBe(w.flytraps);
    }
  });

  it('never has fewer ravines, boulders or flytraps than the level before', () => {
    for (const level of NORMAL.slice(1)) {
      expect(forest(level).pits.length, `ravines ${level}`).toBeGreaterThanOrEqual(
        forest(level - 1).pits.length,
      );
      expect(count(level, 'boulder'), `boulders ${level}`).toBeGreaterThanOrEqual(
        count(level - 1, 'boulder'),
      );
      expect(count(level, 'flytrap'), `flytraps ${level}`).toBeGreaterThanOrEqual(
        count(level - 1, 'flytrap'),
      );
    }
  });

  /** The spec's spawn weights (docs/spec/game-design.md, Mossvine Wilds levels). */
  const specSpawns: [string, number][][] = [
    [
      ['fireant', 3],
      ['mosquito', 1],
      ['branch', 2],
    ],
    [
      ['fireant', 3],
      ['mosquito', 2],
      ['branch', 2],
    ],
    [
      ['fireant', 3],
      ['mosquito', 3],
      ['branch', 3],
    ],
    [
      ['fireant', 3],
      ['mosquito', 3],
      ['branch', 3],
      ['chimp', 2],
      ['evilfairy', 1],
    ],
    [
      ['fireant', 3],
      ['mosquito', 3],
      ['branch', 4],
      ['chimp', 2],
      ['evilfairy', 2],
    ],
  ];

  it.each(NORMAL)('level %i spawns the kinds and weights in the spec table', (level) => {
    expect(forest(level).spawnTable).toEqual(specSpawns[level - 1]);
  });

  it('opens the boss arena with blue on the top shelf', () => {
    const arena = buildLevel('forest', BOSS_LEVEL);
    expect(arena.pickups).toEqual([{ x: W / 2, y: GROUND_Y - 290, kind: 'blue' }]);
  });

  it('starts level 1 with pink', () => {
    expect(forest(1).pickups.find((p) => p.x === 7 * T)?.kind).toBe('pink');
  });

  it('ends with the Baboon King, who summons chimpanzees then evil fairies', () => {
    expect(WORLD_BOSS.forest).toBe('baboon');
    expect(BOSS_SUMMONS.baboon).toEqual(['chimp', 'evilfairy']);
  });

  it('names no hero texture or Tundra shot for its art', () => {
    for (const kind of worldEnemyKinds('forest')) {
      expect(ENEMY_TEX[kind]).not.toBe('fairy');
    }
    expect(ENEMY_TEX.evilfairy).toBe('evilfairy');
    expect(ENEMY_TEX.boulder).toBe('boulder');
  });
});

describe('Sugarplum Peaks levels', () => {
  const candy = (level: number) => buildLevel('candy', level);
  const count = (level: number, kind: string) =>
    candy(level).statics.filter((s) => s.kind === kind).length;
  /** The spec's counts: pits and canes ceil((level + 1) / 2), placed shooters ceil(level / 2). */
  const wanted = [
    { pits: 1, canes: 1, shooters: 1 },
    { pits: 2, canes: 2, shooters: 1 },
    { pits: 2, canes: 2, shooters: 2 },
    { pits: 3, canes: 3, shooters: 2 },
    { pits: 3, canes: 3, shooters: 3 },
  ];
  /** The spec's spawn weights (docs/spec/game-design.md, Sugarplum Peaks levels). */
  const specSpawns: [string, number][][] = [
    [
      ['reindeer', 3],
      ['gumball', 2],
      ['creamshooter', 1],
      ['marshmallow', 1],
    ],
    [
      ['reindeer', 3],
      ['gumball', 2],
      ['creamshooter', 2],
      ['marshmallow', 1],
    ],
    [
      ['reindeer', 3],
      ['gumball', 3],
      ['creamshooter', 2],
      ['marshmallow', 2],
    ],
    [
      ['reindeer', 3],
      ['gumball', 3],
      ['creamshooter', 2],
      ['marshmallow', 2],
      ['evilelf', 1],
      ['gingermini', 1],
    ],
    [
      ['reindeer', 3],
      ['gumball', 4],
      ['creamshooter', 2],
      ['marshmallow', 3],
      ['evilelf', 2],
      ['gingermini', 2],
    ],
  ];

  it('uses its own seed, 6000 + level x 37', () => {
    expect(levelSeed('candy', 1)).toBe(6037);
    expect(levelSeed('candy', 5)).toBe(6185);
  });

  it.each(NORMAL)('level %i spawns the kinds and weights in the spec table', (level) => {
    expect(candy(level).spawnTable).toEqual(specSpawns[level - 1]);
  });

  it.each(NORMAL)('level %i has the spec counts of pits, canes and placed shooters', (level) => {
    const w = wanted[level - 1];
    expect(candy(level).pits, 'caramel pits').toHaveLength(w.pits);
    expect(count(level, 'candycane'), 'canes').toBe(w.canes);
    expect(count(level, 'creamshooter'), 'placed shooters').toBe(w.shooters);
    expect(candy(level).lakes).toHaveLength(0);
    expect(candy(level).cracks).toHaveLength(0);
    expect(candy(level).winds).toHaveLength(0);
  });

  it('opens the boss arena with blue on the top shelf', () => {
    expect(buildLevel('candy', BOSS_LEVEL).pickups).toEqual([
      { x: W / 2, y: GROUND_Y - 290, kind: 'blue' },
    ]);
  });

  it('starts level 1 with pink', () => {
    expect(candy(1).pickups.find((p) => p.x === 7 * T)?.kind).toBe('pink');
  });

  it('has its own layout, unlike the Mossvine Wilds', () => {
    expect(candy(3).segs).not.toEqual(buildLevel('forest', 3).segs);
  });
});

describe("King Karrot's arena", () => {
  it('is flat with three shelves, no pits and no placed power-ups', () => {
    const def = buildLevel('king', BOSS_LEVEL);

    expect(def.boss).toBe(true);
    expect(def.length).toBe(W);
    expect(def.segs).toEqual([{ x: 0, w: W }]);
    expect(def.plats).toHaveLength(3);
    expect([def.pits, def.lakes, def.cracks, def.statics]).toEqual([[], [], [], []]);
  });

  it('starts with one small heal on the top shelf and no pink, blue, gold or rainbow', () => {
    expect(buildLevel('king', BOSS_LEVEL).pickups).toEqual([{ ...ARENA_SPOTS.heal, kind: 'heal' }]);
  });

  it('keeps every arena power-up over the middle shelf', () => {
    const shelf = buildLevel('king', BOSS_LEVEL).plats[2];

    for (const spot of Object.values(ARENA_SPOTS)) {
      expect(spot.x).toBeGreaterThan(shelf.x);
      expect(spot.x).toBeLessThan(shelf.x + shelf.w);
      expect(spot.y).toBeLessThan(shelf.y);
    }
  });

  it('is the only map that places or drops a heal', () => {
    for (const map of MAP_ORDER) {
      const kinds: PowerId[] = [...COMMON_POWERS[map]];
      for (let level = 1; level <= BOSS_LEVEL; level++)
        kinds.push(...buildLevel(map, level).pickups.map((p) => p.kind));

      expect(kinds, map).not.toContain('heal');
      expect(kinds, map).not.toContain('fullheal');
    }
  });

  it.each(NORMAL)('is what level %i builds too, as his map has only the boss', (level) => {
    expect(buildLevel('king', level)).toEqual(buildLevel('king', BOSS_LEVEL));
  });

  it('spawns and summons no enemy kinds', () => {
    expect(worldEnemyKinds('king')).toEqual([]);
    expect(WORLD_BOSS.king).toBe('karrot');
  });
});
