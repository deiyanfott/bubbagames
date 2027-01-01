# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with all six worlds (Desert, Tundra, Cloud
Palace, Coral Reef, Mossvine Wilds, Sugarplum Peaks), played in any order from map select, then
King Karrot, on keyboard and touch. Every merge to `main` deploys (docs/spec/deployment.md):
Coral Reef in #21, Mossvine Wilds in #32, Sugarplum Peaks in #39, map select in #41, King Karrot
in #42, hero select before every attempt at King Karrot in #44, held key fixes in #45, touches
beside the game in #49.
**On `main`** (at c5679a8): also the 7-segment life bar (`HP_MAX` 14), the diagnostics log with
the `?diag=1` panel (ADR 0010, #18), the pen-test container (#33), which agents also run the
journeys in (ADR 0015, #47), the docs-only e2e skip (ADR 0011, second amendment, #40),
weighted CI shards with a gate that survives a cancelled run (ADR 0011, third amendment, #48),
Claude hooks that work in zsh (#50), reviews that fit the change (ADR 0004, amendment, #51), a
stricter guard with a short list for what leaves the sandbox (ADR 0004, second amendment, #53),
slow frames in every journey but `production` (#54), and a nightly CI run on slow frames (ADR 0011,
fourth amendment, #55). Random speech for the other bosses and King Karrot shipped in #59. The guard
checks bare hosts and harmful pushes (ADR 0004, amendment of 2026-12-25, #60), and it blocks the call when
it is broken (#61) or doesn't know the call (#62). pnpm is 12.31.0 (ADR 0005, amendment, #69).
The journeys run in five shards (ADR 0011, fifth amendment, #65). wrangler is a dev dependency at exactly
4.177.0 (ADR 0005, #66). Ten missing browser journeys are in, with new shard weights (#67). Browsers keep
files under `/assets/` for one day (#68). Claude asks before pnpm approves packages (#70). Slow
devices keep full speed after a load or a return to the game (ADR 0017, #73). The rules of play hold down to 10
frames a second (ADR 0018, #76 to #79 and #81), and the nightly run checks King Karrot at that speed too (#82).
A silver orb in King Karrot's arena doubles normal attacks for 10 s (ADR 0014, amendment 13, #84).
One fall into lava or a gap costs one hazard hit, on slow frames too (#85).
**This phase:** none.

## Open items

Each item names the review or PR it came from. Finished work is under Finished phases. On hold until
the user picks one (user, 2026-12-23), except what this phase covers.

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
- [ ] In the first Dependabot PR for Phaser, check that it comes on its own (ADR 0005, amendment on pnpm 12, and
      PR #69 review, security #4). The development tools did come together, in #80.
- [ ] The next time a merge follows a code merge while its `CI` run on `main` is still going, check that both
      runs finish and neither is cancelled. The test only reads the setting (ADR 0011, sixth amendment, and
      PR #91 review, code #1).

### Needs its own plan

- [ ] On a slow device, a visible game whose window isn't in focus still runs in slow motion. Phaser caps the
      frame delta there, for physics and `delayedCall` alike, while deadlines run in real time. Left as it is
      until a device check shows a problem (user, 2026-12-26, ADR 0017). Not known: how often a phone or
      tablet takes the focus away from a visible game.

### Needs a real device

- [ ] Full speed after a return to the game, on a slow phone or tablet (ADR 0017, step 7, #73). The user has no
      slow device and merged without this check (2026-12-27). Any device can show whether the notification shade
      or Split View logs `window blur` while the game stays visible.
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
  - With the silver orb running, check that the ring, the silver shots and both HUD timers are easy to see.
- [ ] With B7: timers at low frame rates, on every boss (PR #42 review). Until #73, Phaser capped the frame
      delta that `delayedCall` counts for about 120 frames after a load or a return to the game. At 15 fps
      the 1300 ms death pause could then take about 5 s, and delayed shots could land during the next move.
      On the device, check that neither happens.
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

### Enhancements

Ideas that improve the setup or the game, not faults. They come from the outside review of the
Claude setup (2026-12-23). Each needs a plan and the user's yes before it is built.

- [ ] Accessibility, with a plan of its own: screen shake and flashing, contrast, cues that don't
      rely on colour or sound alone, text size, and controls that need two fingers. The specs say
      nothing about most of it. The user decides any change to the game. Not for now (user, 2026-12-26).

Decided against: counting the gold switch screen's text apart from its art. The screen counts up to 471,425 px
of shared textures against `SHARED_ART_PIXELS` (283,258), most of it text, and stays as it is (user,
2026-12-26, ADR 0014).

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
- [ ] When `wrangler` is updated, check which `ws` its `miniflare` asks for. If it isn't 8.23.1, remove the
      override in `pnpm-workspace.yaml`, which does nothing by then (ADR 0005, amendment of 2027-01-01).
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

### Small clean-ups (`docs/small-cleanups`)

Removed a comment in `src/game/enemies.ts` about a field that no longer exists. The README no longer names the final
boss (`/spec-sync` on PR #91).

### Fixed versions of two tool packages (`build/audit-fixes`)

Four high faults in `ws` made the audit block every PR. `minimatch` had moderate ones and was updated along with it.
Both come with development tools, not the game (ADR 0005, amendment of 2027-01-01).

### Runs on `main` always finish (`ci/keep-main-runs`)

Merging #90 (docs) cancelled the CI run of #89 (code) on `main` and then skipped the journeys. A newer merge no longer
cancels a `CI` run there (ADR 0011, sixth amendment).

### Touch buttons and the Game Over label (`docs/touch-buttons`)

`docs/spec/controls.md` now names the BACK and KEEP buttons on hero select and the full TRY AGAIN label
(`/spec-sync` on PR #89).

### Waits between enemy attacks (`test/enemy-attack-waits`)

- **Chimpanzee and evil fairy** (PR #88 review, test #1): the rule for the next crouch or flash is in
  `src/game/forest.ts` with unit tests. Two journeys check that the wait starts at the leap or the bolt and is divided
  by enemy speed. The timings did not change.
- **Mosquito** (PR #88 review, test #2) and flytrap: their unit tests use the spec's numbers.
- **Wording** (`/spec-sync` on PR #88): the spec gives the first wait of six more enemies, and the README says that
  only normal levels have a checkpoint and a puzzle gate.

### Game and specs match (`fix/match-game-and-specs`)

`/spec-sync` on PR #87 found six older mismatches (user, 2026-12-28):

- **Esc on the YOU WIN screen** did nothing, although menus use it to go back. It now opens the title.
- **Mossvine Wilds timings** of the mosquito, chimpanzee and evil fairy: the spec now says when each wait starts.
  The game keeps its timings, because shorter ones would make the world harder.
- **Two wording points:** Sugarplum Peaks has no flying enemies to remove, and the codebase overview names the test
  for the nightly slow-frames run.

### A fall off the world and the riddle journey (`test/fall-and-riddle`)

- **Falling off the bottom of the world:** a new journey checks that it costs one hazard hit and puts the hero back on
  the last safe ground, at 100 ms a frame (PR #85 review, test #4).
- **The riddle journey,** which once ended with 11 hp and not 12: an enemy could hit the hero between the first
  reading of the hit points and the walk to the totem. The journey now keeps enemies away from the start.
  So do the two journeys that count hits on a weak and a strong hero. The first of them failed the same way at
  100 ms a frame.

### One hit per fall (`fix/one-hit-per-fall`)

CI on `main` failed after #84 (run 52221028576), on an older King Karrot journey. It put the hero 5 px inside the
floor to stand on a heal, and Phaser pushes a body out from 4 px at most, so the hero could sink and take the damage
of a fall. The journeys now place the hero at standing height. Two open items were measured in the container on
2026-12-28:

- **Desert lava that did no damage** (2026-12-19): the lava always hurt. A drop that missed was a whirlwind throwing
  the hero clear of the pit. But the journey's retry hid a real fault: one fall could cost two or three hits, on every
  world with pits. Phaser added the fall's leftover movement after the hero was put back, so on slow frames the hero
  sank through the floor. `hazardHit` now moves the body too. New journeys check one hit per fall, and the lava
  journeys no longer retry.
- **`stuckDying` around TRY AGAIN** (2026-12-23): 18 deaths took 1.3 to 1.4 s, with no warning. With the old cap back,
  one took 5.1 s and logged the warning. #73 had already fixed it.

### A silver orb in King Karrot's arena (`feat/silver-orb`)

Merged as #84 (ef3ce97) on 2026-12-28. A new power-up, only there: normal attacks do double damage for 10 s (ADR 0014,
amendment 13). The user played the fight and accepts how it feels. The review had 13 findings: 12 fixed and 1
rejected (docs/reviews/2026-12-28-feat-silver-orb-fixes.md).

### Very slow frames (ADR 0018)

On slow devices enemies ran over pit edges, bosses left the screen and quick taps were lost. #73 uncovered it, and
the first `Slow frames` run of #75 failed on it (52038625076). Finished on 2026-12-27. Each PR has its review and fix
list in `docs/reviews/`, dated 2026-12-27.

- #76 (bd0e57c), `test/slow-frame-journeys`: repairs four journeys, and `E2E_FRAME_MS` states the whole frame.
- #77 (709ccd9), `fix/edges-on-slow-frames`: reindeer, fire ants and crabs stop at pit edges.
- #75 (23cd5ff), `ci/nightly-reef`: the reef journeys in the nightly run, at 100 ms a frame.
- #78 (6c9c214), `fix/boss-runs-on-slow-frames`: three bosses stay on the screen.
- #79 (bcfb43e), `fix/short-key-taps`: a quick key tap always counts.
- #81 (4e1cdd3), `fix/short-touch-taps`: a quick tap of ATTACK counts on touch.
- #82 (2593028), `ci/nightly-king`: the King Karrot journeys in the nightly run, in a job of their own.

If the frame time journey fails with "the runner is too slow for this check", the runner is slow and the game
isn't at fault.

### Two test gaps (`test/gift-damage-and-safe-spot`)

Merged as #74 (7d984de) on 2026-12-27. One of Santa's gifts is checked to cost a mini boss exactly 4.8 hp, and
the trench journey checks that the saved point is where the hero stood. Only tests and docs changed. The review
had 7 findings: 5 fixed, 1 rejected and 1 that only asked for green CI (PR #74).

### Slow motion on slow devices (`fix/slow-motion`)

Merged as #73 (346e844) on 2026-12-27. `fps: { panicMax: 0 }` in `src/main.ts` removes Phaser's cap on the
frame delta after a load or a return to the game (ADR 0017). A journey guards it, and the trench journey no
longer reads the hero too late. The review had 13 findings: 9 fixed, 1 for later (done in #74) and 3
rejected (docs/reviews/2026-12-27-fix-slow-motion-fixes.md). Not checked on a real slow device (Open items).

### Santa's thrown gift (`test/santa-gift`)

Merged as #72 (a0b7838) on 2026-12-26. A journey in which Santa's gift goes off on the mini boss it hits and
beats him. Only tests changed. The review had 8 findings: 5 fixed, 1 for later (done in #74) and 2
rejected (PR #72).

### King Karrot's blast and item timer (`test/king-blast-and-rainbow-timer`)

Merged as #71 (dd5aef6) on 2026-12-26. Two journeys: a blast that beats the mini boss spares King Karrot behind
his shield, and the timer brings only heals while a rainbow is active. The review had 9 low findings: 5 fixed, 2
for later and 2 rejected (PR #71).

### Ask before pnpm approves packages (`chore/ask-before-pnpm-approve`)

Merged as #70 (a879a0e) on 2026-12-26. Claude asks before commands that approve a package's scripts or skills,
update pnpm or download another program, and before edits to `pnpm-workspace.yaml`. A hook test checks the list.
The review had 10 findings: 9 fixed (one in part) and 1 rejected:
docs/reviews/2026-12-26-chore-ask-before-pnpm-approve-fixes.md.

### pnpm 12 (`build/pnpm-12`)

Merged as #69 (da55c09) on 2026-12-26. pnpm goes from 11.29.1 to 12.31.0, and agent skills from packages are
off (ADR 0005, amendment on pnpm 12). The Cloudflare build after the merge succeeded and its log shows pnpm
12.31.0 (user). The review had 15 findings: 11 fixed, 3 rejected and 1 on permissions, which is the phase after
it: docs/reviews/2026-12-26-build-pnpm-12-fixes.md.

### One-day cache for `/assets/` (`fix/one-day-asset-cache`)

Merged as #68 (159d536) on 2026-12-26. Browsers keep files under `/assets/` for one day and not one year,
because a missing file there is a 404 with the same cache rule (docs/spec/deployment.md, Security headers).
The Cloudflare build after the merge succeeded (user). The review had 9 findings: 7 fixed (one in part) and 2
rejected: docs/reviews/2026-12-26-fix-one-day-asset-cache-fixes.md.

### Missing browser tests (`test/missing-journeys`)

Merged as #67 (adce18b) on 2026-12-26. Journeys for ten of the eleven open test items, new shard weights, the
pen-test base image pinned by digest, and an answer on `_headers` and 404s. The Cloudflare build after the merge
succeeded and its log shows `pnpm exec wrangler deploy` (user). The review had 26 findings: 21
fixed and 5 rejected: docs/reviews/2026-12-26-test-missing-journeys-fixes.md.

### Pin wrangler (`build/pin-wrangler`)

Merged as #66 (585c926) on 2026-12-26. wrangler is a dev dependency at exactly 4.177.0, with both install
scripts refused. The Cloudflare build after the merge succeeded and its log shows `wrangler 4.177.0` (user).
The review had 16 findings: 12 fixed, 1 for later and 3 rejected:
docs/reviews/2026-12-26-build-pin-wrangler-fixes.md.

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
