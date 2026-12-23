# 0010 An in-memory diagnostics log, viewed on the device

Status: accepted (2026-12-17). The user chose a way to view the log that isn't tied to one
operating system and works on every device (iOS, Android, laptops and desktops): option 1, the
on-screen panel on the live site with `?diag=1`. The user also approved the CLAUDE.md rule 6
change it needs.

## Context

The user asked for logs "at locations where it can be bug prone areas and other areas which the
architect thinks it is important to place logs".

The first bug they are for is on hold (docs/STATUS.md, Open items, "On hold: iPad touch
controls stop working", added by PR #16): on an iPad (Chrome, so WebKit),
touch controls stop responding after the hero dies while the joystick and SPECIAL are held (seen
with the Penguin in the Cloud Palace boss fight). After that no tap works anywhere in the game,
while the GAME OVER buttons still work. Going to the iPad home screen and back fixes it. Chromium
touch emulation doesn't reproduce it, so the only evidence will come from the iPad itself.

A touch passes three layers before it moves the hero, and the log must show which layer lost it:

1. The browser: `touchstart`, `touchend` and `touchcancel` on the page.
2. Phaser: its input manager turns them into pointers (`activePointers: 4` in `src/main.ts`
   gives 4 touch slots, numbered 1 to 4, after slot 0, which is the mouse) and each running scene's input plugin emits `POINTER_DOWN`, or
   `POINTER_DOWN_OUTSIDE` when the touch didn't start on the canvas (`pointer.downElement`).
3. `TouchControls` (`src/ui/TouchControls.ts`): listens for `POINTER_DOWN`, `POINTER_MOVE`,
   `POINTER_UP` and `POINTER_UP_OUTSIDE` only (more since ADR 0016, see the note under layer 3),
   keeps `owners` (pointer id to control), and is cleared by `releaseAll` (pause and resume) and on
   scene shutdown. Menus use `tapZone` (`src/ui/tap.ts`), which works through game object events
   instead.

The GAME OVER buttons working while the level doesn't suggests layer 2 or 3, but the log has to
show it rather than assume it.

The game has no logging today. ESLint allows only `console.warn` and `console.error`, and the
only console call is the dev texture check in `src/scenes/MenuScenes.ts`.

## Decision

Add one small module, `src/log.ts`, that keeps the last 400 log entries in memory, and a
diagnostics layer, `src/diag.ts`, that installs the browser and Phaser listeners, runs a few
watchdogs and (depending on the viewing option) draws an on-screen panel. Game code calls the
log at the points listed below. Nothing is stored or sent.

### The log module (`src/log.ts`)

- Levels: `error`, `warn`, `info`, `debug` (debug is the verbose level).
- Categories, a string union: `dom`, `pointer`, `touchui`, `scene`, `life`, `page`, `screen`,
  `save`, `audio`, `error`, `level`, `boss`, `reef`, `swim` (entering and leaving water on any
  map, added in the 2026-12-18 reef review triage), plus `forest` and `candy` from ADR 0012
  (their log points are in each world's section of docs/spec/game-design.md).
- An entry is `{ tMs, level, cat, msg, data? }`. `tMs` is whole milliseconds since page load
  (`performance.now()`). `msg` is a short fixed text written in code. `data` is a flat object of
  numbers, booleans and short strings (each string cut to 60 characters, at most 8 keys).
- A ring buffer of 400 slots. When full, the oldest entry is overwritten. An entry object is built
  only when the log is on (a recorded entry allocates its object and its cleaned `data`). About
  40 KB at most.
- A threshold: `off`, `error`, `warn`, `info` or `debug`. Entries below it return after one
  number comparison. `log.on(level)` lets a call site skip building `data` when it would be
  thrown away.
- Small integer counters (`log.count('dom.touchstart')`) for events too frequent to record one by
  one. Counters are plain numbers in a fixed object, so counting allocates nothing.
- `log.entries()` returns a copy, oldest first, for the panel, the tests and (in dev only)
  `window.__log`.

It never calls `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket` or storage, and holds no
finger positions, no browser touch identifiers, no user agent and no other device detail beyond
what docs/spec/privacy.md already lists. Reloading the page empties it.

### Thresholds and console output

| Build                      | Threshold | Listeners and watchdogs | Console                                   |
| -------------------------- | --------- | ----------------------- | ----------------------------------------- |
| Dev (`pnpm dev`)           | `info`    | Installed               | `info` and up, prefixed `[cat]`           |
| Dev with `?log=debug`      | `debug`   | Installed               | Everything                                |
| Production, no diagnostics | `off`     | Not installed           | Nothing from the log (quiet by default)   |
| Production, diagnostics on | `debug`   | Installed               | Depends on the viewing option (see below) |

Uncaught errors still reach the browser console on their own in every build. `src/log.ts` is the
only file allowed to call `console.info` and `console.debug`, and only when `import.meta.env.DEV`
is true, so Vite drops those lines from the production bundle.

### Cost per frame

In production without diagnostics the threshold is `off`, so no listener, watchdog timer or
panel exists. Every log call is a function call and one comparison, and none of them runs every
frame: the log points are on events (a touch, a death, a scene change, a boss move), not in
`update()` loops. Call sites that would build a `data` object in a frequent path (touch moves,
undertow surges) wrap it in `if (log.on('debug'))`, so nothing is allocated when nobody reads it.

With diagnostics on, the DOM listeners are passive and only count, the watchdogs and the panel
refresh run on one 500 ms timer (not per frame), and the panel writes `textContent` twice a
second. That is well under a millisecond every half second.

## Log points

"Always" means recorded at `info` and up (warn or error where it says so). "Verbose" means
`debug`. Code paths are the current ones, so the builder places each call by name.

### Touch, layer 1: the browser (`src/diag.ts`)

Capture-phase, passive listeners on `window`, so they see every touch first and change nothing.

| Point                                                             | Level                              | Records                                                                     | Why                                                                                         |
| ----------------------------------------------------------------- | ---------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `touchstart`, `touchend` counts                                   | Always                             | Counters only                                                               | If these stop rising while the player taps, WebKit itself stopped delivering touches        |
| `touchstart`, `touchend` entries                                  | Verbose                            | `touches.length`, `changedTouches.length`, target (`canvas`, `body`, other) | Shows fingers WebKit still thinks are down after they lifted                                |
| `touchcancel`                                                     | Warn                               | `touches.length`, target                                                    | A cancel during death or a scene change is a prime suspect. iOS sends it on system gestures |
| `pointerdown`, `pointerup`, `pointercancel`, `lostpointercapture` | Always (counts), verbose (entries) | `pointerType`, target                                                       | Phaser may read pointer events or touch events. Both counted shows which one stopped        |
| `touchstart` on the canvas count                                  | Always                             | Counter only                                                                | Taps on the letterbox are not game taps, so Phaser missed touches compares canvas ones only |
| A ghost finger (see Watchdogs)                                    | Warn                               | `touches.length`, slots down, slots owned                                   | A finger WebKit never released, with or without a Phaser slot left down                     |

### Touch, layer 2: Phaser (`src/diag.ts`)

| Point                                                                   | Level                              | Records                                                                                      | Why                                                                             |
| ----------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `POINTER_DOWN` and `POINTER_DOWN_OUTSIDE` per running scene             | Always (counts), verbose (entries) | Scene key, pointer id (Phaser slot 0 to 4), `downElement` is canvas or not                   | A touch on the canvas that Phaser calls outside is the bug (note of 2026-12-23) |
| `POINTER_UP` and `POINTER_UP_OUTSIDE`                                   | Verbose                            | Scene key, pointer id, `wasCanceled`                                                         | Matches each down to its up                                                     |
| All 5 pointer slots (0 mouse, 1 to 4 touch), read by the watchdog timer | Panel                              | Per slot: id, `isDown`, `wasTouch`, `downElement` is canvas, ms since its last down          | A slot still `isDown` after every finger lifted blocks Phaser from reusing it   |
| Input enabled flags at each scene start, pause and resume               | Always                             | `game.input.enabled`, the scene's `input.enabled`, its manager's touch or mouse enabled flag | A scene whose input was left disabled after a transition would drop every tap   |

### Touch, layer 3: `TouchControls` and taps

| Point                                              | Level   | Records                                                                        | Why                                                                        |
| -------------------------------------------------- | ------- | ------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| `down` (finger claims a control)                   | Always  | Pointer id, control (`joy`, `attack`, `special`, `menu`, `jump`), owners count | Shows whether the level's controls hear the touch at all. No coordinates   |
| `up`                                               | Always  | Pointer id, control, or "unowned" when the id had no owner                     | An up for an unowned finger means the down was missed                      |
| `move` re-engaging the joystick after `releaseAll` | Verbose | Pointer id                                                                     | The one path where a finger becomes an owner without a down                |
| `releaseAll`                                       | Always  | Caller (pause or resume), owners count before, held actions before             | The only reset during play                                                 |
| Constructor and `destroy`                          | Always  | Scene key, owners count at destroy                                             | A second instance, or one destroyed while still owning fingers, shows here |
| `tapZone` tap cancelled (`wasCanceled`)            | Always  | Button label                                                                   | Explains a menu tap that did nothing                                       |

`destroy` logs no listener count. Phaser's input plugin removes all of its listeners on scene
SHUTDOWN before `destroy` runs, so the count would always read 0 and look clean whatever happened
(review of PR #18, code #2).

A claim also records Phaser's Game `POINTER_DOWN` count at that moment, for the controls missed
touches watchdog.

**Note (2026-12-23, ADR 0016).** `TouchControls` now also listens for `POINTER_DOWN_OUTSIDE`, and
has a `touchmove` listener on the window for the moves Phaser drops. That changes how to read the
log:

- A rise in the `POINTER_DOWN_OUTSIDE` count is normal when fingers land in the bars beside the
  game. It is suspicious only for a touch on the canvas. The controls then log the warning
  `outside on canvas` and still act on the touch.
- A `down` with `bar: true` is a control that took a finger in a bar.
- `up unowned` also follows a tap in the empty part of a bar, which no control takes. It points to a
  missed down only when the finger was on the game.
- A finger that is refused the joystick, or loses it to another finger, shows as `idle` in the
  owners list and in `down` and `up`.
- The `rejoin` entry also appears when a finger slides from the empty part of a bar onto the
  joystick.
- As before, a finger that rests still in the empty part of a bar for over 2 s raises the ghost
  finger warning. Lift every finger before reading the panel.

### Scenes, pause and resume (`src/main.ts`, `src/scenes/*.ts`)

| Point                                                                        | Level  | Records                                         | Why                                                                 |
| ---------------------------------------------------------------------------- | ------ | ----------------------------------------------- | ------------------------------------------------------------------- |
| Every scene's `start`, `shutdown`, `pause`, `resume`, `sleep`, `wake`        | Always | Scene key, and the data keys passed             | One hook per scene at boot (`scene.sys.events`), no edits per scene |
| `pauseUnder(key)` and `onResume` in GameScene                                | Always | Overlay key, owners count, `dying`, `levelDone` | The overlay path already caused a held-finger bug (phaser rule)     |
| `scene.start('GameOver')`, `scene.start('Game')` from a death or a level end | Always | From and to, lives, map and level               | The bug follows a death into GameOver and back                      |

### Death and respawn (`src/scenes/GameScene.ts`)

| Point                                   | Level   | Records                                                                                      | Why                                                                                |
| --------------------------------------- | ------- | -------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `loseLife`                              | Always  | Cause (enemy, shot, hazard, boss), lives left, held touch actions, owners, Phaser slots down | The state of every input layer at the moment of death is what the bug report needs |
| `loseLife` timer fires                  | Always  | Respawn or GameOver, scene still running                                                     | A paused scene never fires the timer, which would leave the hero dying forever     |
| `respawn`                               | Always  | Checkpoint or start, `lastSafe` (game coordinates), owners count                             | Confirms input state after a respawn                                               |
| `dying` and `levelDone` set and cleared | Always  | New value                                                                                    | Both gate pause and input. A flag left on is a silent freeze                       |
| `completeLevel`, `hazardHit`            | Always  | Map, level, hp after                                                                         | Level ends and hazards both move the hero by code                                  |
| `hurtPlayer`                            | Verbose | hp after, damage per hit                                                                     | Checks the 7-segment numbers in the playtest                                       |

### Page, focus and screen (`src/diag.ts`, `src/orientation.ts`)

| Point                                                                  | Level   | Records                                             | Why                                                                                    |
| ---------------------------------------------------------------------- | ------- | --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `visibilitychange`, `pagehide`, `pageshow` (`persisted`)               | Always  | New state                                           | Going home and back fixes the bug, so these may be what resets it                      |
| Window `blur` and `focus`, Phaser `BLUR`, `FOCUS`, `HIDDEN`, `VISIBLE` | Always  | Which one                                           | Phaser pauses its loop when hidden. Compares the browser's view with Phaser's          |
| `fullscreenchange`, `fullscreenerror`                                  | Always  | Fullscreen on or off                                | Entering or leaving fullscreen changes the canvas box under the fingers                |
| `tryLock` result                                                       | Always  | Fullscreen requested, lock ok or the error's `name` | Today the error is swallowed. The name says which call failed                          |
| `resize`, `orientationchange`, the `rotated` class toggling            | Always  | Window size, rotated, canvas box size               | A canvas box that doesn't match the screen makes Phaser map touches to the wrong place |
| `scale.refresh()` and the patched `getParentBounds` returning a change | Verbose | New parent size                                     | The rotation patch is the riskiest code on iPhone                                      |

### Save and bindings (`src/save.ts`, `src/controls.ts`)

| Point                                    | Level  | Records                                                  | Why                                                                               |
| ---------------------------------------- | ------ | -------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `loadProgress` rejects a value           | Warn   | Which check failed (`map`, `level`, `character`, JSON)   | Today a rejected save silently becomes "no save". The stored text is never logged |
| Storage blocked on read, write or remove | Warn   | Operation, the error's `name`                            | Private browsing and full storage look the same as "no save"                      |
| `loadBindings` falls back to defaults    | Warn   | Reason (JSON, wrong shape, unknown action, reserved key) | Explains "my keys reset". Key codes are not logged                                |
| Progress saved, Reset Progress confirmed | Always | Map and level                                            | Lets a report say which save the game started from                                |

Reset Progress logs `save cleared`. It reads the save before removing it and records the map and
level only after both pass the `parse` checks in `src/save.ts`. A save that fails a check gives an
entry with no values. A failed read logs storage blocked with `op: 'read'`, a failed remove with
`op: 'remove'`.

### Audio (`src/sfx.ts`)

| Point                                                           | Level  | Records                       | Why                                                                              |
| --------------------------------------------------------------- | ------ | ----------------------------- | -------------------------------------------------------------------------------- |
| Context created, or construction failed                         | Always | The error's `name` on failure | No sound on a device is otherwise silent                                         |
| `statechange` (`suspended`, `running`, `interrupted`, `closed`) | Always | New state                     | iOS interrupts audio on home-screen swipes, the same moment the touch bug clears |
| `resume()` rejected                                             | Warn   | The error's `name`            | Today the promise is dropped with `void`                                         |

### Errors (`src/diag.ts`)

| Point                 | Level | Records                                                                      | Why                                                                                |
| --------------------- | ----- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `window` `error`      | Error | Message (cut to 120 characters), file name without its path, line and column | A thrown error in an event handler can stop input handling without a visible crash |
| `unhandledrejection`  | Error | The reason's `name` and message, cut the same way                            | Promises like `tryLock` and `ctx.resume()`                                         |
| The dev texture check | Error | Missing texture keys (moves from `console.error` to the log)                 | One place for every error                                                          |

### Levels, bosses and the reef (`src/game/level.ts` callers, `src/game/bosses.ts`, `src/scenes/GameScene.ts`)

| Point                                                                                                                                        | Level               | Records                                                                                                     | Why                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Level built                                                                                                                                  | Always              | Map, level, seed (levels 1 to 5 only, `buildBossArena` uses none), counts of pits, winds, blockers, hazards | A layout bug report needs the seed                                                     |
| Puzzle opened, answered right or wrong, closed                                                                                               | Always              | Puzzle kind, result                                                                                         | The puzzle is an overlay with its own pause and resume                                 |
| Power-up picked up, gold switch Yes or No                                                                                                    | Always              | Power-up, hero before and after                                                                             | The gold switch is the only mid-game hero change                                       |
| Boss move change (`next` in `bosses.ts`)                                                                                                     | Always              | Boss kind, move, hp, enraged                                                                                | Every boss move and the half-health speed-up, for any boss bug report                  |
| Boss summon skipped at the enemy cap                                                                                                         | Verbose             | Active enemy count                                                                                          | Explains a summon that "didn't happen"                                                 |
| Boss defeated, next map or Victory                                                                                                           | Always              | Boss kind, next                                                                                             | The reef moves Victory from the Storm King to the Empress                              |
| Reef: respawn point refused (in undertow)                                                                                                    | Always              | Reason                                                                                                      | A respawn point inside undertow would loop the hero into the trench (level guarantees) |
| Reef: respawn point saved, at most every 2 s (Verbose since the 2026-12-18 review: at info it filled the 400-entry ring in about 13 minutes) | Verbose             | Game coordinates                                                                                            | The hazard hit entry already records where the hero goes back to                       |
| Reef: undertow surge start and end                                                                                                           | Verbose             | Zone index, hero inside or not                                                                              | Checks the 3600 ms timer and the drag in the playtest                                  |
| Reef: hero above the sea surface (y 96) or below the floor, or a non-finite position or velocity                                             | Warn, once per life | Position, velocity                                                                                          | Underwater physics edge cases: a stroke at the ceiling, undertow drag into the floor   |
| Reef: `hazard hit` (a trench, or falling off the world) and the position it puts the hero back to                                            | Always              | `lastSafe`                                                                                                  | The reef saves respawn points while swimming, unlike every other world                 |
| Reef: totem, checkpoint or exit triggered from high in the water                                                                             | Verbose             | Hero y                                                                                                      | Their trigger zones grow to the full water height in the reef (ADR 0009)               |

### Watchdogs (`src/diag.ts`, on the 500 ms timer)

A watchdog fires only after its condition has held on 2 ticks in a row (`CONFIRM_TICKS`), so it
warns about 500 ms to 1 s after the condition starts, not at once. This ignores one-frame states,
such as the moment an overlay launches and pauses Game. It logs a warn once when it fires and
once more on the first tick its condition stops holding. The times in the table below are how
long a state must last before the condition is true, so the warning comes up to one tick after
that. Watchdogs read state and change nothing.

| Watchdog                     | Condition                                                                                                                                                                                                                                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Phaser missed touches        | The browser's touchstart count on the canvas rose by 2 or more since Phaser's last `POINTER_DOWN` in any running scene, while the page is visible. Letterbox taps don't count. A canvas touch Phaser reports as `POINTER_DOWN_OUTSIDE` does count, and the detail gives the outside count |
| Controls missed touches      | The Game scene's `POINTER_DOWN` count rose by 2 or more since the count recorded when `TouchControls` last claimed a finger                                                                                                                                                               |
| Stuck owner                  | `TouchControls` owns a pointer id whose Phaser slot has not been down for 500 ms                                                                                                                                                                                                          |
| Held action without a finger | `touch` reports an action down while `TouchControls` has no owners                                                                                                                                                                                                                        |
| Stuck slot                   | A Phaser touch slot is `isDown` while the browser reports no touches                                                                                                                                                                                                                      |
| Ghost finger                 | The browser reports touches, no touch event has arrived for over 2 s, and fewer Phaser slots are both down and owned by `TouchControls` than the browser has touches                                                                                                                      |
| Stuck dying                  | `dying` has been true for more than 3 s                                                                                                                                                                                                                                                   |
| Orphan pause                 | The Game scene is paused and none of Pause, Puzzle or Select is running                                                                                                                                                                                                                   |

Each watchdog logs under the category it is about: stuck dying under `life`, orphan pause under
`scene`, the others under `pointer` or `touchui`.

Ghost finger is built for the likely iPad case: WebKit drops a `touchend`, so the browser and a
Phaser slot both still think a finger is down, and after the death `releaseAll` or `destroy` has
left that slot with no owner. The first rule (no Phaser slot down) and stuck slot (browser has
no touches) both miss that case (review of PR #18, code #1). A finger really resting on a
control is owned and doesn't fire. A finger really resting on a menu or on GAME OVER for over
2 s does fire, so the real-device run lifts every finger before reading the panel.

The first two give the verdict for the iPad bug: the browser lost the touch (counts stop), Phaser
lost it (browser counts rise, Phaser's don't), or the controls lost it (Phaser's rise, the
controls' don't).

## Viewing the log (decided: option 1)

| Option                                                                    | For                                                                                                                                | Against                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1. On-screen panel on the live site with `?diag=1` (recommended)          | Needs only the iPad. Runs the exact build where the bug happens. A screenshot is the whole report. Works for any future device bug | The production bundle reads one URL parameter, which changes CLAUDE.md rule 6 and what the pen-tester expects. Adds about 4 KB to the bundle. Anyone who adds `?diag=1` sees debug text (harmless, nothing personal in it)       |
| 2. Console only, read with Safari's Web Inspector on a Mac                | No URL parameter, no panel                                                                                                         | Needs a Mac, a cable and Safari's Develop menu, and Chrome on iPad must allow inspection (not checked). The log must reach the production console without a flag, so warnings print for every player, against "quiet by default" |
| 3. Panel on the dev build only, opened on the iPad with `pnpm dev --host` | Production stays exactly as it is. No rule changes                                                                                 | The dev build is unminified and has no `public/_headers`, so it may not reproduce the bug. The dev server is open to the whole Wi-Fi network while it runs. The laptop must be on and nearby                                     |

Decision: option 1. It is the only option that works the same on every device and browser, which
is what the user asked for. Option 2 needs a Mac and only covers Apple devices, and option 3 needs
a computer running the dev server. The bug has only been seen on the live site, and a screenshot
of the panel is the cheapest report a player can make.

Option 1 rules:

- `src/diag.ts` reads `new URLSearchParams(location.search).get('diag') === '1'` once at load.
  No other value turns it on, and nothing from the URL is shown, stored or parsed further.
- The panel is on from page load. Nothing needs a tap to open it, because taps may be what is
  broken.
- The panel is a DOM element over the canvas with `pointer-events: none`, styled by a class in
  `src/style.css` (no inline styles, so the CSP doesn't change). It is filled with `textContent`
  only, never `innerHTML`.
- The production console stays quiet even with `?diag=1`.

Option 2 would mirror `warn` and `error` entries to the production console for every player, and
dump the whole buffer with one `console.warn` when a watchdog fires. Option 3 would build the
same panel behind `import.meta.env.DEV` and `?diag=1`.

### Panel content

Sized for one screenshot from a phone or an iPad in landscape: a monospace block in the top left
corner, at most 24 lines of at most 64 characters, 11 CSS pixels, white text on a 70% black
background, and the newest log lines at the bottom. It refreshes every 500 ms from its own timer,
so it keeps updating when Phaser's loop or input has stopped.

The lines, top to bottom (`formatPanel` in `src/diag.ts`):

- `DIAG`: bundle file name, time since load, page visibility and focus.
- `screen`: window size, rotated, fullscreen, canvas box size, audio state.
- `scenes`: Game always, then every other scene that is running or paused (menus and overlays
  included), as key and status only. It ends with `+n` when more would not fit. Each scene's
  input flag is collected but not shown, and its changes are in the log.
- `input`: the input manager (`mgr`) and its touch manager, on or off.
- `dom`: browser counts: `ts` touchstart, `cv` touchstart on the canvas, `te` touchend, `tc`
  touchcancel, `pd`, `pu`, `pc` pointerdown, pointerup, pointercancel. The indented line under it
  gives the browser's current `touches.length`, the last touch target and how long ago it was.
- `phaser`: `POINTER_DOWN`, `POINTER_DOWN_OUTSIDE` (`out`) and up counts, and the time since the
  last down.
- `slots`: every Phaser pointer slot, 0 (mouse) to 4. A down slot shows `DOWN`, `(off-canvas)`
  when it started off the canvas, and how long it has been down.
- `ctrl`: `TouchControls` owners (slot id to control), held actions, claims count.
- `game`: map, level, hero, lives, hp, `dying`, `levelDone`.
- One `WARN name: detail` line per watchdog that is firing.
- `--- last N ---` and the newest log entries, newest at the bottom. An entry is time in
  seconds, a flag (`?` warn, `!` error, a space otherwise), category, message and data.

Every line is cut to 64 characters, so long entries end mid-word. A sample after the iPad bug,
with a slot left down by a lost `touchend` and later taps that Phaser never saw:

```
DIAG index-3f9c2a1b.js up 312.4s vis:visible focus:yes
screen 1180x820 rot:no fs:no canvas 1180x664 audio:running
scenes Game:running
input mgr:on touch:on
dom ts 214 cv 210 te 211 tc 3 pd 214 pu 211 pc 3
    touches:0 last:canvas 0.4s ago
phaser down 198 out 0 up 197 last 1.4s
slots 0:up 1:up 2:DOWN 4.4s 3:up 4:up
ctrl owners {} held: - claims 186
game cloud 6 penguin lives 2 hp 14/14 dying:no done:no
WARN phaserMissed: 12 canvas touches not seen by Phaser (outside
WARN stuckSlot: slot 2 down, browser has no touches
--- last 11 ---
...
308.1 life loseLife cause=boss lives=2 dying=true owners=2 held=
309.4 life respawn at=start x=96 y=356 dying=false owners=0
310.6?pointer watchdog stuckSlot detail=slot 2 down, browser has
311.0 touchui down id=1 control=jump owners=1
311.2 touchui up id=1 control=jump owners=0
312.0?pointer watchdog phaserMissed detail=12 canvas touches not
```

## Privacy, security and reviews

The log holds only game state, counts, control names, scene keys, Phaser pointer slots, error
names and messages, and the window and canvas sizes privacy.md already lists. No finger
coordinates (the control zone a finger hit is enough), no browser touch identifiers, no user
agent, no stored text. It lives in memory, is shown on screen only when the player opens the
page with `?diag=1`, and leaves the device only if the player chooses to share a screenshot.

- `privacy-reviewer` checks: no coordinates other than game positions, nothing written to storage,
  no network API anywhere in `src/log.ts` and `src/diag.ts`, the entry fields match privacy.md.
- `security-reviewer` and `pen-tester` check: the production bundle reads exactly one URL
  parameter, `diag`, with strict equality, `?diag=<markup>` and other values show no panel, the
  panel uses `textContent` only, error messages can't inject markup, `window.__log` and
  `window.__game` are absent in production, the CSP is unchanged.
- `perf-reviewer` checks: no log call allocates in a per-frame path without an `on('debug')`
  guard, no listeners or timers exist in production without `?diag=1`.

### Docs that change

- docs/spec/privacy.md: a Diagnostics section (what an entry may hold, memory only, opt-in panel).
  Written by the architect once the user chooses.
- CLAUDE.md rule 6 (option 1 only, user approval): "`window.__game`, `window.__log` and the URL
  level shortcuts sit behind `import.meta.env.DEV`. The only URL parameter the production build
  reads is `?diag=1` (ADR 0010)."
- `.claude/agents/pen-tester.md` and `.claude/agents/security-reviewer.md` (option 1): allow the
  `diag` parameter and add the checks above.
- `.claude/rules/code-style.md`: "Log through `src/log.ts`. No `console` calls elsewhere." And
  ESLint `no-console` becomes an error everywhere except `src/log.ts`.
- `.claude/rules/phaser.md`: new scene events, overlays and touch handlers get a log call.
- `.claude/skills/codebase-overview/SKILL.md`: rows for `src/log.ts` and `src/diag.ts`.

## Options considered for the module itself

| Option                                       | For                                                                | Against                                                                                    |
| -------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Own ring buffer module (chosen)              | A few dozen lines, no dependency, does exactly what privacy allows | Has to be written and tested                                                               |
| `console.*` calls scattered through the code | Nothing to build                                                   | Lost unless a console is attached, noisy in production, no counters or watchdogs, no panel |
| A logging package (for example loglevel)     | Ready-made levels                                                  | A dependency for little gain, no ring buffer or panel, and new code to vet for network use |
| Phaser's debug display                       | Built in                                                           | Draws inside the canvas, so it stops when Phaser stops, which may be exactly the bug       |

## Consequences

- Every future device-only bug gets the same tool. A bug report can be "open the game with
  `?diag=1`, reproduce, screenshot".
- Log points are part of the code a builder touches: when a handler, overlay or scene changes,
  its log call moves with it.
- Option 1 makes the production bundle read one URL parameter. The rule change is explicit and
  tested, so it can't spread to other parameters unnoticed.
- The ring buffer and counters cost about 40 KB of memory when on, nothing when off.

## Build brief

One PR from `main`, `feat/diagnostics-log`. The reef log points go in the Coral Reef PR, which
builds the code they log.

| Task | Owner         | Files                                                                                                                                                                                                                                                                                                                                                  | Check                                                           |
| ---- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| 1    | `game-dev`    | New `src/log.ts`. `eslint.config.mjs` (`no-console` error, override for `src/log.ts`)                                                                                                                                                                                                                                                                  | Unit tests in task 4, `pnpm lint`                               |
| 2    | `game-dev`    | New `src/diag.ts` (listeners, Phaser hooks, watchdogs, panel), `src/style.css` (panel class), `src/main.ts` (start diagnostics, dev `window.__log`)                                                                                                                                                                                                    | Journeys in task 5                                              |
| 3    | `game-dev`    | Log calls in `src/ui/TouchControls.ts`, `src/ui/tap.ts`, `src/scenes/GameScene.ts`, `src/scenes/MenuScenes.ts`, `src/scenes/PuzzleScene.ts`, `src/orientation.ts`, `src/save.ts`, `src/controls.ts`, `src/sfx.ts`, `src/game/bosses.ts`. `TouchControls` and `GameScene` each get a read-only `diagState()` for the panel, so `diag.ts` needs no casts | `pnpm typecheck`, existing tests still pass                     |
| 4    | `test-writer` | New `src/log.test.ts`, `src/diag.test.ts` (pure parts: parameter parsing, panel formatting, watchdog conditions)                                                                                                                                                                                                                                       | `pnpm test:coverage` (new code 90% lines, 85% branches)         |
| 5    | `test-writer` | New `tests/e2e/diag.spec.ts`, `tests/e2e/production.spec.ts`                                                                                                                                                                                                                                                                                           | `pnpm test:e2e`                                                 |
| 6    | `qa-tester`   | None. Real-device run on the iPad                                                                                                                                                                                                                                                                                                                      | Reproduce the touch bug with the panel on and send a screenshot |

Unit tests (task 4): the buffer keeps the newest 400 in order after wrapping. `off` records
nothing and `debug` records everything. Strings are cut to 60 characters and `data` to 8 keys.
Counters count. Nothing touches storage or network (spy on `localStorage`, `fetch`, `sendBeacon`
and `XMLHttpRequest`, and assert none is called). Console output only when DEV is stubbed true.
`diag` parsing: `'1'` on, absent, `'0'`, `'true'` and `'<b>'` off. Each watchdog stays quiet on a
one-tick condition, fires once after 2 ticks and once on clearing. The panel text stays within 24 lines of 64 characters and
gives the right verdict line for each of the three layers.

Journeys (task 5):

- Touch project, dev: `?diag=1` shows the panel. A tap on the panel's area still jumps (the panel
  takes no touches). The `dom` and `phaser` counts rise after taps.
- Touch project, dev: hold the joystick and SPECIAL through a death on a pit level, then check
  `window.__log` has `loseLife`, `releaseAll` or `destroy`, and that a tap after respawn reaches
  `TouchControls`. Chromium doesn't reproduce the iPad bug, so this checks the log points, not the
  fix.
- Production project: no panel and no `console.info`, `console.log` or `console.debug` messages
  without `?diag=1`. With `?diag=1` the panel shows, no network request is made after load and no
  CSP violation is reported. `?diag=<b>x</b>` shows no panel and no markup.

## Order relative to the other PRs

1. The 7-segment life bar, its own PR from `main` (ready now, docs/spec/game-design.md, Health).
2. This logging PR from `main`, once the user picks a viewing option. Tasks 1, 3 and 4 don't
   depend on the option, so a builder can start them before the answer and add the panel after.
3. The Coral Reef PR, rebased on both. It adds the reef log points above as it builds the reef,
   and the panel helps the real-device swim playtest.

If the user's answer on viewing takes a while, the reef can go second and the logging PR adds
the reef log points after it. The order is a recommendation, not a dependency.
