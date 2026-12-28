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

/** Swim stroke: each press of Jump in water sets the vertical speed to this, upward (px/s). */
export const SWIM_STROKE = 330;
/** Most a swimmer sinks per second. */
export const SWIM_SINK_MAX = 170;
/** Share of world gravity cancelled in water, so net gravity is 25% (375 px/s squared). */
export const SWIM_BUOYANCY = 0.75;
/** Swim speed of a hero with no `waterSpeed`, as a share of land speed, in a Desert lake. */
export const LAKE_SWIM_FACTOR = 0.55;
/** The same in the Coral Reef, where all of a level is water (ADR 0009). */
export const REEF_SWIM_FACTOR = 0.7;
/** Top of the water in the reef, just below the HUD panel. The hero can't swim above it. */
export const SEA_SURFACE_Y = 96;
/** Push of a wind gust or an undertow surge (px/s). Cloud Palace wind and reef undertow share it. */
export const GUST_PUSH = 190;
/** Push of the Storm King's boss wind (px/s). */
export const BOSS_WIND_PUSH = 260;
/** Net downward gravity during an undertow surge (px/s squared), double the calm water value. */
export const UNDERTOW_NET_GRAVITY = 750;
/** Sink cap during an undertow surge (px/s). */
export const UNDERTOW_SINK_MAX = 280;
/** Swimming enemies spawn no higher than this (px), clear of the HUD and the sea surface. */
export const SWIM_LANE_MIN_Y = 136;
/** Swimming enemies stay at least this far above the floor (px). */
export const SWIM_LANE_FLOOR_GAP = 30;
/** Height a box jellyfish spawns at, before it sinks into view (px). */
export const JELLY_SPAWN_Y = 110;
/** Box jellyfish (spec, Coral Reef, Enemies). Speeds scale with enemy speed, the beat divides by it. */
export const JELLY_DRIFT_SPEED = 40;
export const JELLY_BEAT_MS = 1400;
/** Length of an upward pulse. It is an action length, so enemy speed doesn't change it. */
export const JELLY_PULSE_MS = 350;
export const JELLY_PULSE_SPEED = 120;
export const JELLY_SINK_SPEED = 40;
/** The sink stops this far above the floor (px). */
export const JELLY_FLOOR_GAP_PX = 60;
/** Half the jellyfish's hitbox height (px), so its top can be kept under the sea surface. */
export const JELLY_HALF_HEIGHT_PX = 17;
/** Within this many px of the Empress's x her pull pushes neither way. */
export const PULL_DEAD_ZONE_PX = 16;
/** Boss current toward the Driftlight Empress during her pull (px/s). */
export const BOSS_PULL_PUSH = 260;
export const HURT_INVULN_MS = 1000;

export type MapId = 'desert' | 'tundra' | 'cloud' | 'coral' | 'forest' | 'candy' | 'king';
/**
 * Maps in the order of their cards on map select. The player picks the order of play. Only maps that
 * have been built are listed.
 */
export const MAP_ORDER: MapId[] = ['desert', 'tundra', 'cloud', 'coral', 'forest', 'candy'];
/**
 * King Karrot's arena (ADR 0014). It is never in `MAP_ORDER`, so it is never on map select or in a
 * cleared list. It is only a boss level.
 */
export const FINAL_MAP: MapId = 'king';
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
  /**
   * Shown instead of `blurb` on the final fight's hero select. Set for heroes whose `blurb` is about
   * worlds or water. The arena has no water, and no hero is strong or weak there.
   */
  finalBlurb?: string;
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
    finalBlurb: 'Strong bite, but has to get close.',
  },
  {
    id: 'penguin',
    name: 'PENGUIN',
    speed: 2,
    jump: 2,
    attack: 3,
    iceSpeed: 5,
    waterSpeed: 4,
    attackName: 'Fish throw',
    specialName: 'Belly-slide charge',
    strong: ['tundra', 'coral'],
    weak: ['desert', 'forest'],
    blurb: 'Zooms on ice and loves the sea. Heat is its weakness.',
    finalBlurb: 'Slow on foot, but charges in fast.',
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
    blurb: 'Hits hardest of all, but slow on foot.',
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
    blurb: 'Slow on land, very fast in water.',
    finalBlurb: 'Slow on foot, but her wave crosses the screen.',
  },
];

/** Milliseconds before each hero's special can be used again. */
export const SPECIAL_COOLDOWN_MS: Readonly<Record<CharId, number>> = {
  ant: 4000,
  penguin: 2500,
  fairy: 3000,
  elfvis: 5000,
  santa: 3500,
  mermaid: 8000,
};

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

/** The difficulty a map plays at. King Karrot's arena is always hard, whatever was chosen. */
export function difficultyFor(map: MapId, chosen: Difficulty): Difficulty {
  return map === FINAL_MAP ? 'hard' : chosen;
}

/** How long a rainbow and a silver orb last in King Karrot's arena (spec, King Karrot). */
const ARENA_ORB_MS = 10000;

/** `heal`, `fullheal` and `silver` appear only in King Karrot's arena. */
export type PowerId = 'pink' | 'blue' | 'gold' | 'rainbow' | 'heal' | 'fullheal' | 'silver';
export const POWERS: Record<PowerId, { label: string; ms: number; color: number; desc: string }> = {
  pink: { label: 'PINK', ms: 10000, color: 0xf6757a, desc: 'Pass through blockers' },
  blue: { label: 'BLUE', ms: 10000, color: 0x0099db, desc: 'Resist the elements' },
  gold: { label: 'GOLD', ms: 0, color: 0xfeae34, desc: 'Switch character (once)' },
  rainbow: { label: 'RAINBOW', ms: 30000, color: 0xffffff, desc: 'Invincible' },
  heal: { label: 'HEAL', ms: 0, color: 0x63c74d, desc: '3 segments back' },
  fullheal: { label: 'FULL HEAL', ms: 0, color: 0xf7a41d, desc: 'Life bar refilled' },
  silver: { label: 'SILVER', ms: ARENA_ORB_MS, color: 0xc0cbdc, desc: 'Double attack damage' },
};

/** Maps where rainbow lasts a different time from `POWERS.rainbow.ms`. */
const RAINBOW_MS: Partial<Record<MapId, number>> = { king: ARENA_ORB_MS };
/** How long a power-up lasts on a map. */
export const powerMs = (kind: PowerId, map: MapId) =>
  (kind === 'rainbow' ? RAINBOW_MS[map] : undefined) ?? POWERS[kind].ms;

/** What the pink and blue power-ups do on each map. */
export const POWER_DESC: Partial<Record<MapId, Partial<Record<PowerId, string>>>> = {
  desert: { blue: 'Resist lava' },
  tundra: { pink: 'Pass through seals' },
  cloud: { pink: 'Pass through statues', blue: 'Resist lightning' },
  coral: { pink: 'Pass through seaweed', blue: 'Resist stings and shocks' },
  forest: { pink: 'Pass through boulders', blue: 'Resist falling things' },
  candy: { pink: 'Pass through peppermint canes', blue: 'Gain sweets resistance' },
};
export const powerDesc = (kind: PowerId, map: MapId) =>
  POWER_DESC[map]?.[kind] ?? POWERS[kind].desc;
/** The everyday power-ups that drop on each map. */
export const COMMON_POWERS: Record<MapId, PowerId[]> = {
  desert: ['blue'],
  tundra: ['pink'],
  cloud: ['pink', 'blue'],
  coral: ['blue', 'pink'],
  forest: ['blue', 'pink'],
  candy: ['blue', 'pink'],
  king: [],
};

export const MAP_NAMES: Record<MapId, string> = {
  desert: 'DESERT',
  tundra: 'TUNDRA',
  cloud: 'CLOUD PALACE',
  coral: 'CORAL REEF',
  forest: 'MOSSVINE WILDS',
  candy: 'SUGARPLUM PEAKS',
  king: 'LAST FIGHT',
};
export const MAP_TITLES: Record<MapId, string> = {
  desert: 'Desert',
  tundra: 'Tundra',
  cloud: 'Cloud Palace',
  coral: 'Coral Reef',
  forest: 'Mossvine Wilds',
  candy: 'Sugarplum Peaks',
  king: 'Last Fight',
};
/** Colour that stands for each world on map select, which draws no world art (ADR 0013). */
export const MAP_SWATCH: Record<MapId, number> = {
  desert: 0xf4b860,
  tundra: 0x9ad1f0,
  cloud: 0xb9a6ff,
  coral: 0x2a9fc4,
  forest: 0x4f9a5a,
  candy: 0xf59ad0,
  // Map select never shows his arena. The entry completes the table.
  king: 0x3b2a4f,
};
export const BOSS_NAMES: Record<MapId, string> = {
  desert: 'THE LAVA MONSTER',
  tundra: 'THE EVIL PIRATE QUEEN',
  cloud: 'THE STORM KING',
  coral: 'THE DRIFTLIGHT EMPRESS',
  forest: 'THE BABOON KING',
  candy: 'THE GINGERBREAD NUTCRACKER',
  king: 'KING KARROT',
};

/** Shock orbs in one pulse ring: 8, or 12 below half health. */
export function pulseOrbCount(enraged: boolean): number {
  return enraged ? 12 : 8;
}

export const FONT = '"Courier New", Courier, monospace';
