// All game art is generated in code from hand-written pixel maps, so the game ships with no image
// files. Shared art is drawn at boot. Each world's own art is drawn when the world starts,
// through `useWorldArt` (ADR 0013).
import type Phaser from 'phaser';
import { FINAL_MAP, PX, W, H, type MapId } from './constants';
import { miniOrder, type PastBoss } from './game/king';
import { WORLD_BOSS, enemyTextureKeys, worldEnemyKinds } from './game/level';
import { log } from './log';

const PAL: Record<string, string> = {
  k: '#1a1a2e',
  w: '#ffffff',
  r: '#e43b44',
  R: '#a22633',
  o: '#f77622',
  y: '#feae34',
  Y: '#fee761',
  g: '#63c74d',
  G: '#3e8948',
  b: '#0099db',
  B: '#124e89',
  c: '#2ce8f5',
  p: '#f6757a',
  P: '#b55088',
  v: '#68386c',
  n: '#b86f50',
  N: '#733e39',
  s: '#e8b796',
  S: '#c28569',
  e: '#8b9bb4',
  E: '#5a6988',
  i: '#c0cbdc',
  u: '#ead4aa',
  U: '#e4a672',
  t: '#1ec7a2',
  T: '#11806a',
  m: '#3a4466',
  z: '#262b44',
  l: '#8a7a3c',
  L: '#5c5028',
  h: '#b0a05a',
};

type Rows = string[];

/** The 2D drawing context of a canvas. Every browser Phaser supports has one. */
function context2d(c: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('This browser cannot draw on a 2D canvas');
  return ctx;
}

function canvasFrom(rows: Rows, scale = PX, transform?: (r: Rows) => Rows): HTMLCanvasElement {
  const data = transform ? transform(rows) : rows;
  const w = Math.max(...data.map((r) => r.length));
  const h = data.length;
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const ctx = context2d(c);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = data[y][x];
      if (!ch || ch === '.' || ch === ' ') continue;
      ctx.fillStyle = PAL[ch] ?? '#ff00ff';
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return c;
}

function add(scene: Phaser.Scene, key: string, c: HTMLCanvasElement) {
  // A key has one owner. A world draw may not replace shared art (or another world's).
  if (drawingWorld && scene.textures.exists(key) && worldOf(scene, key) !== drawingWorld)
    throw new Error(`The ${drawingWorld} world art would replace the shared texture "${key}"`);
  if (scene.textures.exists(key)) scene.textures.remove(key);
  // `create` keeps the canvas as the source. `addCanvas` in Phaser 4.3 also copies its pixels
  // with getImageData, which doubles the memory of every texture.
  const texture = scene.textures.create(key, c, c.width, c.height);
  if (!texture) throw new Error(`Could not create the texture "${key}"`);
  if (drawingWorld) Object.assign(texture.customData, { world: drawingWorld });
  // A plain Texture has no frame until one is added. CanvasTexture adds this one itself.
  texture.add('__BASE', 0, 0, 0, c.width, c.height);
}

/** Second walk frame: shift the bottom `legs` rows sideways so the feet shuffle. */
const walk =
  (legs: number) =>
  (rows: Rows): Rows =>
    rows.map((r, i) =>
      i >= rows.length - legs - 1 && i < rows.length - 1
        ? i % 2
          ? '.' + r.slice(0, -1)
          : r.slice(1) + '.'
        : r,
    );

/** Adds white spikes around the outline (for the cactus spike-out frame). */
function spiky(rows: Rows): Rows {
  const g = rows.map((r) => r.split(''));
  const out = rows.map((r) => r.split(''));
  for (let y = 0; y < g.length; y++)
    for (let x = 0; x < g[y].length; x++) {
      if (g[y][x] !== '.') continue;
      const n = [g[y][x - 1], g[y][x + 1], g[y - 1]?.[x], g[y + 1]?.[x]];
      if (n.includes('k') && (x + y) % 2 === 0 && y < g.length - 3) out[y][x] = 'w';
    }
  return out.map((r) => r.join(''));
}

// ---------- Heroes (16x16, facing right) ----------
export const HEROES: Record<string, Rows> = {
  ant: [
    '................',
    '...........k..k.',
    '............kk..',
    '..........kkkk..',
    '.........kRrrRk.',
    '.........kRwkRk.',
    '..kkk....kRrrRyk',
    '.kRrRk..kkRRRky.',
    'kRrrrRkkRRkkk...',
    'kRrrrRRRrRk.....',
    'kRRrrRkkRRk.....',
    '.kRRRk..kk......',
    '..kkkk.kk.k.....',
    '..k..k.k..k.....',
    '.k..k..k...k....',
    '................',
  ],
  penguin: [
    '................',
    '.....kkkkk......',
    '....kBBBBBk.....',
    '...kBBBBwkBk....',
    '...kBBBBwwBkoo..',
    '...kBBBBBBBkooo.',
    '..kBBwwwwBBk....',
    '..kBwwwwwwBBk...',
    '.kBBwwwwwwwBBk..',
    '.kBwwwwwwwwwBk..',
    'kBBwwwwwwwwwBk..',
    '.kBwwwwwwwwwBk..',
    '..kBwwwwwwwBk...',
    '...kkwwwwwkk....',
    '...ooo...ooo....',
    '................',
  ],
  fairy: [
    '..........Y.....',
    '.....yyyy.YYY...',
    '....yYYYYy.Y....',
    '..c.ysskYy.k....',
    '.ccc.sssy..k....',
    'ccicc.ss..sk....',
    '.cccc.pp.s......',
    '..cc.pPPPs......',
    '....pPPPPp......',
    '...pPPPPPPp.....',
    '..pPPPPPPPPp....',
    '...pppppppp.....',
    '.....s..s.......',
    '.....s..s.......',
    '....kk..kk......',
    '................',
  ],
  elfvis: [
    '.......G........',
    '......GGG.......',
    '.....GGGGG......',
    '....GGGGGGGy....',
    '...GGGGGGG......',
    '....ssssss......',
    '..sSsskssks.....',
    '....ssssss......',
    '.....sRRs.......',
    '...vvvvvvv.nn...',
    '..vvYvvvvnnon...',
    '..svvvvvnnonn...',
    '...vvvvvvkkk....',
    '...BB..BB.......',
    '...BB..BB.......',
    '..kkk..kkk......',
  ],
  santa: [
    '................',
    '.......ww.......',
    '......rrw.......',
    '.....rrrr.......',
    '....wwwwww......',
    '....sssksk......',
    '....ssssss......',
    '...wwwwwwww.....',
    '...wwwwwwww.....',
    '..rrwwwwwwrr....',
    '.srrrrrrrrrrs...',
    '.srrkkykkrrrs...',
    '..rrrrrrrrrr....',
    '...rrr..rrr.....',
    '...kkk..kkk.....',
    '................',
  ],
  mermaid: [
    '................',
    '....rrrrr.......',
    '...rrrrrrr......',
    '..rrrssssr......',
    '..rrssssks......',
    '..rrsssssss.....',
    '..rr.ssss.......',
    '..r.sPPPPs......',
    '...s.PPPP.s.....',
    '.....tttt.......',
    '.....ttTtt......',
    '......tttt......',
    '.......tTtt.....',
    '......tttttt....',
    '.....tt....tt...',
    '................',
  ],
};

// ---------- Enemies ----------
const SCORPION: Rows = [
  '................',
  '..........kkk...',
  '.........knnnk..',
  '.........knknk..',
  '.........knk....',
  '.........knk....',
  '..........knk...',
  '.kk........knk..',
  'knnk.kkkkkkknk..',
  '.knnknnnnnnnnk..',
  '..knnnnnnnnnnk..',
  '.knknnknnknnk...',
  'kk.k..k..k..k...',
  '................',
];
const CACTUS: Rows = [
  '......kk........',
  '.....kGGk.......',
  '.....kGgk.......',
  '.kk..kGgk.......',
  'kGGk.kGgk..kk...',
  'kGgk.kGgk.kGGk..',
  'kGgkkkGgk.kGgk..',
  '.kGGGGGgkkkGgk..',
  '..kkkkGgGGGGk...',
  '.....kGgkkkk....',
  '.....kGgk.......',
  '.....kGgk.......',
  '.....kGgk.......',
  '....uuUUuu......',
  '...uUUUUUUu.....',
  '................',
];
const SANDWORM: Rows = [
  '....kkkkkk......',
  '...kNnnnnNk.....',
  '..kNnwwwwnNk....',
  '..knwkwwkwnk....',
  '..knRRRRRRnk....',
  '..kNnwwwwnNk....',
  '...kNnnnnNk.....',
  '...kNnUnnNk.....',
  '...knnnnnnk.....',
  '...kNnnUnNk.....',
  '...knnnnnnk.....',
  '...kNnnnnNk.....',
  '...knnUnnnk.....',
  '...kNnnnnNk.....',
  '...knnnnnnk.....',
  '...kNnnnnNk.....',
];
const VULTURE: Rows = [
  '................',
  '..........kk....',
  '.........kssk...',
  '........kskskk..',
  '...kk...kssyy...',
  '..kNNk..kNNk....',
  '.kNNNNkkNNNk....',
  'kNNnnNNNNNNk....',
  'kNnnnnNNNNk.....',
  '.kNNnnnNNk......',
  '..kNNNNNk.......',
  '...kkNNNk.......',
  '.....kNk........',
  '................',
];
const IMP: Rows = [
  '................',
  '...k.......k....',
  '...ok.....ko....',
  '...krrrrrrrk....',
  '..krroorrorrk...',
  '..kryykrykyrk...',
  '..krrrrrrrrrk...',
  '..krrkkkkkrrk...',
  '...krrrrrrrk....',
  '..korrrrrrrok...',
  '..koooooooook...',
  '...k.k...k.k....',
];
const YETI: Rows = [
  '........wwwwwww.........',
  '......wwwwwwwwwww.......',
  '.....wwiwwwwwwwiww......',
  '.....wwbbbbbbbbbww......',
  '....wwbbkwbbbkwbbww.....',
  '....wwbbbbbbbbbbbww.....',
  '....wwbbbkkkkkbbbww.....',
  '....wwwbbwwwwwbbwww.....',
  '..wwwwwwbbbbbbbwwwwww...',
  '.wwwiwwwwwwwwwwwwwiwww..',
  'wwwiwwwwwwiiwwwwwwwiwww.',
  'wwiww.wwwwiiwwwwww.wwiww',
  'wwiw..wwwwwwwwwwww..wiww',
  'bbb...wwwiwwwwiwww...bbb',
  'bbb...wwwwwwwwwwww...bbb',
  '......wwwwwwwwwwww......',
  '......wwwiwwwwiwww......',
  '......wwwwwwwwwwww......',
  '.......wwww..wwww.......',
  '.......wwww..wwww.......',
  '.......wwiw..wiww.......',
  '......bbbbb..bbbbb......',
  '......bbbbb..bbbbb......',
  '........................',
];
const BEAR: Rows = [
  '........................',
  '..................ww.w..',
  '................wwwwwww.',
  '....wwwwwwwwwwwwwwwkwww.',
  '..wwwwwwwwwwwwwwwwwwwwkk',
  '.wwiwwwwwwwwwwwwwwwwwwk.',
  'wwwiwwwwwwwwiwwwwwwww...',
  'wwiwwwwwwwwwiwwwwwwww...',
  'wwwwwwwwwwwwwwwwwwwi....',
  '.wwwwwwwwwwwwwwwwwwi....',
  '.wwwiww.........wwww....',
  '.wwwiw..........wwiw....',
  '.wwww...........www.....',
  '.kkkk..........kkkk.....',
  '........................',
];
const SNOWMAN: Rows = [
  '.....kkkkk......',
  '.....kkkkk......',
  '....kkkkkkk.....',
  '....wwwwwww.....',
  '...wwkwwwkww....',
  '...wwwwoowww....',
  '....wwwwwww.....',
  '..n.rrrrrrr.n...',
  '...nwwwwwwwn....',
  '..wwwwkwwwwww...',
  '.wwwwwwwwwwwww..',
  '.wwwwwkwwwwwww..',
  '.wwwwwwwwwwwiw..',
  '..wwwwwwwwwiw...',
  '...iwwwwwwii....',
  '................',
];
const SEAL: Rows = [
  '................',
  '...........eee..',
  '..........eEkeE.',
  '..........eeeeek',
  '....eeeeeeeeee..',
  '..eeeiiiiiiee...',
  '.eEeeeeeeeee....',
  'EEe.eeeeeee.....',
  'E....EE..EE.....',
  '................',
];
const DECKHAND: Rows = [
  '................',
  '.....rrrrr......',
  '....rrrrrrrr....',
  '....sssssr.r....',
  '....sskssk......',
  '....ssssss......',
  '.....sNNs.......',
  '....bwbwbwb.....',
  '...sbwbwbwbs.e..',
  '...s.bwbwb..se..',
  '.....bwbwb..e...',
  '.....BBBBB......',
  '.....BB.BB......',
  '.....BB.BB......',
  '....kkk.kkk.....',
  '................',
];
const LAVA_BOSS: Rows = [
  '........kkkkkkkk........',
  '......kkNNNNNNNNkk......',
  '.....kNNnNNNNNNnNNk.....',
  '....kNNNNooNNooNNNNk....',
  '...kNNNNoyyoNoyyoNNNk...',
  '...kNNNNoyYyooyYyoNNk...',
  '...kNNNNNooNNNooNNNNk...',
  '..kNNoNNNNNNNNNNNNoNNk..',
  '..kNNNoNNNrrrrrrNNNoNk..',
  '..kNNNNNNrkkkkkkrNNNNk..',
  '..kNnNNNNrryyyyrrNNnNk..',
  '.kNNNNoNNNrrrrrrNNoNNNk.',
  'kNNNNNNoNNNNNNNNNoNNNNNk',
  'kNNoNNNNooNNNNNooNNNNoNk',
  'kNNNoNNNNNoooooNNNNNoNNk',
  'kNNNNooNNNNNNNNNNNooNNNk',
  '.kNNNNNoNNNoNNNoNNoNNNk.',
  '..kNNNNNNNoNNNoNNNNNNk..',
  '..kNNNNk.kNNNNNk.kNNNk..',
  '..kNNNk..kNNNNNk..kNNk..',
  '.kooook..koooook..koook.',
  '.kyyyyk..kyyyyyk..kyyyk.',
  '..kkkk....kkkkk....kkk..',
  '........................',
];
const QUEEN: Rows = [
  '......kkkkkkkkkkk.......',
  '.....kkkkkkwkkkkkkk.....',
  '...kkkkkkkwwwkkkkkkkk...',
  '..kyyyyyyyyyyyyyyyyyyk..',
  '....rrrsssssssssrrr.....',
  '...rrrssssssssssssrr....',
  '...rrsskkssssskkssrr....',
  '...rrsswkssssswkssrr....',
  '...rrsssssssssssssrr....',
  '...rrrsssssRRsssssrr....',
  '....rrrssssssssssrrr....',
  '....rr.vvvvvvvvvv.rr....',
  '...rr.vvvvwwwwvvvv.rr...',
  '..e..vvvvvwwwwvvvvv.....',
  '.e..svvyvvwwwwvvyvvs....',
  'e...svvvvvvwwvvvvvvs....',
  '.e.sNvvyvvvvvvvvyvvsN...',
  '..eNsvvvvvvvvvvvvvvs....',
  '....vvvvvvvvvvvvvvvv....',
  '....vvvvvvvvvvvvvvvvv...',
  '.....NNN.......NNN......',
  '.....NNN.......NNN......',
  '....kkkk.......kkkk.....',
  '........................',
];
const FISH: Rows = ['..oo....', '.ooyo.oo', 'oookooo.', '.oooo.oo', '..oo....'];
const GIFT: Rows = [
  '..y.y...',
  '...y....',
  'rrryrrr.',
  'rrryrrr.',
  'yyyyyyy.',
  'rrryrrr.',
  'rrryrrr.',
];
const TOTEM: Rows = [
  '..kkkkkkkkkkkk..',
  '.kEeeeeeeeeeeEk.',
  '.keeeYYYYYYeeek.',
  '.keeYYkkkkYYeek.',
  '.keeYkeeeeYYeek.',
  '.keeeeeeYYYeeek.',
  '.keeeeeYYkeeeek.',
  '.keeeeeYYeeeeek.',
  '.keeeeeekeeeeek.',
  '.keeeeeYYeeeeek.',
  '.keeeeeYYeeeeek.',
  '.kEeeeeeeeeeeEk.',
  '.kEEEEEEEEEEEEk.',
  'kEEEEEEEEEEEEEEk',
  'kEEEEEEEEEEEEEEk',
  'kkkkkkkkkkkkkkkk',
];

// ---------- Cloud Palace ----------
const THUNDERCLOUD: Rows = [
  '......mmmm..........',
  '....mmEEEEmm..mmm...',
  '...mEEEEEEEEmmEEEm..',
  '..mEEEEEEEEEEEEEEEm.',
  '.mEEwkEEEEEEwkEEEEm.',
  '.mEEkkEEEEEEkkEEEEEm',
  'mEEEEEEEEEEEEEEEEEEm',
  'mEEEEEkkkkkkEEEEEEEm',
  '.mEEEEEEEEEEEEEEEEm.',
  '..mmEEmmmEEEmmmEEm..',
  '....mm...yy...mm....',
  '..........y.........',
];
const HARPY: Rows = [
  '................',
  '.......yyy......',
  '......ysssk.....',
  '......sskss.....',
  '..vv...sss...vv.',
  '.vPPv.PPPP.vPPv.',
  'vPPPPvPPPPvPPPPv',
  'vPpPPPPPPPPPPpPv',
  '.vPPPPPPPPPPPPv.',
  '..vv.PPPPPP.vv..',
  '.....PpPPpP.....',
  '......P..P......',
  '.....yy..yy.....',
  '................',
];
const HARPY_UP: Rows = [
  'vv............vv',
  'vPv...yyy....vPv',
  '.vPv.ysssk..vPv.',
  '..vPvsskss.vPv..',
  '...vPPsssPPPv...',
  '....PPPPPPPP....',
  '....PPPPPPPP....',
  '....PpPPPPpP....',
  '.....PPPPPP.....',
  '.....PPPPPP.....',
  '.....PpPPpP.....',
  '......P..P......',
  '.....yy..yy.....',
  '................',
];
const GARGOYLE: Rows = [
  '..k..........k..',
  '..Ek.kkkkkk.kE..',
  '..EEkeeeeeekEE..',
  '.EEEeEreerEeEEE.',
  'EEEEeeeeeeeeEEEE',
  'EEE.eekkkkee.EEE',
  'EE...eeeeee...EE',
  'E...eeEEEEee...E',
  '....eEEEEEEe....',
  '...eeEEEEEEee...',
  '...eEEeeeeEEe...',
  '...eEe....eEe...',
  '..eEEe....eEEe..',
  '..kkkk....kkkk..',
];
const STORMIMP: Rows = [
  '....y..y....',
  '...yYyyYy...',
  '..yYYYYYYy..',
  '.yYkYYYYkYy.',
  '.yYYYYYYYYy.',
  'yYYkkkkkkYYy',
  '.yYYYYYYYYy.',
  '..yyYYYYyy..',
  '...y.yy.y...',
  '..y..yy..y..',
];
const KING: Rows = [
  '......y...y...y...y.....',
  '......yy.yyy.yyy.yy.....',
  '......yyyyyyyyyyyyy.....',
  '......yYrYyyyyyYrYy.....',
  '.....kssssssssssssk.....',
  '.....kswksssssswksk.....',
  '.....ksssssssssssssk....',
  '.....kssssskkssssssk....',
  '....wwwssssssssssswww...',
  '...wwwwwwwkkkkkwwwwww...',
  '...wwwwwwwwwwwwwwwwww...',
  '....wwwwwwwwwwwwwwww....',
  '...bBBwwwwwwwwwwwwBBb...',
  '..bBBBBwwwwwwwwwwBBBBb..',
  '.bBBBBBBwwwwwwwwBBBBBBb.',
  '.sBBBBBBBwwwwwwBBBBBBBs.',
  '.sBBBBBBBByYYyBBBBBBBBs.',
  '..BBBBBBBByYYyBBBBBBBB..',
  '..BBBBBBBBBBBBBBBBBBBB..',
  '.iiwwwiiiwwwwwwiiwwwwii.',
  'iwwwwwwwwwwwwwwwwwwwwwwi',
  'iwwiwwwwwiwwwwwwwiwwwwwi',
  '.iiwwwiiiwwiiiwwwiiwwii.',
  '..iii..iii..iii...iii...',
];

// ---------- Bosses and shots that King Karrot's minis reuse (ADR 0014 decision 5) ----------

/** Both frames of each world boss at a given scale. */
const BOSS_FRAMES: Record<PastBoss, (scale: number) => [HTMLCanvasElement, HTMLCanvasElement]> = {
  lavaboss: (scale) => [canvasFrom(LAVA_BOSS, scale), canvasFrom(LAVA_BOSS, scale, walk(3))],
  queen: (scale) => [canvasFrom(QUEEN, scale), canvasFrom(QUEEN, scale, walk(2))],
  stormking: (scale) => [
    canvasFrom(KING, scale),
    canvasFrom(KING, scale, (r) => r.map((row, i) => (i >= 19 ? '.' + row.slice(0, -1) : row))),
  ],
  // Second frame: the tentacles sway one way then the other, and the bell dims a shade.
  empress: (scale) => [
    canvasFrom(EMPRESS, scale),
    canvasFrom(EMPRESS, scale, (r) =>
      r.map((row, i) =>
        i >= 14 ? (i % 2 ? '.' + row.slice(0, -1) : row.slice(1) + '.') : row.replace(/w/g, 'c'),
      ),
    ),
  ],
  baboon: (scale) => [canvasFrom(BABOON, scale), canvasFrom(BABOON_BARK, scale)],
  nutcracker: (scale) => {
    const frame = (open: boolean) =>
      pixelCanvas(
        20,
        24,
        (c) => {
          nutcrackerFrame(c, open);
        },
        scale,
      );
    return [frame(false), frame(true)];
  },
};

/** Adds `<key>_0` and `<key>_1` of a world boss. */
function addBossFrames(scene: Phaser.Scene, key: string, boss: PastBoss, scale: number) {
  BOSS_FRAMES[boss](scale).forEach((frame, i) => {
    add(scene, `${key}_${i}`, frame);
  });
}

type BossShot = 'lavaball' | 'bullet' | 'bolt' | 'shock' | 'rock' | 'quake' | 'walnut';

interface ShotArt {
  w: number;
  h: number;
  draw: (c: CanvasRenderingContext2D) => void;
}

/** The world boss shots, in art pixels. */
const SHOT_ART: Record<BossShot, ShotArt> = {
  lavaball: {
    w: 8,
    h: 8,
    draw: (c) => {
      circle(c, 4, 4, 3, PAL.r);
      circle(c, 4, 4, 2, PAL.o);
      dot(c, PAL.Y, 3, 3, 2, 2);
    },
  },
  bullet: {
    w: 4,
    h: 3,
    draw: (c) => {
      dot(c, PAL.y, 0, 0, 4, 3);
      dot(c, PAL.Y, 1, 1, 2, 1);
    },
  },
  bolt: {
    w: 6,
    h: 18,
    draw: (c) => {
      const xs = [3, 2, 1, 2, 3, 4, 3, 2, 1, 2, 3, 4, 3, 2, 1, 2, 3, 3];
      xs.forEach((x, y) => {
        dot(c, PAL.Y, x - 1, y, 3, 1);
        dot(c, PAL.w, x, y, 1, 1);
      });
    },
  },
  shock: {
    w: 9,
    h: 9,
    draw: (c) => {
      circle(c, 4, 4, 4, PAL.b);
      circle(c, 4, 4, 3, PAL.c);
      circle(c, 4, 4, 1, PAL.w);
      dot(c, PAL.Y, 4, 0, 1, 1);
      dot(c, PAL.Y, 0, 4, 1, 1);
      dot(c, PAL.Y, 8, 4, 1, 1);
      dot(c, PAL.Y, 4, 8, 1, 1);
    },
  },
  rock: {
    w: 8,
    h: 8,
    draw: (c) => {
      circle(c, 4, 4, 3, PAL.E);
      circle(c, 4, 4, 2, PAL.e);
      dot(c, PAL.i, 2, 2, 2, 1);
      dot(c, PAL.k, 5, 5, 1, 1);
    },
  },
  quake: {
    w: 12,
    h: 12,
    draw: (c) => {
      [2, 4, 6, 8, 10, 12, 11, 9, 7, 5, 3, 1].forEach((h, x) => {
        dot(c, PAL.U, x, 12 - h, 1, h);
        dot(c, PAL.u, x, 12 - h, 1, Math.min(2, h));
        dot(c, PAL.n, x, 10, 1, 2);
      });
    },
  },
  walnut: {
    w: 8,
    h: 8,
    draw: (c) => {
      paintRows(c, WALNUT, WALNUT_LEGEND);
    },
  },
};

function addShot(scene: Phaser.Scene, key: string, shot: BossShot) {
  const { w, h, draw } = SHOT_ART[shot];
  add(scene, key, pixelCanvas(w, h, draw));
}

/** Everything the Cloud Palace levels and boss use that no other world or menu shows. */
function cloudWorldArt(scene: Phaser.Scene) {
  add(scene, 'thundercloud_0', canvasFrom(THUNDERCLOUD));
  add(
    scene,
    'thundercloud_1',
    canvasFrom(THUNDERCLOUD, PX, (r) =>
      r.map((row) => row.replace(/E/g, 'e').replace(/\.y/g, 'Yy')),
    ),
  );
  add(scene, 'harpy_0', canvasFrom(HARPY));
  add(scene, 'harpy_1', canvasFrom(HARPY_UP));
  add(scene, 'gargoyle_0', canvasFrom(GARGOYLE));
  add(scene, 'gargoyle_1', canvasFrom(GARGOYLE, PX, walk(2)));
  add(
    scene,
    'gargoyle_stone',
    canvasFrom(GARGOYLE, PX, (r) => r.map((row) => row.replace(/r/g, 'e'))),
  );
  const statue = (r: Rows) => [
    ...r.map((row) => row.replace(/r/g, 'e').replace(/e/g, 'i').replace(/E/g, 'e')),
    '.kEEEEEEEEEEEEk.',
    'kEeeeeeeeeeeeeEk',
    'kkkkkkkkkkkkkkkk',
  ];
  add(scene, 'statue_0', canvasFrom(GARGOYLE, PX, statue));
  add(scene, 'statue_1', canvasFrom(GARGOYLE, PX, statue));
  add(scene, 'stormimp_0', canvasFrom(STORMIMP));
  add(scene, 'stormimp_1', canvasFrom(STORMIMP, PX, walk(1)));
  addBossFrames(scene, 'stormking', 'stormking', PX * 2);

  addShot(scene, 'bolt', 'bolt');
  add(
    scene,
    'hail',
    pixelCanvas(6, 6, (c) => {
      circle(c, 3, 3, 2, PAL.c);
      dot(c, PAL.w, 2, 2, 2, 2);
    }),
  );

  const L = '#e9e4ff',
    S = '#c9c0f0',
    D = '#a99fe0';
  add(
    scene,
    'cloud_top',
    pixelCanvas(16, 16, (c) => {
      dot(c, L, 0, 3, 16, 13);
      for (let x = 0; x < 16; x++) {
        const h = 3 - Math.round(Math.abs(Math.sin((x / 16) * Math.PI * 2)) * 3);
        dot(c, PAL.w, x, h, 1, 4 - h);
      }
      dot(c, S, 0, 12, 16, 4);
      dot(c, S, 3, 9, 3, 1);
      dot(c, S, 11, 7, 2, 1);
    }),
  );
  add(
    scene,
    'cloud_fill',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, S, [L, D], 9);
    }),
  );
  add(
    scene,
    'cloud_thin',
    pixelCanvas(16, 16, (c) => {
      for (let x = 0; x < 16; x++) {
        const h = 3 - Math.round(Math.abs(Math.sin((x / 16) * Math.PI * 2)) * 3);
        dot(c, 'rgba(255,255,255,0.75)', x, h, 1, 7 - h);
      }
      for (let x = 1; x < 16; x += 3) dot(c, D, x, 8, 2, 1);
      dot(c, 'rgba(201,192,240,0.55)', 0, 9, 16, 3);
    }),
  );
  add(
    scene,
    'skygap',
    pixelCanvas(16, 16, (c) => {
      dot(c, 'rgba(255,255,255,0.12)', 0, 0, 16, 16);
      dot(c, 'rgba(255,255,255,0.35)', 2, 6, 6, 2);
      dot(c, 'rgba(255,255,255,0.3)', 9, 12, 5, 2);
    }),
  );
  add(
    scene,
    'plat_cloud',
    pixelCanvas(16, 8, (c) => {
      dot(c, PAL.w, 1, 0, 14, 5);
      dot(c, PAL.w, 0, 1, 16, 3);
      dot(c, S, 1, 4, 14, 2);
      dot(c, PAL.y, 0, 6, 16, 2);
      dot(c, PAL.Y, 0, 6, 16, 1);
    }),
  );
  drawDoor(scene, 'exit_cloud', PAL.y, PAL.p);
  drawCloudBackground(scene);
}

/** Draws a pair of animation frames: `<key>_0` as given and `<key>_1` with the feet shifted. */
function twoFrames(scene: Phaser.Scene, key: string, rows: Rows, legs = 2, scale = PX) {
  add(scene, `${key}_0`, canvasFrom(rows, scale));
  add(scene, `${key}_1`, canvasFrom(rows, scale, walk(legs)));
}

/** An exit door in a world's colours. */
function drawDoor(scene: Phaser.Scene, key: string, frame: string, glow: string) {
  add(
    scene,
    key,
    pixelCanvas(24, 36, (c) => {
      dot(c, frame, 0, 4, 24, 32);
      dot(c, frame, 4, 0, 16, 4);
      dot(c, PAL.k, 4, 8, 16, 28);
      for (let i = 0; i < 6; i++) dot(c, glow, 6 + i * 2, 10 + (i % 2) * 6, 2, 20 - (i % 2) * 6);
      dot(c, PAL.w, 11, 14, 2, 14);
    }),
  );
}

/** Everything the Desert levels and boss use that no other world or menu shows. */
function desertArt(scene: Phaser.Scene) {
  twoFrames(scene, 'scorpion', SCORPION);
  add(scene, 'cactus_0', canvasFrom(CACTUS));
  add(scene, 'cactus_1', canvasFrom(CACTUS, PX, spiky));
  add(scene, 'sandworm_0', canvasFrom(SANDWORM));
  add(scene, 'sandworm_1', canvasFrom(SANDWORM));
  add(scene, 'vulture_0', canvasFrom(VULTURE));
  add(
    scene,
    'vulture_1',
    canvasFrom(VULTURE, PX, (r) =>
      r.map((row, i) => (i >= 4 && i <= 8 ? row.replace(/N/g, 'n') : row)),
    ),
  );
  twoFrames(scene, 'imp', IMP, 1);
  addBossFrames(scene, 'lavaboss', 'lavaboss', PX * 2);
  desertShapes(scene);
  desertTiles(scene);
  drawDoor(scene, 'exit_desert', PAL.U, PAL.y);
  drawDesertBackground(scene);
}

/** Everything the Tundra levels and boss use that no other world or menu shows. */
function tundraArt(scene: Phaser.Scene) {
  twoFrames(scene, 'yeti', YETI, 3);
  twoFrames(scene, 'bear', BEAR, 3);
  add(scene, 'snowman_0', canvasFrom(SNOWMAN));
  add(scene, 'snowman_1', canvasFrom(SNOWMAN));
  add(scene, 'seal_0', canvasFrom(SEAL));
  add(
    scene,
    'seal_1',
    canvasFrom(SEAL, PX, (r) => r.map((row, i) => (i === 7 ? row.replace('EEe', 'eEE') : row))),
  );
  twoFrames(scene, 'deckhand', DECKHAND);
  addBossFrames(scene, 'queen', 'queen', PX * 2);
  tundraShapes(scene);
  tundraTiles(scene);
  drawDoor(scene, 'exit_tundra', PAL.i, PAL.c);
  drawTundraBackground(scene);
}

/** Draws the art every world and menu shares. Each world's own art comes from `useWorldArt`. */
export function generateArt(scene: Phaser.Scene) {
  for (const [id, rows] of Object.entries(HEROES)) {
    add(scene, `${id}_0`, canvasFrom(rows));
    add(scene, `${id}_1`, canvasFrom(rows, PX, walk(3)));
    add(scene, `${id}_big`, canvasFrom(rows, PX * 3));
  }
  add(scene, 'fish', canvasFrom(FISH));
  add(scene, 'gift', canvasFrom(GIFT));
  add(scene, 'totem', canvasFrom(TOTEM));
  sharedShapes(scene);
}

// ---------- Coral Reef (world 4) ----------
const CRAB: Rows = [
  '.rr........rr.',
  'rrrr......rrrr',
  'rr.r.rrrr.r.rr',
  '...rrrrrrrr...',
  '..rrwkrrwkrr..',
  '..rrrrrrrrrr..',
  '...rRRRRRRr...',
  '..r.r.rr.r.r..',
  '.r..r....r..r.',
];
const SHARK: Rows = [
  '..........ee..........',
  '.........eEe..........',
  '........eEEe..........',
  '.E.....eeeEEeeee......',
  'EEE..eeeeeeeeeeeee....',
  '.EEEeeeeeeeeeeeeekee..',
  '..EEeeeeeeeeeeeeeeeeee',
  '...Eeiiiiiiiiiiiiiii..',
  '.....eiiiwiwiwiwii....',
  '......EE...EE.........',
];
// Tail flick: the tail kicks up and the jaw opens (the warning before a charge).
const SHARK_FLICK: Rows = [
  '..........ee..........',
  'E........eEe..........',
  'EE......eEEe..........',
  '.EE....eeeEEeeee......',
  '..EE.eeeeeeeeeeeee....',
  '..EEEeeeeeeeeeeeekee..',
  '...Eeeeeeeeeeeeeeeeeee',
  '....eiwiwiwiwiwiii....',
  '.....eEEEEEEEEEEE.....',
  '......EE...EE.........',
];
const BOXJELLY_OPEN: Rows = [
  '..cccccccc..',
  '.cwwccccccc.',
  'cwcccccccccc',
  'cccccccccccc',
  'cbbbbbbbbbbc',
  '.cccccccccc.',
  '..b.b..b.b..',
  '..b.b..b.b..',
  '.b..b..b..b.',
  '..b.b..b.b..',
  '..b....b....',
];
const BOXJELLY_SHUT: Rows = [
  '............',
  '...cccccc...',
  '..cwwccccc..',
  '..cccccccc..',
  '..cbbbbbbc..',
  '...cccccc...',
  '...b.bb.b...',
  '...b.bb.b...',
  '...b.bb.b...',
  '....b..b....',
  '....b..b....',
  '.....bb.....',
];
const EEL: Rows = [
  '......................',
  '...tt...........tt....',
  'ttTTtt.ttTTtt.ttTTTTt.',
  '.tTTTTttTTTTttTTTTkwTT',
  '..tttTTTtttTTTTTTTTTTT',
  '......ttt....tttTTTt..',
];
const EMPRESS: Rows = [
  '..........Y...........',
  '.....Y...YwY...Y......',
  '......Y.YYYYY.Y.......',
  '.......YYwyYYY........',
  '........cccccc........',
  '.......cwwcccccc......',
  '......cwwccccccbc.....',
  '.....cwcccccccccbc....',
  '....ccccccccccccbbc...',
  '....cccckcccckccbbc...',
  '....cccccccccccccbc...',
  '....cbccccccccccbbc...',
  '.....cbbbccccbbbbc....',
  '....PPPPPPPPPPPPPPP...',
  '...P.P.P.P.P.P.P.P.P..',
  '..Y.c.b.c.b.c.b.c.b...',
  '....c.b..c.b.c.b.c....',
  '...c..b..c..b.c.b.c.Y.',
  '...c.b...c..b..c.b.c..',
  '..Y.c.b..c.b...c.b.c..',
  '....c.b...c.b..c..b...',
  '...c..bb..c..b..c.b.Y.',
  '...b..b...b..b..b..b..',
  '..b...b..b....b..b....',
];

/** Sways a tall stalk: each row moves sideways along a sine wave, so frames can differ by phase. */
function seaweedFrame(c: CanvasRenderingContext2D, aw: number, ah: number, phase: number) {
  for (let y = 0; y < ah; y++) {
    const sway = Math.round(Math.sin(y / 7 + phase) * (1 + (1 - y / ah) * 2));
    const x = Math.floor(aw / 2) - 1 + sway;
    dot(c, PAL.G, x - 1, y, 1, 1);
    dot(c, PAL.g, x, y, 2, 1);
    dot(c, PAL.G, x + 2, y, 1, 1);
    // Leaves jut out every few rows, alternating sides.
    if (y % 9 === 4 && y < ah - 8) {
      const side = (y / 9) % 2 < 1 ? -1 : 1;
      dot(c, PAL.g, x + (side < 0 ? -3 : 3), y - 1, 2, 1);
      dot(c, PAL.G, x + (side < 0 ? -4 : 4), y - 2, 1, 1);
    }
  }
}

/** Draws a sea urchin: a dark purple body with spikes of the given length around it. */
function urchinFrame(c: CanvasRenderingContext2D, spike: number) {
  const cx = 7,
    cy = 8;
  const dirs: [number, number][] = [
    [0, -1],
    [1, -1],
    [1, 0],
    [-1, -1],
    [-1, 0],
    [1, 1],
    [-1, 1],
  ];
  for (const [dx, dy] of dirs)
    for (let i = 3; i <= 3 + spike; i++)
      dot(c, i > 3 + spike - 1 ? PAL.w : PAL.v, cx + dx * i, cy + dy * i);
  circle(c, cx, cy, 4, PAL.v);
  circle(c, cx, cy, 3, PAL.P);
  dot(c, PAL.p, cx - 1, cy - 2, 2, 1);
  dot(c, PAL.k, cx - 2, cy, 1, 1);
  dot(c, PAL.k, cx + 1, cy, 1, 1);
}

/** Everything the Coral Reef levels and boss use that no other world or menu shows. */
function coralWorldArt(scene: Phaser.Scene) {
  const frames = (key: string, a: Rows, b: Rows, scale = PX) => {
    add(scene, `${key}_0`, canvasFrom(a, scale));
    add(scene, `${key}_1`, canvasFrom(b, scale));
  };
  add(scene, 'crab_0', canvasFrom(CRAB));
  add(scene, 'crab_1', canvasFrom(CRAB, PX, walk(2)));
  frames('shark', SHARK, SHARK_FLICK);
  frames('boxjelly', BOXJELLY_OPEN, BOXJELLY_SHUT);
  add(scene, 'eel_0', canvasFrom(EEL));
  // Glowing frame: the body turns yellow-white and sparks appear above it.
  add(
    scene,
    'eel_1',
    canvasFrom(EEL, PX, (r) => [
      '.w..y....w....y..w...',
      ...r.slice(1).map((row) => row.replace(/T/g, 'y').replace(/t/g, 'Y')),
    ]),
  );
  add(
    scene,
    'urchin_0',
    pixelCanvas(14, 14, (c) => {
      urchinFrame(c, 1);
    }),
  );
  add(
    scene,
    'urchin_1',
    pixelCanvas(14, 14, (c) => {
      urchinFrame(c, 3);
    }),
  );
  for (const [i, phase] of [0, Math.PI].entries())
    add(
      scene,
      `seaweed_${i}`,
      pixelCanvas(12, 63, (c) => {
        seaweedFrame(c, 12, 63, phase);
      }),
    );
  addBossFrames(scene, 'empress', 'empress', PX * 2);
  addShot(scene, 'shock', 'shock');

  // Tiles
  const SAND = '#d9b98a',
    SAND_LIGHT = '#ead2a6',
    SAND_DARK = '#b8935f';
  add(
    scene,
    'reef_top',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, SAND, [SAND_LIGHT, SAND_DARK], 11);
      dot(c, SAND_LIGHT, 0, 0, 16, 2);
      // Little coral bits sit in the sand along the top.
      dot(c, PAL.p, 2, 1, 2, 3);
      dot(c, PAL.P, 2, 3, 2, 1);
      dot(c, PAL.o, 9, 1, 1, 4);
      dot(c, PAL.y, 10, 2, 2, 1);
      dot(c, PAL.P, 13, 1, 2, 2);
      dot(c, SAND_DARK, 0, 12, 16, 4);
    }),
  );
  add(
    scene,
    'reef_fill',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, SAND_DARK, ['#9a784a', SAND], 13);
    }),
  );
  add(
    scene,
    'trench',
    pixelCanvas(16, 16, (c) => {
      dot(c, PAL.B, 0, 0, 16, 16);
      dot(c, PAL.z, 0, 8, 16, 8);
      // Anemones line the bottom: stalks with pink and yellow tentacle tips.
      for (let x = 1; x < 16; x += 5) {
        dot(c, PAL.P, x, 4, 2, 12);
        dot(c, PAL.p, x - 1, 2, 1, 3);
        dot(c, PAL.p, x + 2, 2, 1, 3);
        dot(c, PAL.Y, x, 1, 2, 2);
      }
    }),
  );
  add(
    scene,
    'plat_coral',
    pixelCanvas(16, 8, (c) => {
      dot(c, PAL.p, 1, 0, 14, 5);
      dot(c, PAL.p, 0, 1, 16, 3);
      dot(c, PAL.w, 2, 0, 4, 1);
      dot(c, PAL.P, 1, 4, 14, 2);
      dot(c, PAL.v, 0, 6, 16, 2);
      dot(c, PAL.o, 8, 1, 1, 3);
      dot(c, PAL.y, 12, 2, 2, 1);
    }),
  );
  drawDoor(scene, 'exit_coral', PAL.E, PAL.t);
  drawCoralBackground(scene);
}

// ---------- Mossvine Wilds (world 5) ----------

const FLYTRAP_CLOSED: Rows = [
  '.....GGGG.....',
  '...GGggggGG...',
  '..GggRggRggG..',
  '..GgRggRgggG..',
  '..GggggggggG..',
  '...GGggggGG...',
  '.....GGGG.....',
  '......GG......',
  '..G...GG...G..',
  '..GG..GG..GG..',
  '...GGgGGgGG...',
  '....GGGGGG....',
  '...GGggggGG...',
  '..GGGGGGGGGG..',
];
const FLYTRAP_OPEN: Rows = [
  '..GGGGGGGGG...',
  '.GgggggggggG..',
  '.GgRRRRRRRRgG.',
  '..GwRwRwRwRG..',
  '...GRRRRRRG...',
  '....GRrrRG....',
  '...GwRwRwRG...',
  '..GgRRRRRRgG..',
  '..GgggggggggG.',
  '...GGGGGGGGG..',
  '......GG......',
  '..G...GG...G..',
  '...GGgGGgGG...',
  '..GGGGGGGGGG..',
];
const FIREANT: Rows = [
  '.........k..k.',
  '..........kk..',
  '...oRR..oRRRR.',
  '..oRRRRooRRkRk',
  '..RRrRRRRRRRRR',
  '...RRR..RRRRk.',
  '..k.k.k.k.k...',
  '.k..k..k..k...',
  '.k.....k...k..',
  '..............',
];
const MOSQUITO_UP: Rows = [
  '...iw...wi..',
  '..iiw...wii.',
  '...iwEEEwi..',
  '....EEEEEE..',
  '.EEEEErEEEkk',
  '..EEEEEEEE.k',
  '...k.k.k.k..',
  '..k..k..k.k.',
];
const MOSQUITO_GLOW: Rows = [
  '............',
  '....EEEEE...',
  '...iEEEEEi..',
  '..iiEEEEEii.',
  '.EEErrrrEEkk',
  '..EErrrrEE.k',
  '...k.k.k.k..',
  '..k..k..k.k.',
];
const CHIMP: Rows = [
  '................',
  '.......NNNN.....',
  '......NNNNNN....',
  '.....NNssssNN...',
  '....NssksskssN..',
  '...nNssssssssN..',
  '...nNssSSSSssN..',
  '....NNssSSssNN..',
  '.....NNNNNNNN...',
  '...NNNnnnnnnNN..',
  '..NNnnNNNNnnNN..',
  '..NN.NNNNNNN.NN.',
  '..NN.NNNNNNN.NN.',
  '..nn..NN..NN.nn.',
  '..nn..NN..NN.nn.',
  '.NNN.NNN..NNNNN.',
];
const EVILFAIRY_UP: Rows = [
  'Pv..........vP',
  'PPv...kk...vPP',
  '.PPv.kggk.vPP.',
  '..PPkgRgRkPP..',
  '...PkgggggkP..',
  '....kkgggkk...',
  '....kvvvvvk...',
  '...kvvPPvvvk..',
  '...kvPPPPPvk..',
  '..kvvPPPPPvvk.',
  '..k.vvPPPvv.k.',
  '.....vvvvvv...',
  '.....g....g...',
  '.....gg..gg...',
];
const EVILFAIRY_DOWN: Rows = [
  '..............',
  '......kk......',
  '.....kggk.....',
  '....kgRgRk....',
  '....kgggggk...',
  '....kkgggkk...',
  '....kvvvvvk...',
  'P..kvvPPvvvk.P',
  'PPkvPPPPPvk.PP',
  'PPPvvPPPPPvvPP',
  '.PPPvvPPPvvPP.',
  '..Pvvvvvvvv.P.',
  '.....g....g...',
  '.....gg..gg...',
];

/** Mirrors a left half into a full row, so the Baboon King is symmetrical. */
const mirror = (halves: Rows): Rows =>
  halves.map((half) => half + half.split('').reverse().join(''));
const BABOON_HALVES: Rows = [
  '....g..n..n.',
  '...gGg.nnnnn',
  '....Gnnnnnnn',
  '.....lllllll',
  '....llhhhhhh',
  '...Lllhhhhhh',
  '...Llhkkhhhh',
  '...Lllhyyhhh',
  '..LLLlhhzzzz',
  '..LLLllhzzzz',
  '.LLLLlllzzkz',
  '.LLLLllLkkkk',
  '.LLLLLLLzzzz',
  '.LLLLllggggg',
  'LLLLlGggggGg',
  'LLlllGgGgggg',
  'LlllllGggGgg',
  'lLlllhGgggGg',
  'lllhhlGgGggg',
  'lhhlllllllll',
  '.llllllLLLLL',
  '..lllL.LLLLL',
  '..lLLL.lLLLL',
  '.kkkkk.kkkkk',
];
const BABOON: Rows = mirror(BABOON_HALVES);
/** The bark frame: head back, mouth wide open with teeth. Rows 11 to 13 are the mouth. */
const BABOON_BARK: Rows = mirror(
  BABOON_HALVES.map((row, i) =>
    i === 11 ? '.LLLLllLwwww' : i === 12 ? '.LLLLLLLrrrr' : i === 13 ? '.LLLLllLwwww' : row,
  ),
);

/** A moss-topped boulder. The two frames differ by one glint, a shimmer in the moss. */
function boulderFrame(c: CanvasRenderingContext2D, glint: number) {
  circle(c, 10, 10, 9, PAL.k);
  circle(c, 10, 10, 8, PAL.E);
  circle(c, 9, 9, 6, PAL.e);
  dot(c, PAL.i, 6, 5, 3, 1);
  dot(c, PAL.E, 12, 9, 1, 4);
  dot(c, PAL.E, 11, 12, 3, 1);
  dot(c, PAL.E, 5, 12, 1, 3);
  // Moss on top and down one side.
  dot(c, PAL.g, 5, 2, 10, 2);
  dot(c, PAL.G, 6, 4, 4, 1);
  dot(c, PAL.g, 14, 4, 2, 3);
  dot(c, PAL.G, 3, 6, 2, 3);
  dot(c, PAL.Y, glint ? 11 : 7, 2, 1, 1);
}

/** A branch 24 art pixels wide with leaves along it. Frame 1 has the leaves a pixel off. */
function branchFrame(c: CanvasRenderingContext2D, shaken: number) {
  dot(c, PAL.n, 0, 2, 24, 3);
  dot(c, PAL.N, 0, 5, 24, 1);
  dot(c, PAL.n, 1, 1, 21, 1);
  dot(c, PAL.N, 7, 3, 1, 1);
  dot(c, PAL.N, 16, 3, 2, 1);
  for (const x of [2, 9, 17]) {
    dot(c, shaken ? PAL.G : PAL.g, x, shaken ? 1 : 0, 4, 2);
    dot(c, PAL.G, x + 1, 2, 2, 1);
  }
}

function ravineTile(c: CanvasRenderingContext2D) {
  dot(c, '#14281c', 0, 0, 16, 16);
  dot(c, '#0c1a12', 0, 8, 16, 8);
  // Bramble canes with thorns along the bed of the ravine.
  for (let x = 0; x < 16; x += 4) {
    dot(c, PAL.N, x, 5, 1, 11);
    dot(c, PAL.n, x + 1, 7, 1, 9);
    dot(c, PAL.r, x - 1, 4, 1, 2);
    dot(c, PAL.r, x + 2, 6, 1, 2);
    dot(c, PAL.p, x, 3, 1, 1);
  }
  dot(c, PAL.G, 0, 12, 16, 1);
}

/** Everything the Mossvine Wilds levels and boss use that no other world or menu shows. */
function forestWorldArt(scene: Phaser.Scene) {
  add(scene, 'flytrap_0', canvasFrom(FLYTRAP_CLOSED));
  add(scene, 'flytrap_1', canvasFrom(FLYTRAP_OPEN));
  for (const [i, shaken] of [0, 1].entries())
    add(
      scene,
      `branch_${i}`,
      pixelCanvas(24, 6, (c) => {
        branchFrame(c, shaken);
      }),
    );
  twoFrames(scene, 'fireant', FIREANT, 3);
  add(scene, 'mosquito_0', canvasFrom(MOSQUITO_UP));
  add(scene, 'mosquito_1', canvasFrom(MOSQUITO_GLOW));
  for (const [i, glint] of [0, 1].entries())
    add(
      scene,
      `boulder_${i}`,
      pixelCanvas(20, 20, (c) => {
        boulderFrame(c, glint);
      }),
    );
  add(scene, 'chimp_0', canvasFrom(CHIMP));
  // Crouched to leap: the body drops three rows and the legs fold away.
  add(
    scene,
    'chimp_1',
    canvasFrom(CHIMP, PX, (r) => ['', '', '', ...r.slice(0, 12), ...r.slice(15)]),
  );
  add(scene, 'evilfairy_0', canvasFrom(EVILFAIRY_UP));
  add(scene, 'evilfairy_1', canvasFrom(EVILFAIRY_DOWN));
  addBossFrames(scene, 'baboon', 'baboon', PX * 2);

  addShot(scene, 'rock', 'rock');
  addShot(scene, 'quake', 'quake');
  add(
    scene,
    'thornbolt',
    pixelCanvas(10, 5, (c) => {
      dot(c, PAL.G, 0, 2, 8, 1);
      dot(c, PAL.g, 1, 1, 5, 3);
      dot(c, PAL.G, 2, 0, 1, 1);
      dot(c, PAL.G, 2, 4, 1, 1);
      dot(c, PAL.G, 4, 0, 1, 1);
      dot(c, PAL.G, 4, 4, 1, 1);
      dot(c, PAL.r, 8, 2, 2, 1);
      dot(c, PAL.R, 9, 2, 1, 1);
    }),
  );
  add(
    scene,
    'branchfall',
    pixelCanvas(16, 6, (c) => {
      dot(c, PAL.n, 1, 1, 14, 4);
      dot(c, PAL.N, 1, 4, 14, 1);
      dot(c, PAL.g, 0, 0, 3, 2);
      dot(c, PAL.g, 13, 4, 3, 2);
      dot(c, PAL.G, 7, 0, 3, 1);
    }),
  );

  // Tiles
  const SOIL = '#4a3426',
    SOIL_DARK = '#3a281c',
    SOIL_LIGHT = '#5c4332';
  add(
    scene,
    'forest_top',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, SOIL, [SOIL_DARK, SOIL_LIGHT], 21);
      dot(c, PAL.G, 0, 0, 16, 4);
      dot(c, PAL.g, 0, 0, 16, 2);
      for (let x = 0; x < 16; x += 3) dot(c, '#8fd36a', x, 0, 1, 1);
      // Roots curl down from the grass.
      dot(c, '#2e1f14', 2, 4, 1, 3);
      dot(c, '#2e1f14', 3, 6, 3, 1);
      dot(c, '#2e1f14', 10, 4, 1, 2);
      dot(c, '#2e1f14', 11, 5, 3, 1);
    }),
  );
  add(
    scene,
    'forest_fill',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, SOIL_DARK, [SOIL, '#2e1f14'], 23);
    }),
  );
  add(scene, 'ravine', pixelCanvas(16, 16, ravineTile));
  add(
    scene,
    'plat_forest',
    pixelCanvas(16, 8, (c) => {
      dot(c, PAL.n, 0, 1, 16, 4);
      dot(c, PAL.n, 1, 0, 14, 1);
      dot(c, PAL.N, 0, 5, 16, 1);
      dot(c, PAL.N, 5, 3, 2, 1);
      dot(c, PAL.g, 1, 0, 3, 2);
      dot(c, PAL.G, 9, 0, 3, 2);
      dot(c, PAL.g, 12, 5, 3, 2);
    }),
  );
  drawDoor(scene, 'exit_forest', PAL.n, PAL.Y);
  drawForestBackground(scene);
}

function drawForestBackground(scene: Phaser.Scene) {
  const aw = W / PX,
    ah = H / PX;
  add(
    scene,
    'bg_forest_sky',
    pixelCanvas(aw, ah, (c) => {
      const cols = ['#b4e3c0', '#a2d9b4', '#8fcea6', '#7fbf9a', '#6fb08c', '#60a17e'];
      cols.forEach((col, i) => {
        dot(c, col, 0, Math.floor((i * ah) / cols.length), aw, Math.ceil(ah / cols.length) + 1);
      });
      // Light shafts slanting down through the canopy.
      for (let i = 0; i < 6; i++) {
        const x0 = i * 55 + 12;
        for (let y = 0; y < ah * 0.85; y++)
          dot(c, 'rgba(255,255,220,0.10)', x0 + Math.round(y * 0.3), y, 8 + (i % 3) * 3, 1);
      }
      // Canopy leaves along the top, where the falling branches start.
      for (let x = 0; x < aw; x++) {
        const h = 12 + Math.round(Math.sin(x / 9) * 4 + Math.sin(x / 23) * 5);
        dot(c, '#2f6b3a', x, 0, 1, h);
        if ((x * 7) % 5 < 2) dot(c, '#3e8948', x, h - 2, 1, 3);
        if ((x * 11) % 7 === 0) dot(c, '#245a31', x, h - 5, 2, 3);
      }
    }),
  );
  add(
    scene,
    'bg_forest_far',
    pixelCanvas(aw, ah, (c) => {
      // Distant trunks in a haze, with stubs of branches.
      const xs = [14, 62, 101, 150, 196, 243, 288];
      const ws = [8, 12, 7, 10, 9, 12, 8];
      xs.forEach((x, i) => {
        dot(c, '#5a9a6c', x, 0, ws[i], ah);
        dot(c, '#4a8559', x + ws[i] - 2, 0, 2, ah);
        dot(c, '#5a9a6c', x - 5, 40 + i * 9, 5, 3);
        dot(c, '#5a9a6c', x + ws[i], 70 + i * 6, 6, 3);
      });
      dot(c, 'rgba(220,245,225,0.25)', 0, ah - 40, aw, 40);
    }),
  );
  add(
    scene,
    'bg_forest_near',
    pixelCanvas(aw, ah, (c) => {
      for (let x = 0; x < aw; x++) {
        const h = 20 + Math.round(Math.sin((x / aw) * Math.PI * 2 * 3) * 6);
        dot(c, '#2a5a34', x, ah - h, 1, h);
      }
      const fern = (x: number, h: number) => {
        for (let i = -5; i <= 5; i++) {
          const len = Math.round(h - Math.abs(i) * h * 0.12);
          dot(c, i % 2 ? '#2f7a3a' : '#3e8948', x + i * 2, ah - 18 - len, 2, len);
        }
      };
      fern(26, 30);
      fern(74, 22);
      fern(132, 34);
      fern(188, 24);
      fern(240, 32);
      fern(298, 26);
      // Two thick trunks at the edges of the view.
      for (const x of [4, 312]) {
        dot(c, '#3b2d22', x, 0, 8, ah);
        dot(c, '#2a1f17', x + 6, 0, 2, ah);
      }
    }),
  );
}
/** Hot caramel for the pits: a glossy amber surface over a darker body, with a few bubbles. */
function caramelTile(c: CanvasRenderingContext2D) {
  dot(c, '#a8561a', 0, 0, 16, 16);
  for (let x = 0; x < 16; x++) {
    const y = 1 + Math.round(Math.sin(x / 2.5) * 1.2);
    dot(c, '#f2b45a', x, y, 1, 2);
    dot(c, '#d9822b', x, y + 2, 1, 3);
  }
  dot(c, '#d9822b', 3, 9, 3, 2);
  dot(c, '#f2b45a', 4, 9, 1, 1);
  dot(c, '#d9822b', 10, 12, 4, 2);
  dot(c, '#7a3a10', 6, 14, 3, 2);
}

/** Paints rows of letters in art pixels. `legend` maps a letter to a colour, `.` is clear. */
function paintRows(c: CanvasRenderingContext2D, rows: Rows, legend: Record<string, string>) {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const colour = legend[row[x]];
      if (colour) dot(c, colour, x, y);
    }
  });
}

/** The piping-bag shooter, 14 by 16: a cloth bag with a gold star nozzle on a wooden stand. */
const CREAM_BAG: Rows = [
  '..............',
  '....rr........',
  '....wwww......',
  '...wwwwww.....',
  '..wwwwwwww....',
  '..wwwwwwwww...',
  '..wcwwwwwwww..',
  '..wcwwwwwwwwy.',
  '...wcwwwwwyYy.',
  '....wwwwww.yy.',
  '.....wwww.....',
  '....bbbbbbb...',
  '....b.....b...',
  '....b.....b...',
  '...bbb...bbb..',
  '..dddddddddd..',
];
/** Squeezing: the top of the bag is gathered in and cream comes out of the nozzle. */
const CREAM_SQUEEZE: Rows = [
  '..............',
  '...rr.........',
  '....ww........',
  '...wwwww......',
  '..wwwwwwww....',
  '..wwwwwwwww...',
  '..wcwwwwwwww..',
  '..wcwwwwwwwwyp',
  '...wcwwwwwyYpp',
  '....wwwwww.ypp',
  '.....wwww....p',
  '....bbbbbbb...',
  '....b.....b...',
  '....b.....b...',
  '...bbb...bbb..',
  '..dddddddddd..',
];
const CREAM_LEGEND: Record<string, string> = {
  w: '#fff6fb',
  c: '#e0bcd2',
  r: '#e8505b',
  y: '#f6c53a',
  Y: '#fff0a0',
  p: '#ffe0ee',
  b: '#8a5a3c',
  d: '#5c3a26',
};

/** A gumball, 8 by 8, pale so the random tint shows. The two frames move the highlights. */
const GUMBALL_ROWS: readonly [Rows, Rows] = [
  ['..kkkk..', '.koowwk.', 'koowwook', 'kooooook', 'kooooddk', 'kodddddk', '.kddddk.', '..kkkk..'],
  ['..kkkk..', '.kooook.', 'kooooodk', 'kooooodk', 'kwwooddk', 'kwoodddk', '.kddddk.', '..kkkk..'],
];
const GUMBALL_LEGEND: Record<string, string> = {
  k: '#8c7aa0',
  w: '#ffffff',
  o: '#eadcf7',
  d: '#c4b4de',
};

/** A brown reindeer, 18 by 16, with a plain dark nose. In the second frame a hoof paws. */
function reindeerFrame(c: CanvasRenderingContext2D, pawing: boolean) {
  const brown = '#a8683c';
  const dark = '#7a4526';
  dot(c, dark, 1, 6, 1, 2);
  dot(c, brown, 2, 6, 11, 5);
  dot(c, '#c58a58', 3, 9, 9, 1);
  dot(c, brown, 11, 3, 3, 5);
  dot(c, brown, 12, 2, 5, 4);
  dot(c, dark, 12, 1, 1, 2);
  dot(c, '#2a1a14', 14, 3, 1, 1);
  dot(c, '#2a1a14', 16, 4, 1, 2);
  dot(c, '#d8c8a8', 13, 0, 1, 2);
  dot(c, '#d8c8a8', 15, 0, 1, 2);
  dot(c, '#d8c8a8', 14, 1, 1, 1);
  for (const x of [3, 6, 9]) {
    dot(c, dark, x, 11, 2, 4);
    dot(c, '#2a1a14', x, 15, 2, 1);
  }
  if (pawing) {
    dot(c, dark, 12, 11, 3, 2);
    dot(c, '#2a1a14', 14, 12, 1, 1);
  } else {
    dot(c, dark, 12, 11, 2, 4);
    dot(c, '#2a1a14', 12, 15, 2, 1);
  }
}

/** The marshmallow monster: one big square toasted marshmallow on stubby legs, with a frown. */
function marshmallowFrame(c: CanvasRenderingContext2D, squashed: boolean) {
  const x0 = squashed ? 0 : 2;
  const w = squashed ? 19 : 15;
  const y0 = squashed ? 7 : 2;
  const h = squashed ? 11 : 16;
  dot(c, '#c47a9a', x0, y0, w, h);
  dot(c, '#f9cfe0', x0 + 1, y0 + 1, w - 2, h - 2);
  dot(c, '#eeaac6', x0 + w - 3, y0 + 1, 2, h - 2);
  // The browned top, with two drips down the front.
  dot(c, '#c98a5a', x0 + 1, y0 + 1, w - 2, 3);
  dot(c, '#a86a3c', x0 + 2, y0 + 3, w - 4, 1);
  dot(c, '#c98a5a', x0 + 3, y0 + 4, 2, 1);
  dot(c, '#c98a5a', x0 + w - 6, y0 + 4, 2, 1);
  const eyeY = y0 + Math.floor(h / 2) - 1;
  dot(c, '#3a2430', x0 + 4, eyeY, 2, 2);
  dot(c, '#3a2430', x0 + w - 6, eyeY, 2, 2);
  dot(c, '#3a2430', x0 + 3, eyeY - 2, 3, 1);
  dot(c, '#3a2430', x0 + w - 6, eyeY - 2, 3, 1);
  const mouthY = y0 + h - 5;
  dot(c, '#3a2430', x0 + 5, mouthY, w - 10, 1);
  dot(c, '#3a2430', x0 + 4, mouthY + 1, 1, 1);
  dot(c, '#3a2430', x0 + w - 5, mouthY + 1, 1, 1);
  dot(c, '#eeaac6', 4, 18, 4, 4);
  dot(c, '#eeaac6', 11, 18, 4, 4);
  dot(c, '#c47a9a', 4, 21, 4, 1);
  dot(c, '#c47a9a', 11, 21, 4, 1);
}

/** The peppermint cane, 12 by 22: a striped hooked cane. Frame 1 has a glint on the stripes. */
function candyCaneFrame(c: CanvasRenderingContext2D, glint: boolean) {
  const stripe = (x: number, y: number) => (Math.floor((x + y) / 3) % 2 ? '#e8505b' : '#fff6fb');
  for (let y = 6; y < 22; y++) for (let x = 4; x < 8; x++) dot(c, stripe(x, y), x, y);
  // The hook: the upper half of a ring, with its end dropping down on the right.
  for (let y = 0; y < 7; y++)
    for (let x = 3; x < 12; x++) {
      const d = Math.hypot(x - 7.5, y - 5.5);
      if (d >= 2.2 && d <= 4.6 && y <= 5.5) dot(c, stripe(x, y), x, y);
    }
  for (let y = 5; y < 9; y++) for (let x = 10; x < 12; x++) dot(c, stripe(x, y), x, y);
  dot(c, '#b83a48', 8, 8, 1, 14);
  const [a, b] = glint ? [12, 17] : [9, 15];
  dot(c, '#ffffff', 5, a, 1, 2);
  dot(c, '#ffffff', 6, b, 1, 2);
}

/** The evil elf, 11 by 15: dark green tunic, a purple pointed hat. Frame 1 holds a peppermint. */
function elfFrame(c: CanvasRenderingContext2D, throwing: boolean) {
  const hat = '#6b3a8c';
  dot(c, hat, 8, 0, 2, 1);
  dot(c, hat, 6, 1, 4, 1);
  dot(c, hat, 4, 2, 5, 1);
  dot(c, hat, 3, 3, 6, 1);
  dot(c, '#4a2766', 2, 4, 8, 1);
  dot(c, '#e8c8a8', 3, 5, 5, 3);
  dot(c, '#e8c8a8', 1, 5, 2, 1);
  dot(c, '#e8c8a8', 8, 5, 2, 1);
  dot(c, '#1a1a2e', 4, 6, 1, 1);
  dot(c, '#1a1a2e', 6, 6, 1, 1);
  dot(c, '#2f6b3f', 2, 8, 7, 4);
  dot(c, hat, 3, 8, 5, 1);
  dot(c, '#d9a838', 2, 10, 7, 1);
  dot(c, '#2f6b3f', 1, 8, 1, 3);
  dot(c, '#1f4a2c', 3, 12, 2, 2);
  dot(c, '#1f4a2c', 6, 12, 2, 2);
  dot(c, '#4a2766', 3, 14, 3, 1);
  dot(c, '#4a2766', 6, 14, 3, 1);
  if (throwing) {
    dot(c, '#2f6b3f', 9, 7, 1, 3);
    dot(c, '#e8c8a8', 9, 6, 1, 1);
    dot(c, '#e8505b', 9, 4, 2, 2);
    dot(c, '#fff6fb', 9, 4, 1, 1);
    dot(c, '#fff6fb', 10, 5, 1, 1);
  } else {
    dot(c, '#2f6b3f', 9, 8, 1, 3);
  }
}

/** A plain gingerbread figure, 11 by 11, with raisin eyes and icing dots. Frame 1 is mid-hop. */
function miniFrame(c: CanvasRenderingContext2D, hopping: boolean) {
  const dough = '#b87035';
  dot(c, dough, 3, 0, 5, 4);
  dot(c, dough, 3, 4, 5, 4);
  dot(c, '#2a1a14', 4, 1, 1, 1);
  dot(c, '#2a1a14', 6, 1, 1, 1);
  dot(c, '#fff4f9', 5, 5, 1, 1);
  dot(c, '#fff4f9', 5, 7, 1, 1);
  if (hopping) {
    dot(c, dough, 0, 2, 3, 2);
    dot(c, dough, 8, 2, 3, 2);
    dot(c, dough, 2, 8, 2, 3);
    dot(c, dough, 7, 8, 2, 3);
    dot(c, '#fff4f9', 0, 2, 1, 1);
    dot(c, '#fff4f9', 10, 2, 1, 1);
  } else {
    dot(c, dough, 0, 4, 3, 2);
    dot(c, dough, 8, 4, 3, 2);
    dot(c, dough, 3, 8, 2, 3);
    dot(c, dough, 6, 8, 2, 3);
    dot(c, '#fff4f9', 0, 4, 1, 1);
    dot(c, '#fff4f9', 10, 4, 1, 1);
  }
  dot(c, '#8a4f22', 3, 10, 2, 1);
  dot(c, '#8a4f22', 6, 10, 2, 1);
}

/** A cream blob, 6 by 6, and a peppermint, 6 by 6, the shooter's and the elf's shots. */
const CREAM_BLOB: Rows = ['..ww..', '.wwww.', 'wwwwww', 'wwwwww', '.ssss.', '......'];
const PEPPERMINT: Rows = ['.rrrr.', 'rwwrrr', 'wrrwwr', 'wrrwwr', 'rrwwrr', '.rrrr.'];

/** The seven Sugarplum Peaks enemies, both frames each, and the shots they throw. */
function candyEnemyArt(scene: Phaser.Scene) {
  const frame = (
    key: string,
    w: number,
    h: number,
    draw: (c: CanvasRenderingContext2D) => void,
  ) => {
    add(scene, key, pixelCanvas(w, h, draw));
  };
  [CREAM_BAG, CREAM_SQUEEZE].forEach((rows, i) => {
    frame(`creamshooter_${i}`, 14, 16, (c) => {
      paintRows(c, rows, CREAM_LEGEND);
    });
  });
  GUMBALL_ROWS.forEach((rows, i) => {
    frame(`gumball_${i}`, 8, 8, (c) => {
      paintRows(c, rows, GUMBALL_LEGEND);
    });
  });
  for (const [i, pawing] of [false, true].entries())
    frame(`reindeer_${i}`, 18, 16, (c) => {
      reindeerFrame(c, pawing);
    });
  for (const [i, squashed] of [false, true].entries())
    frame(`marshmallow_${i}`, 19, 22, (c) => {
      marshmallowFrame(c, squashed);
    });
  for (const [i, glint] of [false, true].entries())
    frame(`candycane_${i}`, 12, 22, (c) => {
      candyCaneFrame(c, glint);
    });
  for (const [i, throwing] of [false, true].entries())
    frame(`evilelf_${i}`, 11, 15, (c) => {
      elfFrame(c, throwing);
    });
  for (const [i, hopping] of [false, true].entries())
    frame(`gingermini_${i}`, 11, 11, (c) => {
      miniFrame(c, hopping);
    });
  frame('creamblob', 6, 6, (c) => {
    paintRows(c, CREAM_BLOB, { w: '#fff6fb', s: '#f4c6dc' });
  });
  frame('peppermint', 6, 6, (c) => {
    paintRows(c, PEPPERMINT, { r: '#e8505b', w: '#fff6fb' });
  });
}

/**
 * The Gingerbread Nutcracker, left half of 20 by 24 art pixels. A tall gingerbread soldier: a flat
 * shako with an icing plume, a red jacket piped in white icing with peppermint-swirl buttons, a
 * liquorice belt and boots, stiff legs and a square jaw on a hinge. Rows 12 and 13 are the jaw.
 */
const NUTCRACKER_TOP: Rows = [
  '.........p',
  '........pw',
  '.......pww',
  '.......www',
  '..kkkkkkkk',
  '..kwwwwwww',
  '..kGggggGg',
  '.kkkkkkkkk',
  '..kllklkkl',
  '..klweewee',
  '..kpllllll',
  '..kkkkkkkk',
];
const NUTCRACKER_JAW_CLOSED: Rows = ['..kggggggg', '..kgkkkkkk'];
const NUTCRACKER_JAW_OPEN: Rows = ['..kbwbwbwb', '..kbbbbbbb'];
const NUTCRACKER_BODY: Rows = [
  '..kggggggg',
  '..kkkkkkkk',
  '.kkrrrrrww',
  '.krwrrrrwp',
  '.krwrrrrrw',
  '.kggrrrrwp',
  '..kbbbbbww',
  '...kwwwwk.',
  '...kwrwwk.',
  '..kkbbbbk.',
];
const NUTCRACKER_LEGEND: Record<string, string> = {
  k: '#4a2a14',
  g: '#c8803c',
  G: '#a05f28',
  l: '#e2a462',
  w: '#fff6fb',
  r: '#e8505b',
  b: '#2a1c24',
  e: '#3a1f14',
  p: '#f4c6dc',
};

/** The Nutcracker's two frames. Frame 1 has his jaw open. */
function nutcrackerFrame(c: CanvasRenderingContext2D, open: boolean) {
  const half = [
    ...NUTCRACKER_TOP,
    ...(open ? NUTCRACKER_JAW_OPEN : NUTCRACKER_JAW_CLOSED),
    ...NUTCRACKER_BODY,
  ];
  paintRows(c, mirror(half), NUTCRACKER_LEGEND);
}

/** A walnut shell, 8 by 8: the hard shell the Nutcracker spits. */
const WALNUT: Rows = [
  '..kkkk..',
  '.kwwWWk.',
  'kwWWWWWk',
  'kwWdWdWk',
  'kWWWWWWk',
  'kWdWWdWk',
  '.kWWWWk.',
  '..kkkk..',
];
const WALNUT_LEGEND: Record<string, string> = {
  k: '#4a2a14',
  w: '#c89a68',
  W: '#a8723c',
  d: '#7a4a24',
};

/** The boss and his shell, drawn at `PX` x 2 like the Storm King and the Baboon King. */
function candyBossArt(scene: Phaser.Scene) {
  addBossFrames(scene, 'nutcracker', 'nutcracker', PX * 2);
  addShot(scene, 'walnut', 'walnut');
}

/** Everything the Sugarplum Peaks floor, platforms, exit and backgrounds need. */
function candyWorldArt(scene: Phaser.Scene) {
  const CAKE = '#d9a066',
    CAKE_DARK = '#b87f48',
    CAKE_LIGHT = '#e8b87c',
    FROSTING = '#fbe8f1';
  add(
    scene,
    'candy_top',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, CAKE, [CAKE_DARK, CAKE_LIGHT], 31);
      dot(c, FROSTING, 0, 0, 16, 4);
      dot(c, '#f4c6dc', 0, 3, 16, 1);
      // Sprinkles on the frosting.
      dot(c, '#e8505b', 2, 1, 2, 1);
      dot(c, '#4ab3e8', 7, 2, 2, 1);
      dot(c, '#6cc24a', 12, 1, 2, 1);
      dot(c, '#f6c53a', 5, 0, 1, 1);
      dot(c, '#9b59d0', 10, 3, 1, 1);
    }),
  );
  add(
    scene,
    'candy_fill',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, CAKE_DARK, [CAKE, '#8f5f33'], 33);
      // A layer of cream between the biscuit.
      dot(c, FROSTING, 0, 7, 16, 2);
    }),
  );
  add(scene, 'caramel', pixelCanvas(16, 16, caramelTile));
  add(
    scene,
    'plat_candy',
    pixelCanvas(16, 8, (c) => {
      dot(c, '#e8c27a', 0, 1, 16, 4);
      dot(c, '#e8c27a', 1, 0, 14, 1);
      dot(c, '#b88a3c', 0, 5, 16, 1);
      // The wafer grid.
      for (let x = 3; x < 16; x += 4) dot(c, '#b88a3c', x, 1, 1, 4);
      dot(c, '#b88a3c', 0, 3, 16, 1);
    }),
  );
  drawDoor(scene, 'exit_candy', '#f4c6dc', PAL.Y);
  candyEnemyArt(scene);
  candyBossArt(scene);
  drawCandyBackground(scene);
}

function drawCandyBackground(scene: Phaser.Scene) {
  const aw = W / PX,
    ah = H / PX;
  add(
    scene,
    'bg_candy_sky',
    pixelCanvas(aw, ah, (c) => {
      const cols = ['#f9e3ee', '#f7d6e4', '#f4c6dc', '#f1b8d4', '#eeaacb', '#e89cc2'];
      cols.forEach((col, i) => {
        dot(c, col, 0, Math.floor((i * ah) / cols.length), aw, Math.ceil(ah / cols.length) + 1);
      });
      // Soft cream clouds.
      for (const [x, y, w] of [
        [30, 20, 40],
        [140, 34, 56],
        [250, 16, 44],
      ]) {
        dot(c, 'rgba(255,255,255,0.7)', x, y, w, 5);
        dot(c, 'rgba(255,255,255,0.7)', x + 6, y - 3, w - 14, 4);
      }
    }),
  );
  add(
    scene,
    'bg_candy_far',
    pixelCanvas(aw, ah, (c) => {
      // Distant frosted peaks with a snow-white cap.
      const peaks = [
        [20, 70],
        [90, 92],
        [165, 64],
        [235, 86],
        [295, 60],
      ];
      for (const [cx, h] of peaks) {
        for (let y = 0; y < h; y++) {
          const half = Math.round((y / h) * 38);
          dot(c, '#d79ac0', cx - half, ah - 40 - h + y, half * 2, 1);
          if (y < h * 0.3) dot(c, '#fff4f9', cx - half, ah - 40 - h + y, half * 2, 1);
        }
      }
      dot(c, 'rgba(255,230,240,0.35)', 0, ah - 40, aw, 40);
    }),
  );
  add(
    scene,
    'bg_candy_near',
    pixelCanvas(aw, ah, (c) => {
      for (let x = 0; x < aw; x++) {
        const h = 18 + Math.round(Math.sin((x / aw) * Math.PI * 2 * 4) * 5);
        dot(c, '#c97fa8', x, ah - h, 1, h);
      }
      // Lollipops: a stick and a swirl.
      const lolly = (x: number, h: number, col: string) => {
        dot(c, '#f5ede0', x, ah - 18 - h, 2, h);
        circle(c, x + 1, ah - 18 - h, 9, col);
        circle(c, x + 1, ah - 18 - h, 5, '#fff4f9');
        circle(c, x + 1, ah - 18 - h, 2, col);
      };
      lolly(40, 36, '#e8505b');
      lolly(120, 28, '#4ab3e8');
      lolly(208, 40, '#f6c53a');
      lolly(284, 30, '#6cc24a');
    }),
  );
}
function cv(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = context2d(c);
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

/** Draws in art pixels on a small canvas, then scales up with hard edges. */
function pixelCanvas(
  aw: number,
  ah: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  scale = PX,
) {
  const small = cv(aw, ah);
  draw(small.ctx);
  const big = cv(aw * scale, ah * scale);
  big.ctx.drawImage(small.c, 0, 0, aw * scale, ah * scale);
  // Safari keeps a canvas's backing store until its size is zeroed. See ADR 0013 decision 2.
  small.c.width = 0;
  small.c.height = 0;
  return big.c;
}

function dot(ctx: CanvasRenderingContext2D, color: string, x: number, y: number, w = 1, h = 1) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function circle(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, color: string) {
  for (let y = -r; y <= r; y++)
    for (let x = -r; x <= r; x++)
      if (x * x + y * y <= r * r + r * 0.6) dot(ctx, color, cx + x, cy + y);
}

/** Desert projectiles. */
function desertShapes(scene: Phaser.Scene) {
  add(
    scene,
    'poison',
    pixelCanvas(6, 6, (c) => {
      circle(c, 3, 3, 2, PAL.G);
      dot(c, PAL.g, 2, 2, 2, 2);
      dot(c, PAL.Y, 2, 2);
    }),
  );
  addShot(scene, 'lavaball', 'lavaball');
}

/** Tundra projectiles, the icicle and the pirate ship. */
function tundraShapes(scene: Phaser.Scene) {
  add(
    scene,
    'snowball',
    pixelCanvas(6, 6, (c) => {
      circle(c, 3, 3, 2, PAL.i);
      dot(c, PAL.w, 2, 2, 2, 2);
    }),
  );
  add(
    scene,
    'boulder',
    pixelCanvas(10, 10, (c) => {
      circle(c, 5, 5, 4, PAL.b);
      circle(c, 5, 5, 3, PAL.i);
      dot(c, PAL.w, 3, 3, 2, 2);
    }),
  );
  add(
    scene,
    'cannonball',
    pixelCanvas(8, 8, (c) => {
      circle(c, 4, 4, 3, PAL.k);
      dot(c, PAL.E, 3, 2, 2, 1);
    }),
  );
  addShot(scene, 'bullet', 'bullet');
  const icicle = pixelCanvas(6, 16, (c) => {
    dot(c, PAL.k, 0, 0, 6, 1);
    for (let y = 1; y < 16; y++) {
      const w = Math.max(1, Math.round(6 - y * 0.36));
      const x = Math.floor((6 - w) / 2);
      dot(c, PAL.c, x, y, w, 1);
      if (w > 2) dot(c, PAL.i, x + 1, y, w - 2, 1);
      dot(c, PAL.w, x + (w > 2 ? 1 : 0), y, 1, 1);
    }
  });
  add(scene, 'icicle_0', icicle);
  add(scene, 'icicle_1', icicle);
  add(
    scene,
    'ship',
    pixelCanvas(80, 30, (c) => {
      dot(c, PAL.N, 4, 18, 72, 8);
      dot(c, PAL.n, 0, 14, 80, 5);
      dot(c, PAL.N, 10, 26, 60, 3);
      dot(c, PAL.k, 0, 14, 80, 1);
      for (let x = 8; x < 76; x += 10) dot(c, PAL.k, x, 21, 3, 3);
      dot(c, PAL.N, 38, 0, 2, 14);
      dot(c, PAL.k, 28, 2, 22, 9);
      dot(c, PAL.w, 37, 4, 4, 3);
      dot(c, PAL.w, 36, 7, 2, 1);
      dot(c, PAL.w, 41, 7, 2, 1);
    }),
  );
}

/** Shots, orbs, flags, effects and the puzzle gate that more than one world or a menu shows. */
function sharedShapes(scene: Phaser.Scene) {
  add(
    scene,
    'sparkle',
    pixelCanvas(7, 7, (c) => {
      dot(c, PAL.Y, 3, 0, 1, 7);
      dot(c, PAL.Y, 0, 3, 7, 1);
      dot(c, PAL.w, 2, 2, 3, 3);
    }),
  );
  add(
    scene,
    'bubble',
    pixelCanvas(8, 8, (c) => {
      circle(c, 4, 4, 3, PAL.c);
      circle(c, 4, 4, 2, PAL.b);
      dot(c, PAL.w, 2, 2, 2, 2);
    }),
  );
  add(
    scene,
    'wave',
    pixelCanvas(8, 16, (c) => {
      for (let i = 0; i < 3; i++) {
        dot(c, i === 1 ? PAL.c : PAL.b, 2 + i * 2, 2 + i, 1, 12 - i * 2);
      }
    }),
  );
  add(
    scene,
    'bite',
    pixelCanvas(10, 8, (c) => {
      dot(c, PAL.w, 0, 1, 8, 1);
      dot(c, PAL.w, 0, 6, 8, 1);
      dot(c, PAL.w, 7, 2, 2, 1);
      dot(c, PAL.w, 7, 5, 2, 1);
    }),
  );
  add(
    scene,
    'tidal',
    pixelCanvas(24, 20, (c) => {
      for (let x = 0; x < 24; x++) {
        const h = 12 + Math.round(Math.sin(x / 3) * 3);
        dot(c, PAL.b, x, 20 - h, 1, h);
        dot(c, PAL.c, x, 20 - h, 1, 2);
        dot(c, PAL.w, x, 20 - h, 1, 1);
      }
    }),
  );
  add(
    scene,
    'boom',
    pixelCanvas(16, 16, (c) => {
      circle(c, 8, 8, 7, PAL.o);
      circle(c, 8, 8, 5, PAL.y);
      circle(c, 8, 8, 2, PAL.w);
    }),
  );
  add(
    scene,
    'poof',
    pixelCanvas(12, 12, (c) => {
      circle(c, 6, 6, 5, PAL.i);
      circle(c, 6, 6, 3, PAL.w);
    }),
  );
  add(
    scene,
    'shadow',
    pixelCanvas(16, 4, (c) => {
      dot(c, 'rgba(0,0,0,0.45)', 2, 0, 12, 4);
      dot(c, 'rgba(0,0,0,0.45)', 0, 1, 16, 2);
    }),
  );
  const orb = (key: string, a: string, b: string) => {
    add(
      scene,
      key,
      pixelCanvas(10, 10, (c) => {
        circle(c, 5, 5, 4, PAL.k);
        circle(c, 5, 5, 3, a);
        circle(c, 5, 5, 2, b);
        dot(c, PAL.w, 3, 3, 2, 2);
      }),
    );
  };
  orb('pw_pink', PAL.P, PAL.p);
  orb('pw_blue', PAL.B, PAL.b);
  orb('pw_gold', PAL.o, PAL.y);
  add(
    scene,
    'pw_rainbow',
    pixelCanvas(10, 10, (c) => {
      circle(c, 5, 5, 4, PAL.k);
      const cols = [PAL.r, PAL.o, PAL.y, PAL.g, PAL.b, PAL.v];
      for (let y = 2; y <= 8; y++)
        for (let x = 2; x <= 8; x++)
          if ((x - 5) ** 2 + (y - 5) ** 2 <= 10) dot(c, cols[(y - 2) % 6], x, y);
      dot(c, PAL.w, 3, 3, 2, 2);
    }),
  );
  const flag = (key: string, col: string) => {
    add(
      scene,
      key,
      pixelCanvas(12, 24, (c) => {
        dot(c, PAL.E, 1, 0, 2, 24);
        dot(c, PAL.e, 1, 0, 1, 24);
        dot(c, col, 3, 1, 8, 6);
        dot(c, PAL.k, 3, 7, 8, 1);
      }),
    );
  };
  flag('flag_off', PAL.e);
  flag('flag_on', PAL.g);
  add(
    scene,
    'gate',
    pixelCanvas(16, 48, (c) => {
      dot(c, PAL.E, 0, 0, 16, 48);
      for (let y = 0; y < 48; y += 6)
        for (let x = (y / 6) % 2 ? 0 : 4; x < 16; x += 8) {
          dot(c, PAL.e, x + 1, y + 1, 6, 4);
          dot(c, PAL.i, x + 1, y + 1, 6, 1);
        }
      dot(c, PAL.k, 0, 0, 1, 48);
      dot(c, PAL.k, 15, 0, 1, 48);
    }),
  );
}

/** Desert tiles. */
function desertTiles(scene: Phaser.Scene) {
  add(
    scene,
    'sand_top',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, PAL.U, [PAL.u, PAL.n], 7);
      dot(c, PAL.u, 0, 0, 16, 3);
      dot(c, PAL.Y, 0, 0, 16, 1);
      for (let x = 0; x < 16; x += 4) dot(c, PAL.U, x, 2, 2, 1);
    }),
  );
  add(
    scene,
    'sand_fill',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, PAL.U, [PAL.n, PAL.u, PAL.N], 3);
    }),
  );
  add(
    scene,
    'plat_desert',
    pixelCanvas(16, 8, (c) => {
      dot(c, PAL.N, 0, 0, 16, 8);
      dot(c, PAL.n, 0, 0, 16, 2);
      dot(c, PAL.k, 0, 7, 16, 1);
      dot(c, PAL.k, 7, 2, 1, 5);
    }),
  );
  add(
    scene,
    'lava',
    pixelCanvas(16, 16, (c) => {
      dot(c, PAL.r, 0, 0, 16, 16);
      for (let x = 0; x < 16; x++) {
        const y = 1 + Math.round(Math.sin(x / 2.5) * 1.2);
        dot(c, PAL.y, x, y, 1, 2);
        dot(c, PAL.o, x, y + 2, 1, 3);
      }
      dot(c, PAL.o, 3, 9, 3, 2);
      dot(c, PAL.o, 10, 12, 4, 2);
      dot(c, PAL.R, 6, 14, 3, 2);
    }),
  );
  add(
    scene,
    'water',
    pixelCanvas(16, 16, (c) => {
      dot(c, 'rgba(0,153,219,0.55)', 0, 0, 16, 16);
      for (let x = 0; x < 16; x++)
        dot(c, 'rgba(255,255,255,0.8)', x, Math.round(1 + Math.sin(x / 2) * 1));
      dot(c, 'rgba(44,232,245,0.5)', 3, 7, 4, 1);
      dot(c, 'rgba(44,232,245,0.5)', 10, 11, 3, 1);
    }),
  );
}

/** Tundra tiles. */
function tundraTiles(scene: Phaser.Scene) {
  add(
    scene,
    'ice_top',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, PAL.i, [PAL.w, PAL.e], 11);
      dot(c, PAL.w, 0, 0, 16, 2);
      dot(c, PAL.c, 0, 2, 16, 1);
      dot(c, PAL.w, 3, 6, 4, 1);
      dot(c, PAL.w, 10, 10, 3, 1);
    }),
  );
  add(
    scene,
    'ice_fill',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, PAL.e, [PAL.i, PAL.E, PAL.b], 5);
    }),
  );
  add(
    scene,
    'crack_top',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, PAL.i, [PAL.w, PAL.e], 11);
      dot(c, PAL.w, 0, 0, 16, 2);
      const pts = [
        [2, 2],
        [3, 4],
        [5, 5],
        [6, 8],
        [8, 9],
        [9, 12],
        [11, 13],
        [12, 15],
        [6, 3],
        [10, 6],
        [13, 7],
      ];
      pts.forEach(([x, y]) => {
        dot(c, PAL.k, x, y);
      });
    }),
  );
  add(
    scene,
    'plat_tundra',
    pixelCanvas(16, 8, (c) => {
      dot(c, PAL.b, 0, 0, 16, 8);
      dot(c, PAL.w, 0, 0, 16, 2);
      dot(c, PAL.c, 0, 2, 16, 1);
      dot(c, PAL.B, 0, 7, 16, 1);
    }),
  );
  add(
    scene,
    'icewater',
    pixelCanvas(16, 16, (c) => {
      dot(c, PAL.B, 0, 0, 16, 16);
      dot(c, PAL.z, 0, 8, 16, 8);
      for (let x = 0; x < 16; x++) dot(c, PAL.c, x, Math.round(1 + Math.sin(x / 2) * 1));
    }),
  );
}

function noiseFill(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  base: string,
  specks: string[],
  seed: number,
) {
  dot(ctx, base, 0, 0, w, h);
  let s = seed;
  const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  for (let i = 0; i < (w * h) / 22; i++)
    dot(
      ctx,
      specks[Math.floor(rnd() * specks.length)],
      Math.floor(rnd() * w),
      Math.floor(rnd() * h),
    );
}

const aw = W / PX,
  ah = H / PX; // 320 x 180 art pixels

/** Fills the rows from `top` to `bottom` with horizontal bands of `cols`, top to bottom. */
const bands = (c: CanvasRenderingContext2D, cols: string[], top: number, bottom: number) => {
  const step = (bottom - top) / cols.length;
  cols.forEach((col, i) => {
    dot(c, col, 0, Math.floor(top + i * step), aw, Math.ceil(step) + 1);
  });
};

function drawDesertBackground(scene: Phaser.Scene) {
  // Desert: sky
  add(
    scene,
    'bg_desert_sky',
    pixelCanvas(aw, ah, (c) => {
      bands(c, ['#3b5dc9', '#41a6f6', '#73eff7', '#a7f0f0', '#fce5b0', '#f8c47a'], 0, ah);
      circle(c, 250, 40, 16, '#fee761');
      circle(c, 250, 40, 13, '#fff7b0');
      for (let i = 0; i < 5; i++) {
        const x = 30 + i * 60,
          y = 20 + (i % 2) * 14;
        dot(c, '#ffffff', x, y, 22, 4);
        dot(c, '#ffffff', x + 4, y - 3, 12, 3);
      }
    }),
  );
  add(
    scene,
    'bg_desert_far',
    pixelCanvas(aw, ah, (c) => {
      for (let x = 0; x < aw; x++) {
        const h = 40 + Math.round(Math.sin(x / 23) * 12 + Math.sin(x / 9) * 4);
        dot(c, '#e4a672', x, ah - h, 1, h);
        dot(c, '#f2c38a', x, ah - h, 1, 2);
      }
      // mesas
      dot(c, '#b86f50', 40, 100, 40, 40);
      dot(c, '#d08860', 40, 100, 40, 3);
      dot(c, '#b86f50', 200, 90, 26, 50);
      dot(c, '#d08860', 200, 90, 26, 3);
    }),
  );
  add(
    scene,
    'bg_desert_near',
    pixelCanvas(aw, ah, (c) => {
      for (let x = 0; x < aw; x++) {
        const h = 30 + Math.round(Math.sin(x / 31 + 1) * 10);
        dot(c, '#c28569', x, ah - h, 1, h);
      }
      const palm = (x: number) => {
        dot(c, '#733e39', x, 110, 3, 40);
        dot(c, '#3e8948', x - 12, 104, 27, 4);
        dot(c, '#63c74d', x - 8, 101, 19, 3);
        dot(c, '#3e8948', x - 14, 108, 6, 4);
        dot(c, '#3e8948', x + 11, 108, 6, 4);
      };
      palm(70);
      palm(250);
    }),
  );
}

function drawTundraBackground(scene: Phaser.Scene) {
  // Tundra
  add(
    scene,
    'bg_tundra_sky',
    pixelCanvas(aw, ah, (c) => {
      bands(c, ['#0b0b2a', '#14184a', '#1d2b6b', '#2a4a8a', '#4a7ab8', '#8fb8de'], 0, ah);
      for (let x = 0; x < aw; x++) {
        const y = 30 + Math.round(Math.sin(x / 20) * 8 + Math.sin(x / 7) * 2);
        dot(c, 'rgba(99,199,77,0.55)', x, y, 1, 10);
        dot(c, 'rgba(44,232,245,0.45)', x, y + 10, 1, 6);
        dot(c, 'rgba(181,80,136,0.35)', x, y - 4, 1, 4);
      }
      let s = 4;
      const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
      for (let i = 0; i < 60; i++)
        dot(c, '#ffffff', Math.floor(rnd() * aw), Math.floor(rnd() * 70));
    }),
  );
  add(
    scene,
    'bg_tundra_far',
    pixelCanvas(aw, ah, (c) => {
      const peaks = [
        [20, 70],
        [70, 50],
        [130, 80],
        [190, 45],
        [250, 75],
        [300, 55],
      ];
      for (const [px, ph] of peaks) {
        for (let y = 0; y < 90; y++) {
          const half = Math.round((y / 90) * 45);
          dot(c, '#5a6988', px - half, ph + y, half * 2, 1);
        }
        for (let y = 0; y < 14; y++) {
          const half = Math.round((y / 90) * 45);
          dot(c, '#ffffff', px - half, ph + y, half * 2, 1);
        }
      }
    }),
  );
  add(
    scene,
    'bg_tundra_near',
    pixelCanvas(aw, ah, (c) => {
      for (let x = 0; x < aw; x++) {
        const h = 34 + Math.round(Math.sin(x / 27) * 9);
        dot(c, '#c0cbdc', x, ah - h, 1, h);
        dot(c, '#ffffff', x, ah - h, 1, 2);
      }
      const pine = (x: number) => {
        for (let y = 0; y < 30; y++) {
          const half = Math.round(y / 3);
          dot(c, '#265c42', x - half, 110 + y, half * 2 + 1, 1);
        }
        dot(c, '#ffffff', x - 2, 112, 5, 2);
        dot(c, '#733e39', x - 1, 140, 3, 6);
      };
      pine(40);
      pine(60);
      pine(180);
      pine(280);
    }),
  );
}

function drawCloudBackground(scene: Phaser.Scene) {
  const aw = W / PX,
    ah = H / PX;
  add(
    scene,
    'bg_cloud_sky',
    pixelCanvas(aw, ah, (c) => {
      const cols = ['#5ba8f0', '#76b9f3', '#94c9f5', '#b4d8f7', '#d7dcf5', '#f3d6ea'];
      cols.forEach((col, i) => {
        dot(c, col, 0, Math.floor((i * ah) / cols.length), aw, Math.ceil(ah / cols.length) + 1);
      });
      const bow = ['#e43b44', '#f77622', '#feae34', '#63c74d', '#0099db', '#68386c'];
      bow.forEach((col, i) => {
        const r = 120 - i * 4;
        for (let a = 0; a <= 180; a += 0.4) {
          const rad = (a * Math.PI) / 180;
          dot(
            c,
            col,
            Math.round(230 + Math.cos(rad) * r),
            Math.round(170 - Math.sin(rad) * r),
            2,
            2,
          );
        }
      });
      circle(c, 60, 30, 10, '#fff7b0');
    }),
  );
  add(
    scene,
    'bg_cloud_far',
    pixelCanvas(aw, ah, (c) => {
      const tower = (x: number, w: number, h: number) => {
        dot(c, '#d9d2f5', x, ah - h, w, h);
        dot(c, '#bfb4ea', x + w - 3, ah - h, 3, h);
        for (let y = ah - h + 8; y < ah - 10; y += 14)
          dot(c, '#7f74c4', x + Math.floor(w / 2) - 1, y, 3, 5);
        for (let i = 0; i < Math.ceil(w / 2) + 2; i++)
          dot(
            c,
            '#feae34',
            x + Math.floor(w / 2) - i,
            ah - h - i * 0 - Math.ceil(w / 2) - 2 + i,
            i * 2 + 1,
            1,
          );
        dot(c, '#fee761', x + Math.floor(w / 2), ah - h - Math.ceil(w / 2) - 8, 1, 6);
      };
      tower(40, 16, 90);
      tower(70, 22, 120);
      tower(110, 14, 80);
      tower(200, 20, 110);
      tower(240, 30, 140);
      tower(285, 14, 85);
      dot(c, '#d9d2f5', 60, ah - 60, 60, 60);
      dot(c, '#d9d2f5', 190, ah - 70, 90, 70);
    }),
  );
  add(
    scene,
    'bg_cloud_near',
    pixelCanvas(aw, ah, (c) => {
      for (let i = 0; i < 9; i++) {
        const x = i * 40 + 10;
        circle(c, x, ah - 18, 22, '#ffffff');
        circle(c, x + 18, ah - 10, 18, '#f1eeff');
      }
      dot(c, '#f1eeff', 0, ah - 12, aw, 12);
    }),
  );
}

function drawCoralBackground(scene: Phaser.Scene) {
  // Backgrounds: lighter water near the surface, getting darker toward the floor.
  const aw = W / PX,
    ah = H / PX;
  const TAU = Math.PI * 2;
  add(
    scene,
    'bg_coral_sky',
    pixelCanvas(aw, ah, (c) => {
      const cols = ['#1a8fc4', '#1580b8', '#116aa0', '#0e5a8a', '#0b4a78', '#093d6b'];
      cols.forEach((col, i) => {
        dot(c, col, 0, Math.floor((i * ah) / cols.length), aw, Math.ceil(ah / cols.length) + 1);
      });
      // Slanting light rays from the surface.
      for (let i = 0; i < 6; i++) {
        const x0 = i * 56 + 10;
        for (let y = 0; y < ah * 0.8; y++)
          dot(c, 'rgba(255,255,255,0.07)', x0 + Math.round(y * 0.35), y, 9 + (i % 3) * 3, 1);
      }
    }),
  );
  add(
    scene,
    'bg_coral_far',
    pixelCanvas(aw, ah, (c) => {
      // Soft, repeating hills with coral towers and an arch, in dim blue.
      for (let x = 0; x < aw; x++) {
        const h =
          36 + Math.round(Math.sin((x / aw) * TAU * 2) * 10 + Math.sin((x / aw) * TAU * 5) * 4);
        dot(c, '#0b4f80', x, ah - h, 1, h);
      }
      const tower = (x: number, w: number, h: number) => {
        dot(c, '#0f5f94', x, ah - h, w, h);
        dot(c, '#1470a8', x, ah - h, w, 2);
        dot(c, '#0f5f94', x - 2, ah - h + 8, 2, 8);
        dot(c, '#0f5f94', x + w, ah - h + 14, 2, 8);
      };
      tower(24, 12, 80);
      tower(70, 18, 100);
      tower(120, 10, 70);
      tower(190, 14, 90);
      tower(236, 20, 110);
      tower(290, 10, 64);
      for (let a = 0; a <= 180; a += 2) {
        const rad = (a * Math.PI) / 180;
        dot(
          c,
          '#0f5f94',
          Math.round(160 + Math.cos(rad) * 26),
          Math.round(ah - 40 - Math.sin(rad) * 30),
          4,
          4,
        );
      }
    }),
  );
  add(
    scene,
    'bg_coral_near',
    pixelCanvas(aw, ah, (c) => {
      for (let x = 0; x < aw; x++) {
        const h = 22 + Math.round(Math.sin((x / aw) * TAU * 3) * 7);
        dot(c, '#0a6a86', x, ah - h, 1, h);
      }
      const kelp = (x: number, h: number) => {
        for (let y = 0; y < h; y++) {
          const sway = Math.round(Math.sin(y / 9 + x) * 3);
          dot(c, '#1d8a5a', x + sway, ah - 18 - y, 3, 1);
          if (y % 12 === 6) dot(c, '#27a86d', x + sway + 3, ah - 18 - y, 3, 2);
        }
      };
      kelp(30, 90);
      kelp(48, 60);
      kelp(150, 100);
      kelp(260, 80);
      const branch = (x: number, col: string) => {
        dot(c, col, x, ah - 40, 3, 24);
        dot(c, col, x - 5, ah - 34, 3, 14);
        dot(c, col, x + 5, ah - 38, 3, 18);
        dot(c, col, x - 5, ah - 36, 6, 2);
        dot(c, col, x + 2, ah - 38, 6, 2);
      };
      branch(90, '#d65d7b');
      branch(110, '#e6894a');
      branch(205, '#c24f93');
      branch(300, '#e6894a');
    }),
  );
}

// ---------- King Karrot (final boss) ----------
const KARROT_LEGEND: Record<string, string> = {
  k: '#3a1a12',
  o: '#f77622',
  O: '#be4a1e',
  h: '#feae34',
  g: '#3e8948',
  G: '#63c74d',
  d: '#265c42',
  L: '#c8e88a',
  l: '#7fb850',
  D: '#4f7a30',
  e: '#1a1a2e',
  r: '#e4a672',
};

/**
 * King Karrot's face and body below his leaves, facing right: a woven leaf crown, stern brows over
 * small eyes, rounded broad shoulders that taper to a root tip, a short lettuce cape and two stubby
 * root feet.
 */
const KARROT_BODY: Rows = [
  '......kGGddGGddk......',
  '....kkdGGddGGddGkk....',
  '....khhoooooooOOOk....',
  '...khhoooooooooooOk...',
  '...khkkooooooookkOk...',
  '...khookkkookkkooOk...',
  '...khoooeooooeooOOk...',
  '...khhooooooooOOOOk...',
  '.DDDkhoookkkkooOOkDDD.',
  '.DLDkhokoooookoOOkDLD.',
  '.DLDkhOOOooooooOOkDLD.',
  '.DlLDkhooooooOOOkDLlD.',
  '..DLLDkhooooOOOkDLLD..',
  '..DLlDkhooooOOOkDlLD..',
  '...DD..khOOooOk..DD...',
  '........khooOk........',
  '.....krk.khOk.krk.....',
  '.....krrk.kk.krrk.....',
  '...krrrrkk..kkrrrrk...',
];
/** Frame 0: the leaves stand tall. */
const KARROT_LEAVES: Rows = [
  '..........GG..........',
  '....GG....Gg....GG....',
  '.....GG..gGGg..GG.....',
  '......gg.gGgg.gg......',
];
/** Frame 1: the leaves are thrown forward and low, for the crown shake and the charge. */
const KARROT_LEAVES_LOWERED: Rows = [
  '......................',
  '...........gGGGGg.....',
  '......ggGGGGggGGGGGG..',
  '.....gGGggggGGggg..GG.',
];

/** A baby carrot, the volley shot. */
const BABY_CARROT: Rows = [
  '.g.G.g.',
  '..gGg..',
  '.kkgkk.',
  'khooOOk',
  'khoooOk',
  '.khoOk.',
  '.khoOk.',
  '..khk..',
  '..kok..',
  '...k...',
];
/** A root that bursts from the floor, 72 px tall (spec: 70 px). */
const ROOT: Rows = [
  '....k.....',
  '....kk....',
  '...kuk....',
  '...kusk...',
  '...kusk...',
  '..kusnk...',
  '..kusnk.k.',
  '..kusnkksk',
  '..kussnsk.',
  '...kusnk..',
  '...kusnk..',
  '.k.kusnk..',
  'kskkusnk..',
  '.kssusnk..',
  '..kkusnnk.',
  '...kusnnk.',
  '..kuussnk.',
  '..kusnsnk.',
  '..kussnnk.',
  '.kuussnnk.',
  '.kusnssnnk',
  'kuussnnsnk',
  'kusnssnnnk',
  'kussnnsnnk',
];
const ROOT_LEGEND: Record<string, string> = {
  k: '#2a140c',
  u: '#ead4aa',
  s: '#c28569',
  n: '#8a4f38',
};

/** The stomp shockwave: a crest of flying soil, about 36 px tall. */
function soilWaveFrame(c: CanvasRenderingContext2D) {
  [3, 7, 5, 10, 12, 8, 11, 6, 9, 4, 6, 2].forEach((h, x) => {
    dot(c, '#2a140c', x, 12 - h, 1, h);
    if (h > 2) dot(c, '#b86f50', x, 13 - h, 1, h - 2);
    if (h > 5) dot(c, '#ead4aa', x, 13 - h, 1, 2);
  });
  // Clods thrown ahead of the crest.
  dot(c, '#ead4aa', 1, 4, 2, 2);
  dot(c, '#b86f50', 10, 1, 2, 2);
}

/** The shield: a faint glowing ring with carrot leaves around it, wide enough to circle him. */
function leafShieldFrame(c: CanvasRenderingContext2D) {
  const mid = 29;
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    const at = (r: number) => [
      Math.round(mid + Math.cos(rad) * r),
      Math.round(mid + Math.sin(rad) * r),
    ];
    const [gx, gy] = at(24);
    dot(c, 'rgba(254,231,97,0.45)', gx, gy, 2, 2);
  }
  // Twelve carrot-leaf sprigs: a stalk pointing outward with a pair of leaflets.
  for (let i = 0; i < 12; i++) {
    const turn = (i * Math.PI) / 6;
    const at = (r: number, offset: number, colour: string) => {
      const x = Math.round(mid + Math.cos(turn + offset) * r),
        y = Math.round(mid + Math.sin(turn + offset) * r);
      dot(c, colour, x - 1, y - 1, 2, 2);
    };
    for (const r of [22, 24, 26]) at(r, 0, '#265c42');
    for (const side of [-0.1, 0.1]) {
      at(25, side, '#3e8948');
      at(27, side * 1.3, '#63c74d');
    }
    at(28, 0, '#63c74d');
  }
}

/** The small heal: a green orb with a white leaf. */
const HEAL: Rows = [
  '............',
  '....kkkk....',
  '..kkGGGGkk..',
  '..kGGGGGwk..',
  '.kGGGwwwwGk.',
  '.kGGwwgwwGk.',
  '.kGwwgwwwGk.',
  '.kGwgwwwGGk.',
  '..kgwwwGGk..',
  '..kwGGGGkk..',
  '....kkkk....',
  '............',
];
/** The full heal: a larger golden orb with a white heart, and a sparkle outside its outline. */
const FULL_HEAL: Rows = [
  '...kkkkk..w.',
  '..kyyyyykwww',
  '.kyyyyyyyyw.',
  'kyywwywwyyk.',
  'kywwwwwwwyk.',
  'kywwwwwwwyk.',
  'kyywwwwwyyk.',
  'kyyywwwyyyk.',
  'kyyyywyyyyk.',
  '.kyyyyyyyk..',
  '..kyyyyyk...',
  '...kkkkk....',
];
const HEAL_LEGEND: Record<string, string> = {
  k: '#1a1a2e',
  G: '#3e8948',
  g: '#265c42',
  y: '#f7a41d',
  w: '#ffffff',
};

/** Two chevrons pointing up, so the orb is known by its shape as well as its colour. */
const SILVER_ORB: Rows = [
  '....kkkk....',
  '..kkwwsskk..',
  '.kwwssssssk.',
  '.kwssddsssk.',
  'kwssddddsssk',
  'kssddssddssk',
  'kssssddssssk',
  'ksssddddsssk',
  '.keddssddek.',
  '.keesssseek.',
  '..kkeeeekk..',
  '....kkkk....',
];
const SILVER_LEGEND: Record<string, string> = {
  k: '#1a1a2e',
  d: '#1a1a2e',
  s: '#c0cbdc',
  e: '#8b9bb4',
  w: '#ffffff',
};

/** Draws a pixel map with its own colour legend. */
function mapCanvas(rows: Rows, legend: Record<string, string>, scale = PX) {
  return pixelCanvas(
    Math.max(...rows.map((r) => r.length)),
    rows.length,
    (c) => {
      paintRows(c, rows, legend);
    },
    scale,
  );
}

/** King Karrot, the six mini bosses, every shot in the arena and the power-ups only it has. */
function kingSpriteArt(scene: Phaser.Scene) {
  [KARROT_LEAVES, KARROT_LEAVES_LOWERED].forEach((leaves, i) => {
    add(scene, `karrot_${i}`, mapCanvas([...leaves, ...KARROT_BODY], KARROT_LEGEND, PX * 2));
  });
  for (const boss of miniOrder([])) addBossFrames(scene, `mini_${boss}`, boss, PX);
  const shots: readonly BossShot[] = [
    'lavaball',
    'bullet',
    'bolt',
    'shock',
    'rock',
    'quake',
    'walnut',
  ];
  for (const shot of shots) addShot(scene, `mini_${shot}`, shot);

  add(scene, 'babycarrot', mapCanvas(BABY_CARROT, KARROT_LEGEND));
  add(scene, 'root', mapCanvas(ROOT, ROOT_LEGEND));
  add(scene, 'soilwave', pixelCanvas(12, 12, soilWaveFrame));
  add(scene, 'leafshield', pixelCanvas(59, 59, leafShieldFrame));
  add(scene, 'pw_heal', mapCanvas(HEAL, HEAL_LEGEND));
  add(scene, 'pw_fullheal', mapCanvas(FULL_HEAL, HEAL_LEGEND));
  add(scene, 'pw_silver', mapCanvas(SILVER_ORB, SILVER_LEGEND));
}

/** Tilled garden soil with sprouts, the dark soil below it and the crate shelf. */
function kingTiles(scene: Phaser.Scene) {
  const SOIL = '#6b4030',
    SOIL_DARK = '#452a22',
    SOIL_LIGHT = '#8a5a3c';
  add(
    scene,
    'king_top',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, SOIL, [SOIL_DARK, SOIL_LIGHT], 41);
      // Furrows: a light ridge and a dark trough every 8 px.
      for (const x of [0, 8]) {
        dot(c, SOIL_LIGHT, x, 0, 5, 3);
        dot(c, SOIL_DARK, x + 5, 0, 3, 3);
      }
      for (const x of [2, 10]) {
        dot(c, '#63c74d', x - 1, 0, 1, 1);
        dot(c, '#63c74d', x + 1, 0, 1, 1);
        dot(c, '#3e8948', x, 1, 1, 2);
      }
    }),
  );
  add(
    scene,
    'king_fill',
    pixelCanvas(16, 16, (c) => {
      noiseFill(c, 16, 16, SOIL_DARK, ['#33201c', SOIL], 43);
      dot(c, '#8a5a3c', 3, 2, 1, 4);
      dot(c, '#8a5a3c', 4, 5, 1, 3);
      dot(c, '#8a5a3c', 2, 4, 1, 1);
      dot(c, '#6b4030', 11, 8, 1, 4);
      dot(c, '#6b4030', 12, 11, 2, 1);
    }),
  );
  add(
    scene,
    'plat_king',
    pixelCanvas(16, 8, (c) => {
      dot(c, '#3a2418', 0, 0, 16, 8);
      dot(c, '#e4a672', 0, 0, 16, 2);
      dot(c, '#b86f50', 1, 3, 14, 2);
      dot(c, '#b86f50', 1, 6, 14, 1);
      // Corner posts and nails.
      dot(c, '#e4a672', 0, 2, 2, 6);
      dot(c, '#e4a672', 14, 2, 2, 6);
      dot(c, '#3a2418', 1, 1);
      dot(c, '#3a2418', 14, 1);
    }),
  );
}

/** A dim crate for the throne, `w` by `h` art pixels with a plank frame and one brace. */
function throneCrate(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  dot(c, '#2e1c24', x, y, w, h);
  dot(c, '#6a4438', x + 1, y + 1, w - 2, h - 2);
  dot(c, '#4f3030', x + 3, y + 3, w - 6, h - 6);
  for (let i = 3; i < w - 3; i++)
    dot(c, '#6a4438', x + i, y + h - 4 - Math.round(((i - 3) * (h - 7)) / (w - 6)), 1, 2);
}

/** Dusk sky, a walled vegetable garden, and giant leaves around a throne of crates. */
function drawKingBackground(scene: Phaser.Scene) {
  // The floor covers everything below this row, so scenery stands on it.
  const floor = 132;
  add(
    scene,
    'bg_king_sky',
    pixelCanvas(aw, ah, (c) => {
      bands(c, ['#2a1d3d', '#332347', '#3b2a4f', '#4d3159', '#6b3b5e', '#8f4b5c'], 0, floor);
      dot(c, '#8f4b5c', 0, floor, aw, ah - floor);
      for (let i = 0; i < 40; i++)
        dot(c, i % 3 ? '#8b7ba8' : '#ead4aa', (i * 71 + 13) % aw, (i * 37 + 5) % 60);
      circle(c, 62, 40, 11, '#ead4aa');
      circle(c, 67, 37, 10, '#332347');
    }),
  );
  add(
    scene,
    'bg_king_far',
    pixelCanvas(aw, ah, (c) => {
      // The garden wall, brick by brick, with a coping stone along the top and an arched gate.
      const top = 82;
      dot(c, '#3f2b48', 0, top, aw, ah - top);
      dot(c, '#5c4262', 0, top - 3, aw, 3);
      for (let y = top + 6, row = 0; y < floor; y += 7, row++) {
        dot(c, '#33223c', 0, y, aw, 1);
        for (let x = row % 2 ? 0 : 8; x < aw; x += 16) dot(c, '#33223c', x, y - 6, 1, 6);
      }
      for (let x = 20; x < aw; x += 70) {
        dot(c, '#5c4262', x, top - 12, 8, 12);
        circle(c, x + 4, top - 15, 4, '#5c4262');
      }
      // A stone arch around the gate.
      circle(c, 236, 100, 17, '#5c4262');
      dot(c, '#5c4262', 219, 100, 35, floor - 100);
      circle(c, 236, 100, 14, '#1f1630');
      dot(c, '#1f1630', 222, 100, 29, floor - 100);
      for (let x = 226; x < 250; x += 6) dot(c, '#5c4262', x, 90, 1, floor - 90);
      // Bean poles with climbing vines in front of the wall.
      for (const x of [34, 48, 62, 270, 284, 298]) {
        dot(c, '#6a4a48', x, 92, 1, floor - 92);
        for (let y = 96; y < floor - 6; y += 6) dot(c, '#2f5a48', x - 2 + (y % 4), y, 4, 3);
      }
      // A row of cabbages.
      for (let x = 8; x < aw; x += 22) {
        circle(c, x, floor - 4, 6, '#2f5a48');
        circle(c, x, floor - 5, 3, '#3d6e54');
      }
    }),
  );
  add(
    scene,
    'bg_king_near',
    pixelCanvas(aw, ah, (c) => {
      // The throne: a high back and two arms of stacked crates.
      throneCrate(c, 144, 68, 32, 22);
      throneCrate(c, 148, 89, 24, 21);
      throneCrate(c, 120, 110, 22, 22);
      throneCrate(c, 142, 109, 36, 23);
      throneCrate(c, 178, 110, 22, 22);
      for (const x of [144, 160, 173]) {
        dot(c, '#3d6e54', x, 60, 3, 8);
        dot(c, '#3d6e54', x - 3, 62, 3, 3);
        dot(c, '#3d6e54', x + 3, 62, 3, 3);
      }
      // Giant leaves rising from both edges.
      const leaf = (x: number, len: number, lean: number) => {
        for (let y = 0; y < len; y++) {
          const t = y / len;
          const half = Math.round(Math.sin(Math.PI * Math.min(1, t * 0.9 + 0.1)) * len * 0.2);
          const cx = Math.round(x + lean * t * t);
          dot(c, '#24493a', cx - half, floor - y, half * 2 + 1, 1);
          dot(c, '#2f5a48', cx - half, floor - y, half, 1);
          dot(c, '#4a7a58', cx, floor - y);
        }
      };
      leaf(6, 92, -12);
      leaf(30, 56, 18);
      leaf(314, 98, 12);
      leaf(286, 50, -20);
    }),
  );
}

/** Everything King Karrot's arena uses that no other world or menu shows. */
function kingWorldArt(scene: Phaser.Scene) {
  kingSpriteArt(scene);
  kingTiles(scene);
  drawKingBackground(scene);
}

const BACKGROUND_LAYERS = ['sky', 'far', 'near'] as const;

/**
 * One draw per world, for every texture only that world's levels or boss use (ADR 0013). A map
 * without one throws in `useWorldArt`. Art that two worlds or a menu show belongs in `generateArt`.
 */
const WORLD_ART: Partial<Record<MapId, (scene: Phaser.Scene) => void>> = {
  desert: desertArt,
  tundra: tundraArt,
  cloud: cloudWorldArt,
  coral: coralWorldArt,
  forest: forestWorldArt,
  candy: candyWorldArt,
  king: kingWorldArt,
};

/** The two worlds the Title, menu and Controls screens show. */
export const MENU_WORLDS: readonly MapId[] = ['desert', 'tundra'];

/** The texture keys of a map's background layers, back to front. */
export function backgroundKeys(map: MapId): string[] {
  return BACKGROUND_LAYERS.map((layer) => `bg_${map}_${layer}`);
}

/** The world that owns the textures `add` is making, or undefined while drawing shared art. */
let drawingWorld: MapId | undefined;

/** How many textures each world made when it was first drawn. Draws are deterministic. */
const WORLD_TEXTURE_COUNT: Partial<Record<MapId, number>> = {};

/** The world a texture was marked with, or undefined for shared art. */
function worldOf(scene: Phaser.Scene, key: string): string | undefined {
  const world: unknown = Reflect.get(scene.textures.get(key).customData, 'world');
  return typeof world === 'string' ? world : undefined;
}

/** The resident texture keys that belong to a world, sorted. */
export function worldKeys(scene: Phaser.Scene, map: MapId): string[] {
  return scene.textures
    .getTextureKeys()
    .filter((key) => worldOf(scene, key) === map)
    .sort();
}

/**
 * Frees a texture and shrinks its canvas to 0 by 0. Safari keeps a canvas's backing store alive
 * until its size is zeroed, even after the texture is gone (ADR 0013 decision 2).
 */
function removeTexture(scene: Phaser.Scene, key: string) {
  const source = scene.textures.get(key).getSourceImage();
  scene.textures.remove(key);
  if (source instanceof HTMLCanvasElement) {
    source.width = 0;
    source.height = 0;
  }
}

/** The enemy and boss texture keys a map's levels and boss need that are not resident. */
export function missingWorldTextures(scene: Phaser.Scene, map: MapId): string[] {
  const boss = WORLD_BOSS[map];
  const keys = [...enemyTextureKeys(worldEnemyKinds(map)), `${boss}_0`, `${boss}_1`];
  if (map === FINAL_MAP) keys.push(...miniOrder([]).flatMap((m) => [`mini_${m}_0`, `mini_${m}_1`]));
  return keys.filter((key) => !scene.textures.exists(key));
}

/** Draws one world in full, marking every texture it makes as that world's. */
function drawWorld(scene: Phaser.Scene, map: MapId, draw: (scene: Phaser.Scene) => void) {
  drawingWorld = map;
  try {
    draw(scene);
  } finally {
    drawingWorld = undefined;
  }
  WORLD_TEXTURE_COUNT[map] ??= worldKeys(scene, map).length;
  if (!import.meta.env.DEV) return;
  const missing = missingWorldTextures(scene, map);
  if (missing.length)
    log.error('error', 'missing enemy textures', {
      map,
      count: missing.length,
      keys: missing.join(','),
    });
}

/**
 * Makes `maps` the only worlds with art in memory. Every texture of any other world is removed,
 * then each world in `maps` that is not fully resident is drawn in full. Call it before adding an
 * image of a world's art.
 */
export function useWorldArt(scene: Phaser.Scene, maps: readonly MapId[]) {
  const start = performance.now();
  for (const map of maps) {
    if (!WORLD_ART[map]) throw new Error(`No world art for the map "${map}"`);
  }
  let removed = 0;
  for (const key of scene.textures.getTextureKeys()) {
    const world = worldOf(scene, key);
    if (world === undefined || maps.some((map) => map === world)) continue;
    removeTexture(scene, key);
    removed++;
  }
  let drawn = 0;
  for (const map of new Set(maps)) {
    const draw = WORLD_ART[map];
    if (!draw) continue;
    const existing = worldKeys(scene, map);
    if (existing.length === WORLD_TEXTURE_COUNT[map]) continue;
    // A draw makes the whole world, so free any keys left from an earlier draw first.
    for (const key of existing) {
      removeTexture(scene, key);
      removed++;
    }
    drawWorld(scene, map, draw);
    drawn += worldKeys(scene, map).length;
  }
  log.info('scene', 'world art', {
    maps: maps.join(','),
    drawn,
    removed,
    ms: Math.round(performance.now() - start),
  });
}
