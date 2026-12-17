# Review: diagnostics log and `?diag=1` panel (PR #18)

Branch `feat/diagnostics-log`, HEAD b168a9d, reviewed against `main`. Design: ADR 0010.
Test data: 366 unit tests, coverage 99.84% lines and 98.1% branches (thresholds raised, none
lowered), 75 Playwright journeys. Bundle measured by the coordinator: 441,555 bytes gzip on
main, 447,061 on this branch (5.5 KB gzip added, 16.3 KB minified).

## Summary

Overall verdict: **FAIL** (test quality), with no security or privacy problems.

| Lens         | Verdict                            |
| ------------ | ---------------------------------- |
| Code quality | CONCERNS (1 high, 1 medium, 8 low) |
| Security     | PASS (2 low)                       |
| Performance  | PASS (5 low)                       |
| Test quality | FAIL (3 high, 4 medium, 3 low)     |
| Privacy      | PASS (2 low)                       |
| Pen test     | PASS (2 info)                      |

## Code quality

Verdict CONCERNS. No crash, save loss or softlock. Follows ADR 0010 option 1, log calls change no behaviour. Deviations mostly sound (two-tick confirm, 60+60 error split, per-start re-attach, hurtPlayer cause, levelSeed); touch-manager null fix correct. Ghost-finger change is the exception.
1 high src/diag.ts:189-195, 178-181 ghost-finger needs every Phaser slot up, stuck-slot needs touches === 0. In the likely iPad case WebKit drops touchend, so the browser list and a Phaser slot both stay down: neither watchdog fires, no WARN for the case it was built for. Fix: add a condition: browser touches > 0, a slot isDown, no touch event for over 2 s, and no TouchControls owner for that slot. Or drop the slot check and accept false alarms. Architect adds it to the ADR.
2 medium src/ui/TouchControls.ts:326-335 `listeners` in the destroyed entry is always 0: InputPlugin's own SHUTDOWN handler (registered in start() before create()) runs removeAllListeners before this destroy. The ADR point "one that never removed its listeners would show here" can never show. Fix: count before the off calls, or drop the field and say why.
3 low src/diag.ts:593-597 gameDownAtClaim taken only on a tick; unclaimed downs in the same tick as a claim are hidden. Fix: TouchControls.down records phaser.gameDown count at claim time.
4 low TouchControls.ts:169 releaseAll(cause = 'pause') default hides a forgotten cause. Make it required.
5 low diag.ts:136-145 three `as Record<WatchdogName,...>` casts without a why comment. Typed loop or comment.
6 low diag.ts:204 TSDoc says returns changes but not that it mutates state (readonly props). Say so.
7 low diag.ts:455 every watchdog logs as touchui, including stuckDying (life) and orphanPause (scene). Map each to its category.
8 low diag.ts:435,437,539 [0 x6] and [null x6] magic sizes; lastDownAt bounds-checked but upSince (600) not. Size from game.input.pointers.length, one guard.
9 low diag.ts:509-516 input flags omit mouse manager enabled (ADR lists it); key named scene here but key elsewhere (524). Add mgrMouse null-safe, one key name.
10 low diag.ts:480 'blur' etc bare strings because Phaser is type-only; reason not stated. Comment that they match Phaser.Core.Events.
Checked fine: ring buffer, off early return, DEV-only console, ESLint override, diag strict equality, textContent, style.css, idempotent re-attach, PANEL_SCENES keys exist, isBooted timer guard, save and bindings refactors keep behaviour and log no stored text, writing style.
Notes: fix #1 before the iPad run; #2 is small.

## Security

Verdict PASS. No critical, high or medium findings. Source and diff read, dist/ not checked.
1 low src/diag.ts:410-422 error and unhandledrejection text on the panel can come from scripts other than the game (extensions, library rejections), cut to 120 chars. Can't inject markup (textContent only, diag.ts:459). Worst case misleading text, only with ?diag=1. Optional: note in privacy.md that the message comes from the browser as is.
2 low src/log.ts:109-113 the `log` URL param is read after an import.meta.env.DEV early return, so production never reads it, but removal relies on the minifier. Fix: production.spec.ts or a build check greps dist/assets/*.js for __game, __log, "log" param use and ?map=.
Checked fine: only `diag` read in production with === '1' (diag.ts:41, main.ts:55); touch, log and level shortcuts DEV-gated; panel created with createElement('pre'), className, aria-hidden, written only by textContent; no innerHTML etc in src; _headers untouched; styling is .diag-panel class; no .style writes; __game and __log DEV only (main.ts:57-60); no network, storage, eval in log.ts/diag.ts; save and bindings log only check names, operation and errorName; listeners passive, install only with ?diag=1 or dev; ESLint no-console error with override for log.ts only; no dependency changes.
Notes for architect: nothing blocks. Cheapest follow-up: production bundle check for dev-only strings (finding 2).

## Performance

Verdict PASS. No per-frame allocations, nothing installed in production without ?diag=1. Bundle not measured by the reviewer (no shell).
1 low GameScene.ts pauseUnder, onResume, loseLife, respawn: this.touchUi?.diagState() runs even with the log off (Array.from of owners, HELD_ACTIONS.filter, object literal). Event paths, tiny. Fix: wrap in if (log.on('info')) as releaseAll and destroy do.
2 low GameScene.ts create(): level built data runs def.statics.filter(isBlocker) every level start with the log off. Guard with log.on('info').
3 low diag.ts tick: with the panel on, log.entries() copies 400 entries every 500 ms, formatPanel keeps ~12. Add log.tail(n).
4 low log.ts record: clean(data) allocates per entry, only when the log is on. Accept or correct ADR "preallocated" wording.
5 low bosses.ts next(): boss move data object built unguarded each move change. Optional guard.
Checked fine: startDiagnostics returns at first line in production without diag; log.count and level methods one comparison; debug calls in touch move paths guarded; down/up unguarded but once per tap; one setInterval; scene hooks attached once; attach removes before re-adding; textContent once per tick.
Estimate 8 to 10 KB minified (3 to 4 KB gzip); all of diag.ts ships.
Bundle measured by coordinator: main index.js 1,654,102 bytes (441,555 gzip), branch 1,670,385 bytes (447,061 gzip). Added 16.3 KB minified, 5.5 KB gzip.

## Test quality

Verdict FAIL (save behaviour changed with no new tests; the rule for saves makes that a FAIL). Coverage 99.84 lines, 98.1 branches, thresholds raised, none lowered.
1 high src/save.ts:23-71 save log points untested (json, shape, map, level, character rejections; blocked read, write, remove; saved and cleared), including the privacy promise that stored text is never logged. Fix: save.test.ts tests each reason, blocked ops, saved/cleared; store "secret" and assert no entry contains it.
2 high tests/e2e/production.spec.ts:88 the ?diag=1 production test checks only CSP. Console must stay quiet with ?diag=1 too. Fix: add the info/log/debug console filter to that test.
3 high src/diag.test.ts markup injection tested only via the URL. No test sends markup through an error message into the panel. The fake panel is a plain object, so innerHTML would pass. Fix: journey with ?diag=1 throwing new Error('<img src=x>'), assert no img appears and the panel text contains "<img".
4 medium src/diag.test.ts:593 "installs nothing in production" checks only window listeners and timers. Also assert no document listeners, no game.events handlers, no scene start hooks.
5 medium tests/e2e/diag.spec.ts:84 death journey calls loseLife via evaluate, skipping the real death path and cause. Use a pit death, assert cause, up for both fingers, releaseAll/destroyed, and a last-life GameOver run.
6 medium src/ui/TouchControls.ts:192-213 nothing guards against an allocating log call in the move path. Unit test move and endFrame at threshold info expect zero log calls, or a lint rule.
7 medium src/diag.ts storage and network spies exist only for log.ts. Spy around startDiagnostics with ?diag=1 and some ticks.
8 low tests/e2e/diag.spec.ts:44 panel touch test proves Phaser got the tap, not that the hero jumped. Assert a down entry with control jump, or the hero's y.
9 low src/controls.test.ts:384 json and reserved-key reasons untested. Threshold left at warn for later tests: reset in afterEach.
10 low src/diag.test.ts:907 stale "BUG ... Remove .fails" comment. Change to a regression note.
Good: watchdogs fire once after 2 ticks and clear once; diag param cases; fake timers correct; no bare timeouts.

## Privacy

Verdict PASS.
1 low docs/spec/privacy.md:28-38 Device information still lists only the original reads and says reading other device info needs the architect to add it first. visibilityState, hasFocus, canvas client size, pagehide/pageshow persisted, AudioContext.state are covered by the Diagnostics "may hold" list but not cross-referenced. The fullscreen check also runs outside touch mode with ?diag=1 on desktop (diag.ts:404,621), but line 33 says "In touch mode". persisted is not named. Fix: one sentence pointing Device information to the Diagnostics reads, drop "in touch mode" for the fullscreen check when diagnostics are on, name persisted.
2 low diag.ts:410-422 error message cut correct. Newer engines include input in JSON.parse messages, so a stored string could show if a parse error were ever uncaught. Both parses are caught today (save.ts:44, controls.ts) and log only a reason code. Suggest a rule that storage parsing stays inside try.
Checked fine: no finger or pointer coordinates (respawn logs game coordinates, allowed); p.id is Phaser's slot, not Touch.identifier; no user agent; save and bindings log only reason code and error name, no key codes; no storage writes, no network, no innerHTML; diag === '1', production returns before listeners without it; console mirror DEV only; __log and ?log=debug dev only.
Notes: dist not built by the reviewer. ADR lists a cancelled tapZone tap log, but src/ui/tap.ts has none (drift, not privacy).

## Pen test

Verdict PASS. Production build at 127.0.0.1:4173 with _headers, Playwright Chrome. Server stopped.
1 Info phaserMissed watchdog fires on taps landing on the letterbox outside the canvas: it compares dom.touchstart with phaser.down only, but Phaser reports those as POINTER_DOWN_OUTSIDE. Evidence: 844x390 touch, 4 taps at (20,20): panel "phaser down 0 out 4" and "WARN phaserMissed: 4 touches not seen by Phaser". Could mislead the iPad diagnosis. Fix: count phaser.outside as seen in phaserLag (diag.ts ~164), or only count browser touches targeting the canvas.
2 Info panel scenes line covers Game, Pause, Puzzle, Select, GameOver only; on Title and other menus shows "scenes -". Add menu scenes to PANEL_SCENES.
Passing: without diag no panel, no __log or __game; bundle has no __game, __log, console.debug, source maps, localhost; one console.info is matter-js; /_headers and *.map 404. ?diag=1: panel, no requests after load, no CSP violations, 8 headers. Panel shows for ?diag=1#x, ?diag=%31, ?diag=1&diag=2 (first wins), dev shortcuts ignored. No panel for ?diag=true, 0, 2&diag=1, DIAG=1, <b>x</b>, #diag=1, 1%20. 8000-char query fine (64 chars a line); 60000 gets 431 from the local server. Markup injection: panel is one <pre> with no child elements in every case (errors and rejections with <img onerror> and <b>; storage markup, **proto**, 1e309, 200 KB, non-JSON, null, arrays, numbers, blocked storage; scene data; window size). Panel pointer-events none, no focus, elementFromPoint returns canvas, taps under it reach Phaser. No page errors with tampered storage. Console quiet in both modes. pnpm audit clean.
Not tested: Game scene with ?diag=1 and tampered storage (no production level shortcut); real iOS; live headers.
Note: window.error puts up to 120 chars of any page error on screen, including browser extension errors, which will appear in screenshots. Acceptable for opt-in; privacy.md could say so.
