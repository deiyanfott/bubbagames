// Per-world backgrounds on a phone in touch mode (ADR 0013, B1). The same rule as the desktop
// journeys in world-art.spec.ts: a level holds only its world's backgrounds and no texture is
// missing.
import { expect, test } from '@playwright/test';
import {
  backgroundKeys,
  clearStorage,
  missingTextures,
  openTouchGame,
  texturePixels,
  waitForScene,
  worldKeys,
  WORLD_BACKGROUND_PIXELS,
} from './helpers';

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('a reef level on a phone holds only the coral backgrounds', async ({ page }) => {
  await openTouchGame(page, '?map=coral&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');

  expect(await backgroundKeys(page)).toEqual(worldKeys('coral'));
  expect(await missingTextures(page)).toEqual([]);
  expect((await texturePixels(page)).backgrounds).toBe(WORLD_BACKGROUND_PIXELS);
});
