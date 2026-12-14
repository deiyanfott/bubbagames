import { describe, expect, it } from 'vitest';
import { BOSS_LEVEL, COMMON_POWERS, GROUND_Y, MAP_ORDER, NORMAL_LEVELS, T, W } from '../constants';
import type { MapId } from '../constants';
import { buildLevel, solidAt } from './level';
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
  });

  it('only builds lakes in the desert', () => {
    for (const [map, level] of EVERY_LEVEL) {
      if (map !== 'desert') expect(buildLevel(map, level).lakes, `${map} ${level}`).toHaveLength(0);
    }
  });

  it('falls back to the desert enemy list for a map without its own', () => {
    expect(buildLevel('coral', 2).spawnTable).toEqual(buildLevel('desert', 2).spawnTable);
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
