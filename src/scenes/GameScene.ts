import Phaser from 'phaser';
import type { CharDef, CharId, Difficulty, DiffDef, MapId, PowerId } from '../constants';
import { damagePerHit, hazardDamage, lifeBar } from '../game/health';
import {
  BOSS_LEVEL,
  BOSS_NAMES,
  BOSS_WIND_PUSH,
  DIFFICULTIES,
  FINAL_MAP,
  FONT,
  GRAVITY,
  GROUND_Y,
  GUST_PUSH,
  H,
  HIT,
  HP_MAX,
  HURT_INVULN_MS,
  JELLY_SPAWN_Y,
  LIVES,
  MAP_NAMES,
  NORMAL_LEVELS,
  POWERS,
  SEA_SURFACE_Y,
  T,
  W,
  charById,
  difficultyFor,
  jumpPx,
  powerDesc,
  powerMs,
  speedPx,
  SPECIAL_COOLDOWN_MS,
} from '../constants';
import type { EnemyKind, LevelDef } from '../game/level';
import {
  buildLevel,
  levelSeed,
  LAKE_FLOOR,
  LAKE_SURFACE,
  PIT_SURFACE,
  WORLD_BOSS,
  solidAt,
} from '../game/level';
import {
  KING_HP,
  MINI_HP,
  REVEAL_MS,
  ArenaSlot,
  arenaItemSpot,
  attackDamage,
  itemShows,
  bossWorld,
  healedHp,
  isHeal,
  kingLog,
  miniOrder,
  stopsAtKing,
  type ArenaEntry,
  type ArenaItem,
  type ArenaSource,
  type HealKind,
} from '../game/king';
import { Enemy, isBlocker, isHarmlessBlocker } from '../game/enemies';
import type { SelectData } from './MenuScenes';
import type { PuzzleData } from './PuzzleScene';
import { GUMBALL_DROP_Y } from '../game/candy';
import { ENEMY_DROPS, PUZZLE_REWARDS, rollDrop } from '../game/drops';
import {
  isFullyUnderwater,
  pullDir,
  sinkCap,
  strokeSpeed,
  swimGravityY,
  swimLaneY,
  swimSpeed,
} from '../game/swim';
import {
  barkAgainstWall,
  boxesOverlap,
  FIRE_ANT_SPACING_PX,
  fireAntGroupBase,
  fireAntGroupSize,
  EVILFAIRY_SPAWN_Y,
  MOSQUITO_SPAWN_Y,
} from '../game/forest';
import { Boss } from '../game/bosses';
import { GameClock } from '../game/clock';
import { addCleared, saveProgress, clearProgress } from '../save';
import { afterBoss } from '../game/map-select';
import { ActionKeys, freshKey, keyboardOf, keysLabel, loadBindings } from '../controls';
import { useWorldArt } from '../art';
import { log } from '../log';
import { sfx } from '../sfx';
import { specialProgress, touchMode } from '../touch';
import type { TouchDiagState } from '../ui/TouchControls';
import { TouchControls } from '../ui/TouchControls';

export interface GameData {
  map: MapId;
  level: number;
  character: CharId;
  difficulty: Difficulty;
  lives?: number;
  score?: number;
  /** Worlds cleared this run. It travels in scene data so a blocked save can't lose it. */
  cleared: readonly MapId[];
}

/** Each overlay above the paused game, with the data its scene is opened with. */
type OverlayArgs =
  | [key: 'Pause', data?: undefined]
  | [key: 'Puzzle', data: PuzzleData]
  | [key: 'Select', data: SelectData];

type Body = Phaser.Physics.Arcade.Body;
type Foe = Enemy | Boss;

/**
 * Shots are plain arcade sprites with a few extra fields (see playerShot and enemyShot). The
 * shot groups only ever hold sprites made by those two methods.
 */
const isShot = (o: unknown): o is Shot => o instanceof Phaser.Physics.Arcade.Sprite;
type Shot = Phaser.Physics.Arcade.Sprite & {
  dmg: number;
  pierce: boolean;
  expireAt: number;
  hitSet: Set<Foe>;
  explode?: boolean;
  noSolid?: boolean;
  follow?: number;
  grow?: boolean;
  hits?: number;
  /** Blue resists this shot (spec, Power-ups): lava, rocks, shock orbs, walnuts, rain and sweets. */
  resistedByBlue?: boolean;
  born: number;
};
type TimedPower = 'pink' | 'blue' | 'rainbow' | 'silver';
/** The power-ups the HUD counts down, in the order it shows them. */
const HUD_POWERS: readonly TimedPower[] = ['pink', 'blue', 'rainbow', 'silver'];
/** The power-ups that draw a ring around the hero. Rainbow tints the hero instead. */
const RING_POWERS: readonly TimedPower[] = ['pink', 'blue', 'silver'];

/** Per-map textures and colours. Maps not built yet fall back to the desert look. */
interface Theme {
  top: string;
  fill: string;
  /** Texture of a pit. Only maps whose levels have pits or cracks set it. */
  pit?: string;
  plat: string;
  /** Texture of a crumbling tile. Only maps whose levels have cracks set it. */
  crack?: string;
  sky: string;
  /** Colour of the boss health bar. */
  bossBar: number;
}
const DESERT_THEME: Theme = {
  top: 'sand_top',
  fill: 'sand_fill',
  pit: 'lava',
  plat: 'plat_desert',
  sky: '#41a6f6',
  bossBar: 0xf77622,
};

const THEMES: Partial<Record<MapId, Theme>> = {
  desert: DESERT_THEME,
  tundra: {
    top: 'ice_top',
    fill: 'ice_fill',
    pit: 'icewater',
    plat: 'plat_tundra',
    crack: 'crack_top',
    sky: '#14184a',
    bossBar: 0xb55088,
  },
  cloud: {
    top: 'cloud_top',
    fill: 'cloud_fill',
    pit: 'skygap',
    plat: 'plat_cloud',
    crack: 'cloud_thin',
    sky: '#76b9f3',
    bossBar: 0xb55088,
  },
  coral: {
    top: 'reef_top',
    fill: 'reef_fill',
    pit: 'trench',
    plat: 'plat_coral',
    sky: '#0b3d6b',
    bossBar: 0x2ce8f5,
  },
  forest: {
    top: 'forest_top',
    fill: 'forest_fill',
    pit: 'ravine',
    plat: 'plat_forest',
    sky: '#7fbf9a',
    bossBar: 0x63c74d,
  },
  candy: {
    top: 'candy_top',
    fill: 'candy_fill',
    pit: 'caramel',
    plat: 'plat_candy',
    sky: '#f7d6e4',
    bossBar: 0xf6757a,
  },
  king: {
    top: 'king_top',
    fill: 'king_fill',
    plat: 'plat_king',
    sky: '#3b2a4f',
    bossBar: 0xf77622,
  },
};
/** Enemy shots that keep their angle. Everything else tumbles as it flies. */
const NON_SPINNING_SHOTS: ReadonlySet<string> = new Set([
  'bullet',
  'cannonball',
  'bolt',
  'thornbolt',
  'quake',
  'branchfall',
  'mini_bullet',
  'mini_bolt',
  'mini_quake',
  'soilwave',
  'root',
]);
/** Ground shockwaves, which stop at the arena walls. */
const WAVE_SHOTS: ReadonlySet<string> = new Set(['quake', 'mini_quake', 'soilwave']);
/** A cream splat on the floor fades within 1 s (user decision 7). It is art only. */
const SPLAT_FADE_MS = 800;
/** The gumball landing marker floats this far above the floor, clear of the touch pads. */
const GUMBALL_MARK_RISE_PX = 120;
/** A heal touched again after this long counts as a new pass, for the log, in ms. */
const HEAL_PASS_GAP_MS = 500;

const themeFor = (m: MapId): Theme => THEMES[m] ?? DESERT_THEME;
/** Falling leaves, the forest's warnings (art only). */
const LEAF_FALL_PX = 90;
const LEAF_FALL_MS = 700;
const LEAF_SHOWER_COUNT = 14;
const BARK_RING_COUNT = 3;
const GUST_PERIOD = 3600;
const GUST_ON = 1800;

interface Crack {
  img: Phaser.GameObjects.Image;
  rect: Phaser.GameObjects.Rectangle;
  stepAt: number;
  brokenAt: number;
}

/** The running game scene, for overlays that report back to it (puzzles, gold power-up). */
export function gameSceneOf(scene: Phaser.Scene): GameScene {
  const game = scene.scene.get('Game');
  if (!(game instanceof GameScene)) throw new Error('The Game scene is not registered');
  return game;
}

/** A read-only view of the game for the diagnostics panel (ADR 0010). */
export interface GameDiagState {
  readonly map: string;
  readonly level: number;
  readonly hero: string;
  readonly lives: number;
  readonly hp: number;
  readonly hpMax: number;
  readonly dying: boolean;
  readonly levelDone: boolean;
  /** The touch controls, or null on laptops and desktops. */
  readonly controls: TouchDiagState | null;
}

/**
 * HUD life bar segments, in game pixels. The pitch and width are set so the bar fills most of the
 * 300-pixel HUD panel, beside the hero portrait.
 */
const BAR = { x: 66, y: 32, pitch: 32, w: 28, h: 13 };

export class GameScene extends Phaser.Scene {
  def!: LevelDef;
  map!: MapId;
  level!: number;
  difficulty!: Difficulty;
  diff!: DiffDef;
  charDef!: CharDef;
  player!: Phaser.Physics.Arcade.Sprite;
  hp = HP_MAX;
  lives = LIVES;
  score = 0;
  private cleared: readonly MapId[] = [];

  solids!: Phaser.GameObjects.Group;
  plats!: Phaser.GameObjects.Group;
  hazards!: Phaser.GameObjects.Group;
  enemies!: Phaser.GameObjects.Group;
  enemyShots!: Phaser.GameObjects.Group;
  playerShots!: Phaser.GameObjects.Group;
  pickups!: Phaser.GameObjects.Group;
  boss?: Boss;
  /** The mini boss King Karrot has on the field. */
  mini?: Boss;
  /** The boss and the mini boss, so one set of colliders covers both. */
  private bosses!: Phaser.GameObjects.Group;
  cracks: Crack[] = [];

  ctl!: ActionKeys;
  private escKey!: Phaser.Input.Keyboard.Key;
  private touchUi?: TouchControls;
  private menuRequested = false;
  private pauseLabel = 'P';
  private specialLabel = '';
  facing = 1;
  invulnUntil = 0;
  attackReadyAt = 0;
  specialReadyAt = 0;
  specialCooldown = 1;
  burrowUntil = 0;
  hoverUntil = 0;
  slideUntil = 0;
  dashUntil = 0;
  doubleJumped = false;
  lastGroundAt = 0;
  powers: Record<TimedPower, number> = { pink: 0, blue: 0, rainbow: 0, silver: 0 };
  checkpointReached = false;
  lastSafe = { x: 0, y: 0 };
  gateSolved = false;
  puzzleOpen = false;
  nextSpawn = 0;
  levelDone = false;
  dying = false;
  /**
   * Physics steps run since the level began, from the world's `worldstep` event. Enemies and
   * bosses count movement time with it (src/game/steps.ts).
   */
  physicsSteps = 0;
  inWater = false;
  hazardCooldownUntil = 0;
  private bossWindDir = 0;
  private bossPuller: { x: number } | null = null;
  private bossWindUntil = 0;
  private bossWindPush = 0;
  private surging = false;
  private wasInUndertow = false;
  private reefWarned = false;
  private passWasOn = false;
  private passWarned = false;
  /** Which orbs ran in King Karrot's arena on the last frame, so their ends can be logged. */
  private rainbowWasOn = false;
  private silverWasOn = false;
  /** King Karrot's one power-up slot, and the pickup that is in it. */
  private arena?: ArenaSlot;
  private arenaPickup?: Phaser.Physics.Arcade.Sprite;
  private lastSaveLogAt = 0;
  private totemZone?: Phaser.GameObjects.Rectangle;
  private exitZone?: Phaser.GameObjects.Rectangle;
  private windGfx!: Phaser.GameObjects.Graphics;

  private bg: Phaser.GameObjects.TileSprite[] = [];
  private animated: Phaser.GameObjects.TileSprite[] = [];
  private gate?: Phaser.GameObjects.TileSprite;
  private gateBody?: Phaser.GameObjects.Rectangle;
  private totem?: Phaser.GameObjects.Image;
  private flag?: Phaser.GameObjects.Image;
  private exitDoor?: Phaser.GameObjects.Image;
  private aura!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Graphics;
  private hudText: Record<string, Phaser.GameObjects.Text> = {};
  /** What the SPECIAL label's colour says now. Undefined until it is first drawn. */
  private specialShownReady?: boolean;
  private hudIcon!: Phaser.GameObjects.Image;
  private banner!: Phaser.GameObjects.Text;

  constructor() {
    super('Game');
  }

  private readonly onWorldStep = () => {
    this.physicsSteps += 1;
    // The group's own set, because `getChildren` builds a new array and this runs every step.
    this.enemies.children.forEach(this.stopEnemyAtEdge);
    this.stopBossesAtWall();
  };

  private readonly stopEnemyAtEdge = (e: Phaser.GameObjects.GameObject) => {
    if (e instanceof Enemy) e.stopAtEdge();
  };

  private stopBossesAtWall() {
    this.boss?.stopAtWall();
    this.mini?.stopAtWall();
  }

  /** It outlives level restarts, so `time.now` stays on one timeline. */
  private readonly clock = new GameClock();
  private clockHooked = false;

  /**
   * Feeds this scene's step from `clock`, once, so every deadline kept as a time (`time.now` and
   * the `t` of `update`) stands still while the game is paused or the tab is hidden. Timers and
   * physics count frame deltas, which already do.
   */
  private hookClock() {
    if (this.clockHooked) return;
    this.clockHooked = true;
    const step = this.sys.step.bind(this.sys);
    this.sys.step = (time: number, delta: number) => {
      step(this.clock.read(time, delta), delta);
    };
    this.game.events.on(Phaser.Core.Events.VISIBLE, () => {
      log.info('scene', 'clock held', { cause: 'tab hidden' });
      this.clock.resumed();
    });
  }

  init(data: GameData) {
    this.hookClock();
    // Phaser only moves `time.now` on a step, so without this `create` and the bosses it builds
    // would set deadlines that are already past.
    this.time.now = this.clock.sceneStarted(this.game.loop.now);
    this.map = data.map;
    this.level = data.level;
    this.difficulty = data.difficulty;
    // `difficulty` stays the chosen one, which is what gets saved.
    this.diff = DIFFICULTIES[difficultyFor(data.map, data.difficulty)];
    this.charDef = charById(data.character);
    this.lives = data.lives ?? LIVES;
    this.physicsSteps = 0;
    this.score = data.score ?? 0;
    this.cleared = data.cleared;
    this.hp = HP_MAX; // life bar refills at the start of every level
    this.cracks = [];
    this.powers = { pink: 0, blue: 0, rainbow: 0, silver: 0 };
    this.passWasOn = false;
    this.passWarned = false;
    this.rainbowWasOn = false;
    this.silverWasOn = false;
    this.checkpointReached = false;
    this.gateSolved = false;
    this.puzzleOpen = false;
    this.levelDone = false;
    this.dying = false;
    this.boss = this.mini = undefined;
    this.arena = this.arenaPickup = undefined;
    this.flag = this.totem = this.exitDoor = undefined;
    this.totemZone = this.exitZone = undefined;
    this.inWater = false;
    this.surging = false;
    this.wasInUndertow = false;
    this.reefWarned = false;
    this.lastSaveLogAt = 0;
    this.gate = undefined;
    this.gateBody = undefined;
    this.bg = [];
    this.animated = [];
    this.facing = 1;
    this.invulnUntil = 0;
    this.attackReadyAt = 0;
    this.specialReadyAt = 0;
    this.burrowUntil = this.hoverUntil = this.slideUntil = this.dashUntil = 0;
  }

  /** The state the diagnostics panel shows. Allocates, so the panel calls it twice a second. */
  diagState(): GameDiagState {
    return {
      map: this.map,
      level: this.level,
      hero: this.charDef.id,
      lives: this.lives,
      hp: this.hp,
      hpMax: HP_MAX,
      dying: this.dying,
      levelDone: this.levelDone,
      controls: this.touchUi?.diagState() ?? null,
    };
  }

  /** Counts Phaser pointer slots that think a finger is down, for the death log. */
  private slotsDown() {
    let n = 0;
    for (const p of this.input.manager.pointers) if (p.isDown) n += 1;
    return n;
  }

  create() {
    // First, so the terrain, player, enemies and boss below find their textures (ADR 0013).
    useWorldArt(this, [this.map]);
    this.def = buildLevel(this.map, this.level);
    if (log.on('info')) {
      log.info('level', 'built', {
        map: this.map,
        level: this.level,
        // The boss arena is fixed, so it has no seed.
        ...(this.level === BOSS_LEVEL ? {} : { seed: levelSeed(this.map, this.level) }),
        pits: this.def.pits.length,
        winds: this.def.winds.length,
        blockers: this.def.statics.filter((s) => isBlocker(s.kind)).length,
        hazards: this.def.pits.length + this.def.lakes.length,
      });
    }
    saveProgress({
      map: this.map,
      level: this.level,
      character: this.charDef.id,
      difficulty: this.difficulty,
      cleared: [...this.cleared],
    });

    // The world is new for each level start, so this listener goes with it.
    this.physics.world.on('worldstep', this.onWorldStep);
    this.physics.world.gravity.y = GRAVITY;
    this.physics.world.setBounds(0, -400, this.def.length, H + 800);
    this.physics.world.setBoundsCollision(true, true, false, false);

    this.solids = this.add.group();
    this.plats = this.add.group();
    this.hazards = this.add.group();
    this.enemies = this.add.group();
    this.enemyShots = this.add.group();
    this.playerShots = this.add.group();
    this.pickups = this.add.group();
    this.bosses = this.add.group();

    this.buildBackground();
    this.buildTerrain();
    this.buildPlayer();
    this.buildColliders();
    // After the player, so it isn't placed on top of the hero.
    if (this.map === FINAL_MAP) {
      this.arena = new ArenaSlot(this.time.now);
      this.bringArenaItem('heal', 'start');
    }

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.def.length, H);
    cam.startFollow(this.player, true, 0.12, 0, -W * 0.12, 0);
    cam.setBackgroundColor(themeFor(this.map).sky);
    this.windGfx = this.add.graphics().setDepth(6);
    this.bossWindUntil = 0;
    this.bossPuller = null;

    // Keys come from the player's saved bindings (Controls screen); Esc always pauses
    const bindings = loadBindings();
    this.ctl = new ActionKeys(this, bindings);
    const kb = keyboardOf(this);
    this.escKey = freshKey(this, Phaser.Input.Keyboard.KeyCodes.ESC);
    this.specialLabel = keysLabel(bindings, 'special');
    this.pauseLabel = keysLabel(bindings, 'pause');
    kb.addCapture([37, 38, 39, 40, 32]);

    this.buildHud();
    this.menuRequested = false;
    this.touchUi = touchMode
      ? new TouchControls(
          this,
          (now) => specialProgress(now, this.specialReadyAt, this.specialCooldown),
          () => {
            this.menuRequested = true;
          },
        )
      : undefined;
    if (this.map === FINAL_MAP) {
      kingLog.difficulty(this.difficulty, difficultyFor(this.map, this.difficulty));
      this.revealKing();
    } else {
      const label = this.def.boss
        ? `${MAP_NAMES[this.map]} BOSS\n${BOSS_NAMES[this.map]}`
        : `${MAP_NAMES[this.map]}  LEVEL ${this.level}`;
      this.showBanner(label, 2000);
    }
    this.nextSpawn = this.time.now + 2500;

    this.events.off('resume', this.onResume);
    this.events.on('resume', this.onResume);
  }

  /** King Karrot's two banners, shown while he rises. */
  private revealKing() {
    this.showBanner('SOMETHING STIRS BELOW...', REVEAL_MS);
    this.time.delayedCall(REVEAL_MS, () => {
      this.showBanner(BOSS_NAMES[FINAL_MAP], REVEAL_MS);
    });
  }

  /**
   * Opens an overlay scene above the game and pauses the game under it. Fingers are let go first:
   * a paused scene gets no touch events, so a finger lifted during the overlay would otherwise
   * stay held when the game resumes.
   */
  private pauseUnder(...[key, data]: OverlayArgs) {
    if (log.on('info')) {
      log.info('scene', 'pauseUnder', {
        key,
        owners: this.touchUi?.diagState().owners.length ?? 0,
        dying: this.dying,
        levelDone: this.levelDone,
      });
    }
    this.touchUi?.releaseAll('pause');
    // Nothing of the game's controls or level name shows through the overlay.
    this.touchUi?.setVisible(false);
    this.banner.setVisible(false);
    this.scene.launch(key, data);
    this.scene.bringToTop(key); // overlays must draw above the paused game
    this.scene.pause();
  }

  // An arrow function, so it can be passed to events.on and off without losing `this`.
  private onResume = () => {
    this.clock.resumed();
    this.puzzleOpen = false;
    this.input.keyboard?.resetKeys();
    if (log.on('info')) {
      log.info('scene', 'onResume', {
        owners: this.touchUi?.diagState().owners.length ?? 0,
        dying: this.dying,
        levelDone: this.levelDone,
      });
    }
    this.touchUi?.releaseAll('resume');
    this.touchUi?.setVisible(true);
    this.banner.setVisible(true);
  };

  // ---------------------------------------------------------------- building
  private buildBackground() {
    const pre = `bg_${this.map}`;
    for (const [key, depth] of [
      [`${pre}_sky`, -10],
      [`${pre}_far`, -9],
      [`${pre}_near`, -8],
    ] as const) {
      this.bg.push(
        this.add.tileSprite(0, 0, W, H, key).setOrigin(0).setScrollFactor(0).setDepth(depth),
      );
    }
    if (isFullyUnderwater(this.map)) this.buildWaterTint();
    if (this.def.boss && this.map === 'tundra') {
      this.add
        .image(W / 2 + 120, GROUND_Y - 30, 'ship')
        .setOrigin(0.5, 1)
        .setDepth(-7)
        .setScale(1.6);
    }
  }

  /** A blue wash over the whole view and a bright line at the sea surface, for the reef. */
  private buildWaterTint() {
    this.add
      .rectangle(W / 2, H / 2, W, H, 0x0b6fb8, 0.2)
      .setScrollFactor(0)
      .setDepth(7);
    this.add
      .rectangle(W / 2, SEA_SURFACE_Y, W, 3, 0xcdf6ff, 0.55)
      .setScrollFactor(0)
      .setDepth(7);
  }

  /**
   * An invisible trigger as tall as the water, so a hero swimming high above the totem or the exit
   * still triggers it (ADR 0009). The reef's floor-standing props would otherwise be out of reach.
   */
  private fullHeightZone(x: number, w: number) {
    const r = this.add
      .rectangle(x, (SEA_SURFACE_Y + GROUND_Y) / 2, w, GROUND_Y - SEA_SURFACE_Y)
      .setVisible(false);
    this.physics.add.existing(r, true);
    return r;
  }

  private solidRect(x: number, y: number, w: number, h: number) {
    const r = this.add.rectangle(x + w / 2, y + h / 2, w, h).setVisible(false);
    this.physics.add.existing(r, true);
    this.solids.add(r);
    return r;
  }

  private buildTerrain() {
    const d = this.def;
    const theme = themeFor(this.map);
    const top = theme.top;
    const fill = theme.fill;
    for (const s of d.segs) {
      this.add.tileSprite(s.x, GROUND_Y, s.w, T, top).setOrigin(0);
      this.add.tileSprite(s.x, GROUND_Y + T, s.w, H - GROUND_Y - T, fill).setOrigin(0);
      this.solidRect(s.x, GROUND_Y, s.w, H - GROUND_Y);
    }
    const pitTex = theme.pit;
    const addPit = (x: number, w: number) => {
      if (!pitTex) throw new Error(`The ${this.map} theme has no pit texture`);
      this.animated.push(
        this.add
          .tileSprite(x, PIT_SURFACE, w, H - PIT_SURFACE, pitTex)
          .setOrigin(0)
          .setDepth(1),
      );
      const r = this.add
        .rectangle(x + w / 2, (PIT_SURFACE + 6 + H) / 2, w, H - PIT_SURFACE - 6)
        .setVisible(false);
      this.physics.add.existing(r, true);
      this.hazards.add(r);
    };
    for (const p of d.pits) addPit(p.x, p.w);
    const crackTex = theme.crack;
    if (d.cracks.length > 0 && !crackTex) {
      throw new Error(`The ${this.map} theme has no crack texture`);
    }
    for (const cx of d.cracks) {
      addPit(cx, T);
      const img = this.add.image(cx, GROUND_Y, crackTex ?? '').setOrigin(0);
      const rect = this.add.rectangle(cx + T / 2, GROUND_Y + T / 4, T, T / 2).setVisible(false);
      this.physics.add.existing(rect, true);
      this.solids.add(rect);
      this.cracks.push({ img, rect, stepAt: 0, brokenAt: 0 });
    }
    for (const l of d.lakes) {
      this.add.tileSprite(l.x, LAKE_FLOOR, l.w, H - LAKE_FLOOR, 'sand_top').setOrigin(0);
      this.solidRect(l.x, LAKE_FLOOR, l.w, H - LAKE_FLOOR);
      this.animated.push(
        this.add
          .tileSprite(l.x, LAKE_SURFACE, l.w, LAKE_FLOOR - LAKE_SURFACE, 'water')
          .setOrigin(0)
          .setDepth(7),
      );
    }
    const platTex = theme.plat;
    for (const p of d.plats) {
      this.add.tileSprite(p.x, p.y, p.w, 24, platTex).setOrigin(0).setDepth(1);
      const r = this.add.rectangle(p.x + p.w / 2, p.y + 6, p.w, 12).setVisible(false);
      this.physics.add.existing(r, true);
      const b = r.body as Phaser.Physics.Arcade.StaticBody;
      b.checkCollision.down = false;
      b.checkCollision.left = false;
      b.checkCollision.right = false;
      this.plats.add(r);
    }
    for (const s of d.statics) {
      const e = this.spawnEnemy(s.kind, s.x, GROUND_Y - 40);
      e.data2.static = 1;
    }
    for (const p of d.pickups) this.dropPower(p.kind, p.x, p.y, true);

    if (!d.boss) {
      this.flag = this.add.image(d.checkpointX, GROUND_Y, 'flag_off').setOrigin(0.5, 1).setDepth(2);
      this.totem = this.add
        .image(d.totemX + T / 2, GROUND_Y, 'totem')
        .setOrigin(0.5, 1)
        .setDepth(2);
      this.physics.add.existing(this.totem, true);
      this.gate = this.add.tileSprite(d.gateX, 0, T, GROUND_Y, 'gate').setOrigin(0).setDepth(2);
      this.gateBody = this.solidRect(d.gateX, -400, T, GROUND_Y + 400);
      this.exitDoor = this.add
        .image(d.exitX, GROUND_Y, `exit_${this.map}`)
        .setOrigin(0.5, 1)
        .setDepth(2);
      this.physics.add.existing(this.exitDoor, true);
      if (isFullyUnderwater(this.map)) {
        this.totemZone = this.fullHeightZone(d.totemX + T / 2, this.totem.width);
        this.exitZone = this.fullHeightZone(d.exitX, this.exitDoor.width);
      }
      this.add
        .text(d.totemX + T / 2, GROUND_Y - 70, 'PUZZLE', this.textStyle(14, '#fee761'))
        .setOrigin(0.5)
        .setDepth(2);
    } else {
      const hpTotal = this.map === FINAL_MAP ? KING_HP : Math.round(60 * this.diff.bossHp);
      this.boss = new Boss(this, WORLD_BOSS[this.map], hpTotal);
      this.bosses.add(this.boss);
    }
  }

  private buildPlayer() {
    this.player = this.physics.add.sprite(3 * T, GROUND_Y - 40, `${this.charDef.id}_0`);
    const b = this.player.body as Body;
    b.setSize(30, 42).setOffset(9, 6);
    b.setCollideWorldBounds(true);
    b.setMaxVelocityY(1100);
    this.player.setDepth(5);
    this.lastSafe = { x: this.player.x, y: this.player.y };
    this.aura = this.add.graphics().setDepth(6);
    this.applyCharacterCooldown();
  }

  private applyCharacterCooldown() {
    this.specialCooldown = SPECIAL_COOLDOWN_MS[this.charDef.id];
  }

  private buildColliders() {
    const p = this.player;
    this.physics.add.collider(p, this.solids);
    this.physics.add.collider(p, this.plats, undefined, () => (p.body as Body).velocity.y >= 0);
    // Lava can be walked on with the blue power-up.
    this.physics.add.collider(
      p,
      this.hazards,
      undefined,
      () => this.map === 'desert' && this.has('blue'),
    );
    this.physics.add.overlap(p, this.hazards, () => {
      this.hazardHit();
    });

    const enemySolid = (e: unknown) => e instanceof Enemy && e.solid;
    this.physics.add.collider(this.enemies, this.solids, undefined, enemySolid);
    this.physics.add.collider(
      this.enemies,
      this.plats,
      undefined,
      (e) => enemySolid(e) && e instanceof Enemy && (e.body?.velocity.y ?? 0) >= 0,
    );
    // The casts in the callbacks below are safe, because each group only ever holds one kind of
    // sprite: shots in the shot groups, enemies in `enemies`, bosses in `bosses` and power-ups in
    // `pickups`.

    // Blockers such as seals stop the hero, except with pink or rainbow or during the Ant's burrow.
    this.physics.add.collider(
      p,
      this.enemies,
      (_p, e) => {
        this.touchSeal(e as Enemy);
      },
      (_p, e) =>
        isBlocker((e as Enemy).kind) && !this.passesBlockers() && this.time.now > this.burrowUntil,
    );
    this.physics.add.overlap(p, this.enemies, (_p, e) => {
      this.touchEnemy(e as Foe);
    });

    this.physics.add.overlap(this.playerShots, this.enemies, (s, e) => {
      this.shotHits(s as Shot, e as Foe);
    });
    this.physics.add.overlap(p, this.enemyShots, (_p, s) => {
      this.enemyShotHits(s as Shot);
    });
    this.physics.add.collider(
      this.playerShots,
      this.solids,
      (s) => {
        this.shotLands(s as Shot);
      },
      (s) => isShot(s) && !s.noSolid && !s.follow,
    );
    this.physics.add.collider(
      this.enemyShots,
      this.solids,
      (s) => {
        this.shotLands(s as Shot);
      },
      (s) => isShot(s) && !s.noSolid,
    );
    // King Karrot's body stops a mini boss's shots, as it does the hero's, without harm to him.
    this.physics.add.overlap(
      this.enemyShots,
      this.bosses,
      (s) => {
        this.shotLands(s as Shot);
      },
      (s, b) => b === this.boss && isShot(s) && stopsAtKing(s.texture.key),
    );
    this.physics.add.overlap(p, this.pickups, (_p, pk) => {
      this.collectPower(pk as Phaser.Physics.Arcade.Sprite);
    });

    this.physics.add.collider(this.bosses, this.solids);
    this.physics.add.overlap(p, this.bosses, (_p, b) => {
      this.touchEnemy(b as Foe);
    });
    this.physics.add.overlap(this.playerShots, this.bosses, (s, b) => {
      this.shotHits(s as Shot, b as Foe);
    });
    const totemTrigger = this.totemZone ?? this.totem;
    if (totemTrigger)
      this.physics.add.overlap(p, totemTrigger, () => {
        this.openPuzzle();
      });
    const exitTrigger = this.exitZone ?? this.exitDoor;
    if (exitTrigger)
      this.physics.add.overlap(p, exitTrigger, () => {
        this.completeLevel();
      });
  }

  // ---------------------------------------------------------------- HUD
  textStyle(size: number, color = '#ffffff'): Phaser.Types.GameObjects.Text.TextStyle {
    return {
      fontFamily: FONT,
      fontSize: `${size}px`,
      fontStyle: 'bold',
      color,
      stroke: '#1a1a2e',
      strokeThickness: Math.max(3, size / 5),
    };
  }

  private buildHud() {
    this.hud = this.add.graphics().setScrollFactor(0).setDepth(100);
    this.hudIcon = this.add.image(34, 34, `${this.charDef.id}_0`).setScrollFactor(0).setDepth(101);
    const t = (key: string, x: number, y: number, size: number, color?: string, ox = 0) =>
      (this.hudText[key] = this.add
        .text(x, y, '', this.textStyle(size, color))
        .setScrollFactor(0)
        .setDepth(101)
        .setOrigin(ox, 0));
    t('name', 66, 8, 16);
    t('lives', 66, 50, 16, '#ffffff');
    t('stage', W / 2, 8, 18, '#fee761', 0.5);
    const right = touchMode ? W - 76 : W - 16; // leave room for the touch menu button
    t('score', right, 8, 16, '#ffffff', 1);
    t('diff', right, 30, 13, '#c0cbdc', 1);
    t('powers', 16, 76, 14, '#ffffff');
    // On touch screens the SPECIAL button's ring shows this instead.
    t('special', 16, 98, 13).setVisible(!touchMode);
    this.specialShownReady = undefined;
    t('boss', W / 2, 40, 14, '#ffffff', 0.5);
    t('mini', W / 2, 75, 14, '#ffffff', 0.5);
    this.banner = this.add
      .text(W / 2, H / 2 - 60, '', { ...this.textStyle(40, '#fee761'), align: 'center' })
      .setOrigin(0.5)
      .setScrollFactor(0)
      .setDepth(110)
      .setAlpha(0);
  }

  showBanner(text: string, ms = 1500) {
    this.banner.setText(text).setAlpha(1).setScale(0.6);
    this.tweens.killTweensOf(this.banner);
    this.tweens.add({ targets: this.banner, scale: 1, duration: 250, ease: 'Back.out' });
    this.tweens.add({ targets: this.banner, alpha: 0, delay: ms, duration: 400 });
  }

  private drawHud(t: number) {
    const g = this.hud;
    g.clear();
    g.fillStyle(0x1a1a2e, 0.92).fillRoundedRect(6, 4, 300, 70, 8);
    // Life bar: the segments and colours come from lifeBar (src/game/health.ts).
    const bar = lifeBar(this.hp);
    for (let i = 0; i < bar.length; i++) {
      const seg = bar[i],
        x = BAR.x + i * BAR.pitch,
        y = BAR.y;
      g.fillStyle(0x1a1a2e).fillRect(x - 1, y - 1, BAR.w + 2, BAR.h + 2);
      g.fillStyle(0x3a4466).fillRect(x, y, BAR.w, BAR.h);
      if (seg.fill === 'empty') continue;
      g.fillStyle(seg.low ? 0xfeae34 : 0xe43b44);
      g.fillRect(x, y, seg.fill === 'full' ? BAR.w : BAR.w / 2, BAR.h);
    }
    this.hudText.name.setText(this.charDef.name);
    this.hudText.lives.setText(`LIVES x${this.lives}`);
    let stage = `${MAP_NAMES[this.map]}  LEVEL ${this.level}/${NORMAL_LEVELS}`;
    if (this.map === FINAL_MAP) stage = MAP_NAMES[this.map];
    else if (this.def.boss) stage = `${MAP_NAMES[this.map]} - BOSS`;
    this.hudText.stage.setText(stage);
    this.hudText.score.setText(`SCORE ${String(this.score).padStart(6, '0')}`);
    // The HUD names the difficulty being played, which is always hard in King Karrot's arena.
    const played = DIFFICULTIES[difficultyFor(this.map, this.difficulty)].label;
    this.hudText.diff.setText(touchMode ? played : `${played}   [${this.pauseLabel}] PAUSE`);
    const pw: string[] = [];
    for (const k of HUD_POWERS) {
      const left = this.powers[k] - t;
      if (left > 0) pw.push(`${POWERS[k].label} ${Math.ceil(left / 1000)}s`);
    }
    this.hudText.powers.setText(pw.join('   '));
    if (!touchMode) this.drawSpecialLabel(this.specialReadyAt - t);
    if (this.boss?.active) {
      const bw = 360,
        x = W / 2 - bw / 2,
        y = 62;
      g.fillStyle(0x1a1a2e).fillRect(x - 3, y - 3, bw + 6, 18);
      g.fillStyle(0x3a4466).fillRect(x, y, bw, 12);
      g.fillStyle(themeFor(this.map).bossBar).fillRect(
        x,
        y,
        bw * Math.max(0, this.boss.hp / this.boss.maxHp),
        12,
      );
      this.hudText.boss.setText(BOSS_NAMES[this.map]);
    } else this.hudText.boss.setText('');
    this.drawMiniBar(g);
  }

  private drawSpecialLabel(leftMs: number) {
    const label = this.hudText.special;
    const isReady = leftMs <= 0;
    label.setText(
      `SPECIAL [${this.specialLabel}] ${isReady ? 'READY' : `${Math.ceil(leftMs / 1000)}s`}`,
    );
    // Setting a colour redraws the text even when it is the same one.
    if (isReady === this.specialShownReady) return;
    this.specialShownReady = isReady;
    label.setColor(isReady ? '#63c74d' : '#8b9bb4');
  }

  /** The mini boss's name and health under King Karrot's, in its world's colour. */
  private drawMiniBar(g: Phaser.GameObjects.Graphics) {
    const mini = this.mini;
    if (!mini?.active) {
      this.hudText.mini.setText('');
      return;
    }
    const world = bossWorld(mini.bossKind);
    const bw = 280,
      x = W / 2 - bw / 2,
      y = 95;
    g.fillStyle(0x1a1a2e).fillRect(x - 3, y - 3, bw + 6, 12);
    g.fillStyle(0x3a4466).fillRect(x, y, bw, 6);
    g.fillStyle(themeFor(world).bossBar).fillRect(x, y, bw * Math.max(0, mini.hp / mini.maxHp), 6);
    this.hudText.mini.setText(BOSS_NAMES[world]);
  }

  // ---------------------------------------------------------------- helpers
  has(p: TimedPower) {
    return this.time.now < this.powers[p];
  }

  sfxZap() {
    sfx.zap();
  }

  sfxBite() {
    sfx.enemyHit();
  }

  sfxBuzz() {
    sfx.buzz();
  }

  sfxBark() {
    sfx.bark();
  }

  sfxBoing() {
    sfx.boing();
  }

  /** Remembers the hero's dodging state as a flytrap starts to snap, for the log. */
  flytrapSnapStart(e: Enemy) {
    const t = this.time.now;
    e.data2.hit = 0;
    e.data2.burrow = Number(t < this.burrowUntil);
    e.data2.dash = Number(t < this.dashUntil || t < this.slideUntil);
    e.data2.invuln = Number(t < this.invulnUntil || this.has('rainbow'));
  }

  flytrapSnapEnd(e: Enemy) {
    if (!log.on('debug')) return;
    log.debug('forest', 'flytrap snap', {
      hit: !!e.data2.hit,
      burrowing: !!e.data2.burrow,
      dashing: !!e.data2.dash,
      invulnerable: !!e.data2.invuln,
    });
  }

  /** The Baboon King's bark push, logged when it starts and when it ends. */
  barkPush(phase: 'start' | 'end') {
    if (!log.on('debug')) return;
    log.debug('forest', `bark push ${phase}`, {
      heroX: Math.round(this.player.x),
      wall: barkAgainstWall(this.player.x, this.bossWindDir, this.def.length),
    });
  }

  /** Logs the end of a rainbow or a silver orb in King Karrot's arena. */
  private checkOrbEnds() {
    if (this.map !== FINAL_MAP) return;
    const phase = this.boss?.phase ?? 0;
    const rainbowOn = this.has('rainbow');
    const silverOn = this.has('silver');
    if (this.rainbowWasOn && !rainbowOn) {
      kingLog.rainbowEnded(phase, powerMs('rainbow', this.map));
    }
    if (this.silverWasOn && !silverOn) kingLog.silverEnded(phase, powerMs('silver', this.map));
    this.rainbowWasOn = rainbowOn;
    this.silverWasOn = silverOn;
  }

  /** Pink and rainbow both let the hero walk through blockers. */
  private passesBlockers() {
    return this.has('pink') || this.has('rainbow');
  }

  /**
   * When the last power-up that passes through blockers ends, a hero still overlapping one is stuck
   * inside it. Warns once per life (spec, Log points). Shared with Sugarplum Peaks.
   * It runs on every map and logs under `forest` on purpose, because the log channel is shared.
   */
  private checkPassEnd() {
    const on = this.passesBlockers();
    const ended = this.passWasOn && !on;
    this.passWasOn = on;
    if (!ended || this.passWarned) return;
    const hero = this.player.body as Body;
    for (const e of this.enemyList()) {
      if (!e.active || !isBlocker(e.kind) || !e.body) continue;
      if (!boxesOverlap(hero, e.body)) continue;
      this.passWarned = true;
      log.warn('forest', 'hero inside blocker', {
        kind: e.kind,
        heroX: Math.round(this.player.x),
        blockerX: Math.round(e.x),
      });
      return;
    }
  }

  burst(tex: string, x: number, y: number, scale = 1) {
    const s = this.add
      .image(x, y, tex)
      .setDepth(8)
      .setScale(scale * 0.6);
    this.tweens.add({
      targets: s,
      scale: scale * 1.4,
      alpha: 0,
      duration: 380,
      onComplete: () => {
        s.destroy();
      },
    });
  }

  groundWarning(x: number, ms: number) {
    const s = this.add.image(x, GROUND_Y - 4, 'shadow').setDepth(3);
    this.tweens.add({ targets: s, alpha: 0.2, yoyo: true, repeat: -1, duration: 90 });
    this.time.delayedCall(ms, () => {
      s.destroy();
    });
  }

  /**
   * Where a gumball will land: the ground warning, plus a marker high above it so it can be seen
   * over the touch pads in the screen corners.
   */
  gumballWarning(x: number, ms: number) {
    this.groundWarning(x, ms);
    const mark = this.add
      .triangle(x, GROUND_Y - GUMBALL_MARK_RISE_PX, 0, 0, 20, 0, 10, 16, 0xf6757a)
      .setStrokeStyle(2, 0xffffff)
      .setDepth(9);
    this.tweens.add({ targets: mark, alpha: 0.3, yoyo: true, repeat: -1, duration: 120 });
    this.time.delayedCall(ms, () => {
      mark.destroy();
    });
  }

  /**
   * The hidden text a boss speaks with. A warning, such as the Nutcracker's "CAN'T CATCH ME!", is
   * yellow and in front. A random line is white, behind the hero (5) and shots (6). It is in front of
   * the boss (4), or a floating boss would hide part of it, so it can cover an enemy or a pickup for
   * a moment.
   */
  bossSpeech(use: 'warning' | 'line') {
    const isWarning = use === 'warning';
    return this.add
      .text(0, 0, '', this.textStyle(18, isWarning ? '#fee761' : '#ffffff'))
      .setOrigin(0.5)
      .setDepth(isWarning ? 9 : 4.5)
      .setVisible(false);
  }

  /** Does this enemy overlap a blocker? A plain loop, because it runs every frame for a gumball. */
  touchesBlocker(e: Enemy): boolean {
    const box = e.body;
    if (!box) return false;
    for (const o of this.enemies.getChildren()) {
      if (o === e || !(o instanceof Enemy) || !o.active || !isBlocker(o.kind) || !o.body) continue;
      if (boxesOverlap(box, o.body)) return true;
    }
    return false;
  }

  /** A cream blob that landed: a flat splat that fades. Art only, it hurts nothing. */
  private creamSplat(x: number, y: number) {
    const splat = this.add.image(x, y, 'creamblob').setScale(1.8, 0.5).setDepth(3);
    this.tweens.add({
      targets: splat,
      alpha: 0,
      duration: SPLAT_FADE_MS,
      onComplete: () => {
        splat.destroy();
      },
    });
  }

  /** One leaf shaken loose from a canopy branch. Art only, it hurts nothing. */
  leafDrop(x: number, y: number) {
    const leaf = this.add.rectangle(x, y, 6, 4, 0x63c74d).setDepth(7);
    this.tweens.add({
      targets: leaf,
      y: y + LEAF_FALL_PX,
      x: x + (Math.random() - 0.5) * 40,
      alpha: 0,
      duration: LEAF_FALL_MS,
      onComplete: () => {
        leaf.destroy();
      },
    });
  }

  /** Leaves drift down across the view while the Baboon King drums (the warning). */
  leafShower() {
    const cam = this.cameras.main;
    for (let i = 0; i < LEAF_SHOWER_COUNT; i++)
      this.time.delayedCall(Math.random() * 500, () => {
        this.leafDrop(cam.scrollX + Math.random() * W, 40 + Math.random() * 120);
      });
  }

  /** Rings of sound that spread from the Baboon King's mouth when he barks. */
  barkRings(x: number, y: number) {
    for (let i = 0; i < BARK_RING_COUNT; i++) {
      const ring = this.add.circle(x, y, 12).setStrokeStyle(3, 0xffffff).setDepth(7).setAlpha(0);
      this.tweens.add({
        targets: ring,
        scale: 9,
        alpha: { from: 0.8, to: 0 },
        delay: i * 220,
        duration: 700,
        onComplete: () => {
          ring.destroy();
        },
      });
    }
  }

  lavaColumn(x: number) {
    sfx.boom();
    for (let i = 0; i < 4; i++)
      this.enemyShot(
        'lavaball',
        x + (Math.random() - 0.5) * 30,
        GROUND_Y - 12,
        (Math.random() - 0.5) * 120,
        -650 - i * 110,
        true,
        1,
        true,
      );
    this.burst('boom', x, GROUND_Y - 10, 1.2);
  }

  drawWhirl(e: Enemy, t: number) {
    let g = e.getData('gfx') as Phaser.GameObjects.Graphics | undefined;
    if (!g) {
      g = this.add.graphics().setDepth(4);
      e.setData('gfx', g);
      const gfx = g;
      e.once('destroy', () => {
        gfx.destroy();
      });
    }
    g.clear();
    for (let i = 0; i < 8; i++) {
      const w = 12 + i * 6;
      const y = e.y + 28 - i * 9;
      const off = Math.sin(t / 60 + i) * 6;
      const cols = e.kind === 'windsprite' ? [0xffffff, 0xc0cbdc] : [0xead4aa, 0xe4a672];
      g.fillStyle(cols[i % 2], 0.9).fillRect(Math.round(e.x - w / 2 + off), Math.round(y), w, 4);
    }
  }

  // ---------------------------------------------------------------- enemies
  spawnEnemy(kind: EnemyKind, x: number, y: number) {
    const e = new Enemy(this, kind, x, y);
    this.enemies.add(e);
    return e;
  }

  private spawnTick(t: number) {
    const d = this.def;
    if (d.boss || this.puzzleOpen || t < this.nextSpawn) return;
    const interval = (d.spawnEveryMs / this.diff.spawnRate) * (0.7 + Math.random() * 0.6);
    this.nextSpawn = t + interval;
    const alive = this.enemyList().filter((e) => e.active && !e.data2.static).length;
    const cap = Math.round(d.maxAlive * this.diff.maxAlive);
    if (alive >= cap) return;
    if (this.player.x > d.exitX - 500) return;
    const total = d.spawnTable.reduce((a, [, w]) => a + w, 0);
    let roll = Math.random() * total;
    let kind: EnemyKind = d.spawnTable[0][0];
    for (const [k, w] of d.spawnTable) {
      if ((roll -= w) <= 0) {
        kind = k;
        break;
      }
    }
    const cam = this.cameras.main;
    const p = this.player;
    const edge = (preferRight: boolean) => {
      for (const right of [preferRight, !preferRight]) {
        let x = right ? cam.scrollX + W + 40 : cam.scrollX - 40;
        if (x < 60 || x > d.length - 60) continue;
        for (let i = 0; i < 4; i++) {
          if (solidAt(d, x)) return { x, dir: right ? -1 : 1 };
          x += right ? T : -T;
        }
      }
      return null;
    };
    switch (kind) {
      case 'vulture':
      case 'harpy':
        this.spawnEnemy(kind, p.x + (Math.random() * 500 - 150), -40);
        break;
      case 'thundercloud': {
        const right = Math.random() < 0.7;
        this.spawnEnemy(kind, right ? cam.scrollX + W + 50 : Math.max(60, cam.scrollX - 50), 105);
        break;
      }
      case 'shark': {
        // Anywhere in the water off the screen edge, at about the hero's height.
        const right = Math.random() < 0.65;
        const x = right ? cam.scrollX + W + 40 : cam.scrollX - 40;
        if (x < 60 || x > d.length - 60) break;
        this.spawnEnemy(kind, x, swimLaneY(p.y + (Math.random() * 120 - 60)));
        break;
      }
      case 'boxjelly': {
        const x = Phaser.Math.Clamp(
          p.x + this.facing * (250 + Math.random() * 350),
          60,
          d.length - 60,
        );
        this.spawnEnemy(kind, x, JELLY_SPAWN_Y);
        break;
      }
      case 'eel': {
        const right = Math.random() < 0.5;
        const e = this.spawnEnemy(
          kind,
          right ? cam.scrollX + W - 30 : cam.scrollX + 30,
          swimLaneY(p.y),
        );
        e.dir = right ? -1 : 1;
        break;
      }
      case 'fireant': {
        // A line of ants from one off-screen edge, shrunk so the group still fits the cap.
        const at = edge(Math.random() < 0.65);
        if (!at) break;
        const n = fireAntGroupSize(this.level, alive, cap);
        let spawned = 0;
        for (let i = 0; i < n; i++) {
          const x = at.x - at.dir * i * FIRE_ANT_SPACING_PX;
          if (!solidAt(d, x)) continue;
          this.spawnEnemy(kind, x, GROUND_Y - 50).dir = at.dir;
          spawned++;
        }
        if (log.on('debug'))
          log.debug('forest', 'ant group', {
            asked: fireAntGroupBase(this.level),
            spawned,
            active: alive,
            cap,
          });
        break;
      }
      case 'mosquito':
      case 'evilfairy': {
        // Flyers come in off either screen edge at their own height band (spec, Enemies).
        const preferRight = Math.random() < 0.65;
        const x = [preferRight, !preferRight]
          .map((right) => (right ? cam.scrollX + W + 40 : cam.scrollX - 40))
          .find((cx) => cx >= 60 && cx <= d.length - 60);
        if (x === undefined) break;
        const [low, high] = kind === 'mosquito' ? MOSQUITO_SPAWN_Y : EVILFAIRY_SPAWN_Y;
        this.spawnEnemy(kind, x, low + Math.random() * (high - low));
        break;
      }
      case 'branch':
      case 'icicle':
      case 'gumball': {
        const x = p.x + (p.body as Body).velocity.x * 0.45 + (Math.random() * 120 - 40);
        this.spawnEnemy(kind, x, kind === 'gumball' ? GUMBALL_DROP_Y : 30);
        if (kind === 'branch' && log.on('debug'))
          log.debug('forest', 'branch spawned', { x: Math.round(x), solid: solidAt(d, x) });
        break;
      }
      case 'sandworm': {
        const x = p.x + this.facing * (60 + Math.random() * 120);
        if (solidAt(d, x)) this.spawnEnemy(kind, x, GROUND_Y + 60);
        break;
      }
      case 'whirlwind':
      case 'windsprite': {
        const at = edge(Math.random() < 0.6);
        if (at) {
          const e = this.spawnEnemy(kind, at.x, GROUND_Y - 32);
          e.dir = at.dir;
        }
        break;
      }
      default: {
        const at = edge(
          kind === 'snowman' || kind === 'creamshooter' ? true : Math.random() < 0.65,
        );
        if (at) {
          const e = this.spawnEnemy(kind, at.x, GROUND_Y - 50);
          e.dir = at.dir;
        }
      }
    }
  }

  enemyShot(
    tex: string,
    x: number,
    y: number,
    vx: number,
    vy: number,
    gravity: boolean,
    hits = 1,
    resistedByBlue = false,
  ) {
    // A new sprite has none of a shot's extra fields yet. The ones an enemy shot uses are set below.
    // `dmg`, `pierce` and `hitSet` stay unset, because only the hero's shots use them.
    const s = this.physics.add.sprite(x, y, tex) as Shot;
    this.enemyShots.add(s);
    (s.body as Body).setAllowGravity(gravity);
    s.setVelocity(vx, vy).setDepth(6);
    s.hits = hits;
    s.resistedByBlue = resistedByBlue;
    s.expireAt = this.time.now + 6000;
    s.born = this.time.now;
    return s;
  }

  private readonly enemyScratch: Enemy[] = [];
  private readonly enemyShotScratch: Shot[] = [];

  /**
   * Live enemies, as a copy so callers can destroy enemies while looping. The copy is one reused
   * array, so it is only valid until the next call. Callers use it straight away and never keep it.
   */
  private enemyList(): Enemy[] {
    const out = this.enemyScratch;
    out.length = 0;
    for (const e of this.enemies.getChildren()) if (e instanceof Enemy) out.push(e);
    return out;
  }

  /** The enemy shots as a reused copy, so shots can be destroyed while looping. */
  private enemyShotList(): Shot[] {
    const out = this.enemyShotScratch;
    out.length = 0;
    for (const s of this.enemyShots.getChildren()) if (isShot(s)) out.push(s);
    return out;
  }

  /**
   * The boss, then the mini boss. The order doesn't matter to a blast that beats the mini boss:
   * King Karrot's shield stays up until his next update, so the same blast can't hurt him.
   */
  private bossList(): Boss[] {
    return [this.boss, this.mini].filter((b): b is Boss => !!b?.active);
  }

  onEnemyKilled(e: Enemy) {
    this.score += e.def.score;
    sfx.kill();
    this.burst('poof', e.x, e.y);
    const drop = rollDrop(this.map, ENEMY_DROPS);
    if (drop) this.dropPower(drop, e.x, e.y - 10);
    e.destroy();
  }

  onBossDefeated(b: Boss) {
    this.score += 5000;
    this.levelDone = true;
    sfx.win();
    for (let i = 0; i < 8; i++)
      this.time.delayedCall(i * 160, () => {
        this.burst('boom', b.x + (Math.random() - 0.5) * 120, b.y + (Math.random() - 0.5) * 120, 2);
        sfx.boom();
      });
    this.enemyList().forEach((e) => {
      e.destroy();
    });
    this.enemyShots.clear(true, true);
    // King Karrot's waiting item goes with him, and so does anything queued behind it.
    this.removeArenaPickup();
    this.arena = undefined;
    this.time.delayedCall(1300, () => {
      b.destroy();
    });
    this.showBanner(`${BOSS_NAMES[this.map]}\nDEFEATED!`, 2600);
    log.info('boss', 'defeated', { kind: b.bossKind, levelDone: true });
    this.time.delayedCall(3400, () => {
      // King Karrot's arena is not a world, so it never joins the list.
      const cleared = this.map === FINAL_MAP ? this.cleared : addCleared(this.cleared, this.map);
      const next = afterBoss(this.map, cleared);
      log.info('scene', 'boss end', {
        next: { victory: 'Victory', king: 'Select', select: 'MapSelect' }[next],
        cleared: cleared.length,
        lives: this.lives,
        map: this.map,
        level: this.level,
      });
      if (next === 'king') {
        // Saved before hero select opens, so closing the tab there loses nothing.
        saveProgress({
          map: FINAL_MAP,
          level: BOSS_LEVEL,
          character: this.charDef.id,
          difficulty: this.difficulty,
          cleared: [...cleared],
        });
        this.scene.start('Select', {
          mode: 'final',
          current: this.charDef.id,
          difficulty: this.difficulty,
          score: this.score,
          cleared,
        });
        return;
      }
      if (next === 'victory') {
        clearProgress();
        this.scene.start('Victory', {
          character: this.charDef.id,
          score: this.score,
          difficulty: this.difficulty,
        });
        return;
      }
      saveProgress({
        character: this.charDef.id,
        difficulty: this.difficulty,
        cleared: [...cleared],
        map: null,
        level: null,
      });
      this.scene.start('MapSelect', {
        mode: 'return',
        character: this.charDef.id,
        difficulty: this.difficulty,
        cleared,
        score: this.score,
      });
    });
  }

  // ---------------------------------------------------------------- King Karrot
  /** Brings on the mini boss of King Karrot's phase `phase` (1 to 6). */
  spawnMini(phase: number, x: number) {
    const kind = miniOrder(this.cleared)[phase - 1];
    kingLog.phaseStart(phase, kind, this.boss?.hp ?? 0);
    const mini = new Boss(this, kind, MINI_HP, x);
    this.mini = mini;
    this.bosses.add(mini);
    this.burst('poof', mini.x, mini.y, 2);
    mini.begin();
  }

  /** A beaten mini boss brings a small heal. */
  onMiniDefeated(mini: Boss) {
    sfx.kill();
    this.burst('boom', mini.x, mini.y, 1.6);
    kingLog.miniDefeated(mini.bossKind, this.bringArenaItem('heal', 'mini'));
    mini.destroy();
    this.mini = undefined;
  }

  placeFullHeal() {
    this.bringArenaItem('fullheal', 'half');
  }

  placeRainbow() {
    this.bringArenaItem('rainbow', 'phase');
  }

  placeSilver() {
    this.bringArenaItem('silver', 'phase');
  }

  /** The starting heal or an event item. It may have to wait its turn in the slot. */
  private bringArenaItem(kind: ArenaItem, source: ArenaSource): 'placed' | 'queued' {
    const entry = { kind, source };
    const result = this.arena?.bring(entry, this.time.now);
    if (!result?.placed) {
      kingLog.itemQueued(entry);
      return 'queued';
    }
    if (result.replaced) {
      this.removeArenaPickup();
      kingLog.itemGone(result.replaced, 'replaced');
    }
    this.showArenaItem(entry);
    return 'placed';
  }

  /** Puts the slot's item at a random spot in the arena. */
  private showArenaItem(entry: ArenaEntry) {
    const spot = arenaItemSpot(this.def.plats, this.player);
    this.arenaPickup = this.dropPower(entry.kind, spot.x, spot.y, true);
    const phase = this.boss?.phase ?? 0;
    const x = Math.round(spot.x);
    kingLog.itemPlaced(entry, phase, x, spot.y);
    if (entry.kind === 'rainbow')
      kingLog.rainbowPlaced(phase, powerMs('rainbow', this.map), x, spot.y);
  }

  private removeArenaPickup() {
    const s = this.arenaPickup;
    if (!s) return;
    this.tweens.killTweensOf(s);
    s.destroy();
    this.arenaPickup = undefined;
  }

  /**
   * King Karrot's item slot: expiry, the next item and the blink. It runs while a life is being
   * lost too, and stops with the fight.
   */
  private tickArenaItems(t: number) {
    if (!this.arena) return;
    const { expired, placed } = this.arena.update(t, this.has('rainbow'));
    if (expired) {
      this.removeArenaPickup();
      kingLog.itemGone(expired, 'expired');
    }
    if (placed) this.showArenaItem(placed);
    this.arenaPickup?.setVisible(itemShows(this.arena.msLeft(t), t));
  }

  // ---------------------------------------------------------------- power-ups
  /** A `placed` power-up stays until something else removes it. */
  dropPower(kind: PowerId, x: number, y: number, placed = false) {
    const s = this.physics.add.sprite(x, y, `pw_${kind}`);
    this.pickups.add(s);
    (s.body as Body).setAllowGravity(false);
    s.setDepth(3).setData('kind', kind).setData('baseY', y);
    if (!placed)
      this.time.delayedCall(12000, () => {
        if (s.active) s.destroy();
      });
    this.tweens.add({
      targets: s,
      y: y - 8,
      yoyo: true,
      repeat: -1,
      duration: 600,
      ease: 'Sine.inOut',
    });
    return s;
  }

  private collectPower(s: Phaser.Physics.Arcade.Sprite) {
    if (this.dying || this.levelDone) return;
    // Only `dropPower` adds to `pickups`, and it sets `kind` to a `PowerId`.
    const kind = s.getData('kind') as PowerId;
    if (isHeal(kind)) {
      this.collectHeal(s, kind);
      return;
    }
    this.takePickup(s, kind);
    sfx.power();
    if (kind === 'gold') {
      this.showBanner('GOLD POWER-UP!', 900);
      this.time.delayedCall(600, () => {
        // The next banner replaces this one, so its text must not return after the overlay.
        this.banner.setAlpha(0);
        this.pauseUnder('Select', {
          mode: 'switch',
          current: this.charDef.id,
          difficulty: this.difficulty,
        });
      });
      return;
    }
    this.powers[kind] = this.time.now + powerMs(kind, this.map);
    this.showPowerBanner(kind);
  }

  private collectHeal(s: Phaser.Physics.Arcade.Sprite, kind: HealKind) {
    const healed = healedHp(kind, this.hp);
    // At a full bar the hero passes through a heal. It stays, but its time in the arena runs on.
    if (healed === null) {
      this.logHealPass(s, kind);
      return;
    }
    this.takePickup(s, kind);
    sfx.heal();
    kingLog.healPicked(kind, this.hp, healed);
    this.hp = healed;
    this.showPowerBanner(kind);
  }

  /** Removes a pickup the hero uses, frees its place in the arena and scores it. */
  private takePickup(s: Phaser.Physics.Arcade.Sprite, kind: PowerId) {
    log.info('level', 'power-up', { kind, hero: this.charDef.id });
    s.destroy();
    if (s === this.arenaPickup) {
      this.arenaPickup = undefined;
      this.arena?.empty(this.time.now);
    }
    this.score += 50;
  }

  private showPowerBanner(kind: PowerId) {
    this.showBanner(`${POWERS[kind].label}: ${powerDesc(kind, this.map).toUpperCase()}`, 1100);
  }

  /** Logs a heal passed at a full bar once, not on every frame the hero overlaps it. */
  private logHealPass(s: Phaser.Physics.Arcade.Sprite, kind: HealKind) {
    const t = this.time.now;
    const last = s.getData('passedAt') as number | undefined;
    s.setData('passedAt', t);
    if (last === undefined || t - last > HEAL_PASS_GAP_MS) kingLog.healPassed(kind, this.hp);
  }

  /** Called by the gold power-up overlay. No id (or the same hero) means the player kept their hero. */
  finishGoldSwitch(id?: CharId) {
    log.info('level', 'gold switch', {
      before: this.charDef.id,
      after: id ?? this.charDef.id,
      switched: !!id && id !== this.charDef.id,
    });
    this.invulnUntil = this.time.now + 1500;
    if (!id || id === this.charDef.id) {
      this.showBanner(`KEEPING ${this.charDef.name}`, 900);
      return;
    }
    this.charDef = charById(id);
    this.player.setTexture(`${id}_0`);
    this.hudIcon.setTexture(`${id}_0`);
    this.applyCharacterCooldown();
    this.specialReadyAt = 0;
    this.showBanner(`NOW PLAYING AS ${this.charDef.name}`, 1100);
  }

  // ---------------------------------------------------------------- puzzles
  private openPuzzle() {
    if (this.gateSolved || this.puzzleOpen || this.dying) return;
    this.puzzleOpen = true;
    if (isFullyUnderwater(this.map) && this.player.y < GROUND_Y - 100 && log.on('debug'))
      log.debug('reef', 'totem from high', { y: Math.round(this.player.y) });
    (this.player.body as Body).setVelocity(0, 0);
    this.player.x = this.def.totemX - 10;
    // Puzzle types cycle by level: riddle, brain teaser, hangman, riddle, brain teaser
    const kind = (['riddle', 'teaser', 'hangman'] as const)[(this.level - 1) % 3];
    log.info('level', 'puzzle opened', { level: this.level, kind });
    // The next banner replaces this one, so its text must not return after the overlay.
    this.banner.setAlpha(0);
    this.pauseUnder('Puzzle', { kind });
  }

  /**
   * Called by the puzzle overlay. Each wrong answer costs one segment (`HIT`) on every world, but
   * never the last hit point.
   */
  puzzleSolved(mistakes: number) {
    log.info('level', 'puzzle solved', { mistakes });
    this.gateSolved = true;
    this.hp = Math.max(1, this.hp - mistakes * HIT);
    sfx.confirm();
    this.score += Math.max(100, 500 - mistakes * 100);
    if (this.gate)
      this.tweens.add({ targets: this.gate, y: -GROUND_Y, duration: 900, ease: 'Quad.in' });
    this.gateBody?.destroy();
    this.totem?.setTint(0x63c74d);
    const reward = rollDrop(this.map, PUZZLE_REWARDS);
    if (reward) this.dropPower(reward, this.def.totemX + T * 1.5, GROUND_Y - 60, true);
    this.showBanner('GATE OPEN!', 1000);
  }

  // ---------------------------------------------------------------- damage
  hurtPlayer(hits = 1, knockFromX?: number, cause: 'enemy' | 'shot' | 'boss' = 'enemy') {
    const t = this.time.now;
    if (
      this.dying ||
      this.levelDone ||
      t < this.invulnUntil ||
      this.has('rainbow') ||
      t < this.burrowUntil
    )
      return;
    const damage = hits * damagePerHit(this.charDef, this.map);
    this.hp -= damage;
    if (log.on('debug')) log.debug('life', 'hurt', { hp: this.hp, damage });
    this.invulnUntil = t + HURT_INVULN_MS;
    sfx.hit();
    this.cameras.main.shake(120, 0.005);
    if (knockFromX !== undefined) {
      const dir = Math.sign(this.player.x - knockFromX) || -this.facing;
      (this.player.body as Body).setVelocity(dir * 260, -280);
    }
    if (this.hp <= 0) this.loseLife(cause);
  }

  private hazardHit(kind: 'trench' | 'fall' = 'trench') {
    const t = this.time.now;
    if (this.dying || this.levelDone || t < this.hazardCooldownUntil) return;
    if (this.map === 'desert' && this.has('blue')) return;
    this.hazardCooldownUntil = t + 600;
    if (!this.has('rainbow')) {
      this.hp -= hazardDamage(this.charDef, this.map);
      sfx.hit();
      this.cameras.main.shake(160, 0.006);
    }
    this.burst(this.map === 'desert' ? 'boom' : 'poof', this.player.x, this.player.y);
    log.info('life', 'hazardHit', { map: this.map, level: this.level, hp: this.hp });
    if (this.map === 'coral')
      log.info('reef', 'hazard hit', {
        kind,
        backX: Math.round(this.lastSafe.x),
        backY: Math.round(this.lastSafe.y),
      });
    if (this.hp <= 0) {
      this.loseLife('hazard');
      return;
    }
    // `reset` moves the body too. With `setPosition`, Phaser would still add the frame's fall to the new
    // place, and on a slow frame that pushed the hero through the floor and into a second hit.
    (this.player.body as Body).reset(this.lastSafe.x, this.lastSafe.y - 20);
    this.invulnUntil = t + 1500;
  }

  private touchSeal(e: Enemy) {
    // Seaweed only blocks. Seals and statues hurt.
    if (isHarmlessBlocker(e.kind)) return;
    this.hurtPlayer(1, e.x);
  }

  private touchEnemy(e: Foe) {
    const t = this.time.now;
    if (this.dying || this.levelDone || !e.active) return;
    if (e.kind === 'whirlwind' || e.kind === 'windsprite') {
      if (t < this.burrowUntil) return;
      const dir = Math.sign(this.player.x - e.x) || e.dir;
      (this.player.body as Body).setVelocity(dir * 520, -220);
      return;
    }
    if (isBlocker(e.kind) || !e.harmful) return;
    if (this.has('rainbow') || t < this.slideUntil || t < this.dashUntil) {
      if (t - e.lastContactHit > 350) {
        e.lastContactHit = t;
        e.takeDamage(e.isBoss ? 2 : this.has('rainbow') ? 99 : 3 * this.attackMult());
        sfx.enemyHit();
      }
      return;
    }
    if (t < this.burrowUntil) return;
    if (this.resistsContact(e)) {
      if (t - e.lastContactHit > 350) {
        e.lastContactHit = t;
        if (this.map === 'coral')
          log.info('reef', 'sting resisted', { kind: e.kind, level: this.level });
      }
      return;
    }
    if (this.map === 'coral' && t >= this.invulnUntil && this.isReefSting(e))
      log.info('reef', 'sting hit', { kind: e.kind, level: this.level, hp: this.hp });
    if (e instanceof Enemy && e.kind === 'flytrap' && t >= this.invulnUntil) e.data2.hit = 1;
    this.hurtPlayer(1, e.x, e.isBoss ? 'boss' : 'enemy');
  }

  /** The reef foes that sting on contact and are logged: crabs and sharks only bite. */
  private isReefSting(e: Foe) {
    if (e instanceof Boss) return e.bossKind === 'empress';
    return e.kind === 'boxjelly' || e.kind === 'eel';
  }

  /**
   * Blue resists the reef's stings and shocks, and the forest's falling branches, on contact
   * (spec, Power-ups).
   */
  private resistsContact(e: Foe) {
    if (!this.has('blue')) return false;
    if (this.map === 'forest') return e.kind === 'branch';
    if (this.map === 'candy') return e.kind === 'gumball';
    return this.map === 'coral' && this.isReefSting(e);
  }

  private enemyShotHits(s: Shot) {
    if (!s.active || this.dying) return;
    const t = this.time.now;
    if (t < this.burrowUntil) return;
    const resisted = this.has('blue') && s.resistedByBlue === true;
    if (this.has('rainbow') || resisted) {
      if (this.map === 'coral' && log.on('debug')) log.debug('reef', 'shock resisted', {});
      this.burst('poof', s.x, s.y, 0.6);
      s.destroy();
      return;
    }
    if (t < this.invulnUntil) return;
    if (this.map === 'coral') log.info('reef', 'shock hit', { level: this.level, hp: this.hp });
    this.hurtPlayer(s.hits ?? 1, s.x, 'shot');
    this.burst('poof', s.x, s.y, 0.6);
    s.destroy();
  }

  private loseLife(cause: 'enemy' | 'shot' | 'boss' | 'hazard') {
    if (this.dying) return;
    this.dying = true;
    this.lives -= 1;
    this.hp = 0;
    // The state of every input layer at the moment of death is what an input bug report needs.
    if (log.on('info')) {
      const controls = this.touchUi?.diagState();
      log.info('life', 'loseLife', {
        cause,
        lives: this.lives,
        dying: true,
        owners: controls?.owners.length ?? 0,
        held: controls?.held.join(',') ?? '',
        slots: this.slotsDown(),
      });
    }
    sfx.lifeLost();
    this.boss?.hushLines();
    const p = this.player;
    (p.body as Body).setVelocity(0, -500).setAllowGravity(true);
    (p.body as Body).checkCollision.none = true;
    p.setTint(0xe43b44);
    this.tweens.add({ targets: p, angle: 360, duration: 900 });
    this.time.delayedCall(1300, () => {
      // A paused scene never fires this timer, which would leave the hero dying forever.
      log.info('life', 'death timer', {
        next: this.levelDone ? 'boss end' : this.lives > 0 ? 'respawn' : 'GameOver',
        running: this.scene.isActive(),
        lives: this.lives,
        map: this.map,
        level: this.level,
      });
      // A shot still in flight can beat the boss while the hero is dying. The win stands, so the
      // boss end runs on and the hero stays off screen. The next scene starts with full lives.
      if (this.levelDone) return;
      if (this.lives > 0) this.respawn();
      else
        this.scene.start('GameOver', {
          map: this.map,
          character: this.charDef.id,
          difficulty: this.difficulty,
          score: this.score,
          cleared: this.cleared,
        });
    });
  }

  private respawn() {
    const p = this.player;
    this.enemyList().forEach((e) => {
      if (!e.data2.static) e.destroy();
    });
    this.enemyShots.clear(true, true);
    this.playerShots.clear(true, true);
    // The mini boss stays on the field, but shots it or King Karrot had lined up don't fire.
    if (this.map === FINAL_MAP) this.boss?.cancelPending();
    this.mini?.cancelPending();
    const x = this.def.boss ? 2 * T : this.checkpointReached ? this.def.checkpointX : 3 * T;
    p.setPosition(x, GROUND_Y - 40)
      .setAngle(0)
      .clearTint();
    (p.body as Body).checkCollision.none = false;
    (p.body as Body).setVelocity(0, 0);
    this.lastSafe = { x, y: GROUND_Y - 40 };
    this.hp = HP_MAX;
    this.invulnUntil = this.time.now + 2000;
    this.nextSpawn = this.time.now + 2500;
    this.dying = false;
    this.reefWarned = false;
    this.passWarned = false;
    if (log.on('info')) {
      log.info('life', 'respawn', {
        at: this.def.boss || !this.checkpointReached ? 'start' : 'checkpoint',
        x: Math.round(x),
        y: Math.round(GROUND_Y - 40),
        dying: false,
        owners: this.touchUi?.diagState().owners.length ?? 0,
      });
    }
    this.showBanner(`${this.lives} ${this.lives === 1 ? 'LIFE' : 'LIVES'} LEFT`, 1200);
  }

  private completeLevel() {
    if (this.levelDone || this.dying) return;
    this.levelDone = true;
    if (isFullyUnderwater(this.map) && this.player.y < GROUND_Y - 100 && log.on('debug'))
      log.debug('reef', 'exit from high', { y: Math.round(this.player.y) });
    log.info('life', 'completeLevel', {
      map: this.map,
      level: this.level,
      hp: this.hp,
      levelDone: true,
    });
    (this.player.body as Body).setVelocity(0, 0);
    sfx.win();
    this.score += 1000;
    this.showBanner('LEVEL CLEAR!', 1600);
    this.tweens.add({ targets: this.player, alpha: 0, scale: 0.2, duration: 700, delay: 300 });
    this.time.delayedCall(2000, () => {
      log.info('scene', 'level end', {
        from: 'Game',
        to: 'Game',
        lives: this.lives,
        map: this.map,
        level: this.level + 1,
      });
      this.scene.start('Game', {
        map: this.map,
        level: this.level + 1,
        character: this.charDef.id,
        difficulty: this.difficulty,
        lives: this.lives,
        score: this.score,
        cleared: this.cleared,
      });
    });
  }

  // ---------------------------------------------------------------- player attacks
  private attackMult() {
    return 0.6 + this.charDef.attack * 0.2;
  }

  private playerShot(
    tex: string,
    vx: number,
    vy: number,
    dmg: number,
    opts: Partial<Shot> = {},
    ttl = 1200,
  ) {
    const p = this.player;
    // A new sprite has none of a shot's extra fields yet. The required ones are all set below.
    const s = this.physics.add.sprite(p.x + this.facing * 22, p.y - 4, tex) as Shot;
    this.playerShots.add(s);
    (s.body as Body).setAllowGravity(false);
    s.setVelocity(vx, vy)
      .setDepth(6)
      .setFlipX(this.facing < 0);
    s.dmg = dmg * this.attackMult();
    s.pierce = false;
    s.hitSet = new Set();
    s.expireAt = this.time.now + ttl;
    s.born = this.time.now;
    Object.assign(s, opts);
    return s;
  }

  /**
   * A normal attack's shot. A silver orb doubles its damage and shows on it. That is settled as it is
   * thrown, so a shot in the air keeps both when the orb ends.
   */
  private attackShot(...shot: Parameters<typeof this.playerShot>) {
    const s = this.playerShot(...shot);
    const silver = this.has('silver');
    s.dmg = attackDamage(s.dmg, silver);
    if (silver) s.setTint(POWERS.silver.color).setTintMode(Phaser.TintModes.FILL);
    return s;
  }

  private attack(t: number) {
    const id = this.charDef.id;
    const up = this.ctl.isDown('aim');
    const f = this.facing;
    const aim = (speed: number) =>
      up ? { vx: f * speed * 0.7, vy: -speed * 0.7 } : { vx: f * speed, vy: 0 };
    let cd = 300;
    switch (id) {
      case 'ant': {
        const s = this.attackShot('bite', 0, 0, 2, { pierce: true, follow: 1 }, 140);
        s.setPosition(this.player.x + f * 30, this.player.y);
        cd = 280;
        break;
      }
      case 'penguin': {
        const v = aim(520);
        this.attackShot('fish', v.vx, v.vy, 1.5).setAngle(up ? -45 * f : 0);
        cd = 340;
        break;
      }
      case 'fairy': {
        const v = aim(640);
        this.attackShot('sparkle', v.vx, v.vy, 1, {}, 1300);
        cd = 220;
        break;
      }
      case 'elfvis': {
        const v = aim(430);
        this.attackShot('wave', v.vx, v.vy, 2, { pierce: true, grow: true }, 380);
        cd = 420;
        break;
      }
      case 'santa': {
        const s = this.attackShot('gift', f * 330, up ? -620 : -380, 3, { explode: true }, 3000);
        (s.body as Body).setAllowGravity(true);
        cd = 620;
        break;
      }
      case 'mermaid': {
        const v = aim(470);
        this.attackShot('bubble', v.vx, v.vy, 1.5);
        cd = this.inWater ? 180 : 320;
        break;
      }
    }
    sfx.attack();
    this.attackReadyAt = t + cd;
  }

  private special(t: number) {
    const id = this.charDef.id;
    const p = this.player;
    this.specialReadyAt = t + this.specialCooldown;
    sfx.confirm();
    switch (id) {
      case 'ant':
        this.burrowUntil = t + 1000;
        this.burst('poof', p.x, p.y + 16);
        break;
      case 'penguin':
        this.slideUntil = t + 600;
        break;
      case 'fairy':
        this.hoverUntil = t + 1500;
        break;
      case 'santa':
        this.dashUntil = t + 450;
        this.invulnUntil = Math.max(this.invulnUntil, t + 450);
        break;
      case 'elfvis': {
        const ring = this.add.circle(p.x, p.y, 20).setStrokeStyle(4, 0x2ce8f5).setDepth(8);
        this.tweens.add({
          targets: ring,
          scale: 11,
          alpha: 0,
          duration: 450,
          onComplete: () => {
            ring.destroy();
          },
        });
        // A copy, because a defeat in this loop refills the shared enemy array.
        const foes: Foe[] = [...this.enemyList(), ...this.bossList()];
        foes.forEach((e) => {
          if (e.active && Phaser.Math.Distance.Between(p.x, p.y, e.x, e.y) < 230) {
            e.stunnedUntil = t + (e.isBoss ? 900 : 2000);
            e.takeDamage(1);
          }
        });
        break;
      }
      case 'mermaid': {
        const s = this.playerShot(
          'tidal',
          this.facing * 560,
          0,
          3,
          { pierce: true, noSolid: true },
          1500,
        );
        s.setScale(1.6).setPosition(p.x, GROUND_Y - 40);
        break;
      }
    }
  }

  private shotHits(s: Shot, e: Foe) {
    if (!s.active || !e.active || s.hitSet.has(e)) return;
    if (e.kind === 'sandworm' && e.state !== 'up') return;
    if (e.invulnerable) {
      if (!s.pierce && e.kind !== 'whirlwind') {
        this.burst('poof', s.x, s.y, 0.5);
        s.destroy();
      }
      return;
    }
    s.hitSet.add(e);
    if (s.explode) {
      this.explode(s);
      return;
    }
    e.takeDamage(s.dmg);
    sfx.enemyHit();
    if (!s.pierce) {
      this.burst('poof', s.x, s.y, 0.5);
      s.destroy();
    }
  }

  private shotLands(s: Shot) {
    if (!s.active) return;
    if (s.explode) {
      this.explode(s);
      return;
    }
    if (s.texture.key === 'creamblob') this.creamSplat(s.x, s.y);
    else this.burst('poof', s.x, s.y, 0.5);
    s.destroy();
  }

  private explode(s: Shot) {
    const x = s.x,
      y = s.y,
      dmg = s.dmg;
    s.destroy();
    sfx.boom();
    this.burst('boom', x, y, 1.6);
    // A copy, because a defeat in this loop refills the shared enemy array.
    const foes: Foe[] = [...this.enemyList(), ...this.bossList()];
    foes.forEach((e) => {
      if (e.active && Phaser.Math.Distance.Between(x, y, e.x, e.y) < 90) e.takeDamage(dmg);
    });
  }

  // ---------------------------------------------------------------- update
  update(t: number, dtMs: number) {
    const dt = Math.min(dtMs, 50) / 1000;
    for (const [i, s] of this.bg.entries())
      s.tilePositionX = (this.cameras.main.scrollX * [0.05, 0.2, 0.45][i]) / 3;
    for (const a of this.animated) a.tilePositionX += dt * 20;

    this.touchUi?.draw(t);
    if (this.ctl.pressed('mute')) sfx.toggleMute();
    const menuTap = this.menuRequested;
    this.menuRequested = false;
    const pauseHit =
      this.ctl.pressed('pause') || Phaser.Input.Keyboard.JustDown(this.escKey) || menuTap;
    if (!this.dying && !this.levelDone && pauseHit) {
      this.pauseUnder('Pause');
      return;
    }

    this.checkPassEnd();
    this.checkOrbEnds();
    this.tickArenaItems(t);
    this.updateShots(t);
    this.enemyList().forEach((e) => {
      if (!e.active) return;
      e.update(t, dtMs);
      e.stopAtEdge();
    });
    for (const s of this.enemyShotList()) {
      if (s.y > H + 60 || t > s.expireAt) s.destroy();
      else if (WAVE_SHOTS.has(s.texture.key) && (s.x < 0 || s.x > W)) {
        // Shockwaves run to the walls and stop there.
        s.destroy();
      } else if (NON_SPINNING_SHOTS.has(s.texture.key)) continue;
      else s.angle += dt * 360;
    }
    if (this.boss?.active) this.boss.update(t);
    if (this.mini?.active) this.mini.update(t);
    this.stopBossesAtWall();

    if (!this.dying && !this.levelDone) {
      this.updatePlayer(t, dt);
      this.updateCracks(t);
      this.spawnTick(t);
      if (this.flag && !this.checkpointReached && this.player.x >= this.def.checkpointX) {
        this.checkpointReached = true;
        if (isFullyUnderwater(this.map) && this.player.y < GROUND_Y - 100 && log.on('debug'))
          log.debug('reef', 'checkpoint from high', { y: Math.round(this.player.y) });
        this.flag.setTexture('flag_on');
        sfx.confirm();
        this.showBanner('CHECKPOINT!', 900);
      }
    }
    this.drawAura(t);
    this.drawWind(t);
    this.drawHud(t);
  }

  // ---------------------------------------------------------------- wind (Cloud Palace)
  /** Called by the Storm King: blow the player in one direction for a while. */
  bossWind(dir: number, ms: number, push = BOSS_WIND_PUSH) {
    this.bossWindDir = dir;
    this.bossPuller = null;
    this.bossWindPush = push;
    this.bossWindUntil = this.time.now + ms;
  }

  /** Called by the Empress: draw the hero toward her x for a while, worked out afresh each frame. */
  bossPull(boss: { x: number }, ms: number, push = BOSS_WIND_PUSH) {
    this.bossPuller = boss;
    this.bossWindPush = push;
    this.bossWindUntil = this.time.now + ms;
  }

  /** Direction of the boss current now: fixed for the Storm King, toward her for the Empress. */
  private bossWindDirNow() {
    return this.bossPuller ? pullDir(this.bossPuller.x, this.player.x) : this.bossWindDir;
  }

  private gustOn(w: { x: number }, t: number) {
    return (t + w.x * 3) % GUST_PERIOD < GUST_ON;
  }

  /** The wind stretch (Cloud Palace) or undertow (reef) blowing on the hero right now, if any. */
  private activeGust(t: number) {
    const p = this.player;
    // Stretches never overlap (level.test.ts), so the first match is the only one.
    for (const w of this.def.winds) {
      if (p.x > w.x && p.x < w.x + w.w + T && this.gustOn(w, t)) return w;
    }
    return undefined;
  }

  /** Extra horizontal speed from wind gusts and the boss current at the player's position. */
  private windPush(t: number, gust = this.activeGust(t)) {
    let push = 0;
    if (t < this.bossWindUntil) push += this.bossWindDirNow() * this.bossWindPush;
    if (gust) push += gust.dir * GUST_PUSH;
    return push;
  }

  private drawWind(t: number) {
    const g = this.windGfx;
    g.clear();
    const cam = this.cameras.main;
    const reef = isFullyUnderwater(this.map);
    // Undertow is drawn low in the water as sand and bubble streaks. Wind is white streaks.
    const streaks = (x0: number, x1: number, dir: number, alpha: number, low = false) => {
      for (let i = 0; i < 12; i++) {
        const span = x1 - x0;
        const x = x0 + ((((t * 0.5 * dir + i * 137) % span) + span) % span);
        const y = low ? GROUND_Y - 130 + ((i * 37) % 120) : 150 + ((i * 53) % (GROUND_Y - 160));
        if (!reef) g.fillStyle(0xffffff, alpha).fillRect(Math.round(x), y, 36, 3);
        else if (i % 2) g.fillStyle(0xe4a672, alpha).fillRect(Math.round(x), y, 36, 3);
        else g.fillStyle(0xcdf6ff, alpha).fillRect(Math.round(x), y, 5, 5);
      }
    };
    if (t < this.bossWindUntil) streaks(cam.scrollX, cam.scrollX + W, this.bossWindDirNow(), 0.7);
    for (const w of this.def.winds) {
      if (w.x + w.w < cam.scrollX - 50 || w.x > cam.scrollX + W + 50) continue;
      const phase = (t + w.x * 3) % GUST_PERIOD;
      if (phase < GUST_ON) streaks(w.x, w.x + w.w + T, w.dir, 0.75, reef);
      else if (phase > GUST_PERIOD - 500) streaks(w.x, w.x + w.w + T, w.dir, 0.2, reef); // warning before the next gust
    }
  }

  private updateShots(t: number) {
    this.playerShots
      .getChildren()
      .slice()
      .filter(isShot)
      .forEach((s) => {
        if (t > s.expireAt || s.y > H + 60) {
          if (s.explode) this.explode(s);
          else s.destroy();
          return;
        }
        if (s.follow)
          s.setPosition(this.player.x + this.facing * 30, this.player.y).setFlipX(this.facing < 0);
        if (s.grow) s.setScale(1 + ((t - s.born) / 380) * 1.2);
        if (s.texture.key === 'sparkle' || s.texture.key === 'gift') s.angle += 12;
      });
  }

  private updatePlayer(t: number, dt: number) {
    const p = this.player;
    const b = p.body as Body;
    const c = this.charDef;
    const onGround = b.blocked.down || b.touching.down;
    if (onGround) {
      this.lastGroundAt = t;
      this.doubleJumped = false;
    }
    const lake = this.def.lakes.find((l) => p.x > l.x && p.x < l.x + l.w);
    this.setSwimming(isFullyUnderwater(this.map) || (!!lake && p.y > LAKE_SURFACE));
    const gust = this.activeGust(t);
    const surging = !!gust && isFullyUnderwater(this.map);
    this.trackSurge(surging, gust);
    const onIce = this.map === 'tundra' && onGround;
    // Respawn points are never inside a windy stretch, so a gust can't blow you straight back into the gap
    const inWind = this.def.winds.some((w) => p.x > w.x - T && p.x < w.x + w.w + T);
    // The reef is all water, so there a point is saved while swimming too (ADR 0009).
    const canSave = !this.inWater || isFullyUnderwater(this.map);
    if (onGround && canSave && !inWind && (solidAt(this.def, p.x) || p.y < GROUND_Y - 60)) {
      this.lastSafe = { x: p.x, y: p.y };
      this.logSavedPoint(t);
    }
    this.logUndertowRefusal(onGround && inWind);

    // Horizontal movement
    let dir = 0;
    if (this.ctl.isDown('left')) dir -= 1;
    if (this.ctl.isDown('right')) dir += 1;
    if (dir) this.facing = dir;
    let stat = c.speed;
    if (onIce && c.iceSpeed) stat = c.iceSpeed;
    let vmax = speedPx(stat);
    if (this.inWater) vmax = swimSpeed(c, this.map);
    let target = dir * vmax + this.windPush(t, gust);
    let rate = onGround ? (onIce ? (c.iceSpeed ? 9 : 4.5) : 22) : 10;
    if (t < this.slideUntil) {
      target = this.facing * 720;
      rate = 30;
    }
    if (t < this.dashUntil) {
      target = this.facing * 820;
      rate = 40;
    }
    b.setVelocityX(b.velocity.x + (target - b.velocity.x) * (1 - Math.exp(-rate * dt)));

    // Gravity modes: water, hover
    const hovering = t < this.hoverUntil;
    b.setAllowGravity(!hovering);
    if (hovering) b.setVelocityY(Math.min(b.velocity.y, 0) * 0.9);
    b.setGravityY(this.inWater ? swimGravityY(surging) : 0);
    if (this.inWater && b.velocity.y > sinkCap(surging)) b.setVelocityY(sinkCap(surging));

    // Jumping
    if (this.ctl.pressed('jump')) {
      if (this.inWater) {
        const atSurface = p.y - 24 < LAKE_SURFACE + 16;
        b.setVelocityY(strokeSpeed(this.map, atSurface, jumpPx(c.jump)));
        sfx.jump();
      } else if (onGround || t - this.lastGroundAt < 100) {
        b.setVelocityY(-jumpPx(c.jump));
        this.lastGroundAt = 0;
        sfx.jump();
      } else if (c.id === 'fairy' && !this.doubleJumped) {
        this.doubleJumped = true;
        b.setVelocityY(-jumpPx(c.jump) * 0.85);
        this.burst('sparkle', p.x, p.y + 20, 1.5);
        sfx.jump();
      }
    }
    if (this.ctl.released('jump')) {
      if (b.velocity.y < -260 && !this.inWater) b.setVelocityY(-260);
    }

    // Attacks and specials
    const burrowed = t < this.burrowUntil;
    if (this.ctl.isDown('attack') && t >= this.attackReadyAt && !burrowed) this.attack(t);
    if (this.ctl.pressed('special') && t >= this.specialReadyAt) this.special(t);

    if (isFullyUnderwater(this.map)) this.keepBelowSurface(b);

    // Falling off the bottom of the world (safety net)
    if (p.y > H + 40) this.hazardHit('fall');

    // Look
    p.setFlipX(this.facing < 0);
    const moving = Math.abs(b.velocity.x) > 30 && onGround;
    p.setTexture(`${c.id}_${moving ? Math.floor(t / 120) % 2 : 0}`);
    p.setAngle(t < this.slideUntil ? this.facing * 80 : 0);
    let alpha = 1;
    if (burrowed) alpha = 0.3;
    else if (t < this.invulnUntil) alpha = Math.floor(t / 70) % 2 ? 0.35 : 1;
    p.setAlpha(alpha);
    if (this.has('rainbow'))
      p.setTint(
        [0xff8080, 0xffd080, 0xffff80, 0x80ff80, 0x80c0ff, 0xd080ff][Math.floor(t / 90) % 6],
      );
    else p.clearTint();
    if (t < this.dashUntil && Math.random() < 0.5)
      this.burst('poof', p.x - this.facing * 20, p.y + 12, 0.6);
    if (hovering && Math.random() < 0.3)
      this.burst('sparkle', p.x + (Math.random() - 0.5) * 30, p.y + 22, 0.7);
  }

  /** Records a change between swimming and walking, in a lake or the reef. */
  private setSwimming(now: boolean) {
    if (now === this.inWater) return;
    this.inWater = now;
    log.info('swim', now ? 'swim enter' : 'swim leave', { map: this.map, level: this.level });
  }

  /** Logs the start and end of each undertow surge, for checking the 3600 ms timer. */
  private trackSurge(surging: boolean, gust: { x: number } | undefined) {
    if (surging === this.surging) return;
    this.surging = surging;
    if (log.on('debug'))
      log.debug('reef', surging ? 'surge start' : 'surge end', {
        zone: gust ? Math.round(gust.x / T) : -1,
        level: this.level,
      });
  }

  /** Logs a saved respawn point (debug level) at most every 2 s, since the hero saves one every frame on the floor. */
  private logSavedPoint(t: number) {
    if (!isFullyUnderwater(this.map) || !log.on('debug') || t - this.lastSaveLogAt < 2000) return;
    this.lastSaveLogAt = t;
    if (log.on('debug'))
      log.debug('reef', 'respawn point saved', {
        x: Math.round(this.lastSafe.x),
        y: Math.round(this.lastSafe.y),
      });
  }

  /** Logs once each time the hero stands in undertow, where a respawn point is refused. */
  private logUndertowRefusal(refused: boolean) {
    if (refused && !this.wasInUndertow && isFullyUnderwater(this.map))
      log.info('reef', 'respawn point refused', { reason: 'undertow' });
    this.wasInUndertow = refused;
  }

  /** Stops the hero swimming above the sea surface. */
  private keepBelowSurface(b: Body) {
    const p = this.player;
    if (b.top < SEA_SURFACE_Y) {
      p.y += SEA_SURFACE_Y - b.top;
      if (b.velocity.y < 0) b.setVelocityY(0);
    }
    this.warnOddSwimState(b);
  }

  /** Warns once a life when the hero's position or speed is not a finite number or is off the world. */
  private warnOddSwimState(b: Body) {
    const p = this.player;
    const bad =
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(b.velocity.y) ||
      b.bottom > H;
    if (bad && !this.reefWarned) {
      this.reefWarned = true;
      log.warn('reef', 'odd swim state', {
        x: Math.round(p.x),
        y: Math.round(p.y),
        vy: Math.round(b.velocity.y),
      });
    }
  }

  private updateCracks(t: number) {
    const p = this.player;
    const b = p.body as Body;
    const onGround = b.blocked.down || b.touching.down;
    for (const c of this.cracks) {
      const rb = c.rect.body as Phaser.Physics.Arcade.StaticBody;
      if (c.brokenAt) {
        if (t - c.brokenAt > 5000) {
          c.brokenAt = 0;
          c.stepAt = 0;
          rb.enable = true;
          c.img.setAlpha(1).setY(GROUND_Y);
        }
        continue;
      }
      const standing =
        onGround &&
        Math.abs(b.bottom - GROUND_Y) < 6 &&
        p.x > c.img.x - 10 &&
        p.x < c.img.x + T + 10;
      if (standing && !c.stepAt) c.stepAt = t;
      if (c.stepAt) {
        c.img.x = Math.round(c.rect.x - T / 2 + Math.sin(t / 25) * 2);
        if (t - c.stepAt > 450) {
          c.brokenAt = t;
          rb.enable = false;
          c.img.setX(c.rect.x - T / 2);
          this.tweens.add({ targets: c.img, y: GROUND_Y + 40, alpha: 0, duration: 300 });
          this.burst('poof', c.rect.x, GROUND_Y + 10);
        }
      }
    }
  }

  private drawAura(t: number) {
    const g = this.aura;
    g.clear();
    if (this.dying) return;
    const p = this.player;
    let ring = 0;
    for (const k of RING_POWERS) {
      const left = this.powers[k] - t;
      if (left > 0 && (left > 2000 || Math.floor(t / 120) % 2)) {
        g.lineStyle(3, POWERS[k].color, 0.85).strokeCircle(p.x, p.y, 32 + ring * 6);
        ring++;
      }
    }
  }
}
