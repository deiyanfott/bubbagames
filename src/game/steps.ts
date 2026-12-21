/**
 * Physics step counting, kept apart from Phaser so tests reach it. Arcade physics adds up the time
 * between frames and runs one fixed step each time it has 1/60 s banked (node_modules/phaser/src/
 * physics/arcade/World.js, `update`). On a 60 Hz screen that is one step per frame. On a 120 Hz
 * screen only about every second frame has a step, and a count of `update` calls reaches its limit
 * in half the real time (measured on a dev build forced to 120 fps: 552 updates and 297 steps in
 * 5 s). Moves that end because of movement count the world's `worldstep` events instead.
 */

/** One Arcade fixed step in ms, the engine's default 60 steps a second. */
export const PHYSICS_STEP_MS = 1000 / 60;

/**
 * True once `steps` physics steps add up to more than `limitMs`. Any move whose end depends on
 * movement counts steps with this, so it runs the same length on a slow or a fast device.
 */
export function stepsTimedOut(steps: number, limitMs: number): boolean {
  return steps * PHYSICS_STEP_MS > limitMs;
}

/**
 * Runs `end` when a move that logged a start is still open, so a kill or a defeat mid-move logs
 * the end too. Shared by the flytrap snap, the bark push and the Nutcracker's run.
 */
export function closeOpenMove(open: boolean, end: () => void): void {
  if (open) end();
}

/**
 * Turns the scene's running total of physics steps into steps since the owner last looked. An
 * enemy or a boss takes from it once per update and adds the result to its own counters.
 */
export class StepMeter {
  private seen: number;

  /** `total` is the scene's step total now, so a sprite born late doesn't count earlier steps. */
  constructor(total: number) {
    this.seen = total;
  }

  /** Steps that ran since the last call, given the scene's step total. */
  take(total: number): number {
    const fresh = total - this.seen;
    this.seen = total;
    return fresh;
  }
}
