# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with all six worlds (Desert, Tundra, Cloud
Palace, Coral Reef, Mossvine Wilds, Sugarplum Peaks), played in any order from map select, then
King Karrot, on keyboard and touch. Every merge to `main` deploys (docs/spec/deployment.md):
Coral Reef in #21, Mossvine Wilds in #32, Sugarplum Peaks in #39, map select in #41, King Karrot
in #42, hero select before every attempt at King Karrot in #44, held key fixes in #45.
**On `main`** (at cdc8e14): also the 7-segment life bar (`HP_MAX` 14), the diagnostics log with
the `?diag=1` panel (ADR 0010, #18), the pen-test container (#33), which agents also run the
journeys in (ADR 0015, #47), the docs-only e2e skip (ADR 0011, second amendment, #40), and
weighted CI shards with a gate that survives a cancelled run (ADR 0011, third amendment, #48).
**This phase:** touches beside the game, touch polish and new shard weights, built on
`fix/touch-letterbox-and-polish` (PR #49). The review fixes are in. Left are the merge
and the device check (N10).

## Touches beside the game and polish (ADR 0016)

The user said go for the "Touch and controls" items on 2026-12-23. The letterbox design is in ADR
0016, what the player sees is in docs/spec/controls.md (Touches beside the game), and the weights
are in ADR 0011 (New weights). PR title:
`fix(controls): let the pads take touches beside the game`. Everything goes in one push, for one
full CI run. No new stored data and no network.

Results with the review fixes (2026-12-23): 1386 unit tests with 100% coverage, and 17 more journeys
(230 to 247). The bundle is 472.35 kB of 519, and the game code 65.87 kB of 72. In the
container the full suite had 239 passed, 8 skipped and 0 failed, and `touch-letterbox` passed three
times. At 66 ms a frame one of the 50 touch and menu journeys failed, because the level name had
faded before the test paused. The test now shows the name itself (209bfdf), and the banner journeys
passed five times at 66 ms.

- [x] N0 the user approved the plan on 2026-12-23: no jump from the bars, and the hangman keys and
      the result objects are dropped.
- [x] N1 new weights, replaced in N7 (`game-dev`, with the usual approval for `ci.yml`). Files:
      `.github/workflows/ci.yml` (`'45:47:64:74'` and the comment on minutes a shard). Check:
      `pnpm check:shards` passes and the shards hold 45, 47, 64 and 74 tests.
- [x] N2 rename `touchOnly` to `touchMode`, in its own commit with no other change (`game-dev`).
      Files: `src/touch.ts`, `src/main.ts`, the scenes that import it (`GameScene`,
      `MapSelectScene`, `MenuScenes`, `PuzzleScene`) and `src/touch.test.ts`. Check: no
      `touchOnly` or `detectTouchOnly` left in `src/` or `tests/`, typecheck, lint and unit tests
      pass.
- [x] N3 touches in the bars (`game-dev`, after N0 and N2). Files: `src/touch.ts` (the bar areas as
      a pure function), `src/ui/TouchControls.ts`, and the comment in `src/diag.ts` that says Phaser
      only hears canvas touches. `sync()` in TouchControls reads `owners` in one loop. First check,
      in the container: moves of a finger that starts in a bar reach the window, on an upright and a
      sideways screen. They do.
- [x] N4 the small items (`game-dev`, after N2). Check: the unit tests and N6.
  - `src/scenes/GameScene.ts`, `src/ui/TouchControls.ts`: `pauseUnder` hides the pads and the level
    banner, and `onResume` shows them. This also settles the pushed knob.
  - `src/scenes/MenuScenes.ts`: the two touch hint lines on the Title at 18 px, at y 496 and 522,
    clear of the last row.
  - `src/orientation.ts`: one pending layout frame, however many resize and rotation events arrive.
    It reads the orientation when it runs.
  - `src/controls.ts`: a repeated key in loaded bindings gives the defaults, with a log entry that
    names no key.
- [x] N5 unit tests (`test-writer`, after N3 and N4). Files: `src/touch.test.ts`,
      `src/ui/TouchControls.test.ts`, `src/controls.test.ts`, `src/orientation.test.ts` (new). Cover
      every bar area and its edges, a bar down, move, up and cancel, a slide each way, a paused
      scene, pause, resume and shutdown with a finger in a bar, slot 0 ignored, an outside touch
      with a canvas position, no position in the log, several rotation events in one frame, and one
      key twice on one action and on two. Check: `pnpm test:coverage`, no threshold lowered.
- [x] N6 journeys (`test-writer`, run by `qa-tester` in the container). File:
      `tests/e2e/touch-letterbox.spec.ts` (new), about four journeys. It runs in both phone
      projects, with an iPad size (1024 by 1366 upright, 1366 by 1024 sideways) and the phone's own
      size. It uses `throttleCpuFromEnv`.
  - iPad: ATTACK, SPECIAL and the menu button answer from the bar beside them.
  - iPad: the joystick steers from the bar, and a thumb that slides into the bar and back keeps
    steering. A lift and a cancel both stop the hero.
  - Phone: the joystick and ATTACK answer from the side bars, and the empty part does nothing.
  - Pause and a puzzle: a bar tap, and a finger that slides from a bar onto a button, pick nothing.
    A finger held in the bar through a pause takes the joystick back when it moves.
  - Added to journeys in `tests/e2e/touch.spec.ts`: the pads are hidden during a puzzle and Pause
    and come back, and the banner is hidden during Pause.
  - Check: these, all `touch*` files, `diag` and `menus` pass, and the new file passes three times,
    then once at 66 ms a frame. The two "taps outside the game canvas" journeys pass unchanged.
- [x] N7 set the weights again for the new journeys (`game-dev`): 48:50:73:72, about 9 minutes of
      tests a shard by estimate, raised in O5 (ADR 0011, New weights).
- [x] N8 docs (`architect`): controls.md from planned to built, privacy.md (repeated keys are no
      longer accepted on load), notes in ADR 0008 and ADR 0010, ADR 0016 status, the new weights in
      ADR 0011 and deployment.md, and this file.
- [ ] N9 `/review`, triage, fixes and `/spec-sync` (main session). Ask the user about `pen-tester`
      first, because this PR ships to the live site. The PR's first CI run is green (51339301151 at
      cdb3d88), with shard jobs of 8.3 to 9.0 minutes. The review of PR #49 (CONCERNS, without
      `pen-tester`) is triaged: 13 fix now, none later, 4 no change. Steps and checks are in
      docs/reviews/2026-12-23-touch-letterbox-and-polish-fixes.md. One push for all of them.
  - [x] O1 one finger on the joystick at a time, SPECIAL's new press, comments (`game-dev`, 4738e35)
  - [x] O2 unit tests (`test-writer`)
  - [x] O3 journeys, 243 to 247 tests (`test-writer`)
  - [x] O4 container run, also on slow frames (`qa-tester`)
  - [x] O5 shard weights for the new count, 48:50:75:74 (`game-dev`)
  - [x] O6 docs: the rule, wording, shard times and new weights (`architect`)
  - [x] O7 `/spec-sync` and the push (main session)
- [ ] N10 real-device check, on the live site after the merge (the user). On an iPad, upright and
      sideways, and on a phone held sideways:
  - Press ATTACK, SPECIAL and the menu button from the bar beside them, and steer from the bar.
  - Slide the thumb off the joystick into the bar and back.
  - On the iPad, play with a thumb low, near the home bar. Does a control let go by itself?
  - Hold the phone as usual. Does the hero walk, fire or pause without being asked?
  - Rest a palm in the left bar and steer with the thumb. The thumb must win. Lift it: the hero
    stops.
  - On the iPad, tap ATTACK and the menu button from the bar once each. Does anything happen twice?
    Safari can add a made-up click there, which no journey can show.
  - Read the Title's hint lines. Open a puzzle and Pause: no pads behind them.
  - If something feels wrong, note which bar, and roll back or shrink the areas (ADR 0016).

## Open items

Each item names the review or PR it came from. Finished work is under Finished phases.

### Tests

- [ ] A test-only PR: nine specs ignore `E2E_FRAME_MS`, so a slow-frame run of them proves
      nothing: `diag`, `map-select`, `reef`, `touch-forest`, `touch-map-select`, `touch-menus`,
      `touch-reef`, `touch-world-art`, and `world-art` in all but one test. Move
      `throttleCpuFromEnv` into a shared Playwright fixture that every gameplay and touch spec
      imports. `production.spec.ts` stays out, because it has no `window.__game` (PR #45
      review, tests #3). In the same PR, the comment on `JUMP_UNDER_PANEL` in `diag.spec.ts` says
      the panel covers the point in both orientations, not that it is near the top left (PR #47
      review, code #11).
- [ ] Hidden-tab clock test: check that a simulated hide stops Phaser's loop, then add one
      journey in a normal world (PR #42 review, tests #5).
- [ ] With the next change to `explode` or the arena items: test one blast on both bosses, and
      the timer's picks during a rainbow (PR #42 review, tests #6, #10).
- [ ] Candy hazard journeys, second batch: 5 cracks and 6 rain gumballs below half health, the
      marshmallow hop, the elf's peppermint throw and the mini hop (PR #39 review, tests #4,
      #5).
- [ ] Touch candy journey: the jump button clears a candy cane. With S6 (PR #39 review, tests
      #12).
- [ ] Forest hazard journeys, second batch: fire ants turn at a ravine, the mosquito dart
      hurts, the chimp leap and the evil fairy bolt (PR #32 review, tests #1).
- [ ] Touch forest journey: the jump button clears a boulder or ravine and the attack button
      defeats a fire ant. With F6 (PR #32 review, tests #6).
- [ ] `tests/e2e/reef.spec.ts` seaweed journey: assert the hero's right edge is within a few px
      of the seaweed body's left edge. Today it only checks that the hero is left of it (PR #32
      review, tests #11).
- [ ] Journey for the fullscreen and orientation-lock fallback (no `requestFullscreen`, `lock`
      rejects). Errors are already caught and the real-device check covers it for now (PR #8
      review).
- [ ] A journey that reaches GAME OVER through real damage, for example a pit level (PR #8
      re-review).
- [ ] `tests/e2e/production.spec.ts` doesn't check the COOP and CORP headers or `connect-src`,
      which docs/spec/deployment.md lists. Of the CSP it checks only `default-src`, `script-src`
      and `frame-ancestors` (spec sync before the PR #8 merge). In the test-only PR above.

### Performance and clean-up

- [ ] A `perf` PR for the HUD's SPECIAL label: set its colour only when it changes, set its
      visibility once and skip `setText` on touch (PR #42 review, perf #1, and PR #8 review).
- [ ] `bossSay` reuses one `Text` made at boss spawn instead of one per run (PR #39 review,
      perf #3).
- [ ] Plain loops instead of per-frame closures in `antHeading`, `crabHeading` and
      `branchLanded` (PR #32 review, perf #2, #3).
- [ ] A `refactor` PR: heal kinds are checked twice and some casts have no reason beside them
      (PR #42 review, code #5, #6). Move the enemy drop and puzzle reward rolls out of the
      scene into one pure function, tested for every map (tests #9).
- [ ] A freshly spawned walking reindeer logs `state: 'idle'`, not `'walk'`, on its first
      pit-edge turn, because `idle` also runs the walk branch. The turn itself is right. Set
      `walk` at spawn or log the walk branch as `walk` (found while writing P5 of PR #39,
      2026-12-21).
- [ ] Guard `diagState()` in GameScene pause, resume, death and respawn with `log.on('info')`.
      Event paths only, a few small objects (PR #18 review).
- [ ] Guard the level built data (`def.statics` filter) in GameScene `create()` with
      `log.on('info')`. Once per level (PR #18 review).
- [ ] Guard the boss move data object in `src/game/bosses.ts` `enter()` (it was in `next()`)
      with `log.on('info')` (PR #18 review).
- [ ] Add `log.tail(n)` so the `?diag=1` panel stops copying all 400 entries every 500 ms (PR
      #18 review).
- [ ] Type the overlay data in GameScene (`data?: object`) per overlay key. No runtime effect
      (PR #8 re-review).
- [ ] Two hero descriptions in `src/constants.ts`, with the user's yes to the wording. Santa is
      "the slowest", but Penguin and Mermaid are just as slow on land. Mermaid's leaves out the
      Coral Reef, where she is as fast as in the lakes (spec sync, 2026-12-23).
- [ ] Code comment: `src/game/level.ts` says the rainbow power-up goes on level 3. The code
      places it on levels 3 and 5 (spec sync before the PR #8 merge).
- [ ] Run spec sync on `main` once, after the docs tidy and the code comment above, to confirm
      a clean baseline.
- [ ] Two comments that don't match the specs: "Maps in play order" on `MAP_ORDER` in
      `src/constants.ts` (it is the card order of map select), and a heal that "stays for later" in
      `src/game/king.ts` (it goes after its 10 s). Comments only (`/spec-sync` on PR #49).

### Touch and controls

All nine are from the PR #8 reviews, except the first (2026-12-17). They close when
`fix/touch-letterbox-and-polish` merges. The real-device check is N10.

- [x] Touches that start in the letterbox bars are ignored: N3.
- [x] Hide the touch pads behind the hangman panel, and enlarge the Title's footer hint: N4. The
      pads hide under every overlay, because none of them uses the pads.
- [x] Rename the `touchOnly` export: N2.
- [x] One loop over `owners` in `sync()`: N3. The other half, no result objects per touch event, is
      dropped (user, 2026-12-23). They are a few tiny objects per touch and not per frame, and
      avoiding them makes two tested functions harder to read.
- [x] Recentre the joystick knob on pause: N4. Hidden pads settle it.
- [x] Keep "PAUSED" clear of the fading level banner: N4.
- [x] One layout refresh per rotation: N4.
- [x] Build the hangman keys once per PuzzleScene: dropped (user, 2026-12-23). It saves a few ms
      after a lost word. Today new keys also drop a finger still held from the old word. Kept keys
      would count its lift as a guess, unless more code prevents it.
- [x] Check loaded key bindings for repeated keys: N4.

### Claude setup and hooks

- [ ] A `fix(claude)` PR by the main session: `cat server.k*` and `cat <.env` pass the guard.
      Add hook tests (PR #42 review, sec #2, older gaps). The stricter `docker` check, step K8,
      goes here too (user, 2026-12-23, PR #47 review, sec #3, #5). Also try a hook
      that asks the user before a command runs outside the sandbox, except the container
      commands, `git` and `gh`. It needs the user's yes and a check that it prompts in auto mode
      (sec #4).
- [ ] Before the next pen test: a pre-flight check that the image holds the current source,
      because other agents' builds move the same tag (PR #47 review, sec #7).

### CI and build

New shard weights are done in step N7 above. Reasons for the timing of the rest: ADR 0011, third
amendment, The other items.

- [ ] Own PR, after the test-only PR under Tests: a manual or nightly CI job that runs the candy
      and forest journeys on slow frames, with `E2E_FRAME_MS=66` and not `E2E_CPU_THROTTLE`,
      which barely changes the frame time (PR #39 review, tests #9).
- [ ] Try a forced cancel once on a PR and see whether `e2e` ends as skipped, which GitHub counts
      as passing. Until then, don't merge a commit whose run was force cancelled before a new run
      is green (PR #48 review, sec #3).
- [ ] CODEOWNERS for `.github/`, `scripts/ci-changes.sh`, `scripts/e2e-gate.sh` and their tests,
      because a fork PR runs its own copy of them. Only once there is a second maintainer: GitHub
      doesn't let an author approve their own PR. Until then, read any change to the files listed
      in ADR 0011, Branch protection, before merging a fork PR (PR #38 review, security #5, and
      PR #48 review, sec #2).
- [ ] Bundle check blind spot: `scripts/check-bundle-size.mjs` counts `.js` files only. If CSS
      or files in `public/` ever ship, add them to the check (PR #31 review, perf #4).
- [ ] Pin the pen-test base image by `@sha256:` digest as well as the tag, before the next pen
      test that follows a Playwright bump. `pnpm check:docker` already accepts a digest suffix
      (PR #33 review, security #3).
- [ ] Upgrade pnpm from 10.28 to the current major in its own PR, with CI checking the
      lockfile.
- [ ] Find a Cloudflare docs source on whether `_headers` rules apply to 404s from Workers
      static assets (no `not_found_handling` set), and record it in docs/spec/deployment.md.
      Cloudflare's headers page for Workers static assets doesn't say either way (checked
      2026-12-23). Docs only, never a probe of the live site. If they don't apply, decide on
      `not_found_handling` in its own PR (PR #32 review, sec #1). With the answer, correct "every
      response" in the comments of `public/_headers`, `wrangler.jsonc` and
      `tests/e2e/production.spec.ts` (PR #48 review, code #3, and `/spec-sync` on PR #49).

### Needs its own plan

- [ ] Physics runs in slow motion on slow devices: Arcade physics takes one 1/60 s step per
      drawn frame while timers run in real time (found by PR #32 CI, 2026-12-20). The Baboon
      King's pound was fixed on its own in PR #32. A global fix (physics stepped by real
      elapsed time) changes how every world plays on slow devices, so the architect plans it
      with an ADR first.

### Needs a real device

- [ ] B7 King Karrot on a phone and a tablet, not played on either yet (#42, ADR 0014). On the
      same pass, from the PR #42 build and review:
  - Shots fired by a mini boss standing inside King Karrot break on him at once. Check that
    this doesn't look like a failed move.
  - The mini Evil Pirate Queen's shot (`mini_bullet`) is only 12 by 9 px. Check it can be seen
    on a phone and make it bigger if not.
  - Ground warnings keep flashing up to about 1.4 s after a move is cancelled. The user looks
    at it, then remove them or accept it in a comment (code #4).
- [ ] With B7: timers at low frame rates, on every boss and older than PR #42. For about the
      first 120 frames after the game starts or its tab regains focus, Phaser caps the frame
      delta that `delayedCall` counts. At 15 fps the 1300 ms death pause could then take about
      5 s, and delayed shots could land during the next move. Ground warnings still match their
      shots. Worked out from the code and a failed journey, not seen on a device. More evidence
      (2026-12-23): a journey run at 66 ms a frame logged the `stuckDying` warning (dying for
      3.5 s, cleared at 4.1 s), most likely in the King Karrot TRY AGAIN journey. It came up
      again around TRY AGAIN in the 66 ms run after the PR #44 review fixes, and not at normal
      speed. Likely the same cause, not checked on `main` (PR #42 review).
- [ ] Watch whether lava ever fails to hurt in the Desert. At about 15 fps on CI a hero dropped
      into lava sometimes lost no hp. The journey now retries the drop, so it no longer shows
      whether a real fall can miss too (2026-12-19, `tests/e2e/levels.spec.ts`).
- [ ] F6 Mossvine Wilds: fire ants under the touch pads, branch warnings, walking against the
      bark on touch (#32, ADR 0012).
- [ ] S6 Sugarplum Peaks: gumball warnings beside the touch pads, jumping the Nutcracker's run
      (#39, ADR 0012).
- [ ] W3 on a real mid-range phone, with F6: the draw time of a world change. The slowest,
      Tundra to Cloud Palace, takes 31 ms on desktop at 4x throttle and perhaps 60 ms on a weak
      phone. Over 100 ms raises the loading card. The desktop figures are in ADR 0013, W3
      results (PR #29 review, perf #1).
- [ ] Touch controls and touch mode on real devices (#8, ADR 0008):
  - iPhone (Safari, upright and sideways) and Android (Chrome: fullscreen and orientation lock
    after the first tap).
  - The 3rd gen iPad Pro with the Apple Pencil paired (Chrome and Safari) shows touch controls
    and tappable menus, the iPhone still does, and a stylus Android phone (Galaxy S Ultra or
    Note) does if one is available. If the iPad still gets keyboard mode, report it to the
    architect (ADR 0008 consequences).

### Needs the user

Open questions:

- The gold switch screen counts up to 471,425 px of shared textures against `SHARED_ART_PIXELS`
  (283,258). It is mostly text and predates map select. No journey checks that screen. Leave
  it, or leave text out of the count (ADR 0014).
- Custom domain: none for now. If one is bought later, buy it through Cloudflare or move its
  nameservers to Cloudflare (ADR 0002).

### Waiting for it to happen again

- [ ] Coral Reef bug report from the 2026-12-20 playtest: after a riddle answered wrong and a
      death, the hero came back in Cloud Palace. A code read found no path that changes the map
      on a respawn or a TRY AGAIN, and a wrong answer cannot take the last hp. The likeliest
      cause is CONTINUE loading an older Cloud Palace save. Next time, ask whether it was TRY
      AGAIN or CONTINUE, and play with `?diag=1` to see the map at each level start.
- [ ] Flaky journey: `tests/e2e/diag.spec.ts:272` on `phone-landscape` failed once with
      "browser has been closed" on the dev server during the PR #31 review (2026-12-20), then
      passed 40 of 40 on rerun. If it fails again, find the cause before adding retries.
- [ ] Low priority: `scripts/ci-changes.test.mjs` once hit three 5 s timeouts when coverage ran
      beside typecheck, lint and the format check (while testing PR #44). It passed alone in
      26 s. The cause is unknown. If it happens again, find the cause before raising the time
      limit.
- [ ] Only if CI shows a retry in them: two King Karrot journeys need several round trips
      within an item's 10 s (PR #42 review, tests #13).
- [ ] Upgrade to TypeScript 7 as soon as typescript-eslint supports it. The weekly
      `typescript-7-watch` workflow opens an issue when that happens (ADR 0006).

#### On hold: iPad touch controls stop working (user, 2026-12-17)

- [ ] On an iPad Pro (Chrome, Penguin, Cloud Palace boss), the touch controls sometimes stop
      answering after the hero dies while the joystick and SPECIAL are held. No tap works
      anywhere in the game, even in the middle of the screen, while the GAME OVER buttons still
      work. Going to the iPad home screen and back fixes it. Not reproduced in Chromium (12
      stress rounds with the Penguin on an iPad-sized screen). When it happens, use the
      `?diag=1` panel on the live site (ADR 0010, #18) to see whether the browser, Phaser or
      the touch controls lost the touch. Open question: does it happen with only two fingers
      down?

## Finished phases

### Balanced shards and the gate (`ci/rebalance-and-gate`)

Merged as #48 (cdc8e14), with a green run on `main` (51320118130). Weighted shards, a gate that
always reports from a tested script, actionlint and shellcheck in `check`, `pnpm check:shards`, and
the weekly TypeScript job renamed to `watch`. The plan, steps L0 to L7 and the results are in ADR
0011, third amendment. The review steps M1 to M5 are in
docs/reviews/2026-12-23-ci-rebalance-and-gate-fixes.md. A forced cancel is still untested (CI and
build).

### Local journeys in a container (`test/container-trial`)

Merged as #47 (153d63e). Agents run journeys, browser scripts and screenshots in the pen-test
container, and two shards of one run may go side by side. Steps J1 to J9, the spike's figures and
the user's go are in ADR 0015, the commands are in `.claude/rules/container-journeys.md`, and the
review steps K1 to K8 are in docs/reviews/2026-12-23-container-trial-fixes.md. K8, the stricter
`docker` check, is still open under Claude setup and hooks.

### Docs tidy (2026-12-23)

Items found done when this file was checked against the code:

- [x] PR #45 merged (043232a), and PR B `feat/carrot-king` merged as #42 (668215d). Only the
      real-device items above are left from #42's build.
- [x] B1, backgrounds per world (#27, skills in #28): `textures.create`, `MENU_WORLDS` and
      zeroed canvases are in `src/art.ts`. Figures in ADR 0013, B1 results.
- [x] W1, all art per world (#29), with review fixes A1 to A6: `useWorldArt` in `src/art.ts`,
      `ENEMY_TEX` in `src/game/level.ts`, and the tests in `src/art.test.ts`,
      `src/game/level.test.ts` and `tests/e2e/world-art.spec.ts`. ADR 0013 decision 6 now has
      the W1 budget. `useWorldArt` takes typed `MapId`s only. If a caller ever passes a value
      from storage or the URL, validate it first or leave it out of the error message
      (2026-12-19 review, privacy #2).
- [x] The lava journey no longer trusts a single drop (#26, `dropUntil` in
      `tests/e2e/levels.spec.ts`). The question it raised is under Needs a real device.
- [x] Editing a PR description no longer starts the shards (#38): `ci.yml` has no `edited`
      trigger and `pr-title.yml` holds the title check and the base guard.
- [x] Boss texture keys are built once (`BOSS_FRAME_KEYS` in `src/game/bosses.ts`), and a
      flytrap snap or bark push cut short by a death or defeat logs its end (`closeOpenMove`).
      Both in #39, from the PR #32 review (perf #1, code #9).
- [x] Spec drift: the Fairy's double jump, the boss arena's common power-up and when a wrong
      puzzle answer costs hp are in game-design.md. The README's maps table counts the boss
      level.

- [x] Cloudflare dashboard: the Worker's build command is `pnpm build` (confirmed by the user,
      2026-12-23).
- [x] The `main` branch has a ruleset, "Protect main" (user, 2026-12-23). Details in ADR 0011,
      Branch protection.

### Held keys, pause and blocked storage (`fix/held-keys-and-pause`)

Merged as #45 (043232a), approved by the user on 2026-12-23. The behaviour is in
docs/spec/controls.md and docs/spec/privacy.md, and the review results are in
docs/reviews/2026-12-23-held-keys-and-pause-fixes.md. No ADR, because no design changed, so the
decisions are kept here:

- **Puzzles** ignore every key repeat, for all three kinds. A press is only discarded when the
  browser marks it as a repeat, so quick typing loses nothing, even with the last letter still
  down. Held arrows are dropped too: the answers are a 2 by 2 grid that doesn't wrap, so holding
  never moved further than one press. Touch needs no change, because a tap already needs its own
  press and lift. There is no confirm delay, so a new press of Space just after the puzzle opens
  still answers.
- **Pause in touch mode** gets the same keys as keyboard mode, quitting included. The tap
  buttons stay as they are and no key hints are added, as on the other touch menus.
- **Bindings** stay in memory only after a write or removal fails. Until one works again, that
  copy wins over storage. When storage works, every scene still reads it, so a change made in
  another tab is picked up as before. A copy kept at all times would lose that. Reloading the
  page ends the visit.
- **The pause key held to resume** is included. The same rule covers Pause, Esc and Sound
  on/off. Sound was not on the approved list. It had the same fault (N held to answer NO to the
  gold power-up turned the sound off). Jump, attack, special, aim and movement keep their
  behaviour.
- **One helper:** `freshKey` in `src/controls.ts`, moved from `menuKey`. Puzzles, Pause and
  Controls act on key events and not on `JustDown`, so each keeps its own `repeat` check.

### Map select and King Karrot (ADR 0014)

Map select merged as #41, King Karrot as #42 and hero select before each attempt as #44. The
user's decisions, steps, results and budgets are in ADR 0014, and the rules are in
docs/spec/game-design.md. Fix lists in docs/reviews: `2026-12-22-map-select-fixes.md`,
`2026-12-23-carrot-king-fixes.md` and `2026-12-23-final-hero-select-fixes.md`.

### Worlds

- Coral Reef (#21, ADR 0009). The user reported on 2026-12-20 that it plays fine on a real
  device. Fix list: docs/reviews/2026-12-18-coral-reef-fixes.md.
- Mossvine Wilds (#32, ADR 0012 tasks F1 to F14, ADR 0013 W1 to W3). Fix list:
  docs/reviews/2026-12-20-feat-mossvine-wilds-fixes.md.
- Sugarplum Peaks (#39, ADR 0012 tasks S1 to S6). The pen test in the container passed on
  2026-12-21, with one info item: a correctly formed candy boss save is accepted, by design.
  Fix list: docs/reviews/2026-12-21-feat-sugarplum-peaks-fixes.md.
- Name searches and the user's decisions on names are in the Names sections of
  docs/spec/game-design.md.

### CI and tools

- Parallel shards (#19, four since #36), the docs-only skip (#40) and title checks on edits
  (#38) are in ADR 0011. All nine acceptance steps of #40 passed, the last on run 50816880980
  (a push to `main` runs every shard).
- Bundle size check (#31): ADR 0013 (W2) and docs/reviews/2026-12-20-ci-bundle-size-fixes.md.
- Pen-test container (#33): docs/reviews/2026-12-20-build-pen-test-container-fixes.md. The user
  added its guard rule for `docker`.
