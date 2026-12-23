# 0016 Touches that start beside the game

Status: accepted (2026-12-23, by the user), with no jump from the bars (Questions, below). Built on
`fix/touch-letterbox-and-polish`. Not tried on a real device yet.

## Context

The game is 16:9. A screen of another shape leaves bars: above and below the game on an iPad, left
and right of it on most phones. Before this change, a finger that landed in a bar did nothing, even
right beside the joystick or a button. "Today" in the Context and Options tables means before it.

What Phaser 4.3.0 does, read in its code (`TouchManager`, `InputManager`, `InputPlugin`,
`ScaleManager`):

| Fact                                                                                                                                    | What follows                                                                          |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| It listens for touch start, end and cancel on the whole window, but for touch moves on the canvas only                                  | A finger that starts in a bar gets a pointer slot, a down and an up, and never a move |
| A move is dropped while the finger is not over the canvas                                                                               | The knob also freezes today when a thumb slides from the joystick into a bar          |
| A down whose target is not the canvas is `POINTER_DOWN_OUTSIDE`, and its up is `POINTER_UP_OUTSIDE`                                     | `TouchControls` already hears the up and not the down                                 |
| Positions outside the canvas are not cut off, with or without the CSS rotation                                                          | A bar point has true game coordinates, such as y 590, or x below 0                    |
| Buttons in menus are found through the camera, which ends at the canvas edge                                                            | A touch that lands in a bar can't press a menu button                                 |
| A paused scene gets no input events                                                                                                     | The game's own touch listener must check the same thing                               |
| After a tap in a bar the browser can send a made-up mouse click. Phaser filters it with `sourceCapabilities`, which WebKit doesn't have | On an iPad it could arrive as a second press from slot 0, the mouse                   |

The first and last rows are the traps. The last one can't show up in our Chromium journeys.

## Options

| Option                                                        | For                                                                                    | Against                                                                                                                                                           |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. `POINTER_DOWN_OUTSIDE` only                                | Smallest change. The buttons work                                                      | The joystick takes the finger and then can't be steered                                                                                                           |
| 2. A bigger input area: Phaser's touch target set to the page | One setting                                                                            | Moves off the canvas are still dropped, and a bar touch is handled twice (target and window listeners). A canvas that fills the bars changes every touch position |
| 3. Our own browser listeners for every bar touch              | Full control                                                                           | A second set of finger ids beside Phaser's, for owners, the panel and the watchdogs                                                                               |
| 4. Phaser's outside events, plus one `touchmove` listener     | Fingers keep Phaser's ids. The buttons use what Phaser already sends. Fixes the freeze | One browser listener to add and remove with the controls                                                                                                          |

## Decision

Option 4, in `TouchControls` only. It exists only in touch mode and only during a level, so desktop
and every menu stay as they are.

### Which control a touch in a bar belongs to

The controls next to a bar reach into it. Positions are game pixels, and the canvas is x 0 to 960
and y 0 to 540.

| Where the finger lands                                        | Control  |
| ------------------------------------------------------------- | -------- |
| Left of the game or below it, with x under 280 and y over 280 | Joystick |
| Below the game, x from 676 to 803                             | SPECIAL  |
| Below the game, x over 803. Right of the game, y over 280     | ATTACK   |
| Above the game or right of it, with x over 878 and y under 82 | Menu     |
| Anywhere else in a bar                                        | Nothing  |

280 is the joystick's corner. 676 is SPECIAL's reach (738 less 62), 803 is halfway between SPECIAL
and ATTACK, and 878 and 82 are the menu button's reach. The positions and reaches of the controls
are constants in `src/touch.ts`, and `barControl()` there works the areas out from them.
`TouchControls` draws the controls from the same constants.

SPECIAL reaches only into a bar below the game. A phone leaves bars at the sides, so there SPECIAL
has no extra area. ATTACK is between it and the right bar.

### Rules

- A control is chosen when the finger lands, as on the canvas. Sliding off a button into a bar
  keeps the button held.
- The new listener handles only the moves Phaser drops: the finger started off the canvas, or is off
  it now. It finds Phaser's pointer by the touch's identifier, and turns the page position into a
  game position with `scale.transformXY`. "Off it now" is judged from that game position
  (`isBesideGame()`), not from the element under the finger.
- A finger on the joystick steers from anywhere, bar or canvas, until it lifts or another finger
  takes the joystick over (Two fingers on the joystick, below).
- A finger that nobody owns takes a free joystick when it moves inside the joystick's area, on the
  canvas or in a bar. This was already the rule for a finger held through a pause, and it now also
  covers one that slides in from the empty part of a bar.
- The listener does nothing while the scene is paused, and is removed with the controls. Every
  finger is let go at a pause, a resume and a scene change, as now.
- A cancelled touch (a system gesture, palm rejection) arrives as an up and lets go of the control.
- Slot 0, the mouse, is ignored in the bars. Only unit tests cover this, because in Chromium Phaser
  already filters out the made-up click.
- In a menu, a finger that lands in a bar and lifts over a button does nothing, because a tap needs
  its down on the button too.
- If Phaser reports a touch as outside but its position is on the canvas, the controls use the
  normal canvas rule and log a warning. That should never happen, and would be news (see below).
- No page gesture changes. `touch-action: none` already covers the bars, and nothing new calls
  `preventDefault`.
- A page element laid over the canvas must keep `pointer-events: none`, as the diagnostics panel
  does. Otherwise a tap on it counts as an outside touch with a canvas position and works the
  controls.

### Two fingers on the joystick

Added after the review of PR #49 (code #1) and built in 4738e35. Before it, every finger in the
area moved the knob, and lifting any of them centred it. A hand that rests in a bar makes that
common.

One finger has the joystick at a time. A finger on the game beats a finger from a bar, because the
player can see the joystick there. What counts is where the finger landed, not where it is now.

| What happens                                                             | Joystick is free | A finger from a bar has it | A finger from the game has it |
| ------------------------------------------------------------------------ | ---------------- | -------------------------- | ----------------------------- |
| A finger lands in the joystick's part of a bar                           | Takes it         | Idle                       | Idle                          |
| A finger lands on the joystick's area of the game                        | Takes it         | Takes it over              | Takes it over                 |
| A finger from the game, idle or with no owner, moves in the area         | Takes it         | Takes it over              | Nothing                       |
| A finger from a bar with no owner moves into the area (or after a pause) | Takes it         | Idle                       | Idle                          |
| An idle finger from a bar moves                                          | Nothing          | Nothing                    | Nothing                       |

- A finger that loses the joystick becomes idle. An idle finger steers nothing.
- When the finger with the joystick lifts, the hero stops. An idle finger from the game steers again
  on its next move inside the joystick's area. An idle finger from a bar stays idle until it lifts.
  Otherwise the hero would walk off each time the thumb lifts and the palm shifts.
- When a new finger takes a control in the pointer slot of the finger with the joystick, the
  joystick is freed first. The old finger's lift was never reported.
- A pause and a resume forget who was idle, as they let go of every finger. A resting palm can then
  take the joystick by moving. The thumb gets it back when it lands or moves on the joystick.

| Case                              | Result                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------- |
| Palm in the bar first, thumb next | The thumb takes over. Either can lift first, and the palm never steers again |
| Thumb first, palm in the bar next | The palm is idle. Its moves and its lift change nothing                      |
| Two fingers on the game           | The newer one steers. When it lifts, the older one can steer again (above)   |

Rejected: "the first finger keeps it". A resting palm would block the thumb, and a finger whose lift
the browser never reported would block the joystick until the next pause. On the game, the newest
finger always works.

Known limit: a thumb that steers from the bar loses the joystick when another finger lands on the
joystick's area of the game. It must lift and land again.

**ATTACK and SPECIAL.** Any finger on them holds them, and they let go when the last one lifts.

- ATTACK only reads whether it is held, so a resting palm can't block the thumb. It does make the
  hero fire without a break. Whether hands rest there is a question for the device check.
- SPECIAL fires on a new press only. A palm in the bar below the game (iPad) would hold it down, and
  the thumb's tap would then be no new press. So a finger that lands on SPECIAL while another holds
  it counts as a new press: the controls release SPECIAL and press it again. Two presses before the
  game reads them count as one. The cooldown still applies.

## Diagnostics

- The `down` log entry gets `bar: true` when a control takes a bar touch. No position is logged.
- A tap in the empty part of a bar writes no `down`, because no control takes it. Its lift writes
  `up unowned`, so that entry alone no longer means a missed touch.
- An idle finger stays in the controls' list as `idle`. Its `down` (when it was refused as it
  landed) and its `up` say `control: idle`, never `up unowned`. That `down` has no `bar`, because
  only a finger from a bar is ever refused as it lands. An idle finger counts as owned, so it raises
  no ghost finger warning.
- `phaser.outside` still counts every bar touch. ADR 0010 called a rise in it "the bug", which holds
  only for touches on the canvas. A note there says so.
- The canvas count and the watchdog for missed touches don't change, because bar touches were never
  in them.
- Both "taps outside the game canvas" journeys in `tests/e2e/diag.spec.ts` stay as they are. They
  check the canvas count and the missing warning, not that the controls ignore the tap, and both tap
  points (top of the left bar, top bar of the iPad) are "nothing" in the table.

## The iPad bug on hold

This is not a fix for it. In that bug a tap in the middle of the screen fails too, which a bar can't
explain.

It could affect it in two ways. Taps in a bar no longer look like dead controls, so a new report is
easier to read. And one explanation still open is that Phaser reports canvas touches as outside:
the controls would then ignore them while the GAME OVER buttons work, as seen. In that case the
rule above for outside touches with a canvas position keeps the controls working and leaves a
warning in the log. Nothing shows that this is the cause.

## What needs a device

Certain from the code: everything in the Context table. The container journeys
(`tests/e2e/touch-letterbox.spec.ts`) also show, in Chromium, that the moves of a finger that starts
in a bar reach the window, with the screen upright and sideways.

Not known until a real iPad and phone are tried:

- Touches near the iPad's home bar and the screen edge: iPadOS may delay or cancel them.
- Whether a hand that holds a phone rests in the side bars and walks left, fires or pauses by
  accident. The two finger rule keeps the thumb working, but a palm alone still counts as a touch.
  If it happens, shrink the areas or leave out the side bars.

## Questions

**Should a tap in the empty part of a bar jump?** No (user, 2026-12-23). A resting palm there would
jump, and a held jump also blocks the next one, because the game sees jump as already pressed. The
Title says "TAP ANYWHERE: JUMP", which stays true for the game itself. If the bars should ever jump,
the held-jump problem needs its own fix first.

## Consequences

- No new stored data, no network, no new dependency. The touch identifier is compared in memory and
  never logged, as docs/spec/privacy.md requires.
- The listener relies on two Phaser members, `pointer.identifier` and `scale.transformXY`. Check
  them at each Phaser update. The journeys fail if they change.
