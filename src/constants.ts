// Core tuning values for Pixel Adventure.

export const W = 960;
export const H = 540;
/** Size of one art pixel on screen. All sprites are drawn as pixel maps and scaled by this. */
export const PX = 3;
/** One ground tile on screen (16 art pixels). */
export const T = 16 * PX;
/** Top of the normal ground. */
export const GROUND_Y = H - 3 * T; // 396
export const GRAVITY = 1500;

/** Internal health per life. Ten hits of 2 points each = one life. */
export const HP_MAX = 20;
export const HIT = 2;
export const LIVES = 3;
export const HURT_INVULN_MS = 1000;

export type MapId = 'desert' | 'tundra';
export const MAP_ORDER: MapId[] = ['desert', 'tundra'];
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
  /** Map where this character takes half damage. */
  strong?: MapId;
  /** Map where this character takes extra damage. */
  weak?: MapId;
  blurb: string;
}

export const CHARACTERS: CharDef[] = [
  {
    id: 'ant', name: 'ANT', speed: 3, jump: 2, attack: 4,
    attackName: 'Mandible bite (close range)', specialName: 'Burrow: dodge underground',
    strong: 'desert', weak: 'tundra',
    blurb: 'Best in the desert. Ice and water are its weakness.',
  },
  {
    id: 'penguin', name: 'PENGUIN', speed: 2, jump: 2, attack: 3, iceSpeed: 5,
    attackName: 'Fish throw', specialName: 'Belly-slide charge',
    strong: 'tundra', weak: 'desert',
    blurb: 'Best in the tundra and zooms on ice. Heat is its weakness.',
  },
  {
    id: 'fairy', name: 'FAIRY', speed: 4, jump: 5, attack: 2,
    attackName: 'Wand sparkle (long range)', specialName: 'Hover in the air',
    blurb: 'Quick and can double-jump, but fragile.',
  },
  {
    id: 'elfvis', name: 'ELFVIS', speed: 3, jump: 3, attack: 3,
    attackName: 'Guitar soundwave (short cone)', specialName: 'Hip shake: stun nearby enemies',
    blurb: 'The rock-and-roll elf. A good all-rounder.',
  },
  {
    id: 'santa', name: 'SANTA', speed: 2, jump: 2, attack: 5,
    attackName: 'Gift bomb (lobbed)', specialName: 'Sleigh dash',
    blurb: 'Hits hardest of all, but the slowest.',
  },
  {
    id: 'mermaid', name: 'MERMAID', speed: 2, jump: 3, attack: 3, waterSpeed: 5,
    attackName: 'Bubble shot', specialName: 'Tidal wave across the screen',
    blurb: 'Slow on land, very fast in the lakes.',
  },
];

export const charById = (id: CharId): CharDef => CHARACTERS.find((c) => c.id === id)!;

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
  pink: { label: 'PINK', ms: 10000, color: 0xf6757a, desc: 'Pass through seals' },
  blue: { label: 'BLUE', ms: 10000, color: 0x0099db, desc: 'Resist lava' },
  gold: { label: 'GOLD', ms: 0, color: 0xfeae34, desc: 'Switch character (once)' },
  rainbow: { label: 'RAINBOW', ms: 30000, color: 0xffffff, desc: 'Invincible' },
};

export const MAP_NAMES: Record<MapId, string> = { desert: 'DESERT', tundra: 'TUNDRA' };
export const BOSS_NAMES: Record<MapId, string> = { desert: 'THE LAVA MONSTER', tundra: 'THE EVIL PIRATE QUEEN' };

export const FONT = '"Courier New", Courier, monospace';
