// Keeps the game in landscape on touch-only devices.
//  1. Where the browser allows it (Chrome, Samsung Internet, Firefox on Android), the first tap
//     makes the game fullscreen and locks the screen to landscape.
//  2. Everywhere else (Safari on iPhone and iPad), when the device is held upright the page
//     turns the game sideways with CSS, so it still fills the screen.
// Phaser 4.3 maps taps through CSS rotation itself; the only fix needed here is the size it
// measures for the rotated box.
import type Phaser from 'phaser';

type LockableOrientation = ScreenOrientation & { lock?: (o: string) => Promise<void> };

function isPortrait() {
  return window.innerHeight > window.innerWidth;
}

export function setupLandscape(game: Phaser.Game) {
  const body = document.body;
  body.classList.add('touch');

  const scale = game.scale as Phaser.Scale.ScaleManager & {
    parent: HTMLElement;
    parentSize: { width: number; height: number; setSize: (w: number, h: number) => void };
    getParentBounds: () => boolean;
  };
  const original = scale.getParentBounds.bind(scale);
  // The rotated box reports its on-screen (upright) size; the game needs its own sideways size.
  scale.getParentBounds = () => {
    if (!body.classList.contains('rotated') || !scale.parent) return original();
    const rect = scale.parent.getBoundingClientRect();
    const w = rect.height, h = rect.width;
    if (scale.parentSize.width !== w || scale.parentSize.height !== h) {
      scale.parentSize.setSize(w, h);
      return true;
    }
    return false;
  };

  const update = () => {
    const rotate = isPortrait();
    if (rotate !== body.classList.contains('rotated')) body.classList.toggle('rotated', rotate);
    // Let the browser apply the new layout before the game measures it
    requestAnimationFrame(() => game.scale.refresh());
  };
  window.addEventListener('resize', update);
  window.addEventListener('orientationchange', update);
  update();

  // Fullscreen and orientation lock need a tap first. Not supported everywhere, so failures are ignored.
  const tryLock = async () => {
    try {
      if (!document.fullscreenElement && document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
      }
      const o = screen.orientation as LockableOrientation | undefined;
      if (o?.lock) await o.lock('landscape');
    } catch {
      // Unsupported (e.g. iPhone Safari): the CSS rotation above keeps the game sideways instead.
    }
    update();
  };
  document.addEventListener('pointerup', tryLock, { once: true });

  // Stop pinch-zoom and the long-press menu on iOS, which ignores the viewport settings
  for (const ev of ['gesturestart', 'gesturechange', 'contextmenu']) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
}
