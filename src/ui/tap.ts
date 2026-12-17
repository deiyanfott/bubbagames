import Phaser from 'phaser';
import { log } from '../log';
import { TAP_MIN, TapTracker } from '../touch';

/** Optional visual feedback for a tap target, such as a button frame lighting up while pressed. */
export interface TapFeedback {
  /** Called when a finger goes down on the target. */
  onPress?: () => void;
  /** Called when that finger lifts, slides off or the tap completes. */
  onRelease?: () => void;
  /** Short name for the diagnostics log, such as the button text. */
  label?: string;
}

/**
 * An invisible tap target centred on (x, y). Width and height never go below TAP_MIN, and the
 * size stays fixed when the text drawn under it changes. `fn` runs when one finger goes down and
 * comes up on the target. A touch the system cancels doesn't count. `fn` gets the lifting
 * pointer, so a caller can check what other fingers are doing.
 */
export function tapZone(
  scene: Phaser.Scene,
  x: number,
  y: number,
  w: number,
  h: number,
  fn: (pointer: Phaser.Input.Pointer) => void,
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
    // Phaser sends a touchcancel through the same up event as a lift. Only its pointer's
    // wasCanceled flag tells the two apart.
    if (p.wasCanceled) log.info('touchui', 'tap cancelled', { label: feedback.label ?? 'zone' });
    const tapped = taps.release(p.id, p.wasCanceled);
    if (!taps.isPressed()) feedback.onRelease?.();
    if (tapped) fn(p);
  });
  // A finger lifted anywhere else no longer counts towards a tap on this target. Phaser sends
  // the game object event before this scene event, so a tap on the target has already fired.
  scene.input.on(Phaser.Input.Events.POINTER_UP, end);
  zone.once(Phaser.GameObjects.Events.DESTROY, () =>
    scene.input.off(Phaser.Input.Events.POINTER_UP, end),
  );
  return zone;
}
