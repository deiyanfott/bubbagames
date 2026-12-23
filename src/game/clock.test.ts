import { describe, expect, it } from 'vitest';
import { GameClock } from './clock';

describe('GameClock', () => {
  it('follows the page clock while the scene keeps stepping', () => {
    const clock = new GameClock();

    expect(clock.read(1000, 16)).toBe(1000);
    expect(clock.read(1200, 16)).toBe(1200);
  });

  it('counts a pause as no time at all, apart from one frame', () => {
    const clock = new GameClock();
    clock.read(1000, 16);

    clock.resumed();

    expect(clock.read(61_000, 16)).toBe(1016);
    expect(clock.read(61_016, 16)).toBe(1032);
  });

  it('adds up pauses, such as a hidden tab while the pause menu is open', () => {
    const clock = new GameClock();
    clock.read(1000, 16);
    clock.resumed();
    clock.read(5000, 16);

    clock.resumed();
    clock.resumed();

    expect(clock.read(9000, 16)).toBe(1032);
  });

  it('keeps the page time on a first step that follows a resume', () => {
    const clock = new GameClock();

    clock.resumed();

    expect(clock.read(5000, 16)).toBe(5000);
  });

  it('never moves time forward when the gap is shorter than the frame', () => {
    const clock = new GameClock();
    clock.read(1000, 16);

    clock.resumed();

    expect(clock.read(1010, 16)).toBe(1010);
  });

  it('starts the first scene at the page time', () => {
    const clock = new GameClock();

    expect(clock.sceneStarted(5000)).toBe(5000);
    expect(clock.read(5016, 16)).toBe(5016);
  });

  it('counts a wait between two runs of the scene as no time at all', () => {
    const clock = new GameClock();
    clock.read(1000, 16);

    const atStart = clock.sceneStarted(61_000);

    expect(atStart).toBe(1000);
    expect(clock.read(61_016, 16)).toBe(1016);
  });
});
