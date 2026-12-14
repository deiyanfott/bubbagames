# Controls

## Keyboard (desktop)

Defaults below. Players can change any of them on the Controls screen (two keys per action). The
change is saved in their browser only (see docs/spec/privacy.md).

| Action                     | Default keys               |
| -------------------------- | -------------------------- |
| Move                       | Left/Right arrows or A / D |
| Jump / swim                | Space or Up arrow          |
| Attack (hold to repeat)    | Q                          |
| Aim upward while attacking | Hold W                     |
| Special move               | E                          |
| Pause                      | P                          |
| Sound on/off               | N                          |

Fixed keys that can't be rebound: Esc (always back or pause), Tab, F5, F11 and F12. Every action
keeps at least one key: a change that would leave an action with no key is refused, and assigning
a key that another action uses swaps the two.

Menus use the arrows or WASD to move, Enter or Space to confirm and Esc to go back. Puzzles take
1 to 4 (or arrows and Enter) and, for hangman, the letters A to Z.

## Touch (touch-only devices)

A touch-only device has a touchscreen and no fine pointer (no mouse or trackpad). Phones and most
tablets qualify. Touchscreen laptops and tablets with a trackpad keep the keyboard controls and see
no touch controls. See ADR 0007.

| Action                     | Touch control                                                       |
| -------------------------- | ------------------------------------------------------------------- |
| Move                       | Fixed joystick, bottom left. Left or right past 30% of its reach    |
| Aim upward while attacking | Push the joystick up past 55% of its reach                          |
| Jump / swim                | Tap anywhere that isn't a control. Hold for a higher jump           |
| Attack (hold to repeat)    | ATTACK button, bottom right                                         |
| Special move               | SPECIAL button, left of ATTACK                                      |
| Pause, sound, title        | Menu button, top right. Opens Resume, Sound on/off, Return to title |

- The SPECIAL button's ring fills over the hero's cooldown (2.5 to 8 s), flashes when it is ready
  again, and glows while it stays ready. The keyboard HUD's special timer is hidden on touch.
- Up to four fingers at once (for example joystick, jump and attack together).
- Every finger is released when the game pauses or resumes, so nothing stays held.
- Menus, hero select (tap a hero to pick it, tap it again to start), the gold power-up Yes/No,
  game over and victory are tappable. Riddles and teasers take a tap on the answer. Hangman shows
  an A to Z keyboard with keys about 39 CSS pixels wide on a typical phone.
- The Controls screen is hidden on touch devices, because it rebinds keyboard keys.

## Landscape

The game always plays sideways (960 by 540, scaled to fit):

- Where the browser allows it (Chrome, Samsung Internet and Firefox on Android), the first tap
  makes the game fullscreen and locks the screen to landscape.
- Where it can't (Safari on iPhone and iPad), the page turns the game sideways with CSS whenever the
  device is held upright, so it still fills the screen.
- Page scrolling, pinch zoom, text selection and the long-press menu are turned off on touch
  devices.
