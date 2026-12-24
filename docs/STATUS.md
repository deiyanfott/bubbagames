# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with all six worlds (Desert, Tundra, Cloud
Palace, Coral Reef, Mossvine Wilds, Sugarplum Peaks), played in any order from map select, then
King Karrot, on keyboard and touch. Every merge to `main` deploys (docs/spec/deployment.md):
Coral Reef in #21, Mossvine Wilds in #32, Sugarplum Peaks in #39, map select in #41, King Karrot
in #42, hero select before every attempt at King Karrot in #44, held key fixes in #45, touches
beside the game in #49.
**On `main`** (at e3b2e98): also the 7-segment life bar (`HP_MAX` 14), the diagnostics log with
the `?diag=1` panel (ADR 0010, #18), the pen-test container (#33), which agents also run the
journeys in (ADR 0015, #47), the docs-only e2e skip (ADR 0011, second amendment, #40), and
weighted CI shards with a gate that survives a cancelled run (ADR 0011, third amendment, #48), and
Claude hooks that work in zsh (#50).
**This phase:** lighter reviews and up-to-date agent instructions, on
`chore/claude-review-and-instructions`. Built and reviewed. The user approved all
the fixes on 2026-12-24, and they are built on the branch. `/spec-sync` found no drift from this
branch. What it found in older text is under Performance and clean-up.

## Lighter reviews and instructions (`chore/claude-review-and-instructions`)

The user approved the plan on 2026-12-24. The wording, the paper test on past PRs, the risks and the
answers are in docs/reviews/2026-12-24-claude-instructions-plan.md. The main session makes the
`.claude/**` and CLAUDE.md edits, because the user approves them.

- [x] C0 the user's yes, with the plan's recommendation on all five questions
- [x] C1 `/review` picks reviewers by the files changed, and small changes need no report file
- [x] C2 the same in CLAUDE.md, `architect`, `game-dev`, the PR template and ADR 0004
- [x] C3 correct the stale instructions in agents, skills and rules
- [x] C4 `testing.md`: coverage as it is now, and a short routine for bugs
- [x] C5 `codebase-overview`: the missing files (architect)
- [x] C6 check before a pen test that the image holds the current source
- [x] C8 `/review` in a new session. Code, security and test ran, and all three had concerns. Of 22
      findings, 20 are fixed now, 2 are for later (one point, the guard item under Claude setup and
      hooks) and part of code #3 is rejected
- [x] P1 to P5 the fixes, approved by the user on 2026-12-24 as proposed. Security also reviews the
      tests of saves, key bindings, the log and the panel, and the values that saves are checked
      against. The list of what is never small grew. Fix list:
      docs/reviews/2026-12-24-chore-claude-review-and-instructions-fixes.md
- [x] P6 the checks and `/spec-sync`, which found six older mismatches and none from this branch. The
      PR is next

## Open items

Each item names the review or PR it came from. Finished work is under Finished phases. On hold until
the user picks one (user, 2026-12-23), except what this phase covers.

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

- [ ] A small PR for six mismatches in wording, with no change to how the game plays (spec sync,
      2026-12-24):
  - `docs/spec/game-design.md`: rainbow also passes through blockers, as pink does. That is intended
    (user, 2026-12-24).
  - `docs/spec/game-design.md`: map select keeps only the Desert art on every return, CONTINUE and
    Game Over included, not only after a boss win.
  - `codebase-overview`, How a level runs: the same correction.
  - Comments in `src/game/king.ts` and `src/scenes/GameScene.ts`: a heal at a full bar doesn't stay
    for later, because its 10 seconds run on.
  - README, Saving: the game remembers key bindings too, not only progress.
  - Comments in `wrangler.jsonc` and `public/_headers`: it isn't known yet that a 404 gets the
    headers (see CI and build).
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
- [ ] The comment on placed power-ups in `src/game/level.ts` leaves out gold on level 4 and rainbow
      on level 5 (`/spec-sync` on #50). Comment only, so do it with the next change to that file
- [ ] The drop odds of enemies are not in docs/spec/game-design.md. `GameScene.ts` uses 10% for a
      common power-up, 2% for gold and 0.7% for rainbow (`/spec-sync` on #50)
- [ ] The comments in `vitest.config.ts` still speak of coverage tiers, but every threshold is 100%.
      Comments only, with the next PR that has code (instructions plan, 2026-12-24)

### Claude setup and hooks

- [ ] A `fix(claude)` PR by the main session: `cat server.k*` and `cat <.env` pass the guard.
      Add hook tests (PR #42 review, sec #2, older gaps). The stricter `docker` check, step K8,
      goes here too (user, 2026-12-23, PR #47 review, sec #3, #5). Also try a hook
      that asks the user before a command runs outside the sandbox, except the container
      commands, `git` and `gh`. It needs the user's yes and a check that it prompts in auto mode
      (sec #4). It would also cover what `trim-output` doesn't recognise, such as `pnpm lint "src"`
      (PR #50 review, sec #3). Take the live site out of `.claude/hooks/allowed-hosts.json`,
      correct its comment, and make the test `reading the live game headers` in `hooks.test.mjs`
      expect a block. Agents may no longer read those headers (user, 2026-12-24).
- [ ] `settings.json` allows `pnpm lint`, `test`, `test:hooks` and others with any flag. `--config`
      runs a file, and `--output-file` can overwrite one under `.claude/`. Narrow the rules, and the
      pattern in `trim-output.mjs` with them (PR #50 review, sec #2).
- [ ] Add `*.pem`, `*.key` and `*.p8` to `.gitignore`, so that no key file is committed by accident
      (PR #50 review, privacy note). In the next PR with code, because it makes CI run the full
      journeys (user, 2026-12-24). Details: step C7 of the instructions plan.

### CI and build

Reasons for the timing: ADR 0011, third amendment, The other items.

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

- [ ] N10 touches beside the game, on the live site (#49, ADR 0016). On an iPad, upright and
      sideways, and on a phone held sideways:
  - Press ATTACK, SPECIAL and the menu button from the bar beside them, and steer from the bar. (A
    phone has no bar below SPECIAL.)
  - Slide the thumb off the joystick into the bar and back.
  - On the iPad, play with a thumb low, near the home bar. Does a control let go by itself?
  - Hold the phone as usual. Does the hero walk, fire or pause without being asked?
  - Rest a palm in the left bar and steer with the thumb. The thumb must win. Lift it: the hero
    stops.
  - On the iPad, tap ATTACK and the menu button from the bar once each. Does anything happen twice?
    Safari can add a made-up click there, which no journey can show.
  - Read the Title's hint lines. Open a puzzle and Pause: no pads behind them.
  - If something feels wrong, note which bar, and roll back or shrink the areas (ADR 0016).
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

### Enhancements

Ideas that improve the setup or the game, not faults. They come from the outside review of the
Claude setup (2026-12-23). Each needs a plan and the user's yes before it is built.

- Fewer reviewers, lighter paperwork, instructions up to date and a routine for bugs are planned in
  this phase (C1 to C5).
- [ ] A visual checklist for `qa-tester`: overlaps, clipping, readability and controls that cover
      the game, on small phones too. Art style stays the user's call.
- [ ] Accessibility, with a plan of its own: screen shake and flashing, contrast, cues that don't
      rely on colour or sound alone, text size, and controls that need two fingers. The specs say
      nothing about most of it. The user decides any change to the game.

Decided against: a `/release-check` skill (user, 2026-12-23). Every merge goes live, so it would
repeat CI, `/review` and `/spec-sync`.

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

### Hooks that work in zsh (`fix/claude-hooks`)

Merged as #50 (e3b2e98) on 2026-12-23. `trim-output` keeps a command's exit code and output in zsh,
`session-start` shows the phase and open counts, `reviewer-format` reads the delivered report,
`stop-checks` reuses a pass and waits for background agents, and every hook has tests. The plan is
docs/reviews/2026-12-23-claude-hooks-plan.md. The review had 21 findings fixed, 2 left for later
(Claude setup and hooks) and 5 that won't be fixed:
docs/reviews/2026-12-23-fix-claude-hooks-fix-list.md.

### Touches beside the game and polish (`fix/touch-letterbox-and-polish`)

Merged as #49 (aae140e). The run on `main` (51356478238) was green: 239
passed, 8 skipped and 0 failed.
The controls answer a finger in the bars beside the game, one finger steers at a time, the pads and
the level name hide under overlays, the Title's touch hints are 18 px, and saved bindings with a
repeated key load as the defaults. The design is ADR 0016, the shard weights (48:50:75:74 for 247
tests) are in ADR 0011, New weights, and the review steps O1 to O7 are in
docs/reviews/2026-12-23-touch-letterbox-and-polish-fixes.md. The device check, N10, is still open
under Needs a real device.

- Results: 1386 unit tests with 100% coverage. In the container 239 passed, 8 skipped and 0 failed.
  The bundle was 472.35 kB of 519, and the game code 65.87 kB of 72.
- This closed the nine Touch and controls items, most of them from the PR #8 reviews. Two parts were
  dropped (user, 2026-12-23):
  - No result objects per touch event. They are a few tiny objects per touch and not per frame, and
    avoiding them makes two tested functions harder to read.
  - Hangman keys built once per PuzzleScene. It saves a few ms after a lost word. New keys also drop
    a finger still held from the old word, and kept keys would count its lift as a guess.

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
