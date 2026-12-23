# 0008 Touch mode follows the primary pointer

Status: accepted (2026-12-15). Supersedes the "When to show" part of ADR 0007. Waiting for the
real-device check (docs/STATUS.md).

## Decision

Every touchscreen device gets the touch controls, except laptops and desktops (touchscreen laptops
included), which keep the keyboard controls. The user's decision.

The game is in touch mode when both are true:

- the device has touch: `navigator.maxTouchPoints > 0 || 'ontouchstart' in window`
- its primary pointer is coarse: `matchMedia('(pointer: coarse)').matches`

It no longer reads `(any-pointer: fine)`. The DEV `?touch=1` and `?touch=0` override stays. The
keyboard still works in touch mode, because `ActionKeys` merges both.

## Context

ADR 0007 showed touch controls only on touch-only devices: a touchscreen and no
`(any-pointer: fine)` device. On a 3rd generation iPad Pro (current iPadOS, Chrome, which uses
WebKit like every iPad browser) with an Apple Pencil paired, the user got the keyboard version: key
hints on the title and taps did nothing. The iPhone works.

WebKit bug 212580 (fixed in r268384, October 2020) makes iPadOS report `(any-pointer: fine)` while
a stylus is expected (`UIScribbleInteraction.isPencilInputExpected`), and it stays on for 10
minutes after. So any iPad with a paired Pencil, a trackpad or a mouse got keyboard mode. ADR 0007
already listed the same risk for Android phones with a built-in stylus.

Patrick Lauke's published media query results
(patrickhlauke.github.io/touch/pointer-hover-any-pointer-any-hover/results) show what each device
reports as its primary pointer:

| Device and input                             | `pointer: coarse` | `any-pointer: fine` |
| -------------------------------------------- | ----------------- | ------------------- |
| iPad, touch and Pencil (iOS 13.5)            | true              | true after 212580   |
| iPad, touch and mouse or trackpad (iOS 13.4) | true              | true                |
| Galaxy Note 4, touch and stylus (Chrome 81)  | true              | true                |
| Galaxy Note 4, Samsung Internet              | true              | true                |
| Surface in tablet mode                       | true              | not checked         |
| Surface with Type Cover                      | false (fine)      | true                |

These results predate Apple's Pencil change. Nothing found says WebKit also changed the primary
`pointer`, but only the user's iPad can confirm it, so the real-device check is part of acceptance.

## Expected result

| Device                                                      | Controls |
| ----------------------------------------------------------- | -------- |
| Phone, with or without a stylus                             | Touch    |
| iPad, with or without Pencil, keyboard case or trackpad     | Touch    |
| Android tablet, with or without a stylus                    | Touch    |
| Windows tablet (Surface) without its keyboard (tablet mode) | Touch    |
| Windows tablet (Surface) with its Type Cover attached       | Keyboard |
| Touchscreen laptop                                          | Keyboard |
| Laptop or desktop with no touchscreen                       | Keyboard |

## Options considered

| Option                                             | For                                                                                                         | Against                                                                                                                                         |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Touch and primary pointer coarse (chosen)          | Matches the user's rule on every device in the table. One media query swapped for another, no new data read | Not yet confirmed on a current iPad with a Pencil. A tablet whose browser reports a fine primary pointer gets keyboard mode                     |
| Keep touch and no `(any-pointer: fine)` (ADR 0007) | No change                                                                                                   | Broken on iPads with a Pencil, trackpad or mouse and on stylus phones                                                                           |
| Touch and `(hover: none)`                          | Also primary-pointer based                                                                                  | Hover is a weaker proxy for "played with fingers". Same evidence gap, and no device in the table where it does better                           |
| Any touchscreen gets touch mode                    | Simplest                                                                                                    | Touchscreen laptops lose the keyboard layout, against the user's decision                                                                       |
| Read the user agent                                | Can name iPad or phone directly                                                                             | iPadOS reports itself as a Mac since 13. Fragile, and adds a new device read to privacy.md                                                      |
| Switch to touch mode on the first finger touch     | Follows what the player actually does                                                                       | Scenes lay out once per mode, so it needs a mid-game rebuild. A tap on a touchscreen laptop would flip it, against the user's decision          |
| A "touch controls" toggle on the title screen      | Player can fix any wrong guess                                                                              | A keyboard-mode title can't be tapped, so a stuck touch player can't reach it. Remembering it adds a storage key that needs the user's approval |

## Consequences

- `src/touch.ts` swaps one media query read. `docs/spec/privacy.md` lists `(pointer: coarse)`
  instead of `(any-pointer: fine)`.
- "Touch-only device" is no longer accurate, since an iPad with a Pencil or a trackpad gets touch
  mode. Specs say "touch mode" or "touch devices" instead. The `touchOnly` export keeps its name in
  this change to keep the fix small. Renaming it is a separate STATUS item. (Renamed to `touchMode`
  on 2026-12-23, with `detectTouchOnly` now `detectTouchMode`. The build brief below keeps the old
  names.)
- If the real-device check shows a current iPad with a Pencil reports a fine primary pointer, this
  rule fails there too. The next step would be the first-touch switch above, which needs its own
  plan.
- The Playwright phone projects (Chromium emulation with `hasTouch` and `isMobile`) must report
  `(pointer: coarse)`, or the touch journeys would run in keyboard mode and fail loudly.
- Chromium's touch emulation always reports a coarse primary pointer, even with `isMobile` off
  (checked on Chrome and on the headless shell CI uses). Playwright can't emulate a touchscreen
  laptop as it is. The touchscreen laptop journey in `tests/e2e/menus.spec.ts` keeps the real touch
  points and detection code and answers only the two pointer queries the way a laptop does.

## Build brief

Owner: `game-dev` for the code, `test-writer` for the tests (one agent can do both).

Files: `src/touch.ts`, `src/touch.test.ts`, and one assertion in an existing touch journey under
`tests/e2e/`. No other files.

Code (`src/touch.ts`):

- Replace the `(any-pointer: fine)` read with `window.matchMedia('(pointer: coarse)').matches` and
  return `hasTouch && primaryIsCoarse`.
- Rewrite the doc comments (file header and `detectTouchOnly`) to the new rule: touch mode on
  touchscreen devices whose primary pointer is coarse (phones, tablets with or without a stylus,
  keyboard case or trackpad). Laptops and desktops, touchscreen or not, keep the keyboard. Link
  ADR 0008 and WebKit bug 212580 as the reason `any-pointer` is not used.
- Keep the `touchOnly` export name and the DEV `?touch=` override as they are.

Unit tests (`src/touch.test.ts`): change the `matchMedia` mock so a device describes its primary
pointer (`coarse` or `fine`) and whether any fine pointer exists, and answer `(pointer: coarse)`,
`(pointer: fine)`, `(any-pointer: fine)` and `(any-pointer: coarse)` consistently. Then cover:

| Case                                                    | Touch | Primary | Any fine | Expected |
| ------------------------------------------------------- | ----- | ------- | -------- | -------- |
| Phone                                                   | 5     | coarse  | no       | touch    |
| Older browser with only `ontouchstart`, coarse          | 0     | coarse  | no       | touch    |
| iPad with Pencil paired                                 | 5     | coarse  | yes      | touch    |
| iPad with trackpad or mouse                             | 5     | coarse  | yes      | touch    |
| Android phone with a built-in stylus                    | 5     | coarse  | yes      | touch    |
| Surface in tablet mode, no Type Cover                   | 10    | coarse  | no       | touch    |
| Surface with Type Cover                                 | 10    | fine    | yes      | keyboard |
| Touchscreen laptop                                      | 10    | fine    | yes      | keyboard |
| Desktop, no touch                                       | 0     | fine    | yes      | keyboard |
| Coarse primary but no touch (for example a TV remote)   | 0     | coarse  | no       | keyboard |
| `?touch=1` on a desktop and `?touch=0` on a phone (DEV) |       |         |          | forced   |
| `?touch=1` ignored in production                        |       |         |          | keyboard |
| No `window`                                             |       |         |          | keyboard |

Name the stylus and iPad tests after the device, so a future change to `any-pointer` fails a test
that says why.

Journeys: no journey behaviour changes. Playwright's Chromium touch emulation is expected to report
a coarse primary pointer, but this was not checked. Add one assertion to an existing touch journey
that `matchMedia('(pointer: coarse)').matches` is true in the phone projects, so an emulation
change shows up as a clear failure instead of a puzzling one. The `gameplay` project has no touch
points, so it stays in keyboard mode whatever pointer headless Chromium reports.

Check: `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage` and `pnpm test:e2e` pass. Then the
real-device check in docs/STATUS.md.
