# Privacy

Biomebound collects no personal data. It has no accounts, no server of its own, no analytics, no
ads and no tracking. Players may be children, so this stays a hard rule (CLAUDE.md rule 1).

## Storage inventory

The only data the game stores, in the player's own browser (localStorage). Nothing is sent
anywhere. Anything not listed here is not allowed until the architect adds it and the user
approves.

| Key                        | Holds                                                                                                                                                        | Written when                                                                                  | Read when                                                         |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `bubbagames.biomebound.v2` | Progress: version (`2`), hero id, difficulty, the list of cleared world ids, and the world (or King Karrot's arena) and level in progress or "on map select" | A level starts, a world boss is beaten, Game Over MAP SELECT is chosen, a v1 save is migrated | The title screen, a dev URL level start, and to log an erase      |
| `bubbagames.controls.v1`   | Two key codes per action                                                                                                                                     | A key is changed or cleared. Removed when controls are reset                                  | Any scene with input                                              |
| `bubbagames.biomebound.v1` | The old progress key: world, level, hero id and difficulty                                                                                                   | Never. It is only removed                                                                     | When progress is loaded, to migrate it to v2 or remove a leftover |

All are validated on load (`src/save.ts`, `loadBindings` in `src/controls.ts`). Unknown,
out-of-range or tampered values fall back to the defaults. If the browser blocks storage, the game
still plays and keeps settings for the current visit only. Key bindings it won't save are held in
memory, and win over any older stored ones, until the page is reloaded or a later save or reset works.
A controls reset that the browser blocks is held the same way, and the stored bindings stay until a
later save or reset works. The cleared list travels between scenes
in memory, so a visit with blocked storage can still clear every world. Reset Progress on the title
screen removes the v2 key and any leftover v1 key once the player confirms. Beating King Karrot also
erases the progress, before Victory.

The old progress key, `bubbagames.biomebound.v1`, is looked for each time progress is loaded. If it is there,
it is migrated or, beside a v2 save, only removed (see Migration below).

### Progress version 2 (ADR 0014, approved by the user 2026-12-21, built in PR A)

Map select needs the list of cleared worlds, so the progress key is `bubbagames.biomebound.v2`.

Example: `{"v":2,"character":"santa","difficulty":"normal","cleared":["coral","desert"],"map":"tundra","level":3}`.
The longest valid save is 139 characters. It holds no time, count of plays, score, name or anything else.

The Title reads the save for the CONTINUE label, the starting difficulty and CONTINUE itself. In the
dev build only, a level started from the URL reads it for the cleared list. Reset Progress and beating
King Karrot read it once more before erasing it, for the `save cleared` log entry (see Diagnostics). Map
select, Game and Game Over take the hero, difficulty and cleared list from the scene that started
them and write the save from that, never from storage. Hero select before the final fight takes the
same values and writes nothing. The hero chosen there is saved when the arena starts.

Checks on load, each falling back without a crash:

- Not JSON, not an object or `v` not `2`: no save.
- `character` not a hero id: no save (as v1).
- `difficulty` unknown: `normal` (as v1).
- `cleared` not an array, longer than 6, or holding a value that is not in `MAP_ORDER` or a
  duplicate: `[]`. `'king'` is never valid in the list.
- `map` and `level`: both `null` means "on map select". Otherwise `map` must be in `MAP_ORDER`
  with `level` 1 to `LEVELS_PER_MAP`, or be King Karrot's arena (next point). Anything else falls
  back to "on map select".
- King Karrot's arena: `map` `'king'` is valid only with `level` 6 and all six worlds in `cleared`.

Migration, once: if there is no v2 key and the v1 key holds a valid v1 save, the game writes a v2
save with the same hero, difficulty, world and level, and a `cleared` list of every world before
the saved one in `MAP_ORDER` (the old fixed order). Then it removes the v1 key. An invalid v1 save
is removed. If the v2 write is blocked, the v1 key stays and the next load tries again. If both
keys exist, v2 is used and v1 removed. A blocked removal is logged and never loses the save. As
today, a player who writes a valid save by hand can mark worlds cleared and start King Karrot's
fight. The data stays in their own browser and there is nothing to protect.

The checks cover shape, not history. A player who writes a valid save by hand can start any
released world or its boss. This is accepted (review of `feat/mossvine-wilds`, 2026-12-20, pen #1):
the data stays in the player's own browser, there is no score or account to protect, and Reset
Progress puts things back.

Key bindings that hold one key twice, on two actions or on one, are no longer accepted (pen #2 of
the same review accepted them). They load as the defaults, and the stored copy stays until the
player changes a key or resets.

## Network

The game makes no network requests after the page loads. The Content Security Policy in
`public/_headers` enforces this. `connect-src` and every other fetch source are `'self'`, except
that `img-src` and `media-src` also allow `data:` and `blob:` for the art and sound made in code
(these never reach the network). `object-src`, `base-uri`, `form-action` and `frame-ancestors`
are `'none'`. The production journeys check the policy is sent.

## Device information

To choose keyboard or touch controls and the landscape layout, the game reads
`navigator.maxTouchPoints`, `'ontouchstart' in window`, `matchMedia('(pointer: coarse)')`, the
window size and `screen.orientation` (`src/touch.ts`, `src/orientation.ts`). In touch mode, and
on any device when diagnostics are on (`?diag=1`), it also checks whether the page is fullscreen
(`document.fullscreenElement`). In touch mode it checks whether the browser supports fullscreen
(`'requestFullscreen' in document.documentElement`) and the size of the game's box on the page
(`getBoundingClientRect`). On every visit, once a level has started, the game reacts to the tab
being shown again (Phaser's `VISIBLE` event) so that game time stands still while the tab is hidden.
It stores nothing from that. With diagnostics on it also reads what the Diagnostics section below
lists: page visibility (`document.visibilityState`), window focus (`document.hasFocus()`), the
canvas size on the page, whether a page came back from the browser's back and forward cache
(`pageshow` `persisted`) and the audio context state. The results stay in memory for the current
visit. They are never stored or sent. Finger positions and pointer ids are also kept in memory
only. Positions are never logged. Which finger is on which control, and where the joystick knob is,
are cleared on release, pause, resume and scene shutdown. The last position of a finger can stay in
memory, in Phaser and in the touch controls, until the next touch overwrites it or the page is
reloaded. During a level in touch mode, all this includes fingers in the empty bars beside the game
(ADR 0016). The browser's touch identifier is only compared, to match a move to its finger, and
never logged. Reading any other device
information needs the architect to add it here first.

## Diagnostics

The game keeps a small diagnostics log so device-only bugs can be traced (ADR 0010,
`src/log.ts` and `src/diag.ts`). It helps find bugs and is not tracking. Nothing in it identifies a player.

### What a log entry may hold

An entry is a time in whole milliseconds since the page loaded, a level, a category, a short
fixed message written in code, and at most 8 values (numbers, true or false, or short strings cut
to 60 characters). The values may only be:

- game state: map, level, hero, difficulty, lives, hp, flags such as `dying`, enemy kind and state, boss
  kind, move and hp, puzzle kind and result, power-up, level seed (levels 1 to 5), obstacle
  counts, and the index or tile position of an obstacle or zone (for example an undertow zone)
- map select and progress state (ADR 0014): the number of cleared worlds, the map select mode
  (`'new'` or `'return'`), the map chosen on map select, the Game Over choice (`'again'`,
  `'select'` or `'title'`), and in the `save saved` entry the map `'select'` with level `0` for a
  save on map select
- King Karrot state (game-design.md, King Karrot, Log points): the chosen and used difficulty,
  phase, shield, mini boss kind, whether a beaten mini boss's heal was placed or queued, hit
  amounts and threshold, and for each arena item its kind, what brought it and why it went. The
  length in ms is logged for a rainbow or a silver orb only, and the position in game coordinates for
  placed items only
- hero positions and velocities, enemy, boss, summon and obstacle positions, and enemy
  velocities, in game coordinates (rounded pixels, or pixels per second, in the 960 by 540
  game, never screen or finger positions)
- counts of browser and Phaser touch and pointer events, `touches.length` and
  `changedTouches.length`, the pointer type, and whether the target was the canvas, the body or
  something else
- Phaser pointer slot numbers (0 to 4: slot 0 is the mouse, 1 to 4 are touches) and their down,
  touch and canvas flags
- control names (`joy`, `attack`, `special`, `menu`, `jump`, or `idle` for a finger that another one
  keeps off the joystick), whether the finger landed in a bar beside the game (`bar`), owner counts
  and button labels
- scene keys, scene events and the data keys passed (not their values)
- the device information in the section above, plus page visibility, window and Phaser focus,
  the fullscreen state, `pageshow` `persisted` and the audio context state
- error names, error messages cut to 120 characters, script file names without their path, and
  line and column numbers. The message is the browser's text as is. It can come from any script
  on the page, including browser extensions, so with `?diag=1` it can show on the panel and in a
  screenshot. It is drawn as plain text and never as markup
- which save or bindings check failed, and the operation that hit blocked storage (`read`,
  `write` or `remove`)
- in the `save cleared` entry (Reset Progress, or King Karrot beaten), the map and level
  of the save being removed, only after the save passes the checks in `parse` (`src/save.ts`). A
  save on map select shows as map `'select'` and level `0`. If any check fails, the entry has no
  values
- in the `save migrated` entry (ADR 0014), the versions (`1` to `2`) and the number of cleared
  worlds. The entry is written only after the v1 save has passed its checks and the v2 save has
  been written
- the name of the game's own script file, shown on the panel to identify the build
- art timing, in the `boot art` and `world art` entries (ADR 0013): how long drawing the game's
  art took in whole milliseconds from `performance.now()`, the number of textures, the map ids
  kept, and the number of world textures drawn or removed. Never finer timings, and never values
  from other performance or memory APIs

### What a log entry must never hold

- finger or pointer coordinates (the control a finger hit is enough)
- browser touch identifiers (`Touch.identifier`) or pointer ids from the browser
- the user agent, platform, language, time zone or any other device detail not listed here
- stored text: the saved progress string, key codes from the bindings, or any value read from
  storage that failed a check. A value read from storage may be logged only once it has passed
  validation and is a known game value: a map id from `MAP_ORDER` or `'king'`, or a level from 1
  to `LEVELS_PER_MAP`, as in the `save cleared` entry
- anything from the URL other than whether `diag` equals `1`

Code that parses a stored value (`JSON.parse` in `src/save.ts` and `src/controls.ts`) keeps the
parse inside `try` and logs only a reason code. Newer browsers quote part of the input in a
`JSON.parse` error message, so an uncaught parse error would put stored text in the error log.

### Where it lives

The log is a ring buffer of 400 entries plus a few counters, in memory only. Reloading or
closing the page empties it. It is never written to storage and never sent: `src/log.ts` and
`src/diag.ts` call no network or storage API. On a normal visit the threshold is `off`, so
nothing is recorded and no listener, timer or panel exists.

### The panel and the `diag` parameter

The panel shows only when the player opens the page with `?diag=1`. No other value turns it on,
and nothing from the URL is shown, stored or parsed further. The panel is text over the game
that takes no touches. The log leaves the device only if the player takes a screenshot of the
panel and chooses to share it.

### Console output

The production console prints nothing from the log, with or without `?diag=1`. Only the dev build
(`pnpm dev`) mirrors log entries to the console. Uncaught errors still reach the browser console
in every build, because the browser prints them itself.

## URL parameters

The production build reads one URL parameter, `diag`, and only checks whether it equals `1`
(ADR 0010). The level shortcuts (`map`, `level`, `char`, `diff`), `log` and `touch` (`?touch=1`
or `?touch=0` forces touch mode on or off, `src/touch.ts`) work in the dev build only (CLAUDE.md
rule 6). Adding another parameter to the production build needs the architect to
add it here first.

## Hosting

Cloudflare serves the static files. The game adds no Cloudflare analytics or logging of its own.
Cloudflare's own handling of requests is covered by Cloudflare's policies.

## Things that would change this spec

Leaderboards, accounts, sharing, cloud saves, chat or any third-party service. Each needs a user
decision first, because some would need a privacy notice or parental consent.
