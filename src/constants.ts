// Core tuning values for Biomebound.

export const W = 960;
export const H = 540;
/** Size of one art pixel on screen. All sprites are drawn as pixel maps and scaled by this. */
export const PX = 3;
/** One ground tile on screen (16 art pixels). */
export const T = 16 * PX;
/** Top of the normal ground. */
export const GROUND_Y = H - 3 * T; // 396
export const GRAVITY = 1500;

/**
 * Health per life: 7 segments of `HIT` points each (docs/spec/game-design.md, Health). A normal
 * hit costs one segment.
 */
export const HP_MAX = 14;
/** Hit points one enemy hit costs on a world that is neither strong nor weak for the hero. */
export const HIT = 2;
/** Hit points one enemy hit costs on a hero's strong world (spec, Damage). */
export const STRONG_HIT = 1;
/** Hit points one enemy hit costs on a hero's weak world (spec, Damage). */
export const WEAK_HIT = 3;
/**
 * How many segments the HUD life bar draws. `HP_MAX` must stay a multiple of `HIT`, or the bar
 * would end in a part segment.
 */
export const LIFE_SEGMENTS = HP_MAX / HIT;
/**
 * A hazard (lava, a pit, broken ice, falling off the world) costs this many hits' worth of
 * damage.
 */
export const HAZARD_HITS = 3;
/** The life bar turns amber at this many hit points or fewer: 2 segments, about 30% of the bar. */
export const LOW_HP = 2 * HIT;
export const LIVES = 3;
export const HURT_INVULN_MS = 1000;

export type MapId = 'desert' | 'tundra' | 'cloud' | 'coral' | 'forest' | 'candy';
/** Maps in play order. Only maps that have been built are listed. */
export const MAP_ORDER: MapId[] = ['desert', 'tundra', 'cloud'];
/** Levels 1-5 are normal stages, level 6 is the boss arena. */
export const NORMAL_LEVELS = 5;
export const BOSS_LEVEL = NORMAL_LEVELS + 1;
export const LEVELS_PER_MAP = BOSS_LEVEL;

export type CharId = 'ant' | 'penguin' | 'fairy' | 'elfvis' | 'santa' | 'mermaid';

export interface CharDef {
  id: CharId;
  name: string;
  speed: number; // 1-5
  jump: number; // 1-5
  attack: number; // 1-5
  /** Speed stat used on ice (tundra ground). */
  iceSpeed?: number;
  /** Speed stat used while swimming. */
  waterSpeed?: number;
  attackName: string;
  specialName: string;
  /** Maps where this character takes half damage. */
  strong: MapId[];
  /** Maps where this character takes extra damage. */
  weak: MapId[];
  blurb: string;
}

export const CHARACTERS: CharDef[] = [
  {
    id: 'ant',
    name: 'ANT',
    speed: 3,
    jump: 2,
    attack: 4,
    attackName: 'Mandible bite (close range)',
    specialName: 'Burrow: dodge underground',
    strong: ['desert', 'forest'],
    weak: ['tundra', 'coral'],
    blurb: 'Tough in the desert and the forest. Ice and water are its weakness.',
  },
  {
    id: 'penguin',
    name: 'PENGUIN',
    speed: 2,
    jump: 2,
    attack: 3,
    iceSpeed: 5,
    attackName: 'Fish throw',
    specialName: 'Belly-slide charge',
    strong: ['tundra', 'coral'],
    weak: ['desert', 'forest'],
    blurb: 'Zooms on ice and loves the sea. Heat is its weakness.',
  },
  {
    id: 'fairy',
    name: 'FAIRY',
    speed: 4,
    jump: 5,
    attack: 2,
    attackName: 'Wand sparkle (long range)',
    specialName: 'Hover in the air',
    strong: ['cloud', 'candy'],
    weak: ['coral', 'tundra'],
    blurb: 'Quick and can double-jump, but fragile.',
  },
  {
    id: 'elfvis',
    name: 'ELFVIS',
    speed: 3,
    jump: 3,
    attack: 3,
    attackName: 'Guitar soundwave (short cone)',
    specialName: 'Hip shake: stun nearby enemies',
    strong: ['forest', 'tundra'],
    weak: ['cloud', 'desert'],
    blurb: 'The rock-and-roll elf. A good all-rounder.',
  },
  {
    id: 'santa',
    name: 'SANTA',
    speed: 2,
    jump: 2,
    attack: 5,
    attackName: 'Gift bomb (lobbed)',
    specialName: 'Sleigh dash',
    strong: ['tundra', 'candy'],
    weak: ['cloud', 'forest'],
    blurb: 'Hits hardest of all, but the slowest.',
  },
  {
    id: 'mermaid',
    name: 'MERMAID',
    speed: 2,
    jump: 3,
    attack: 3,
    waterSpeed: 5,
    attackName: 'Bubble shot',
    specialName: 'Tidal wave across the screen',
    strong: ['tundra', 'coral'],
    weak: ['desert', 'candy'],
    blurb: 'Slow on land, very fast in the lakes.',
  },
];

/** The hero with this id. Ids come from CharId, so a miss means the hero list is out of date. */
export function charById(id: CharId): CharDef {
  const hero = CHARACTERS.find((c) => c.id === id);
  if (!hero) throw new Error(`Unknown hero id: ${id}`);
  return hero;
}

export const speedPx = (stat: number) => 150 + stat * 45;
export const jumpPx = (stat: number) => 520 + stat * 60;

export type Difficulty = 'easy' | 'normal' | 'hard';
export interface DiffDef {
  label: string;
  spawnRate: number; // multiplier on how often enemies appear
  maxAlive: number; // multiplier on how many can be on screen
  enemySpeed: number; // multiplier on enemy movement and shots
  bossHp: number;
}
export const DIFFICULTIES: Record<Difficulty, DiffDef> = {
  easy: { label: 'EASY', spawnRate: 0.6, maxAlive: 0.7, enemySpeed: 0.75, bossHp: 0.75 },
  normal: { label: 'NORMAL', spawnRate: 1, maxAlive: 1, enemySpeed: 1, bossHp: 1 },
  hard: { label: 'HARD', spawnRate: 1.45, maxAlive: 1.4, enemySpeed: 1.25, bossHp: 1.3 },
};

export type PowerId = 'pink' | 'blue' | 'gold' | 'rainbow';
export const POWERS: Record<PowerId, { label: string; ms: number; color: number; desc: string }> = {
  pink: { label: 'PINK', ms: 10000, color: 0xf6757a, desc: 'Pass through blockers' },
  blue: { label: 'BLUE', ms: 10000, color: 0x0099db, desc: 'Resist the elements' },
  gold: { label: 'GOLD', ms: 0, color: 0xfeae34, desc: 'Switch character (once)' },
  rainbow: { label: 'RAINBOW', ms: 30000, color: 0xffffff, desc: 'Invincible' },
};

/** What the pink and blue power-ups do on each map. */
export const POWER_DESC: Partial<Record<MapId, Partial<Record<PowerId, string>>>> = {
  desert: { blue: 'Resist lava' },
  tundra: { pink: 'Pass through seals' },
  cloud: { pink: 'Pass through statues', blue: 'Resist lightning' },
};
export const powerDesc = (kind: PowerId, map: MapId) =>
  POWER_DESC[map]?.[kind] ?? POWERS[kind].desc;
/** The everyday power-ups that drop on each map. */
export const COMMON_POWERS: Record<MapId, PowerId[]> = {
  desert: ['blue'],
  tundra: ['pink'],
  cloud: ['pink', 'blue'],
  coral: ['pink', 'blue'],
  forest: ['pink', 'blue'],
  candy: ['pink', 'blue'],
};

export const MAP_NAMES: Record<MapId, string> = {
  desert: 'DESERT',
  tundra: 'TUNDRA',
  cloud: 'CLOUD PALACE',
  coral: 'CORAL REEF',
  forest: 'FOREST GROVE',
  candy: 'CANDYLAND',
};
export const MAP_TITLES: Record<MapId, string> = {
  desert: 'Desert',
  tundra: 'Tundra',
  cloud: 'Cloud Palace',
  coral: 'Coral Reef',
  forest: 'Forest Grove',
  candy: 'Candyland',
};
export const BOSS_NAMES: Record<MapId, string> = {
  desert: 'THE LAVA MONSTER',
  tundra: 'THE EVIL PIRATE QUEEN',
  cloud: 'THE STORM KING',
  coral: 'TBD',
  forest: 'TBD',
  candy: 'TBD',
};

export const FONT = '"Courier New", Courier, monospace';
