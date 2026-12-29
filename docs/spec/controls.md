# Controls

## Keyboard (desktop)

Defaults below. Players can change any of them on the Controls screen (two keys per action). The
change is saved in their browser only (see docs/spec/privacy.md). If the browser won't save it, the
change lasts until the page is reloaded. The same goes for Reset to defaults.

| Action                     | Default keys               |
| -------------------------- | -------------------------- |
| Move                       | Left/Right arrows or A / D |
| Jump / swim                | Space or Up arrow          |
| Attack (hold to repeat)    | Q or Shift                 |
| Aim upward while attacking | Hold W                     |
| Special move               | E or M                     |
| Pause                      | P                          |
| Sound on/off               | N                          |

Fixed keys that can't be rebound: Esc (always back or pause), Tab, F5, F11 and F12. In the pause
menu, X quits to the title. If X is bound to Pause or Sound on/off, the quit key is the first of
Backspace, Z, C and V that is bound to neither, so one press never does two things there. The hint on
the pause menu names it. Every action keeps at least one key: a change that would leave an action with
no key is refused, and assigning a key that another action uses swaps the two. A key the browser gives
no usable code for is refused with "That key can't be used".

Saved bindings that hold one key twice, on two actions or on one, are replaced by the defaults when
they load. That takes a hand-edited save or, very rarely, an old one with a key the browser had no
code for: its action gets its default keys back, and another action may already use one of them. The
stored copy stays until the player changes a key or resets.

Shift (attack) and M (special) fill the empty second slots in `DEFAULT_BINDINGS` in
`src/controls.ts` (ADR 0012, F7). Either Shift key counts. Players who already saved their own
bindings keep them as saved, and they get the new defaults only after Reset to defaults on the
Controls screen. On Windows, pressing Shift five times in a row can open the Sticky Keys prompt.
Holding Shift to repeat attacks doesn't trigger it, and players who tap it rapidly can turn the
shortcut off in Windows settings or rebind attack to another key.

Menus use the arrows or WASD to move, Enter or Space to confirm and Esc to go back. The Controls
screen is the exception: it moves with the arrows only. There, Enter or Space on a slot waits for the new
key, and Backspace or Delete clears the selected slot, unless it is the action's last key. The gold
power-up prompt also takes Y and N.

Riddles and brain teasers take 1 to 4, or the arrows or WASD and then Enter or Space. Hangman takes
the letters A to Z.

Swimming: in Desert lakes and everywhere in the Coral Reef, each press of Jump is one swim
stroke upward. Holding it does nothing more. On touch, each tap on the open screen is one stroke
(see the Coral Reef section of docs/spec/game-design.md and ADR 0009).

Mossvine Wilds and Sugarplum Peaks add no new input. Falling branches and gumballs are dodged by
moving sideways, and their bosses are fought with the usual move, jump, attack (with aim up) and
special, on the keyboard and on touch (see each world's Controls section in
docs/spec/game-design.md).

Map select (ADR 0014, built in PR A): the arrows or WASD move between the six world cards (3 by 2,
wrapping on each row), Enter or Space starts the chosen world and Esc goes back (to hero select
during a new game, to the Title otherwise). The first card selected is the first world not yet
cleared. The rebindable game actions don't apply on menus, as on every other menu.

Game Over (ADR 0014, built in PR A): UP and DOWN (or W and S) choose TRY AGAIN, MAP SELECT or
BACK TO TITLE, and Enter or Space confirms. Enter on its own still means TRY AGAIN, because it is
selected first, and Esc still means BACK TO TITLE. In King Karrot's arena there is no MAP SELECT.
On a world the first choice reads TRY AGAIN FROM (the world's name) LEVEL 1. In his arena it is only
TRY AGAIN.

Hero select before the final fight (ADR 0014, amendment 11) uses the hero select keys: Left
and Right (or A and D) choose, Enter or Space starts and Esc goes to the Title. The current hero is
already selected, so Enter alone keeps it. Enter and Space do nothing for the first 500 ms, so a jump
pressed as the sixth boss falls can't skip the choice.

On every menu, the pause menu and the gold power-up prompt included, a key held since before the menu
opened does nothing until it is pressed again. The one exception is the arrows on the Controls screen,
which move through the rows for as long as they are held, except while it waits for a new key. Two
keys for the same action pressed together (Enter and Space, for example) count as one press.

Puzzles follow the same rule. Each press gives one answer, one letter or one move between answers,
and holding a key never repeats it, not even when a new puzzle replaces a failed one. Back in the
game, a Pause, Esc or Sound on/off key that is still held from an overlay does nothing until it is
pressed again. Jump, attack, special, aim and movement keys still count while held.

During play, a quick tap of a jump, attack, special, aim or movement key always reaches the game, even when the key goes
down and up within one slow frame (ADR 0018). The touch controls work the same way. Such a tap acts as a key or button
held for one frame, so a tapped jump is a low one. A tap while the hero can't act, or just as an overlay opens, is
dropped. Menus, pause and sound need the key to be down when a frame starts. Puzzles and the Controls screen act on the
key press itself, so a quick tap counts there.

The level's name, shown when a level starts, is hidden while Pause or another overlay is open, on
the keyboard and on touch. After Pause it returns for the rest of its time. After a puzzle or the
gold power-up prompt, a new message takes its place.

King Karrot's arena adds no new input. Power-ups on its two side shelves need a held jump, on the
keyboard and on touch. A quick press or tap doesn't reach them.

RESET PROGRESS on the title screen opens a YES/NO prompt with NO selected, on keyboard and touch.
Only YES erases the save. On the keyboard, LEFT or RIGHT moves to YES and Enter confirms. Esc
keeps the save.

## Touch (phones and tablets)

Every touchscreen device gets touch mode except laptops and desktops. The game is in touch mode
when the device has touch (`navigator.maxTouchPoints > 0` or `'ontouchstart' in window`) and its
primary pointer is coarse (`(pointer: coarse)`). A stylus, keyboard case, trackpad or mouse paired
with a phone or tablet doesn't change this. See ADR 0008, which replaces the touch-only rule in
ADR 0007.

| Device                                                      | Controls |
| ----------------------------------------------------------- | -------- |
| Phone, with or without a stylus                             | Touch    |
| iPad, with or without Pencil, keyboard case or trackpad     | Touch    |
| Android tablet, with or without a stylus                    | Touch    |
| Windows tablet (Surface) without its keyboard (tablet mode) | Touch    |
| Windows tablet (Surface) with its Type Cover attached       | Keyboard |
| Touchscreen laptop                                          | Keyboard |
| Laptop or desktop with no touchscreen                       | Keyboard |

A 2-in-1 laptop folded back into tablet mode is likely to report a finger as its primary pointer
and get touch controls, like any other tablet. Folded open as a laptop, it gets keyboard controls.

The mode is chosen once when the page loads. Attaching or removing a keyboard cover takes effect
on the next reload. In touch mode a physical keyboard still works with the default or saved keys,
the pause menu included. Touch screens show no key hints.
In development, `?touch=1` forces touch mode and `?touch=0` forces keyboard mode (dev build only).

| Action                     | Touch control                                                       |
| -------------------------- | ------------------------------------------------------------------- |
| Move                       | Fixed joystick, bottom left. Left or right past 30% of its radius   |
| Aim upward while attacking | Push the joystick up past 55% of its radius                         |
| Jump / swim                | Tap the game anywhere but on a control. Hold for a higher jump      |
| Attack (hold to repeat)    | ATTACK button, bottom right                                         |
| Special move               | SPECIAL button, left of ATTACK                                      |
| Pause, sound, title        | Menu button, top right. Opens Resume, Sound on/off, Return to title |

- The SPECIAL button's ring fills over the hero's cooldown (2.5 to 8 s), flashes when it is ready
  again, and glows while it stays ready. The keyboard HUD's special timer is hidden on touch.
- Up to four fingers at once (for example joystick, jump and attack together).
- Joystick: the knob must move 30% of the radius sideways before the hero walks, and 55% upward
  before the hero aims up. While a finger is on it, only its latest position counts, even when it
  slides across within one slow frame. A flick that lifts within one frame still counts for one
  frame.
- Every finger is released before an overlay opens (Pause, a puzzle, the gold power-up) and when
  the game resumes, so nothing stays held. A finger held through the overlay takes the joystick on
  its next move inside the joystick zone. This is usually the thumb that was already on it, but a
  finger that slides in from elsewhere counts too, the same as a fresh touch there. Jump, ATTACK
  and SPECIAL need a fresh touch.
- Menus, hero select (tap a hero to pick it, tap it again to start), the gold power-up Yes/No,
  game over and victory are tappable. Riddles and teasers take a tap anywhere in the answer's cell.
  Hangman shows an A to Z keyboard.
- Every tap target is at least 44 CSS pixels on the smallest supported landscape phone (844 by
  390), which is 61 game pixels (`TAP_MIN` in `src/touch.ts`). Title rows span the menu's width.
- A tap counts only when the same finger goes down and comes up on the target. A finger held
  during play and lifted over a button that opened under it does nothing. A touch the system
  cancels (an edge swipe, palm rejection, pulling down the notification shade) never counts as a
  tap.
- The in-game controls are the exception to the rule above. The menu button, jump, ATTACK and
  SPECIAL act as soon as a finger touches them, so play feels instant. The Pause menu that the
  menu button opens follows the tap rule, so the finger that opened it can't press RESUME by
  lifting.
- Each tap target judges only its own finger, with one exception. YES in the RESET PROGRESS
  prompt does nothing while any other finger is on the screen, including one resting on the page
  margin outside the game, because erasing the save can't be
  undone and a palm or second finger is more likely a slip than a choice. The prompt also needs a
  fresh tap on YES after it opens, so a finger already down when it opened can't confirm it.
- Map select (ADR 0014, built in PR A) works like hero select: tap a world card to pick it, tap
  it again to start. A BACK tap button sits in the top left corner. Each card is at least 260 by
  150 game pixels, well over `TAP_MIN`. Game Over shows TRY AGAIN, MAP SELECT (not in King
  Karrot's arena) and BACK TO TITLE as tap buttons. The button that a physical keyboard's
  Up and Down select is highlighted, like the keyboard rows.
- Hero select for a new game has a BACK tap button in the top left corner, which goes to the Title.
  After YES to a gold power-up the button there reads KEEP. It keeps the current hero and returns to
  the level.
- Hero select before the final fight (ADR 0014, amendment 11): the current hero is already
  picked, so one tap on it starts. Another hero takes a tap to pick and a second to start. BACK, top
  left, goes to the Title. As on the keyboard, no tap starts the fight for the first 500 ms.
- The hero select shows the attack and special names without keyboard keys.
- The Controls screen is hidden in touch mode, because it rebinds keyboard keys.
- The on-screen controls are hidden while Pause, a puzzle or the gold power-up prompt is open. They
  come back with the game, with the joystick knob in the middle.
- The Title's two hint lines are 18 px text in touch mode, about 13 CSS pixels on a phone.

### Touches beside the game (ADR 0016)

A screen that isn't 16:9 leaves empty bars beside the game: above and below it on an iPad, left and
right of it on most phones. During a level, the controls next to a bar also answer a finger that
lands in it:

| Control     | Bars it reaches into, next to the control |
| ----------- | ----------------------------------------- |
| Joystick    | Left of the game and below it             |
| ATTACK      | Right of the game and below it            |
| SPECIAL     | Below the game only                       |
| Menu button | Right of the game and above it            |

- A phone held sideways has no bar below the game, so SPECIAL gets no extra area there.
- The rest of a bar does nothing. A tap there doesn't jump. The exact areas are in ADR 0016.
- A thumb that slides from the joystick into a bar keeps steering until it lifts.
- One finger steers at a time. A hand resting in a bar never takes the joystick from a thumb on it,
  and a thumb that lands on the joystick always gets it. With two fingers on the joystick itself,
  the newer one steers.
- A tap on SPECIAL counts even when another finger rests on it.
- In menus and overlays a tap in a bar does nothing.

## Landscape

The game always plays sideways (960 by 540, scaled to fit):

- Where the browser allows it (Chrome, Samsung Internet and Firefox on Android), the first tap
  makes the game fullscreen and locks the screen to landscape.
- Where it can't (Safari on iPhone and iPad), the page turns the game sideways with CSS whenever the
  device is held upright, so it still fills the screen.
- Page scrolling, pinch zoom, text selection and the long-press menu are turned off in touch
  mode. Desktop browser zoom (Ctrl and plus, Ctrl and scroll) is left alone.
