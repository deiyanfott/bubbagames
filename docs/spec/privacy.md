# Privacy

Biomebound collects no personal data. It has no accounts, no server of its own, no analytics, no
ads and no tracking. Players may be children, so this stays a hard rule (CLAUDE.md rule 1).

## Storage inventory

The only data the game stores, in the player's own browser (localStorage). Nothing is sent
anywhere. Anything not listed here is not allowed until the architect adds it and the user
approves.

| Key                        | Holds                                | Written when     | Read when            |
| -------------------------- | ------------------------------------ | ---------------- | -------------------- |
| `bubbagames.biomebound.v1` | World, level, hero id and difficulty | A level starts   | The title screen     |
| `bubbagames.controls.v1`   | Two key codes per action             | A key is changed | Any scene with input |

Both are validated on load (`src/save.ts`, `loadBindings` in `src/controls.ts`). Unknown,
out-of-range or tampered values fall back to the defaults. If the browser blocks storage, the game
still plays and keeps settings for the current visit only. Reset Progress on the title screen
removes the progress key once the player confirms.

## Network

The game makes no network requests after the page loads. The Content Security Policy in
`public/_headers` enforces this (`connect-src 'self'`, and every other source `'self'` only), and
the production journeys check the policy is sent.

## Device information

To choose keyboard or touch controls and the landscape layout, the game reads
`navigator.maxTouchPoints`, `'ontouchstart' in window`, `matchMedia('(any-pointer: fine)')`, the
window size and `screen.orientation` (`src/touch.ts`, `src/orientation.ts`). On touch devices it
also checks whether the page is fullscreen (`document.fullscreenElement`), whether the browser
supports fullscreen (`'requestFullscreen' in document.documentElement`) and the size of the
game's box on the page (`getBoundingClientRect`). The results stay in
memory for the current visit. They are never stored or sent. Finger positions and pointer ids are
also kept in memory only and cleared on release, pause, resume and scene shutdown. Reading any
other device information needs the architect to add it here first.

## Hosting

Cloudflare serves the static files. The game adds no Cloudflare analytics or logging of its own.
Cloudflare's own handling of requests is covered by Cloudflare's policies.

## Things that would change this spec

Leaderboards, accounts, sharing, cloud saves, chat or any third-party service. Each needs a user
decision first, because some would need a privacy notice or parental consent.
