// Keeps the game in landscape in touch mode (phones and tablets).
//  1. Where the browser allows it (Chrome, Samsung Internet, Firefox on Android), the first tap
//     makes the game fullscreen and locks the screen to landscape.
//  2. Everywhere else (Safari on iPhone and iPad), when the device is held upright the page
//     turns the game sideways with CSS, so it still fills the screen.
// Phaser 4.3 maps taps through CSS rotation itself. The only fix needed here is the size it
// measures for the rotated box.
import type Phaser from 'phaser';
import { errorName, log } from './log';

/** The ScaleManager members we adjust. They exist at runtime but are not all in Phaser's types. */
interface ScaleInternals {
  parent: HTMLElement | null;
  parentSize: { width: number; height: number; setSize: (w: number, h: number) => void };
  getParentBounds: () => boolean;
}

type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void> };

function isPortrait() {
  return window.innerHeight > window.innerWidth;
}

/**
 * Keeps the game landscape in touch mode: fullscreen and an orientation lock where the
 * browser allows them, otherwise a CSS rotation while the device is upright. Call once after the
 * game is created, in touch mode only. It adds `touch` and `rotated` classes to the body.
 */
export function setupLandscape(game: Phaser.Game) {
  const body = document.body;
  body.classList.add('touch');

  // Phaser keeps these members on the ScaleManager at runtime. They are read and replaced here,
  // never removed, so treating the manager as ScaleInternals is safe.
  const scale = game.scale as unknown as ScaleInternals;
  const original = scale.getParentBounds.bind(scale);
  // The rotated box reports its on-screen (upright) size. The game needs its own sideways size.
  scale.getParentBounds = () => {
    const parent = scale.parent;
    if (!body.classList.contains('rotated') || !parent) return original();
    const rect = parent.getBoundingClientRect();
    const w = rect.height,
      h = rect.width;
    if (scale.parentSize.width !== w || scale.parentSize.height !== h) {
      scale.parentSize.setSize(w, h);
      if (log.on('debug'))
        log.debug('screen', 'parent size', { w: Math.round(w), h: Math.round(h) });
      return true;
    }
    return false;
  };

  const turn = () => {
    const rotate = isPortrait();
    if (rotate !== body.classList.contains('rotated')) body.classList.toggle('rotated', rotate);
    return rotate;
  };
  // One frame is pending at a time, however many resize and rotation events arrive.
  let isPending = false;
  const update = () => {
    turn();
    if (isPending) return;
    isPending = true;
    // Let the browser apply the new layout before the game measures it
    requestAnimationFrame(() => {
      isPending = false;
      // Read again: the device may have turned since the frame was asked for.
      const rotate = turn();
      game.scale.refresh();
      // A canvas box that doesn't match the screen makes Phaser map touches to the wrong place.
      log.info('screen', 'layout', {
        w: window.innerWidth,
        h: window.innerHeight,
        rotated: rotate,
        canvasW: Math.round(game.canvas.clientWidth),
        canvasH: Math.round(game.canvas.clientHeight),
      });
    });
  };
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  update();

  // Fullscreen and orientation lock need a tap first. Not supported everywhere, so failures are ignored.
  const tryLock = async () => {
    let step = 'fullscreen';
    try {
      // Older Safari has no requestFullscreen at all, whatever the types say.
      const wantsFullscreen =
        !document.fullscreenElement && 'requestFullscreen' in document.documentElement;
      if (wantsFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
      step = 'orientation';
      const o = screen.orientation as LockableOrientation | undefined;
      if (o?.lock) await o.lock('landscape');
      log.info('screen', 'lock ok', { fullscreen: wantsFullscreen, lock: !!o?.lock });
    } catch (e) {
      // Not supported (iPhone Safari, for example). The CSS rotation above keeps the game
      // sideways. The error name says which call failed.
      log.info('screen', 'lock failed', { step, name: errorName(e) });
    }
    update();
  };
  document.addEventListener(
    'pointerup',
    () => {
      // tryLock handles its own failures, so nothing needs to wait for it.
      void tryLock();
    },
    { once: true },
  );

  // Stop pinch-zoom and the long-press menu on iOS, which ignores the viewport settings
  for (const ev of ['gesturestart', 'gesturechange', 'contextmenu']) {
    document.addEventListener(
      ev,
      (e) => {
        e.preventDefault();
      },
      { passive: false },
    );
  }
}
