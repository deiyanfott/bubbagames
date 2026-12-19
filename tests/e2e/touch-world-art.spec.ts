// Per-world backgrounds on a phone in touch mode (ADR 0013, B1). The same rule as the desktop
// journeys in world-art.spec.ts: a level holds only its world's backgrounds and no texture is
// missing.
import { expect, test } from '@playwright/test';
import {
  backgroundKeys,
  bgKeys,
  clearStorage,
  missingTextures,
  openTouchGame,
  texturePixels,
  waitForScene,
  WORLD_BACKGROUND_PIXELS,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('a reef level on a phone holds only the coral backgrounds', async ({ page }) => {
  await openTouchGame(page, '?map=coral&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  expect(await backgroundKeys(page)).toEqual(bgKeys('coral'));
  expect(await missingTextures(page)).toEqual([]);
  const pixels = await texturePixels(page);
  expect(pixels.backgrounds).toBe(WORLD_BACKGROUND_PIXELS);
  expect(pixels.worlds).toEqual(['coral']);
});
