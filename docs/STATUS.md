# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with all six worlds (Desert, Tundra, Cloud
Palace, Coral Reef, Mossvine Wilds, Sugarplum Peaks), played in any order from map select, then
King Karrot, on keyboard and touch. Every merge to `main` deploys (docs/spec/deployment.md):
Coral Reef in #21, Mossvine Wilds in #32, Sugarplum Peaks in #39, map select in #41, King Karrot
in #42, hero select before every attempt at King Karrot in #44, held key fixes in #45, touches
beside the game in #49.
**On `main`** (at 418ddfd): also the 7-segment life bar (`HP_MAX` 14), the diagnostics log with
the `?diag=1` panel (ADR 0010, #18), the pen-test container (#33), which agents also run the
journeys in (ADR 0015, #47), the docs-only e2e skip (ADR 0011, second amendment, #40),
weighted CI shards with a gate that survives a cancelled run (ADR 0011, third amendment, #48),
Claude hooks that work in zsh (#50), reviews that fit the change (ADR 0004, amendment, #51), a
stricter guard with a short list for what leaves the sandbox (ADR 0004, second amendment, #53),
slow frames in every journey but `production` (#54), and a nightly CI run on slow frames (ADR 0011,
fourth amendment, #55). Random speech for the other bosses and King Karrot shipped in #59. The guard
checks bare hosts and harmful pushes (ADR 0004, amendment of 2026-12-25, #60), and it blocks the call when
it is broken (#61) or doesn't know the call (#62). pnpm is 11.29.1 (ADR 0005, amendment, #63).
The journeys run in five shards (ADR 0011, fifth amendment, #65).
**This phase:** an exact version for wrangler, on `build/pin-wrangler`.

## Pin wrangler (`build/pin-wrangler`)

From the PR #63 review, sec #1.

- [x] The user approves the plan: wrangler 4.177.0 as a dev dependency, both install scripts refused
      (2026-12-26)
- [x] Tried on a clean copy: install, audit, build and `wrangler deploy --dry-run` pass, and the game files
      are the same as before
- [x] `/review`: 16 findings, 12 fixed, 1 for later and 3 rejected
      (docs/reviews/2026-12-26-build-pin-wrangler-fixes.md)
- [ ] Green CI on the last commit, and the merge
- [ ] The Cloudflare build after the merge succeeds (user). Also look in its log for a wrangler version or a
      download of wrangler, and note here what it shows. If it shows neither, write "build succeeded,
      version not shown"

## Open items

Each item names the review or PR it came from. Finished work is under Finished phases. On hold until
the user picks one (user, 2026-12-23), except what this phase covers.

### Tests

- [ ] Journeys for the two drop calls in GameScene: with `Math.random` fixed at 0.5, a solved puzzle
      leaves a common power-up at the totem and a beaten enemy leaves nothing (PR #58 review,
      tests #5).
- [ ] Boulder journey: end the power-up inside the boulder twice in one life and see one warning, then
      see a second one after a respawn. Today it ends once, so "only once" proves nothing (PR #58
      review, tests #6).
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

### CI and build

- [ ] Watch the shard times with five shards. When the same shard's whole job passes 12 minutes on two full
      runs in a row, work out new weights first (docs/spec/deployment.md, CI).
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
- [ ] Upgrade pnpm from 11 to 12 in its own PR, once Corepack or Cloudflare officially supports 12 and the
      install works in the agents' sandbox (ADR 0005, amendment).
- [ ] After the first good deploy with the pinned wrangler: the user changes the deploy command in
      Cloudflare's dashboard to `pnpm exec wrangler deploy`, which fails when the package is missing instead
      of downloading another version. Change docs/spec/deployment.md and the README with it (PR #66 review,
      security #2).
- [ ] Find a Cloudflare docs source on whether `_headers` rules apply to 404s from Workers
      static assets (no `not_found_handling` set), and record it in docs/spec/deployment.md.
      Cloudflare's headers page for Workers static assets doesn't say either way (checked
      2026-12-23, and a search on 2026-12-24 found no official answer). Docs only, never a
      probe of the live site. If they don't apply, decide on `not_found_handling` in its own PR
      (PR #32 review, sec #1).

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

### Enhancements

Ideas that improve the setup or the game, not faults. They come from the outside review of the
Claude setup (2026-12-23). Each needs a plan and the user's yes before it is built.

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

### A fifth shard (`ci/fifth-shard`)

Merged as #65 (418ddfd) on 2026-12-26. The journeys run in five shards with new weights (ADR 0011, fifth
amendment). In the PR's two full runs the slowest job took 11m10s and 11m23s, shard 5 both times. The review
had 13 findings: 12 fixed and 1 rejected: docs/reviews/2026-12-26-ci-fifth-shard-fixes.md.

### Pit journeys (`test/pit-journey`)

Merged as #64 (091b0d1) on 2026-12-25. Both pit journeys clear the level first, so nothing can carry the
hero out of the pit, and they stop at once if the game is paused. How the hero got blue in the failed run was
never reproduced. The figures of the proof runs are in the text of PR #64. The review had 5 findings, all
fixed.

### pnpm 11 (`build/pnpm-upgrade`)

Merged as #63 (c8a0049) on 2026-12-25. pnpm goes from 10.28.0 to 11.29.1, with the lockfile unchanged. The
Cloudflare build after the merge succeeded with 11.29.1 (user). The review had 13 findings: 7 fixed, 2 for
later (wrangler and the pit journeys) and 4 rejected: docs/reviews/2026-12-25-build-pnpm-upgrade-fixes.md.

### Guard: block unknown input (`fix/guard-unknown-input`)

Merged as #62 (5de0125) on 2026-12-25. The guard blocks a call whose tool or fields it doesn't know
(ADR 0004, amendment on calls the guard doesn't know). The review had 18 findings: 17 fixed and 1
rejected: docs/reviews/2026-12-25-fix-guard-unknown-input-fixes.md.

### Guard: block when it breaks (`fix/guard-crash`)

Merged as #61 (574f7d3) on 2026-12-25. A guard that crashes, can't start or runs out of time blocks the
call, and the message says how the user repairs it (ADR 0004, amendment on a broken guard). The user tried
it for real with Claude Code 2.1.358. The review had 21 findings: 20 fixed and 1 for later (done in #62):
docs/reviews/2026-12-25-fix-guard-crash-fixes.md.

### Guard: hosts and pushes (`fix/guard-hosts-and-force-push`)

Merged as #60 (25a217b) on 2026-12-25. Security tools may aim only at the local build, with or without
`https://`, and the usual force pushes and remote branch deletes are blocked. ADR 0004 lists what still
gets past. The first review had 46 findings: 44 fixed, 1 for later (done in #61) and 1 rejected. Two more
looks had 36: 35 fixed or written down in the ADR, and 1 left as it is.

### Boss speech (`feat/boss-speech`)

Merged as #59 (8755f25) on 2026-12-25. Five world bosses and King Karrot say short random lines, and the
Nutcracker keeps only his shout (`src/game/speech.ts`). The review had 15 findings: 12 fixed, 1 for
later (the shard times) and 2 rejected: docs/reviews/2026-12-24-feat-boss-speech-fixes.md.

### Performance and clean-up (`perf/clean-up`)

Merged as #58 (109b94d) on 2026-12-24. The SPECIAL label no longer redraws every frame, bosses use
their speech text again, and drops and heals each have one tested rule (`src/game/drops.ts`). The
review had 19 findings: 12 fixed, 4 for later (2 of them done by the boss speech) and 3 rejected:
docs/reviews/2026-12-24-perf-clean-up-fixes.md.

### Guard tests that check the reason (`test/guard-block-reasons`)

Merged as #57 (c489b55) on 2026-12-24. Every blocked case expects its own message, and a forced
cancel while the shards run was shown to block the merge (ADR 0011, third amendment). The review had
23 findings: 19 fixed, 1 rejected and 3 left for the next guard PR (done in #60):
docs/reviews/2026-12-24-test-guard-block-reasons-fixes.md.

### Docs and comments (`docs/spec-sync-fixes`)

Merged as #56 (e1c4a1d) on 2026-12-24. The specs, overview and comments match the code again,
`qa-tester` has a visual checklist, and ADR 0011 has the shard times of 11 full runs. The 12 minute
rule counts the same shard's whole job, and there is no fifth shard for now (user). The review had 15
findings, all fixed: docs/reviews/2026-12-24-docs-spec-sync-fixes-fixes.md.

### Slow frames in CI (`ci/slow-frames`)

Merged as #55 (62ee701) on 2026-12-24. `slow-frames.yml` runs the candy and forest journeys with
`E2E_FRAME_MS=66` every night, and fails if the frames aren't slowed. The review had 10 findings, 5
fixed and 5 rejected: docs/reviews/2026-12-24-ci-slow-frames-fixes.md.

### Journey gaps (`test/journey-gaps`)

Merged as #54 (5a5fdc9) on 2026-12-24. Every spec but `production` honours `E2E_FRAME_MS`, a lint rule
keeps it so, and `production.spec.ts` compares the whole CSP and Permissions-Policy. The review had 13
findings: docs/reviews/2026-12-24-test-journey-gaps-fixes.md.

### Guard gaps and narrower settings (`fix/guard-gaps`)

Merged as #53 (0468f62) on 2026-12-24. The guard reads a command as the shell does, blocks everything
outside the sandbox but the container commands and a short list of `git` and `gh` commands, and keeps
agents off the live site. The settings approve `pnpm` scripts without free arguments. The design is ADR
0004, amendment on the guard. The first review had 40 findings: 34 fixed, 1 for later, 4 that won't be
fixed and 1 decided by the user. Two security checks after it had 11 more, all answered:
docs/reviews/2026-12-24-fix-guard-gaps-fixes.md.

### Docs and comments that match the code (`docs/match-the-code`)

Merged as #52 (8bb8d77) on 2026-12-24. The specs, README and comments match the code, Santa and
Mermaid have new descriptions, and `.gitignore` lists key files and `.dev.vars`. The review had 12
low findings: 5 fixed, 5 for later and 2 rejected. They are in the text of PR #52.

### Lighter reviews and instructions (`chore/claude-review-and-instructions`)

Merged as #51 (621601a) on 2026-12-24. `/review` picks reviewers by the files changed, a small change
needs no report file or fix list, agent instructions match the repo, and a pen test checks that its
image holds the current source. The plan is docs/reviews/2026-12-24-claude-instructions-plan.md. The
review had 20 findings fixed and 2 left for later (one point, the guard item, done in #53):
docs/reviews/2026-12-24-chore-claude-review-and-instructions-fixes.md.

### Hooks that work in zsh (`fix/claude-hooks`)

Merged as #50 (e3b2e98) on 2026-12-23. `trim-output` keeps a command's exit code and output in zsh,
`session-start` shows the phase and open counts, `reviewer-format` reads the delivered report,
`stop-checks` reuses a pass and waits for background agents, and every hook has tests. The plan is
docs/reviews/2026-12-23-claude-hooks-plan.md. The review had 21 findings fixed, 2 left for later
(both done in #53) and 5 that won't be fixed:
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
docs/reviews/2026-12-23-ci-rebalance-and-gate-fixes.md. A forced cancel was tested on PR #57
(ADR 0011, third amendment).

### Local journeys in a container (`test/container-trial`)

Merged as #47 (153d63e). Agents run journeys, browser scripts and screenshots in the pen-test
container, and two shards of one run may go side by side. Steps J1 to J9, the spike's figures and
the user's go are in ADR 0015, the commands are in `.claude/rules/container-journeys.md`, and the
review steps K1 to K8 are in docs/reviews/2026-12-23-container-trial-fixes.md. K8, the stricter
`docker` check, was done in #53.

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

- Parallel shards (#19, four since #36, five since #65), the docs-only skip (#40) and title checks on edits
  (#38) are in ADR 0011. All nine acceptance steps of #40 passed, the last on run 50816880980
  (a push to `main` runs every shard).
- Bundle size check (#31): ADR 0013 (W2) and docs/reviews/2026-12-20-ci-bundle-size-fixes.md.
- Pen-test container (#33): docs/reviews/2026-12-20-build-pen-test-container-fixes.md. The user
  added its guard rule for `docker`.
