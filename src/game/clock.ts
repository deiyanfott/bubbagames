// The Game scene's time with pauses taken out. Phaser gives a scene the page's clock, so after a
// pause `time.now` has jumped by the whole pause, and every deadline kept as a time (power-ups,
// invulnerability, boss moves) would have run down while nothing moved. A scene that is starting
// has the opposite problem: `time.now` still holds its last step, which may be long ago.

/** Turns the page's clock into game time that stands still while the scene isn't stepped. */
export class GameClock {
  private pausedMs = 0;
  private lastRawMs: number | undefined;
  private stalled = false;

  /** Call when the scene resumes or the tab is shown again, before the next step. */
  resumed() {
    this.stalled = true;
  }

  /**
   * The game time at the start of a scene, which `create` sets deadlines from. The time since the
   * last step, such as a wait on a menu, counts as none. `rawMs` is the page's time now.
   */
  sceneStarted(rawMs: number): number {
    this.resumed();
    return this.read(rawMs, 0);
  }

  /**
   * The game time for a step the page stamps `rawMs`, `deltaMs` after the step before. The first
   * step after a pause counts only as `deltaMs` of game time.
   */
  read(rawMs: number, deltaMs: number): number {
    if (this.stalled && this.lastRawMs !== undefined) {
      this.pausedMs += Math.max(0, rawMs - this.lastRawMs - deltaMs);
    }
    this.stalled = false;
    this.lastRawMs = rawMs;
    return rawMs - this.pausedMs;
  }
}
