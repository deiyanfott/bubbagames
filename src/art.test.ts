import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FINAL_MAP, MAP_ORDER, W, H, type MapId } from './constants';
import * as level from './game/level';
import { log } from './log';
import {
  FakeCanvas,
  fakeScene,
  texturePixels,
  type FakeTextureManager,
} from './test-support/fake-canvas';

// A dynamic import, so the fake canvas and scene helpers above are in place before art.ts loads.
const {
  HEROES,
  MENU_WORLDS,
  backgroundKeys,
  generateArt,
  missingWorldTextures,
  useWorldArt,
  worldKeys,
} = await import('./art');

// Lets a test add a kind from another world to one map's enemy list. Off by default.
const extraKinds = vi.hoisted(() => ({
  map: undefined as string | undefined,
  kinds: [] as string[],
}));
vi.mock('./game/level', async (importOriginal) => {
  const actual = await importOriginal<typeof level>();
  return {
    ...actual,
    worldEnemyKinds: (map: MapId) => [
      ...actual.worldEnemyKinds(map),
      ...(extraKinds.map === map ? (extraKinds.kinds as typeof actual.BOSS_SUMMONS.empress) : []),
    ],
  };
});

const LAYER_PIXELS = W * H;
/** The level background pixels measured in B1a: three 960 by 540 layers. */
const LEVEL_BACKGROUND_PIXELS = 1_555_200;

let scene: ReturnType<typeof fakeScene>['scene'];
let textures: FakeTextureManager;

beforeEach(() => {
  vi.stubGlobal('HTMLCanvasElement', FakeCanvas);
  vi.stubGlobal('document', { createElement: () => new FakeCanvas() });
  ({ scene, textures } = fakeScene());
  log.clear();
  extraKinds.map = undefined;
});

afterEach(() => {
  log.clear();
});

/** Per-world art budget besides the backgrounds (ADR 0013, W1 Budgets). */
const WORLD_ART_PIXELS = 300_000;

/** How many textures a world makes, measured from a draw on a scratch scene. */
function worldCount(map: MapId): number {
  const other = fakeScene();
  useWorldArt(other.scene, [map]);
  return worldKeys(other.scene, map).length;
}

const backgroundNames = () => textures.getTextureKeys().filter((k) => k.startsWith('bg_'));
const worldArtEntries = () => log.entries().filter((e) => e.msg === 'world art');

describe('backgroundKeys', () => {
  it('lists the sky, far and near layers of a map, back to front', () => {
    expect(backgroundKeys('coral')).toEqual(['bg_coral_sky', 'bg_coral_far', 'bg_coral_near']);
  });
});

describe('generateArt', () => {
  beforeEach(() => {
    generateArt(scene);
  });

  it('adds no background, so a world pays for its sky only when it is shown', () => {
    expect(backgroundNames()).toEqual([]);
  });

  it('draws exactly the shared art listed in ADR 0013 (Shared row)', () => {
    const heroes = Object.keys(HEROES).flatMap((id) => [`${id}_0`, `${id}_1`, `${id}_big`]);
    const fixed = [
      ...['pw_pink', 'pw_blue', 'pw_gold', 'pw_rainbow', 'flag_off', 'flag_on', 'gate', 'totem'],
      ...['shadow', 'poof', 'boom', 'fish', 'gift', 'sparkle', 'bubble', 'wave', 'bite', 'tidal'],
    ];
    expect(textures.getTextureKeys().sort()).toEqual([...heroes, ...fixed].sort());
  });

  it('adds every texture with create and a __BASE frame, or each sprite shows as missing', () => {
    expect(textures.created).toHaveLength(textures.getTextureKeys().length);
    for (const t of textures.textures.values()) expect(t.frames.has('__BASE'), t.name).toBe(true);
  });

  it('replaces a texture that already exists', () => {
    const before = textures.getTextureKeys().length;
    const first = textures.get('gate');

    generateArt(scene);

    expect(textures.getTextureKeys()).toHaveLength(before);
    expect(textures.get('gate')).not.toBe(first);
  });
});

describe('useWorldArt', () => {
  it.each(MAP_ORDER)('draws three full-screen layers for %s', (map) => {
    useWorldArt(scene, [map]);

    expect(backgroundNames()).toEqual(backgroundKeys(map));
    for (const name of backgroundKeys(map)) {
      const source = textures.get(name).source;
      expect([source.width, source.height], name).toEqual([W, H]);
      expect(textures.get(name).frames.has('__BASE'), name).toBe(true);
    }
  });

  it('keeps one level at the measured background pixel count', () => {
    useWorldArt(scene, ['tundra']);

    const backgroundPixels = backgroundKeys('tundra')
      .map((k) => textures.get(k).source)
      .reduce((sum, source) => sum + source.width * source.height, 0);
    expect(backgroundPixels).toBe(3 * LAYER_PIXELS);
    expect(backgroundPixels).toBe(LEVEL_BACKGROUND_PIXELS);
    expect(texturePixels(textures)).toBeGreaterThan(backgroundPixels);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ drawn: worldCount('tundra') });
  });

  it('draws the menu worlds as six layers', () => {
    useWorldArt(scene, MENU_WORLDS);

    expect(backgroundNames().sort()).toEqual(MENU_WORLDS.flatMap(backgroundKeys).sort());
    expect(backgroundNames()).toHaveLength(6);
  });

  it('frees the menu worlds when a reef level starts, and zeroes their canvases', () => {
    useWorldArt(scene, MENU_WORLDS);
    const old = MENU_WORLDS.flatMap(backgroundKeys).map((k) => textures.get(k).source);

    useWorldArt(scene, ['coral']);

    expect(backgroundNames().sort()).toEqual(backgroundKeys('coral').sort());
    expect(old).toHaveLength(6);
    for (const source of old) expect([source.width, source.height]).toEqual([0, 0]);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({
      maps: 'coral',
      drawn: worldCount('coral'),
      removed: worldCount('desert') + worldCount('tundra'),
    });
  });

  it('draws nothing the second time with the same maps', () => {
    useWorldArt(scene, MENU_WORLDS);
    const created = textures.created.length;

    useWorldArt(scene, MENU_WORLDS);

    expect(textures.created).toHaveLength(created);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ drawn: 0, removed: 0 });
  });

  it('keeps a shared world and draws only the missing one', () => {
    useWorldArt(scene, ['desert']);
    const desert = backgroundKeys('desert').map((k) => textures.get(k));

    useWorldArt(scene, ['desert', 'tundra']);

    expect(backgroundKeys('desert').map((k) => textures.get(k))).toEqual(desert);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({
      drawn: worldCount('tundra'),
      removed: 0,
    });
  });

  it('draws a layer that was lost from a kept world', () => {
    useWorldArt(scene, ['cloud']);
    textures.remove('bg_cloud_far');

    useWorldArt(scene, ['cloud']);

    expect(backgroundNames()).toHaveLength(3);
  });

  it('removes every background when given no maps', () => {
    useWorldArt(scene, MENU_WORLDS);

    useWorldArt(scene, []);

    expect(backgroundNames()).toEqual([]);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({
      drawn: 0,
      removed: worldCount('desert') + worldCount('tundra'),
    });
    expect(textures.getTextureKeys()).toEqual([]);
  });

  it('draws a map once when it is listed twice', () => {
    useWorldArt(scene, ['coral', 'coral']);

    expect(backgroundNames()).toHaveLength(3);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({
      drawn: worldCount('coral'),
      removed: 0,
    });
  });

  it('redraws a partly drawn world whole and zeroes the layers it leaves behind', () => {
    useWorldArt(scene, ['coral']);
    textures.remove('bg_coral_far');
    const leftover = ['bg_coral_sky', 'bg_coral_near'].map((k) => textures.get(k).source);

    useWorldArt(scene, ['coral']);

    expect(backgroundNames().sort()).toEqual(backgroundKeys('coral').sort());
    for (const source of leftover) expect([source.width, source.height]).toEqual([0, 0]);
    // The two layers left behind and the rest of the world are removed, then all are drawn again.
    expect(worldArtEntries().at(-1)?.data).toMatchObject({
      drawn: worldCount('coral'),
      removed: worldCount('coral') - 1,
    });
  });

  it('leaves sprites and tiles alone when it removes backgrounds', () => {
    generateArt(scene);
    const others = textures.getTextureKeys();
    useWorldArt(scene, ['desert']);

    useWorldArt(scene, ['coral']);

    for (const name of others) expect(textures.exists(name), name).toBe(true);
  });

  it('logs the kept maps, the counts and the time', () => {
    useWorldArt(scene, MENU_WORLDS);

    const entry = worldArtEntries().at(-1);
    expect(entry).toMatchObject({ level: 'info', cat: 'scene' });
    expect(entry?.data).toMatchObject({
      maps: 'desert,tundra',
      drawn: worldCount('desert') + worldCount('tundra'),
      removed: 0,
    });
    expect(entry?.data?.ms).toEqual(expect.any(Number));
  });

  it('throws for a map with no drawer and changes nothing', () => {
    useWorldArt(scene, ['desert']);
    const names = backgroundNames();
    const canvases = names.map((k) => textures.get(k).source);
    const entries = log.entries().length;

    // Not a real id, so the test holds when a map without a drawer today gets one later.
    const unknownMap = 'nowhere' as MapId;
    expect(() => {
      useWorldArt(scene, ['coral', unknownMap]);
    }).toThrow(/nowhere/);

    expect(backgroundNames()).toEqual(names);
    for (const source of canvases) expect([source.width, source.height]).toEqual([W, H]);
    expect(log.entries()).toHaveLength(entries);
  });
});

describe('per-world ownership', () => {
  const drawnBy = (map: MapId) => {
    const other = fakeScene();
    useWorldArt(other.scene, [map]);
    return worldKeys(other.scene, map);
  };
  const sharedKeys = () => {
    const other = fakeScene();
    generateArt(other.scene);
    return other.textures.getTextureKeys();
  };

  it.each(MAP_ORDER)('%s marks every texture it draws and no shared one', (map) => {
    useWorldArt(scene, [map]);
    generateArt(scene);

    expect(worldKeys(scene, map).length).toBeGreaterThan(3);
    for (const key of sharedKeys()) {
      expect(Reflect.get(textures.get(key).customData, 'world'), key).toBeUndefined();
    }
  });

  it('generateArt draws no texture that a world owns', () => {
    const shared = new Set(sharedKeys());

    for (const map of MAP_ORDER) {
      for (const key of drawnBy(map)) expect(shared.has(key), `${map} ${key}`).toBe(false);
    }
    generateArt(scene);
    for (const map of MAP_ORDER) expect(missingWorldTextures(scene, map).length).toBeGreaterThan(0);
  });

  it.each(MAP_ORDER)('%s draws the enemy and boss textures its levels and boss use', (map) => {
    generateArt(scene);
    useWorldArt(scene, [map]);

    expect(missingWorldTextures(scene, map)).toEqual([]);
  });

  it('no texture key belongs to two worlds or to a world and the shared art', () => {
    const owners = new Map<string, string>();
    for (const key of sharedKeys()) owners.set(key, 'shared');

    for (const map of MAP_ORDER) {
      for (const key of drawnBy(map)) {
        expect(owners.get(key), `${key} in ${map}`).toBeUndefined();
        owners.set(key, map);
      }
    }
  });

  it.each(MAP_ORDER)('%s draws at most 300,000 px besides its backgrounds', (map) => {
    generateArt(scene);
    useWorldArt(scene, [map]);

    const pixels = worldKeys(scene, map)
      .filter((key) => !key.startsWith('bg_'))
      .map((key) => textures.get(key).source)
      .reduce((sum, source) => sum + source.width * source.height, 0);
    expect(pixels).toBeGreaterThan(0);
    expect(pixels).toBeLessThanOrEqual(WORLD_ART_PIXELS);
  });

  it('a world draw that adds a shared key throws, naming the key', () => {
    const first = drawnBy('desert')[0];
    // An unmarked texture under a key the Desert draw makes stands in for shared art.
    textures.create(first, new FakeCanvas());

    expect(() => {
      useWorldArt(scene, ['desert']);
    }).toThrow(new RegExp(first));
  });

  it('switching worlds removes every texture of the old worlds and zeroes their canvases', () => {
    useWorldArt(scene, ['desert', 'cloud']);
    const old = [...worldKeys(scene, 'desert'), ...worldKeys(scene, 'cloud')];
    const sources = old.map((k) => textures.get(k).source);

    useWorldArt(scene, ['coral']);

    for (const key of old) expect(textures.exists(key), key).toBe(false);
    expect(sources.length).toBe(worldCount('desert') + worldCount('cloud'));
    for (const source of sources) expect([source.width, source.height]).toEqual([0, 0]);
    expect(worldKeys(scene, 'coral')).toHaveLength(worldCount('coral'));
  });

  it('a second call with the same worlds draws nothing', () => {
    useWorldArt(scene, ['tundra']);
    const created = textures.created.length;

    useWorldArt(scene, ['tundra']);

    expect(textures.created).toHaveLength(created);
  });

  it('a world with one texture removed is drawn again in full', () => {
    useWorldArt(scene, ['tundra']);
    const keys = worldKeys(scene, 'tundra');
    textures.remove(keys.find((k) => !k.startsWith('bg_')) ?? '');

    useWorldArt(scene, ['tundra']);

    expect(worldKeys(scene, 'tundra')).toEqual(keys);
  });

  it('a Desert draw that adds a key marked for Tundra throws, naming the key', () => {
    const probe = fakeScene();
    useWorldArt(probe.scene, ['desert']);
    const key = worldKeys(probe.scene, 'desert')[0];
    textures.create(key, new FakeCanvas()).customData = { world: 'tundra' };

    // Tundra stays listed so the old-world sweep keeps the marked key until Desert draws.
    expect(() => {
      useWorldArt(scene, ['desert', 'tundra']);
    }).toThrow(new RegExp(key));
  });

  it('leaves no shared key marked after a draw that throws', () => {
    const probe = fakeScene();
    useWorldArt(probe.scene, ['desert']);
    textures.create(worldKeys(probe.scene, 'desert')[0], new FakeCanvas());
    expect(() => {
      useWorldArt(scene, ['desert']);
    }).toThrow();

    generateArt(scene);

    for (const key of sharedKeys()) {
      expect(Reflect.get(textures.get(key).customData, 'world'), key).toBeUndefined();
    }
  });

  it.each(MAP_ORDER)('generateArt alone leaves every enemy and boss key of %s missing', (map) => {
    generateArt(scene);

    const boss = level.WORLD_BOSS[map];
    const expected = [
      ...level.enemyTextureKeys(level.worldEnemyKinds(map)),
      `${boss}_0`,
      `${boss}_1`,
    ];
    expect(missingWorldTextures(scene, map)).toEqual(expected);
    expect(expected.length).toBeGreaterThan(0);
  });

  it('logs one error naming the keys when a world misses an enemy texture', () => {
    extraKinds.map = 'desert';
    extraKinds.kinds = ['eel'];

    useWorldArt(scene, ['desert']);

    const errors = log.entries().filter((e) => e.level === 'error');
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ msg: 'missing enemy textures' });
    expect(errors[0].data).toEqual({ map: 'desert', count: 2, keys: 'eel_0,eel_1' });
  });

  it('a map with no world art throws', () => {
    // Not a MapId on purpose: every real map has a drawer, so this id stays unknown for good.
    const unknownMap = 'moon' as MapId;
    expect(() => {
      useWorldArt(scene, [unknownMap]);
    }).toThrow(/moon/);
  });
});

describe('Mossvine Wilds art', () => {
  it('draws every enemy, the boss, the shots and the three backgrounds', () => {
    useWorldArt(scene, ['forest']);

    const keys = worldKeys(scene, 'forest');
    for (const kind of [
      'flytrap',
      'branch',
      'fireant',
      'mosquito',
      'boulder',
      'chimp',
      'evilfairy',
      'baboon',
    ])
      expect(keys, kind).toEqual(expect.arrayContaining([`${kind}_0`, `${kind}_1`]));
    expect(keys).toEqual(
      expect.arrayContaining([
        'rock',
        'quake',
        'thornbolt',
        'branchfall',
        ...backgroundKeys('forest'),
      ]),
    );
  });

  it('reuses neither the hero fairy keys nor the Tundra boulder shot key', () => {
    generateArt(scene);
    useWorldArt(scene, ['forest', 'tundra']);

    const forest = worldKeys(scene, 'forest');
    expect(forest).not.toContain('fairy_0');
    expect(forest).not.toContain('fairy_1');
    expect(forest).not.toContain('boulder');
    expect(worldKeys(scene, 'tundra')).toContain('boulder');
    expect(Reflect.get(textures.get('fairy_0').customData, 'world')).toBeUndefined();
  });
});

describe('Sugarplum Peaks art', () => {
  it('draws the tiles, the exit and the three backgrounds', () => {
    useWorldArt(scene, ['candy']);

    expect(worldKeys(scene, 'candy')).toEqual(
      expect.arrayContaining([
        'candy_top',
        'candy_fill',
        'caramel',
        'plat_candy',
        'exit_candy',
        'creamblob',
        'peppermint',
        ...backgroundKeys('candy'),
      ]),
    );
  });
});

describe("King Karrot's world art", () => {
  const minis = ['lavaboss', 'queen', 'stormking', 'empress', 'baboon', 'nutcracker'];
  const miniShots = ['lavaball', 'bullet', 'bolt', 'shock', 'rock', 'quake', 'walnut'];
  const kingKeys = [
    ...backgroundKeys(FINAL_MAP),
    ...['king_top', 'king_fill', 'plat_king', 'karrot_0', 'karrot_1'],
    ...minis.flatMap((boss) => [`mini_${boss}_0`, `mini_${boss}_1`]),
    ...miniShots.map((shot) => `mini_${shot}`),
    ...['babycarrot', 'root', 'soilwave', 'leafshield', 'pw_heal', 'pw_fullheal', 'pw_silver'],
  ];
  const size = (key: string) => {
    const { width, height } = textures.get(key).source;
    return [width, height];
  };

  it('keeps his frames, tiles, backgrounds, minis, shots and power-ups resident', () => {
    useWorldArt(scene, [FINAL_MAP]);

    expect(worldKeys(scene, FINAL_MAP)).toEqual([...kingKeys].sort());
    expect(missingWorldTextures(scene, FINAL_MAP)).toEqual([]);
  });

  it('draws at most 300,000 px besides his backgrounds', () => {
    useWorldArt(scene, [FINAL_MAP]);

    const pixels = kingKeys
      .filter((key) => !key.startsWith('bg_'))
      .map((key) => size(key))
      .reduce((sum, [width, height]) => sum + width * height, 0);
    expect(pixels).toBeLessThanOrEqual(WORLD_ART_PIXELS);
  });

  it('shares no key with another world or the shared art', () => {
    const taken = new Set<string>();
    for (const map of MAP_ORDER) {
      const other = fakeScene();
      generateArt(other.scene);
      useWorldArt(other.scene, [map]);
      for (const key of other.textures.getTextureKeys()) taken.add(key);
    }

    expect(kingKeys.filter((key) => taken.has(key))).toEqual([]);
  });

  it('draws each mini boss at half the size of its world boss', () => {
    const full = fakeScene();
    useWorldArt(full.scene, MAP_ORDER);
    useWorldArt(scene, [FINAL_MAP]);

    for (const boss of minis)
      for (const frame of [0, 1]) {
        const big = full.textures.get(`${boss}_${frame}`).source;
        expect(size(`mini_${boss}_${frame}`), boss).toEqual([big.width / 2, big.height / 2]);
      }
  });

  it('draws each mini shot the size of its world shot', () => {
    const full = fakeScene();
    useWorldArt(full.scene, MAP_ORDER);
    useWorldArt(scene, [FINAL_MAP]);

    for (const shot of miniShots) {
      const world = full.textures.get(shot).source;
      expect(size(`mini_${shot}`), shot).toEqual([world.width, world.height]);
    }
  });
});
