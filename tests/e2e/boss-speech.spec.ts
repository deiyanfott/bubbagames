// Random boss lines (docs/spec/game-design.md, Boss speech). The line is random and the moment is
// not, so every check holds for any line. The Nutcracker's shout is checked in candy.spec.ts and a
// phone's layout in touch-king.spec.ts.
import type { Page } from '@playwright/test';
import { W } from '../../src/constants';
import { BOSS_SPEECH } from '../../src/game/speech';
import { expect, test } from './fixtures';
import {
  BOSS_CYCLE_WAIT_MS,
  clearStorage,
  openGame,
  recordSpeech,
  spokenLines,
  waitForLine,
  waitForScene,
  waitGameMs,
} from './helpers';
import {
  beatMini,
  installScene,
  keepSafe,
  seedKing,
  waitForLog,
  type KingBoss,
  type KingScene,
} from './king-helpers';

/** Runs in the page (see `installScene`). */
declare function scene(): Omit<KingScene, 'boss'> & {
  nextSpawn: number;
  boss?: KingBoss & { speech: { visible: boolean } };
};

/** The bottom of the boss's health bar. */
const BOSS_BAR_BOTTOM_Y = 77;

test.beforeEach(async ({ page }) => {
  await installScene(page);
  await clearStorage(page);
});

/** Starts a boss fight with a safe hero and no other enemies on their way. */
async function openFight(page: Page, map: string) {
  await openGame(page, `?map=${map}&level=6&char=fairy&diff=easy`);
  await waitForScene(page, 'Game');
  await keepSafe(page);
  await page.evaluate(() => {
    scene().nextSpawn = Number.POSITIVE_INFINITY;
  });
  await recordSpeech(page);
}

/**
 * Arms one action for the next frame in which he speaks, and notes how many lines he had begun by
 * then. The game runs it, because a slow page answers too late to act during a line. His first line
 * can be over before a slow page has set this up, so the journeys count from the action.
 */
async function onNextLine(page: Page, action: 'lose a life' | 'start a phase') {
  await page.evaluate((what) => {
    const g = scene();
    let done = false;
    g.events.on('postupdate', () => {
      if (done || !g.boss?.speech.visible) return;
      done = true;
      const w = window as unknown as { __spoken: unknown[]; __begun: number; __stayed: boolean };
      w.__begun = w.__spoken.length;
      if (what === 'lose a life') g.loseLife('boss');
      else g.boss.takeDamage(999);
      w.__stayed = g.boss.speech.visible;
    });
  }, action);
}

/** The lines from the one the action cut short. */
async function linesFromAction(page: Page) {
  const begun = await page.evaluate(() => (window as unknown as { __begun: number }).__begun);
  return (await spokenLines(page)).slice(begun - 1);
}

/** Whether the line was still showing straight after the action, in the same frame. */
async function lineStayed(page: Page) {
  return page.evaluate(() => (window as unknown as { __stayed: boolean }).__stayed);
}

for (const [map, kind] of [
  ['desert', 'lavaboss'],
  ['tundra', 'queen'],
  ['cloud', 'stormking'],
  ['coral', 'empress'],
  ['forest', 'baboon'],
] as const) {
  test(`the ${map} boss says one of his lines on his speaking move`, async ({ page }) => {
    await openFight(page, map);

    await waitForLine(page);

    const plan = BOSS_SPEECH[kind];
    const [line] = await spokenLines(page);
    expect(plan?.lines).toContain(line.text);
    expect(line.moves).toEqual([plan?.move]);
    expect(line.left).toBeGreaterThanOrEqual(0);
    expect(line.right).toBeLessThanOrEqual(W);
    expect(line.top).toBeGreaterThan(BOSS_BAR_BOTTOM_Y);
    // White, in front of the boss (depth 4) and behind the hero (5).
    expect(line.color).toBe('#ffffff');
    expect(line.depth).toBeGreaterThan(4);
    expect(line.depth).toBeLessThan(5);
  });
}

test('a line goes as the hero loses a life, and the boss stays quiet until after the respawn', async ({
  page,
}) => {
  await openFight(page, 'desert');
  // Set-up shortcut: the hero loses the life at once, whatever the hero's health.
  await onNextLine(page, 'lose a life');

  await waitForLog(page, 'life', 'respawn', {}, BOSS_CYCLE_WAIT_MS);
  await waitGameMs(page, 1500);

  const spoken = await linesFromAction(page);
  expect(await lineStayed(page)).toBe(false);
  expect(spoken).toHaveLength(1);
  expect(spoken[0].over).toBe(true);
});

test("King Karrot's line goes when a phase starts, and he says none behind his shield", async ({
  page,
}) => {
  await seedKing(page);
  await openGame(page, '?map=king&char=fairy&diff=easy');
  await waitForScene(page, 'Game');
  await keepSafe(page);
  await recordSpeech(page);
  await onNextLine(page, 'start a phase');

  await waitForLog(page, 'king', 'phase start', { phase: 1 }, BOSS_CYCLE_WAIT_MS);
  // Longer than the gap between two lines, so a line could show if he were not shielded.
  await waitGameMs(page, 6500);
  const whileShielded = await linesFromAction(page);
  await beatMini(page, 1);

  expect(await lineStayed(page)).toBe(false);
  expect(whileShielded).toHaveLength(1);
  expect(whileShielded[0]).toMatchObject({ moves: ['volley'], over: true });
  await page.waitForFunction(
    () => {
      const w = window as unknown as { __spoken: unknown[]; __begun: number };
      return w.__spoken.length > w.__begun;
    },
    undefined,
    { timeout: BOSS_CYCLE_WAIT_MS, polling: 'raf' },
  );
});
