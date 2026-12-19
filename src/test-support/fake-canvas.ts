// A stand-in for the browser canvas and Phaser's texture manager, so the art code runs in Node.
// The 2D context accepts every call and draws nothing. Canvases keep their size, so tests can
// check the pixel size of each texture and that a freed canvas shrinks to zero.
import type Phaser from 'phaser';

/** A canvas with a size and a context that ignores every draw call. */
export class FakeCanvas {
  width = 0;
  height = 0;

  getContext(kind: string) {
    if (kind !== '2d') return null;
    // Property writes (fillStyle) and method calls (fillRect, drawImage) are both no-ops.
    return new Proxy({}, { get: () => () => undefined, set: () => true });
  }
}

/** A texture the way the fake manager holds it: a source canvas and the frames added to it. */
export interface FakeTexture {
  name: string;
  source: FakeCanvas;
  frames: Set<string>;
  /** Where `src/art.ts` marks the owning world, as on Phaser's `Texture#customData`. */
  customData: object;
  add: (frame: string) => void;
  getSourceImage: () => FakeCanvas;
}

/** The part of Phaser's texture manager that `src/art.ts` uses. */
export class FakeTextureManager {
  readonly textures = new Map<string, FakeTexture>();
  /** Names added with `create`. Phaser's `addCanvas` would copy the pixels, so art must not use it. */
  readonly created: string[] = [];

  exists(name: string) {
    return this.textures.has(name);
  }

  getTextureKeys() {
    return [...this.textures.keys()];
  }

  get(name: string): FakeTexture {
    const texture = this.textures.get(name);
    if (!texture) throw new Error(`No texture "${name}"`);
    return texture;
  }

  create(name: string, source: FakeCanvas) {
    if (this.textures.has(name)) throw new Error(`Texture "${name}" already exists`);
    const frames = new Set<string>();
    const texture: FakeTexture = {
      name,
      source,
      frames,
      customData: {},
      add: (frame) => frames.add(frame),
      getSourceImage: () => source,
    };
    this.textures.set(name, texture);
    this.created.push(name);
    return texture;
  }

  /** Calling it fails a test, because it copies the pixels and doubles texture memory. */
  addCanvas(): never {
    throw new Error('addCanvas copies the pixels, use create');
  }

  remove(name: string) {
    this.textures.delete(name);
    return this;
  }
}

/** A scene with only a texture manager, typed as the Phaser scene the art code takes. */
export function fakeScene(): { scene: Phaser.Scene; textures: FakeTextureManager } {
  const textures = new FakeTextureManager();
  return { scene: { textures } as unknown as Phaser.Scene, textures };
}

/** Pixels of every texture that still has a canvas. */
export function texturePixels(textures: FakeTextureManager): number {
  let total = 0;
  for (const t of textures.textures.values()) total += t.source.width * t.source.height;
  return total;
}
