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

Planned, in pull request #8. When it lands, this section records the joystick, buttons, menu
button, tappable menus and landscape handling. Devices with a mouse or trackpad keep the keyboard
controls.
