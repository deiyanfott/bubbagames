// A Sugarplum Peaks level 1 run on a phone (ADR 0012, Sugarplum Peaks build plan step 6): the
// joystick walks the hero to the totem and its puzzle opens. Runs on the phone held sideways. The
// upright phone uses the same code with the screen turned, which touch.spec.ts already covers.
import { expect, test } from './fixtures';
import { clearStorage, openTouchGame, waitForScene } from './helpers';
import { Fingers, PAD, standBeforeBlocker, waitForBlocker } from './touch-helpers';

interface Runner {
  player: { x: number; setPosition: (x: number, y: number) => void };
  def: {
    totemX: number;
    pits: { x: number; w: number }[];
    statics: { x: number }[];
  };
  invulnUntil: number;
  nextSpawn: number;
  time: { now: number };
}

test.beforeEach(async ({ page }) => {
  await clearStorage(page);
});

test('on Sugarplum Peaks the joystick walks a hero from the last obstacle to the totem', async ({
  page,
}, info) => {
  test.skip(
    info.project.name !== 'phone-landscape',
    'one orientation is enough for a walking journey',
  );
  await openTouchGame(page, '?map=candy&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  // Set-up shortcut: no spawns or hits, and the hero just past the last caramel pit and candy cane
  // before the totem, so the run needs no jump. Reaching that point is not what this journey checks.
  await page.evaluate(() => {
    const g = window.__game.scene.getScene('Game') as unknown as Runner;
    g.nextSpawn = Number.POSITIVE_INFINITY;
    g.invulnUntil = g.time.now + 99_999;
    const before = (x: number) => x < g.def.totemX;
    const edges = [
      ...g.def.pits.map((p) => p.x + p.w),
      ...g.def.statics.map((s) => s.x + 60),
    ].filter(before);
    g.player.setPosition(Math.max(0, ...edges) + 60, 300);
  });
  await page.waitForFunction(
    () => {
      const g = window.__game.scene.getScene('Game') as unknown as {
        player: { body: { blocked: { down: boolean } } };
      };
      return g.player.body.blocked.down;
    },
    undefined,
    { timeout: 20_000, polling: 'raf' },
  );

  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await waitForScene(page, 'Puzzle');
  await fingers.up(1);
  expect(await page.evaluate(() => window.__game.scene.isActive('Puzzle'))).toBe(true);
});

test('on Sugarplum Peaks a tap to jump takes a hero held at a candy cane over it', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'phone-landscape', 'one orientation is enough for a jump');
  await openTouchGame(page, '?map=candy&level=1&char=ant&diff=easy');
  await waitForScene(page, 'Game');
  const fingers = await Fingers.on(page);
  await standBeforeBlocker(page, 'candycane');

  // The joystick alone gets the hero as far as the candy cane.
  await fingers.down(1, PAD.joystick.x, PAD.joystick.y);
  await fingers.move(1, PAD.joystick.x + 60, PAD.joystick.y);
  await waitForBlocker(page, 'candycane', 'at');
  // A second finger jumps while the first keeps steering. It stays down for a full jump.
  await fingers.down(2, PAD.openSky.x, PAD.openSky.y);
  await waitForBlocker(page, 'candycane', 'past');
  await fingers.up(2);
  await fingers.up(1);
});
