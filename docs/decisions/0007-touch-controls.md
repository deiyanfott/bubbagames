# 0007 Touch controls for touch-only devices, always landscape

Status: accepted (2026-12-15). The "When to show" choice is superseded by ADR 0008 (touch mode
follows the primary pointer). The rest stands.

## Decision

- Touch controls and tappable menus appear only on touch-only devices: a touchscreen and no
  `(any-pointer: fine)` device. Desktops, touchscreen laptops and tablets with a trackpad stay
  keyboard-only.
- Layout: fixed joystick bottom left, ATTACK and SPECIAL bottom right, tap anywhere else to jump,
  menu button top right (see docs/spec/controls.md).
- Touch feeds the same `ActionKeys` actions as the keyboard (`src/touch.ts`), so gameplay code
  doesn't change per device.
- Always landscape: fullscreen plus `screen.orientation.lock('landscape')` where supported, and a
  CSS rotation of the game when the device is upright where it isn't. Phaser 4.3 maps taps through
  CSS transforms. `src/orientation.ts` corrects the size Phaser measures for the rotated box.

## Options considered

| Question         | Choice                     | Alternatives                       | Why                                                                                                    |
| ---------------- | -------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| When to show     | Touch-only devices         | Any touchscreen, or a menu setting | Laptops with touchscreens are played with the keyboard, and desktop stays as it was                    |
| Joystick         | Fixed                      | Floating (appears under the thumb) | Easier to learn. The user's choice                                                                     |
| Upright phones   | Game turns itself sideways | A "please rotate" message          | The user's choice. Safari on iOS can't lock orientation, so this is the only way to "force" it there   |
| Menus on desktop | Keyboard only              | Clickable with a mouse             | A click used to focus the page started a game, so mouse clicks were left out to keep desktop unchanged |

## Consequences

- Playwright runs the touch journeys on an emulated phone held upright and sideways
  (`phone-portrait`, `phone-landscape` projects).
- Orientation lock and Safari's behaviour can only be confirmed on real devices.
- Some Android phones with a built-in stylus (Galaxy S Ultra, Note) may report
  `(any-pointer: fine)`. They would get keyboard mode and no touch controls. Not yet checked on a
  device (docs/STATUS.md, PR #8 review).
