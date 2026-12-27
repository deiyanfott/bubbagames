// Multi-finger touch for the phone journeys, through the Chrome DevTools Protocol. Positions are
// given in game coordinates (960 by 540) and mapped to the page, including when the game is turned
// sideways on an upright phone.
import type { CDPSession, Page } from '@playwright/test';
import { GROUND_Y } from '../../src/constants';
import { GAME_WAIT_MS } from './helpers';

/** Maps a game point to the page, the way the CSS rotation in src/style.css places the canvas. */
export async function toPage(
  page: Page,
  gx: number,
  gy: number,
): Promise<{ x: number; y: number }> {
  return page.evaluate(
    ([x, y]) => {
      const c = document.querySelector('canvas');
      if (!c) throw new Error('No game canvas on the page');
      const r = c.getBoundingClientRect();
      const lx = (x / 960) * c.clientWidth - c.clientWidth / 2;
      const ly = (y / 540) * c.clientHeight - c.clientHeight / 2;
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      return document.body.classList.contains('rotated')
        ? { x: cx - ly, y: cy + lx }
        : { x: cx + lx, y: cy + ly };
    },
    [gx, gy],
  );
}

/** Fingers on the screen, each with a stable id while it is held. */
export class Fingers {
  private held = new Map<number, { x: number; y: number }>();

  private constructor(
    private page: Page,
    private cdp: CDPSession,
  ) {}

  static async on(page: Page): Promise<Fingers> {
    return new Fingers(page, await page.context().newCDPSession(page));
  }

  private async send(type: 'touchStart' | 'touchMove') {
    const touchPoints = [...this.held].map(([id, p]) => ({ id, x: p.x, y: p.y }));
    await this.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  }

  async down(id: number, gx: number, gy: number) {
    this.held.set(id, await toPage(this.page, gx, gy));
    await this.send('touchStart');
  }

  async move(id: number, gx: number, gy: number) {
    this.held.set(id, await toPage(this.page, gx, gy));
    await this.send('touchMove');
  }

  /**
   * The system cancels every finger's touch, as an iOS edge swipe or palm rejection does. Chrome
   * only offers cancelling all touches at once, which is also what the system does.
   */
  async cancelAll() {
    this.held.clear();
    await this.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });
  }

  /**
   * Lifts one finger. Chrome treats the points in a touchEnd as the ones being released, so only
   * the lifted finger is sent. Sending the fingers that stay down would release those instead.
   */
  async up(id: number) {
    const point = this.held.get(id);
    if (!point) throw new Error(`Finger ${id} is not down`);
    this.held.delete(id);
    await this.cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [{ id, x: point.x, y: point.y }],
    });
  }

  /** A tap that lifts as soon as the page can take it, so on slow frames it fits within one. */
  async quickTap(gx: number, gy: number, id = 9) {
    const point = { id, ...(await toPage(this.page, gx, gy)) };
    await Promise.all([
      this.cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] }),
      this.cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [point] }),
    ]);
  }

  /** A quick tap, held across a few frames so slow CI frames still see it. */
  async tap(gx: number, gy: number, id = 9) {
    await this.down(id, gx, gy);
    await this.page.waitForTimeout(120);
    await this.up(id);
    await this.page.waitForTimeout(120);
  }
}

/** Where the controls are, in game coordinates (src/ui/TouchControls.ts). */
export const PAD = {
  joystick: { x: 120, y: 540 - 118 },
  attack: { x: 960 - 92, y: 540 - 100 },
  special: { x: 960 - 222, y: 540 - 66 },
  menu: { x: 960 - 38, y: 38 },
  openSky: { x: 480, y: 250 },
};

/** The parts of the Game scene the blocker helpers read or set. */
interface BlockerScene {
  player: {
    setPosition: (x: number, y: number) => void;
    body: {
      left: number;
      right: number;
      blocked: { down: boolean; right: boolean };
      touching: { right: boolean };
    };
  };
  enemies: {
    getChildren: () => {
      kind: string;
      active: boolean;
      x: number;
      body: { left: number; right: number };
      destroy: () => void;
    }[];
  };
  invulnUntil: number;
  nextSpawn: number;
  time: { now: number };
}

/** How far before the blocker the hero starts (px). */
const BLOCKER_RUN_UP_PX = 120;

/**
 * Set-up shortcut: no spawns, no hits and no other enemies, with the hero just left of the level's
 * first `kind`.
 */
export async function standBeforeBlocker(page: Page, kind: string) {
  await page.evaluate(
    ([blockerKind, runUp, y]) => {
      const g = window.__game.scene.getScene('Game') as unknown as BlockerScene;
      g.nextSpawn = Number.POSITIVE_INFINITY;
      g.invulnUntil = g.time.now + 99_999;
      const blocker = g.enemies.getChildren().find((e) => e.kind === blockerKind && e.active);
      if (!blocker) throw new Error(`Level 1 has no ${blockerKind}`);
      for (const e of [...g.enemies.getChildren()]) if (e !== blocker) e.destroy();
      g.player.setPosition(blocker.x - runUp, y);
    },
    [kind, BLOCKER_RUN_UP_PX, GROUND_Y - 60] as const,
  );
}

/** Waits until the hero stands on the floor held at the blocker, or is past it. */
export async function waitForBlocker(page: Page, kind: string, where: 'at' | 'past') {
  await page.waitForFunction(
    ([blockerKind, wanted]) => {
      const g = window.__game.scene.getScene('Game') as unknown as BlockerScene;
      const blocker = g.enemies.getChildren().find((e) => e.kind === blockerKind && e.active);
      if (!blocker) throw new Error('The blocker is gone');
      const hero = g.player.body;
      if (wanted === 'past') return hero.left >= blocker.body.right;
      return hero.blocked.down && (hero.blocked.right || hero.touching.right);
    },
    [kind, where] as const,
    { timeout: GAME_WAIT_MS, polling: 'raf' },
  );
}
