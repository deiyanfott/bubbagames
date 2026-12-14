import Phaser from 'phaser';
import { TAP_MIN, TapTracker, touchOnly } from '../touch';

export interface TapFeedback {
  /** Called when a finger goes down on the target. */
  onPress?: () => void;
  /** Called when that finger lifts, slides off or the tap completes. */
  onRelease?: () => void;
}

/**
 * An invisible tap target centred on (x, y). Width and height never go below TAP_MIN, and the
 * size stays fixed when the text drawn under it changes.
 */
export function tapZone(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  fn: () => void,
  feedback: TapFeedback = {},
): Phaser.GameObjects.Zone {
  const zone = scene.add.zone(x, y, Math.max(w, TAP_MIN), Math.max(h, TAP_MIN));
  zone.setInteractive();
  const taps = new TapTracker();
  const end = (p: Phaser.Input.Pointer) => {
    taps.cancel(p.id);
    if (!taps.isPressed()) feedback.onRelease?.();
  };
  zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
    taps.press(p.id);
    feedback.onPress?.();
  });
  zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_OUT, end);
  zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
    const tapped = taps.release(p.id);
    if (!taps.isPressed()) feedback.onRelease?.();
    if (tapped) fn();
  });
  // A finger lifted anywhere else no longer counts towards a tap on this target. Phaser sends
  // the game object event before this scene event, so a tap on the target has already fired.
  scene.input.on(Phaser.Input.Events.POINTER_UP, end);
  zone.once(Phaser.GameObjects.Events.DESTROY, () =>
    scene.input.off(Phaser.Input.Events.POINTER_UP, end),
  );
  return zone;
}

/**
 * Lets a text or shape be tapped on touch-only devices. Desktop stays keyboard-driven, so this
 * does nothing there. Pass `w` for text that changes width, such as a label filled in later.
 */
export function onTap(
  obj: Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle,
  fn: () => void,
  w?: number,
  h?: number,
): Phaser.GameObjects.Zone | undefined {
  if (!touchOnly) return undefined;
  const b = obj.getBounds();
  return tapZone(obj.scene, b.centerX, b.centerY, w ?? b.width + 16, h ?? b.height + 16, fn);
}
