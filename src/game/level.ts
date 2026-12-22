// Builds the layout of each level from a fixed seed, so every level is the same each time it is played.
import type { MapId, PowerId } from '../constants';
import type { BossKind } from './bosses';
import { BOSS_LEVEL, COMMON_POWERS, FINAL_MAP, GROUND_Y, H, T, W } from '../constants';

export interface Seg {
  x: number;
  w: number;
}
export interface Pit {
  x: number;
  w: number;
}
export interface Lake {
  x: number;
  w: number;
}
export interface Plat {
  x: number;
  y: number;
  w: number;
}
export interface Pickup {
  x: number;
  y: number;
  kind: PowerId;
}
export type EnemyKind =
  | 'scorpion'
  | 'cactus'
  | 'sandworm'
  | 'vulture'
  | 'whirlwind'
  | 'imp'
  | 'yeti'
  | 'bear'
  | 'snowman'
  | 'icicle'
  | 'seal'
  | 'deckhand'
  | 'thundercloud'
  | 'harpy'
  | 'windsprite'
  | 'gargoyle'
  | 'statue'
  | 'stormimp'
  | 'crab'
  | 'shark'
  | 'boxjelly'
  | 'eel'
  | 'urchin'
  | 'seaweed'
  | 'flytrap'
  | 'branch'
  | 'fireant'
  | 'mosquito'
  | 'boulder'
  | 'chimp'
  | 'evilfairy'
  | 'creamshooter'
  | 'gumball'
  | 'reindeer'
  | 'marshmallow'
  | 'candycane'
  | 'evilelf'
  | 'gingermini';

/** A stretch where wind gusts push the player, usually toward a gap. */
export interface Wind {
  x: number;
  w: number;
  dir: number;
}

export interface LevelDef {
  map: MapId;
  level: number;
  boss: boolean;
  length: number;
  segs: Seg[]; // solid ground, top at GROUND_Y
  cracks: number[]; // x of single crumbly ice tiles (top at GROUND_Y)
  pits: Pit[]; // lava (desert), freezing water (tundra), sky gaps (cloud) or trenches (coral)
  lakes: Lake[]; // swimmable water basins
  plats: Plat[];
  winds: Wind[]; // wind gusts (cloud) or undertow (coral)
  statics: { kind: EnemyKind; x: number }[]; // cacti, seals, snowmen placed in the level
  pickups: Pickup[];
  checkpointX: number;
  totemX: number;
  gateX: number;
  exitX: number;
  spawnTable: [EnemyKind, number][];
  spawnEveryMs: number;
  maxAlive: number;
}

export const LAKE_SURFACE = GROUND_Y + 12;
export const LAKE_FLOOR = GROUND_Y + 2 * T;
export const PIT_SURFACE = GROUND_Y + T;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type SpawnTable = [EnemyKind, number][][];

const DESERT_SPAWNS: SpawnTable = [
  [
    ['scorpion', 4],
    ['vulture', 1],
    ['whirlwind', 1],
    ['sandworm', 1],
  ],
  [
    ['scorpion', 3],
    ['vulture', 2],
    ['whirlwind', 1],
    ['sandworm', 2],
  ],
  [
    ['scorpion', 3],
    ['vulture', 3],
    ['whirlwind', 2],
    ['sandworm', 3],
  ],
  [
    ['scorpion', 3],
    ['vulture', 3],
    ['whirlwind', 2],
    ['sandworm', 3],
    ['imp', 1],
  ],
  [
    ['scorpion', 3],
    ['vulture', 4],
    ['whirlwind', 2],
    ['sandworm', 4],
    ['imp', 2],
  ],
];

const SPAWNS: Record<MapId, SpawnTable> = {
  desert: DESERT_SPAWNS,
  tundra: [
    [
      ['bear', 3],
      ['snowman', 1],
      ['icicle', 2],
    ],
    [
      ['bear', 3],
      ['snowman', 2],
      ['icicle', 2],
      ['yeti', 1],
    ],
    [
      ['bear', 3],
      ['snowman', 2],
      ['icicle', 3],
      ['yeti', 2],
    ],
    [
      ['bear', 3],
      ['snowman', 2],
      ['icicle', 3],
      ['yeti', 2],
      ['deckhand', 1],
    ],
    [
      ['bear', 4],
      ['snowman', 2],
      ['icicle', 4],
      ['yeti', 3],
      ['deckhand', 2],
    ],
  ],
  cloud: [
    [
      ['harpy', 3],
      ['thundercloud', 1],
      ['windsprite', 1],
    ],
    [
      ['harpy', 3],
      ['thundercloud', 2],
      ['windsprite', 1],
      ['gargoyle', 1],
    ],
    [
      ['harpy', 3],
      ['thundercloud', 2],
      ['windsprite', 2],
      ['gargoyle', 2],
    ],
    [
      ['harpy', 3],
      ['thundercloud', 2],
      ['windsprite', 2],
      ['gargoyle', 2],
      ['stormimp', 1],
    ],
    [
      ['harpy', 4],
      ['thundercloud', 3],
      ['windsprite', 2],
      ['gargoyle', 3],
      ['stormimp', 2],
    ],
  ],
  // Coral Reef (docs/spec/game-design.md, Levels). Box jellyfish and eels join on levels 4 and 5.
  coral: [
    [
      ['crab', 4],
      ['shark', 1],
    ],
    [
      ['crab', 3],
      ['shark', 2],
    ],
    [
      ['crab', 3],
      ['shark', 3],
    ],
    [
      ['crab', 3],
      ['shark', 3],
      ['boxjelly', 2],
      ['eel', 1],
    ],
    [
      ['crab', 3],
      ['shark', 3],
      ['boxjelly', 3],
      ['eel', 2],
    ],
  ],
  // Mossvine Wilds (docs/spec/game-design.md, Levels). "fireant" is one entry that spawns a group.
  // Flytraps are placed by the generator, not spawned. Chimpanzees and evil fairies join on 4 and 5.
  forest: [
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
  ],
  // Sugarplum Peaks (docs/spec/game-design.md, Levels). Cream shooters are also placed by the
  // generator. Evil elves and gingerbread minis join on levels 4 and 5.
  candy: [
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
  ],
  // King Karrot's arena has no normal levels and no spawned enemies.
  king: [],
};

/** Layout seed base for each map. The reef, the forest and Sugarplum Peaks have their own so they don't mirror the Tundra or Cloud Palace. */
const SEED_BASE: Partial<Record<MapId, number>> = {
  desert: 1000,
  coral: 4000,
  forest: 5000,
  candy: 6000,
};

/** The seed a level is built from, so a bug report can name an exact layout. */
export function levelSeed(map: MapId, level: number): number {
  return (SEED_BASE[map] ?? 2000) + level * 37;
}

export function buildLevel(map: MapId, level: number): LevelDef {
  // King Karrot's map is only a boss arena, whatever level was asked for.
  if (level === BOSS_LEVEL || map === FINAL_MAP) return buildBossArena(map);
  const r = rng(levelSeed(map, level));
  const tiles = 62 + level * 12; // 74, 86, 98, 110, 122 tiles long
  const length = tiles * T;
  const def: LevelDef = {
    map,
    level,
    boss: false,
    length,
    segs: [],
    cracks: [],
    pits: [],
    lakes: [],
    plats: [],
    winds: [],
    statics: [],
    pickups: [],
    checkpointX: 0,
    totemX: 0,
    gateX: 0,
    exitX: (tiles - 4) * T,
    spawnTable: SPAWNS[map][level - 1],
    spawnEveryMs: [2600, 2200, 1900, 1650, 1450][level - 1],
    maxAlive: [4, 5, 6, 7, 8][level - 1],
  };
  const checkpointTile = Math.floor(tiles * 0.45);
  const gateTile = Math.floor(tiles * 0.72);
  def.checkpointX = checkpointTile * T + T / 2;
  def.gateX = gateTile * T;
  def.totemX = (gateTile - 3) * T;

  const reserved = (t0: number, t1: number) =>
    (t1 >= checkpointTile - 3 && t0 <= checkpointTile + 3) ||
    (t1 >= gateTile - 6 && t0 <= gateTile + 3) ||
    t1 >= tiles - 9;

  // Every level gets a guaranteed mix of features, shuffled into evenly spaced slots.
  type Feature = 'pit' | 'lake' | 'cracks' | 'deco' | 'deco2' | 'wind';
  const features: Feature[] = [];
  const addN = (f: Feature, n: number) => {
    for (let i = 0; i < n; i++) features.push(f);
  };
  if (map === 'desert') {
    addN('pit', 1 + level);
    addN('lake', level >= 3 ? 2 : 1);
    addN('deco', 2 + level);
  } else if (map === 'tundra') {
    addN('pit', level);
    addN('cracks', 1 + level);
    addN('deco', 2 + level);
    addN('deco2', level);
  } else if (map === 'coral') {
    // Trench counts don't include the trench that ends each undertow stretch.
    addN('pit', [1, 2, 2, 3, 3][level - 1]);
    addN('wind', [0, 1, 2, 2, 3][level - 1]);
    addN('deco', [1, 2, 2, 3, 3][level - 1]); // seaweed
    addN('deco2', [2, 2, 3, 3, 4][level - 1]); // urchins
  } else if (map === 'forest') {
    // Ravines and boulders: ceil((level + 1) / 2). Flytraps: 1 + ceil(level / 2).
    addN('pit', Math.ceil((level + 1) / 2));
    addN('deco', Math.ceil((level + 1) / 2)); // boulders
    addN('deco2', 1 + Math.ceil(level / 2)); // flytraps
  } else if (map === 'candy') {
    // Caramel pits and peppermint canes: ceil((level + 1) / 2). Placed cream shooters: ceil(level / 2).
    addN('pit', Math.ceil((level + 1) / 2));
    addN('deco', Math.ceil((level + 1) / 2));
    addN('deco2', Math.ceil(level / 2));
  } else {
    addN('wind', Math.ceil((level + 1) / 2));
    addN('pit', Math.max(1, level - 1));
    addN('cracks', Math.ceil(level / 2) + 1);
    addN('deco', level);
  }
  for (let i = features.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [features[i], features[j]] = [features[j], features[i]];
  }
  if (map === 'cloud' || map === 'coral' || map === 'forest' || map === 'candy') {
    // Interleave feature types (wind, gap, thin cloud, statue, wind, ...) so every type appears even if space runs out
    const byType = new Map<Feature, Feature[]>();
    features.forEach((f) => byType.set(f, [...(byType.get(f) ?? []), f]));
    const lists = [...byType.values()];
    features.length = 0;
    while (lists.some((l) => l.length))
      lists.forEach((l) => {
        const f = l.shift();
        if (f) features.push(f);
      });
  }

  let segStart = 0;
  // Every call has end > segStart: the first feature starts at tile 11 or later, and each later one
  // starts at least 3 tiles after the previous segment end (t advances by width + 3 or more). The
  // last break check keeps segStart below `tiles`.
  const closeSeg = (end: number) => {
    def.segs.push({ x: segStart * T, w: (end - segStart) * T });
  };
  const width = (f: Feature) =>
    f === 'pit'
      ? 2 + Math.floor(r() * 2)
      : f === 'lake'
        ? 5 + Math.floor(r() * 2)
        : f === 'cracks'
          ? 2 + Math.floor(r() * 2)
          : f === 'wind'
            ? 7
            : 4;
  let t = 11;
  for (const f of features) {
    const w = width(f);
    while (t < tiles && reserved(t - 1, t + w + 1)) t++;
    if (t + w >= tiles - 9) break;
    if (f === 'pit') {
      closeSeg(t);
      def.pits.push({ x: t * T, w: w * T });
      if (r() < 0.5) def.plats.push({ x: t * T, y: GROUND_Y - 120, w: w * T });
      segStart = t + w;
    } else if (f === 'lake') {
      closeSeg(t);
      def.lakes.push({ x: t * T, w: w * T });
      segStart = t + w;
    } else if (f === 'wind') {
      // five tiles of gusty ground blowing toward a two-tile gap
      def.winds.push({ x: t * T, w: 5 * T, dir: 1 });
      closeSeg(t + 5);
      def.pits.push({ x: (t + 5) * T, w: 2 * T });
      segStart = t + 7;
    } else if (f === 'cracks') {
      closeSeg(t);
      for (let i = 0; i < w; i++) def.cracks.push((t + i) * T);
      segStart = t + w;
    } else {
      const kind = staticKind(map, f === 'deco');
      def.statics.push({ kind, x: (t + 2) * T + T / 2 });
      if (r() < 0.6) {
        const high = r() < 0.4;
        def.plats.push({
          x: t * T,
          y: GROUND_Y - (high ? 230 : 125),
          w: (2 + Math.floor(r() * 2)) * T,
        });
      }
    }
    t +=
      w +
      (map === 'cloud' || map === 'coral' || map === 'forest' || map === 'candy'
        ? 3 + Math.floor(r() * 2)
        : 3 + Math.floor(r() * 3));
  }
  closeSeg(tiles);
  // Make sure there are high platforms for the placed gold/rainbow power-ups
  if (!def.plats.some((p) => p.y < GROUND_Y - 200))
    def.plats.push({ x: Math.floor(tiles * 0.3) * T, y: GROUND_Y - 230, w: 3 * T });

  // Placed power-ups: a tutorial one on level 1, a rare gold on level 2, a legendary rainbow on level 3.
  const commons = COMMON_POWERS[map];
  const common: PowerId = commons[level % commons.length];
  const highPlat = def.plats.filter((p) => p.y < GROUND_Y - 200);
  const pickOnPlat = (kind: PowerId, from: number) => {
    // The high platform pushed above means `highPlat` is never empty, so the last one always exists.
    const p =
      highPlat.find((q) => q.x > from) ??
      def.plats.find((q) => q.x > from) ??
      highPlat[highPlat.length - 1];
    def.pickups.push({ x: p.x + p.w / 2, y: p.y - 30, kind });
  };
  if (level === 1) def.pickups.push({ x: 7 * T, y: GROUND_Y - 40, kind: common });
  // Rare and legendary power-ups are spread across the five levels.
  if (level === 2 || level === 4) pickOnPlat('gold', length * 0.2);
  if (level === 3 || level === 5) pickOnPlat('rainbow', length * 0.5);
  def.pickups.push({
    x: def.checkpointX + 2 * T,
    y: GROUND_Y - 40,
    kind: commons[(level + 1) % commons.length],
  });
  return def;
}

/** The placed obstacle for a map's first (`primary`) or second decoration slot. */
function staticKind(map: MapId, primary: boolean): EnemyKind {
  switch (map) {
    case 'desert':
      return 'cactus';
    case 'cloud':
      return 'statue';
    case 'coral':
      return primary ? 'seaweed' : 'urchin';
    case 'forest':
      return primary ? 'boulder' : 'flytrap';
    case 'candy':
      return primary ? 'candycane' : 'creamshooter';
    default:
      return primary ? 'seal' : 'snowman';
  }
}

/** The boss each map ends with. */
export const WORLD_BOSS: Readonly<Record<MapId, BossKind>> = {
  desert: 'lavaboss',
  tundra: 'queen',
  cloud: 'stormking',
  coral: 'empress',
  forest: 'baboon',
  candy: 'nutcracker',
  king: 'karrot',
};

/** The enemy kinds each boss summons, so the art of a world covers them. */
export const BOSS_SUMMONS: Readonly<Record<BossKind, readonly EnemyKind[]>> = {
  lavaboss: ['imp'],
  queen: ['deckhand'],
  stormking: ['stormimp'],
  empress: ['eel'],
  // Chimps summons the first kind and Fairies the second (docs/spec/game-design.md, Boss moves).
  baboon: ['chimp', 'evilfairy'],
  // Minis summons the first kind and Elves the second (docs/spec/game-design.md, Boss moves).
  nutcracker: ['gingermini', 'evilelf'],
  // His mini bosses are bosses, not enemy kinds.
  karrot: [],
};

/**
 * The texture name of each enemy kind. A sprite uses `<name>_0` and `<name>_1` as its two
 * frames. Wind kinds are drawn with graphics, so their name has no texture behind it.
 */
export const ENEMY_TEX: Readonly<Record<EnemyKind, string>> = {
  scorpion: 'scorpion',
  cactus: 'cactus',
  sandworm: 'sandworm',
  vulture: 'vulture',
  whirlwind: 'whirlwind',
  imp: 'imp',
  yeti: 'yeti',
  bear: 'bear',
  snowman: 'snowman',
  icicle: 'icicle',
  seal: 'seal',
  deckhand: 'deckhand',
  thundercloud: 'thundercloud',
  harpy: 'harpy',
  windsprite: 'windsprite',
  gargoyle: 'gargoyle',
  statue: 'statue',
  stormimp: 'stormimp',
  crab: 'crab',
  shark: 'shark',
  boxjelly: 'boxjelly',
  eel: 'eel',
  urchin: 'urchin',
  seaweed: 'seaweed',
  flytrap: 'flytrap',
  branch: 'branch',
  fireant: 'fireant',
  mosquito: 'mosquito',
  // The boulder obstacle's frames are boulder_0 and boulder_1. The Tundra yeti's shot is the
  // different key `boulder`, so the two never share a texture.
  boulder: 'boulder',
  chimp: 'chimp',
  // Not `fairy`: fairy_0 and fairy_1 are the hero.
  evilfairy: 'evilfairy',
  creamshooter: 'creamshooter',
  gumball: 'gumball',
  reindeer: 'reindeer',
  marshmallow: 'marshmallow',
  candycane: 'candycane',
  evilelf: 'evilelf',
  gingermini: 'gingermini',
};

/** Gusty enemies drawn with graphics instead of a sprite texture. */
export const isWind = (k: string) => k === 'whirlwind' || k === 'windsprite';

/**
 * The texture keys (frames _0 and _1) that `kinds` need. Wind kinds are drawn with graphics, so
 * they have none. Used by the dev-only check after each world's art is drawn.
 */
export const enemyTextureKeys = (kinds: readonly EnemyKind[]) =>
  kinds.filter((k) => !isWind(k)).flatMap((k) => [`${ENEMY_TEX[k]}_0`, `${ENEMY_TEX[k]}_1`]);

/**
 * Every enemy kind a map's levels and boss can put on screen: its five spawn tables, both placed
 * obstacle slots and the boss's summons. Art for these belongs to the map's world draw.
 */
export function worldEnemyKinds(map: MapId): EnemyKind[] {
  // His arena has no spawns, obstacles or summons.
  if (map === FINAL_MAP) return [];
  const kinds = new Set<EnemyKind>();
  for (const table of SPAWNS[map]) {
    for (const [kind] of table) kinds.add(kind);
  }
  kinds.add(staticKind(map, true));
  kinds.add(staticKind(map, false));
  for (const kind of BOSS_SUMMONS[WORLD_BOSS[map]]) kinds.add(kind);
  return [...kinds];
}

/**
 * Where King Karrot's arena puts its power-ups: all on the middle shelf, which is also the top
 * one, side by side so each can be seen. They sit low on the shelf to stay clear of the mini
 * boss's bar above.
 */
export const ARENA_SPOTS = {
  heal: { x: W / 2 - 48, y: GROUND_Y - 268 },
  fullheal: { x: W / 2, y: GROUND_Y - 268 },
  rainbow: { x: W / 2 + 48, y: GROUND_Y - 268 },
} as const;

function buildBossArena(map: MapId): LevelDef {
  return {
    map,
    level: BOSS_LEVEL,
    boss: true,
    length: W,
    segs: [{ x: 0, w: W }],
    cracks: [],
    pits: [],
    lakes: [],
    winds: [],
    plats: [
      { x: 2 * T, y: GROUND_Y - 135, w: 3 * T },
      { x: W - 5 * T, y: GROUND_Y - 135, w: 3 * T },
      { x: W / 2 - 1.5 * T, y: GROUND_Y - 250, w: 3 * T },
    ],
    statics: [],
    // King Karrot's arena starts with one small heal. His phases place the full heal and the
    // rainbows.
    pickups:
      map === FINAL_MAP
        ? [{ ...ARENA_SPOTS.heal, kind: 'heal' }]
        : [{ x: W / 2, y: GROUND_Y - 290, kind: COMMON_POWERS[map][0] }],
    checkpointX: -1,
    totemX: -1,
    gateX: -1,
    exitX: -1,
    spawnTable: [],
    spawnEveryMs: 0,
    maxAlive: 0,
  };
}

/** True when there is walkable ground (not a pit or lake) at x. */
export function solidAt(def: LevelDef, x: number): boolean {
  // A plain loop, because enemies call this every frame and `some` would build a closure each time.
  for (const s of def.segs) {
    if (x >= s.x && x < s.x + s.w) return true;
  }
  return false;
}

export const WORLD_BOTTOM = H;
