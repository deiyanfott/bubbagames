import { describe, expect, it } from 'vitest';
import { closeOpenMove, PHYSICS_STEP_MS, StepMeter, stepsTimedOut } from './steps';

describe('stepsTimedOut', () => {
  it('ends a 3000 ms move after 181 steps and not after 179', () => {
    expect(stepsTimedOut(179, 3000)).toBe(false);
    expect(stepsTimedOut(181, 3000)).toBe(true);
  });

  it('ends a 1000 ms move after 61 steps and not after 59', () => {
    expect(stepsTimedOut(59, 1000)).toBe(false);
    expect(stepsTimedOut(62, 1000)).toBe(true);
  });

  it('counts one step as a 60th of a second', () => {
    expect(PHYSICS_STEP_MS).toBeCloseTo(16.67, 2);
  });
});

describe('closeOpenMove', () => {
  it('runs the end callback for an open move', () => {
    let ended = 0;
    closeOpenMove(true, () => {
      ended += 1;
    });
    expect(ended).toBe(1);
  });

  it('leaves a closed move alone', () => {
    let ended = 0;
    closeOpenMove(false, () => {
      ended += 1;
    });
    expect(ended).toBe(0);
  });
});

describe('StepMeter', () => {
  it('reports the steps since the last call', () => {
    const meter = new StepMeter(10);

    expect(meter.take(10)).toBe(0);
    expect(meter.take(11)).toBe(1);
    expect(meter.take(13)).toBe(2);
  });

  it('counts a 120 Hz run by steps, not by updates', () => {
    const meter = new StepMeter(0);
    let steps = 0;
    // 240 updates at 120 Hz is 2 s, and Arcade ran 120 steps in that time.
    for (let update = 1; update <= 240; update++) steps += meter.take(Math.floor(update / 2));

    expect(steps).toBe(120);
    expect(stepsTimedOut(steps, 1000)).toBe(true);
    expect(stepsTimedOut(steps, 2100)).toBe(false);
  });

  it('does not count steps that ran before the sprite was made', () => {
    const meter = new StepMeter(500);

    expect(meter.take(502)).toBe(2);
  });
});
