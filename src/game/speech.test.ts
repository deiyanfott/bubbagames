import { describe, expect, it, vi } from 'vitest';
import {
  BOSS_SPEECH,
  BossSpeech,
  LINE_GAP_MS,
  linePlace,
  nextLineIndex,
  type SpeechPlan,
} from './speech';

// Phaser needs a browser, and bosses.ts loads it. Only the move queues are read here.
vi.mock('phaser', async () => ({
  default: (await import('../test-support/fake-boss-host')).fakePhaser,
}));
const { BOSS_QUEUES } = await import('./bosses');

const PLAN: SpeechPlan = { move: 'walk', lines: ['A', 'B', 'C'], firstAfterMs: 0 };
/** The first of the lines still allowed, and the last of them. */
const FIRST = () => 0;
const LAST = () => 0.999;

describe('boss lines', () => {
  const plans = Object.entries(BOSS_SPEECH) as [keyof typeof BOSS_QUEUES, SpeechPlan][];

  it('gives lines to every boss but the Nutcracker, who only shouts', () => {
    const silent = Object.keys(BOSS_QUEUES).filter((k) => !(k in BOSS_SPEECH));

    expect(silent).toEqual(['nutcracker']);
  });

  it.each(plans)('%s has 4 to 6 different short lines in plain upper case', (_kind, plan) => {
    expect(plan.lines.length).toBeGreaterThanOrEqual(4);
    expect(plan.lines.length).toBeLessThanOrEqual(6);
    expect(new Set(plan.lines).size).toBe(plan.lines.length);
    for (const line of plan.lines) {
      expect(line).toMatch(/^[A-Z ,:?']{1,24}$/);
      // Boss names are never shortened.
      expect(line).not.toMatch(/\b(KING|KARROT|BABOON|NUTCRACKER)\b/);
    }
  });

  it.each(plans)('%s speaks on a move in his own queue', (kind, plan) => {
    expect(BOSS_QUEUES[kind]).toContain(plan.move);
  });
});

describe('nextLineIndex', () => {
  const picks = (last: number) =>
    [0, 0.2, 0.3, 0.45, 0.6, 0.7, 0.9, 0.999].map((r) => nextLineIndex(4, last, () => r));

  it('can start with any line', () => {
    expect(new Set(picks(-1))).toEqual(new Set([0, 1, 2, 3]));
  });

  it.each([
    [0, [1, 2, 3]],
    [2, [0, 1, 3]],
    [3, [0, 1, 2]],
  ])('after line %i picks every other line and never that one', (last, others) => {
    expect(new Set(picks(last))).toEqual(new Set(others));
  });

  it('uses Math.random when no source is given', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.999);

    expect(nextLineIndex(4, -1)).toBe(3);

    random.mockRestore();
  });
});

describe('BossSpeech', () => {
  it('speaks only on his speaking move', () => {
    const speech = new BossSpeech(PLAN, 0, FIRST);

    expect(speech.onMove('throw', 100)).toBeUndefined();
    expect(speech.onMove('walk', 200)).toBe('A');
  });

  it('waits 6 s from the start of one line to the next, and says another one', () => {
    const speech = new BossSpeech(PLAN, 0, LAST);
    const first = speech.onMove('walk', 1000);

    expect(speech.onMove('walk', 1000 + LINE_GAP_MS - 1)).toBeUndefined();
    const second = speech.onMove('walk', 1000 + LINE_GAP_MS);

    expect([first, second]).toEqual(['C', 'B']);
  });

  it('stays quiet after spawning for as long as his plan says', () => {
    const speech = new BossSpeech({ ...PLAN, firstAfterMs: 2500 }, 1000, FIRST);

    expect(speech.onMove('walk', 3499)).toBeUndefined();
    expect(speech.onMove('walk', 3500)).toBe('A');
  });

  it('starts the wait again when he is held', () => {
    const speech = new BossSpeech(PLAN, 0, FIRST);
    speech.onMove('walk', 0);

    speech.hold(5000);

    expect(speech.onMove('walk', 5000 + LINE_GAP_MS - 1)).toBeUndefined();
    expect(speech.onMove('walk', 5000 + LINE_GAP_MS)).toBe('B');
  });

  it('picks with Math.random when no source is given', () => {
    expect(PLAN.lines).toContain(new BossSpeech(PLAN, 0).onMove('walk', 0));
  });
});

describe('linePlace', () => {
  it.each([
    ['in the open, over the boss', 480, 216, { x: 480, y: 216 }],
    ['by the left wall', 40, 216, { x: 108, y: 216 }],
    ['by the right wall', 940, 216, { x: 852, y: 216 }],
    ['under the boss bar', 480, 60, { x: 480, y: 128 }],
  ])('keeps a 200 px line on the screen: %s', (_case, x, y, place) => {
    expect(linePlace(x, y, 200, 960)).toEqual(place);
  });
});
