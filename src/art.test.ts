import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAP_ORDER, W, H, type MapId } from './constants';
import { log } from './log';
import {
  FakeCanvas,
  fakeScene,
  texturePixels,
  type FakeTextureManager,
} from './test-support/fake-canvas';

// A dynamic import, so the fake canvas and scene helpers above are in place before art.ts loads.
const { MENU_WORLDS, backgroundKeys, generateArt, useWorldBackgrounds } = await import('./art');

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
});

afterEach(() => {
  log.clear();
});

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

  it('draws sprites and tiles', () => {
    expect(textures.getTextureKeys().length).toBeGreaterThan(50);
  });

  it('adds every texture with create and a __BASE frame, or each sprite shows as missing', () => {
    expect(textures.created).toHaveLength(textures.getTextureKeys().length);
    for (const t of textures.textures.values()) expect(t.frames.has('__BASE'), t.name).toBe(true);
  });

  it('replaces a texture that already exists', () => {
    const before = textures.getTextureKeys().length;
    const first = textures.get('poison');

    generateArt(scene);

    expect(textures.getTextureKeys()).toHaveLength(before);
    expect(textures.get('poison')).not.toBe(first);
  });
});

describe('useWorldBackgrounds', () => {
  it.each(MAP_ORDER)('draws three full-screen layers for %s', (map) => {
    useWorldBackgrounds(scene, [map]);

    expect(backgroundNames()).toEqual(backgroundKeys(map));
    for (const name of backgroundKeys(map)) {
      const source = textures.get(name).source;
      expect([source.width, source.height], name).toEqual([W, H]);
      expect(textures.get(name).frames.has('__BASE'), name).toBe(true);
    }
  });

  it('keeps one level at the measured background pixel count', () => {
    useWorldBackgrounds(scene, ['tundra']);

    expect(texturePixels(textures)).toBe(3 * LAYER_PIXELS);
    expect(texturePixels(textures)).toBe(LEVEL_BACKGROUND_PIXELS);
  });

  it('draws the menu worlds as six layers', () => {
    useWorldBackgrounds(scene, MENU_WORLDS);

    expect(backgroundNames().sort()).toEqual(MENU_WORLDS.flatMap(backgroundKeys).sort());
    expect(backgroundNames()).toHaveLength(6);
  });

  it('frees the menu worlds when a reef level starts, and zeroes their canvases', () => {
    useWorldBackgrounds(scene, MENU_WORLDS);
    const old = MENU_WORLDS.flatMap(backgroundKeys).map((k) => textures.get(k).source);

    useWorldBackgrounds(scene, ['coral']);

    expect(backgroundNames().sort()).toEqual(backgroundKeys('coral').sort());
    expect(old).toHaveLength(6);
    for (const source of old) expect([source.width, source.height]).toEqual([0, 0]);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ maps: 'coral', drawn: 3, removed: 6 });
  });

  it('draws nothing the second time with the same maps', () => {
    useWorldBackgrounds(scene, MENU_WORLDS);
    const created = textures.created.length;

    useWorldBackgrounds(scene, MENU_WORLDS);

    expect(textures.created).toHaveLength(created);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ drawn: 0, removed: 0 });
  });

  it('keeps a shared world and draws only the missing one', () => {
    useWorldBackgrounds(scene, ['desert']);
    const desert = backgroundKeys('desert').map((k) => textures.get(k));

    useWorldBackgrounds(scene, ['desert', 'tundra']);

    expect(backgroundKeys('desert').map((k) => textures.get(k))).toEqual(desert);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ drawn: 3, removed: 0 });
  });

  it('draws a layer that was lost from a kept world', () => {
    useWorldBackgrounds(scene, ['cloud']);
    textures.remove('bg_cloud_far');

    useWorldBackgrounds(scene, ['cloud']);

    expect(backgroundNames()).toHaveLength(3);
  });

  it('removes every background when given no maps', () => {
    useWorldBackgrounds(scene, MENU_WORLDS);

    useWorldBackgrounds(scene, []);

    expect(backgroundNames()).toEqual([]);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ drawn: 0, removed: 6 });
  });

  it('draws a map once when it is listed twice', () => {
    useWorldBackgrounds(scene, ['coral', 'coral']);

    expect(backgroundNames()).toHaveLength(3);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ drawn: 3, removed: 0 });
  });

  it('redraws a partly drawn world whole and zeroes the layers it leaves behind', () => {
    useWorldBackgrounds(scene, ['coral']);
    textures.remove('bg_coral_far');
    const leftover = ['bg_coral_sky', 'bg_coral_near'].map((k) => textures.get(k).source);

    useWorldBackgrounds(scene, ['coral']);

    expect(backgroundNames().sort()).toEqual(backgroundKeys('coral').sort());
    for (const source of leftover) expect([source.width, source.height]).toEqual([0, 0]);
    expect(worldArtEntries().at(-1)?.data).toMatchObject({ drawn: 3, removed: 2 });
  });

  it('leaves sprites and tiles alone when it removes backgrounds', () => {
    generateArt(scene);
    const others = textures.getTextureKeys();
    useWorldBackgrounds(scene, ['desert']);

    useWorldBackgrounds(scene, ['coral']);

    for (const name of others) expect(textures.exists(name), name).toBe(true);
  });

  it('logs the kept maps, the counts and the time', () => {
    useWorldBackgrounds(scene, MENU_WORLDS);

    const entry = worldArtEntries().at(-1);
    expect(entry).toMatchObject({ level: 'info', cat: 'scene' });
    expect(entry?.data).toMatchObject({ maps: 'desert,tundra', drawn: 6, removed: 0 });
    expect(entry?.data?.ms).toEqual(expect.any(Number));
  });

  it('throws for a map with no drawer and changes nothing', () => {
    useWorldBackgrounds(scene, ['desert']);
    const names = backgroundNames();
    const canvases = names.map((k) => textures.get(k).source);
    const entries = log.entries().length;

    // Not a real id, so the test holds when a map without a drawer today gets one later.
    const unknownMap = 'nowhere' as MapId;
    expect(() => {
      useWorldBackgrounds(scene, ['coral', unknownMap]);
    }).toThrow(/nowhere/);

    expect(backgroundNames()).toEqual(names);
    for (const source of canvases) expect([source.width, source.height]).toEqual([W, H]);
    expect(log.entries()).toHaveLength(entries);
  });
});
