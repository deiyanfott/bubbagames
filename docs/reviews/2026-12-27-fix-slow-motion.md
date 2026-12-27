# Review of PR #73: slow motion on slow devices

Branch `fix/slow-motion` against `main`, at 5caec48, on 2026-12-27. The only change to the game is
`fps: { panicMax: 0 }` in `src/main.ts` (ADR 0017).

| Lens        | Verdict | Critical/high/medium/low |
| ----------- | ------- | ------------------------ |
| Code        | PASS    | 0/0/0/6                  |
| Security    | PASS    | 0/0/0/1                  |
| Performance | PASS    | 0/0/0/2                  |
| Test        | PASS    | 0/0/0/4                  |
| Privacy     | PASS    | 0/0/0/0                  |

`pen-tester` was skipped (user). Test data: CI run 52026976392 on 5caec48, which finished after the
reviews: all five shards passed, 271 of 284 journeys passed, 13 skipped, no retries, slowest shard 8m44s. 1529
unit tests passed with every threshold at 100%.

The reports are as the reviewers wrote them, with repo paths in place of full paths and smaller headings.

## Code

#### Verdict: PASS

No finding blocks the merge. The code change is correct, and the ADR's account of the cause matches Phaser 4.3.0. All six findings are low and concern stale or inconsistent wording.

#### Findings

| #   | Severity | File:line                                                            | Issue                                                                                                                                                                                                                                                                                                                                                                                                   | Suggested direction                                                                                                                                                                |
| --- | -------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/decisions/0014-map-select-and-king-karrot.md:395 and 487        | Two passages still state the old behaviour in the present tense: "The delay is longer on a slow device just after a page load" and "The last one is long because Phaser counts about 16.7 ms a frame for the first 120 frames". Amendment 12 (line 231) corrects them, but a reader of the design section gets no pointer to it. The status paragraph (line 8) mentions only the 2026-12-22 amendments. | Add "(no longer, see amendment 12)" at both places, and the 2026-12-27 date in the status.                                                                                         |
| 2   | low      | docs/decisions/0012-forest-and-sugarplum-shared-rules.md:221 and 262 | The rule still says Arcade takes "one 1/60 s step per drawn frame", and line 262 still says the global fix "needs its own ADR". The header (line 11) and the amendment at the end correct this, but nothing at the lines themselves does.                                                                                                                                                               | Add a short "see the amendment of 2026-12-27" at line 221, and optionally at 262.                                                                                                  |
| 3   | low      | docs/decisions/0017-slow-motion-on-slow-devices.md:8                 | "STATUS and ADR 0012 say that Arcade physics takes one 1/60 s step..." stops being true with this PR, which corrects STATUS and amends ADR 0012.                                                                                                                                                                                                                                                        | Use the past tense: "Until this ADR, STATUS and ADR 0012 said".                                                                                                                    |
| 4   | low      | docs/STATUS.md:69, 100 to 109                                        | The open item at 69 says in the present tense that the slow motion happens for the first 120 frames, then says this phase removes it. The B7 item (100) also describes the cap as current, and ends "once that plan is built", although the build is done on this branch. After the merge, both would describe a removed fault.                                                                         | Reduce the item at 69 to what stays open (the unfocused window and the device check). In the B7 item, put the cap in the past tense and say the warnings can be checked again now. |
| 5   | low      | tests/e2e/levels.spec.ts:366                                         | The comment says "About 0.92 is expected". ADR 0017, build step 2, says about 95% for the same journey. Working it out from `smoothDelta` over 60 frames gives about 0.95 at this frame time, falling towards 0.92 only on much longer frames. The ADR results give the ratio without the fix (0.39 and 0.37) but not the one with it.                                                                  | Use one figure in both places, ideally the measured one, and add it to the ADR results.                                                                                            |
| 6   | low      | tests/e2e/reef.spec.ts:381 and 392                                   | The `window as unknown as { __trenchHit... }` cast is written twice, once with the property required and once optional. The code style asks for a reason beside an assertion. The specs already use this pattern (for example `__held` in levels.spec.ts), so it is consistent with its surroundings.                                                                                                   | Optional: one small type for the page's extra field, used in both places.                                                                                                          |

**Checked and correct**

- **The fix:** `resetDelta` sets `_coolDown = panicMax`, so 0 skips the cap in `smoothDelta`. `_coolDown` can go negative while the window is blurred, which is harmless because the check is `> 0`. The blur cap, the 200 ms rule and the average over 10 frames all remain, as the ADR says.
- **Pause and hidden tab:** `lastTime` is still reset on return, so time away doesn't count. `GameClock` needs no change.
- **Physics, timers and tweens:** `World.update` runs as many steps as fit. `Clock.update` adds the same delta to `delayedCall`, and `now` comes from the uncapped `loop.time`. `TweenManager.getDelta` reads `Date.now()`.
- **ADR arithmetic:** the 2 s and 7 s lost, the 12 step burst, and the 13 and 14 steps for 9.58 and 11.04 px all agree with the code.
- **Test counts:** the ADR, STATUS and PR text agree. I did not open the CI runs or repeat any measurement.
- **Trench test repair:** the hit comes from an overlap inside a physics step (`GameScene.ts:783`), so the hero's position is final at the scene's `postupdate`. The 8 px limit is unchanged.
- **New journey:** its listener runs after physics in the same frame, and the first partial frame is left out. It can't pass with the cap, which allows 0.5 at most.
- **Other places with the old cause:** none in `src/`, `.claude/` or `docs/spec`. The header of `src/game/steps.ts` and the comments in `king.spec.ts:701` and `touch-menus.spec.ts:219` still hold. `docs/reviews/` holds dated records. My search output cut off some long lines there, so I didn't check every one.
- **Input modes and writing style:** the change is the same for keyboard and touch. I saw no writing-style breaches in the added text.

#### Notes for architect

Fix 1 to 4 together in one docs pass, since they are the leftovers of the old explanation, and settle the figure in 5. The real-device check (ADR 0017, step 7) is still open and is the only evidence missing before the merge.

## Security

#### Verdict: PASS

#### Findings

| #   | Severity | File:line                                              | Issue                                                                                                                                                                                                                                 | Why it matters                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| --- | -------- | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/decisions/0017-slow-motion-on-slow-devices.md:139 | Step 7 tells the user to run `pnpm dev --host` with no warning. ADR 0010 (line 274) already says of the same command that "The dev server is open to the whole Wi-Fi network while it runs", but step 7 neither repeats nor links it. | Anyone on that network can load the unminified source and the dev build, with `window.__game`, `window.__log` and the level shortcuts, and without the `public/_headers` CSP. Vite 8.4.4 denies `.env`, `.env.*`, `*.pem`, `*.key`, `.npmrc` and `.git` by default (`node_modules/vite/dist/node/chunks/node.js:26468`), but `*.p8` is not on that list. `vite.config.ts` doesn't change these defaults. Suggested text: "Use a trusted home network, not public or guest Wi-Fi, and stop the server (Ctrl+C) after the check." |

**Runaway loop or frozen tab: no finding.** From reading the code, not running it:

- `panicMax: 0` only sets `_coolDown` to 0 (`TimeStep.js:542`). The `delta > this._min` check (`TimeStep.js:607`) still replaces any delta over 200 ms with an older one, itself clamped to 200 ms. The 10 frame average therefore can't pass 200 ms.
- `World.update` (`World.js:1043` to `1097`) adds that delta to a remainder of less than one step, then drains it in whole 1/60 s steps. That is about 12 steps a frame, 13 at most with the remainder. No backlog carries over, so slow frames can't feed an ever-growing loop. `src/` doesn't change `timeScale`, the physics fps or `smoothStep`.
- After a hidden tab or a regained focus, `resetDelta` still resets `lastTime` and cuts the history to 16.7 ms or less (`TimeStep.js:521` to `543`), so time away isn't replayed. An unfocused window is still capped (`TimeStep.js:600`).
- Slow devices already ran under these limits once the 120 frames were over.

**Rest of the diff: nothing found.** It changes no headers, dependencies, workflows, Cloudflare config or `.claude/` files, and adds no DOM writes, storage reads, URL parameters or secrets. The dev globals in `src/main.ts:62` stay behind `import.meta.env.DEV`. The new busy-wait and `window.__trenchHit` are only in `tests/e2e/`.

#### Notes for architect

Nothing blocks the merge on security. Add the one-line network warning to ADR 0017 step 7 before the user does the device check, since that is when the server is exposed.

## Performance

#### Verdict: PASS

No finding needs a fix before the merge. I read the code and ran nothing. The timings are the ones you gave me and those in ADR 0017.

#### Findings

| #   | Severity (critical/high/medium/low) | File:line                                                                              | Issue                                                                                                                                                                                                                              | Estimated impact                                                                                                                                                                                                           |
| --- | ----------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | src/main.ts:36                                                                         | The first 120 frames after a load or a refocus lose their limit of about one physics step a frame. A slow device now pays for the full number of steps straight away. Each step runs every dynamic body and every active collider. | Worked out from the average delta: about 2 steps a frame at 30 fps, 4 to 5 at 13 fps, 12 at a steady 5 fps. That is the same load these devices already carry after frame 120, so the worst case is not new, only earlier. |
| 2   | low                                 | docs/decisions/0017-slow-motion-on-slow-devices.md:58 (Burst bullet, line approximate) | The ADR gives the 12-step limit but not the feedback loop (more steps, longer frames, more steps) or the cost of one step. Nobody has measured that cost on a real device.                                                         | Documentation gap only. The analysis is below. The planned device check (step 7) would show a problem.                                                                                                                     |

**Can it spiral?** Not without limit.

- With other frame work `c` and step cost `s`, frame time settles at `c / (1 - s / 16.7)`. It grows only when one step costs close to 16.7 ms. For example, 2 ms a step adds about 14% to the frame.
- If `s` is that large, `TimeStep.smoothDelta` is the limit. It replaces a raw delta over 200 ms with an older history value, so the 10-frame average can't pass 200 ms. `World.update` keeps less than one step of remainder, so a frame runs at most 12 steps.
- A device in that state would already get there today, after the cool-down.
- `resetDelta` still cuts the history to 16.7 ms or less on focus and resume. The step count therefore climbs over 10 frames and does not jump.

**Checked, no problem found**

- **120 Hz:** an 8.3 ms delta is below the 16.7 ms cap, so the cap never changed it. There is still one step about every second frame. At 60 Hz only small jitter above 16.7 ms is now counted.
- **Level loads:** a new level never started the cool-down, so only the first load or a return to the game changes. A long frame of up to 200 ms adds at most about 1.2 steps to each of the next 10 frames. A longer one is dropped from physics.
- **Hidden tab:** `resume` still resets `lastTime`, so time away causes no catch-up burst.
- **Leaks and allocations:** the game change adds no objects, listeners, textures or `generateArt` work. The listeners in the new journeys end with their page.
- **Bundle:** 68.11 kB gzip, up 0.01 kB. `scripts/bundle-budget.json` is unchanged, with the game limit at 72000 bytes. No new dependency.
- **CI:** the new journey holds 60 frames for 33 ms, so about 2 to 3 s plus the page load. The slowest shard at 8m53s is under the ADR's 12 minute check and the 20 minute limit. The drop from 11m34s is one run each, so don't credit it to the fix.
- **Workers Builds:** no change to the build steps, so no expected effect on the minutes used.

#### Notes for architect

Prioritise the real-device check in ADR 0017 step 7, because the cost of a physics step on a slow phone is the one unknown. Finding 2 is an optional sentence in the ADR.

## Test

#### Verdict: PASS

There are four low findings and nothing that blocks the merge. This assumes CI run 52026976392 finishes green. I read code and logs only and ran no tests.

**Would the new journey catch a regression?** Yes.

- Without the fix it fails for the right reason: `without-fix.log` shows 0.387 and 0.371, and `without-fix-slow.log` shows 0.148, against a limit of 0.8. With a 33 ms hold and a 16.7 ms cap, the capped ratio can't pass about 0.5.
- It can't pass on fast frames, because the `gameMs` check needs more than 1980 ms over 60 frames. If the scene stops updating, it times out and fails.
- The one silent route is the focus event not reaching Phaser (finding 1).

**Can it be flaky on a slow runner?** Even slowness is safe, because the loss is about 4 to 5 frames out of 60 at any frame rate. One long stall could fail it (finding 2).

**Did the repair weaken the trench journey?** No.

- It keeps the same assertions and the same 2 px and 8 px limits.
- The listener is attached before the hero is placed. It reads in `postupdate` of the hit's frame, so a slow poll no longer matters.
- `broken.log` shows it still fails when the hero isn't moved (168 against 2).

**Do other journeys lean on the slow start?** I found none.

- I searched `tests/e2e` for position and time tolerances and read the likely ones in candy, forest and reef. They record inside the game's own updates or calls, or wait for a state.
- The early Space press in `candy.spec.ts:1101` comes long after a page load, so the shorter confirm delay doesn't affect it.
- The logs back this up. At 66 ms with the fix, `fixs1` had 141 passed and 1 failed (the trench), and `fixs2` had 130 passed and 12 skipped. That is one run, so a rare flake could still be hidden.

**Do they stand alone (ADR 0011)?** Yes. Each opens its own page after `clearStorage` and shares no state.

**Coverage:** 100% for lines, functions, statements and branches, going by the CI check job you reported. The PR doesn't touch `vitest.config.ts`, so no threshold dropped and `coverage.exclude` didn't grow. `src/main.ts` was already excluded, so the new journey is the only automated guard for `panicMax`.

**Touch:** no gap. The setting is in the shared game loop and doesn't depend on input.

#### Findings

| #   | Severity (critical/high/medium/low) | File:line                    | Gap                                                                                                                                                                                                                                                                                            | Test that should exist                                                                                                                                   |
| --- | ----------------------------------- | ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | tests/e2e/levels.spec.ts:387 | Nothing checks that the made-up `focus` event reached Phaser. If a Phaser update listens differently, no cool-down starts, and the journey can pass without the fix once the page-load cool-down is over.                                                                                      | A set-up assertion in the same journey that the game emitted its own `focus` event (`game.events.once('focus', ...)`) after the dispatch.                |
| 2   | low                                 | tests/e2e/levels.spec.ts:404 | Phaser drops a frame over 200 ms from physics, but the game clock counts it. By my estimate, one stall of about 400 ms or more in the 2.4 s window takes the ratio from about 0.92 to under 0.8 with the fix in place. The passing logs don't record the ratio, so the real margin is unknown. | The same journey, leaving frames with `loop.rawDelta` over 200 ms out of the game time, or measuring again if one occurs. Report the passing ratio once. |
| 3   | low                                 | tests/e2e/levels.spec.ts:371 | Only the return by `focus` is tested. The comment in `src/main.ts` also promises full speed after a load, and nothing automated checks that or the new confirm delay of about 450 ms. All of them use the same `resetDelta` and `panicMax`, so the risk is small.                              | Optional: the same measurement from the first frames after a page load.                                                                                  |
| 4   | low                                 | tests/e2e/reef.spec.ts:400   | Older gap, not from this PR. The hero's place is compared only with the `backX` and `backY` the game logs in the same hit. A wrong `lastSafe` would move both and still pass.                                                                                                                  | Also assert that `backX` is before the trench (`< pit.x`) and matches the last `respawn point saved` entry.                                              |

#### Notes for architect

Findings 1 and 2 are small edits to the new journey and worth doing first. Findings 3 and 4 can wait.
The nightly slow-frames job runs only candy and forest, so the repaired reef journey gets no regular run at 66 ms. Adding `reef.spec.ts` there is worth considering, within its 22 minute Playwright limit.

## Privacy

#### Verdict: PASS

#### Findings

| #    | Severity (critical/high/medium/low) | File:line | Data involved | Issue                            | Fix direction |
| ---- | ----------------------------------- | --------- | ------------- | -------------------------------- | ------------- |
| none |                                     |           |               | No privacy findings in this diff |               |

#### Notes for architect

- `src/main.ts:36`: `fps: { panicMax: 0 }` only changes how Phaser caps frame time. The diff adds no storage, network call, SDK, device read, log entry, URL parameter or Cloudflare setting. `docs/spec/privacy.md` needs no change.
- The test changes keep values in the page's memory only (`window.__trenchHit`, hero position in game coordinates). They are not in `src/`.
- The added doc lines hold no local paths, names, emails, addresses or device identifiers. The closest are "a Linux container on a Mac" in ADR 0017 and the CI run numbers, neither of which identifies anyone.
- Already on `main`, not from this PR: `docs/STATUS.md:124` and `:166` name the test devices by model ("3rd gen iPad Pro with the Apple Pencil paired", "iPad Pro"). They hold no serial number or owner. The user can make them more general if they don't want them public.
- Checked by reading the full diff and `docs/spec/privacy.md`, and by searching the changed files for paths, emails and device names and `src/` for storage and network calls. I didn't run the game or read Phaser's source.
