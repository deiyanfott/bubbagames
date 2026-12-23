# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with all six worlds in the fixed order
(Desert, Tundra, Cloud Palace, Coral Reef, Mossvine Wilds, Sugarplum Peaks), on keyboard and
touch. Every merge to `main` deploys (docs/spec/deployment.md): Coral Reef in #21, Mossvine Wilds
in #32, Sugarplum Peaks in #39. The real-device checks F6 and S6 are still open.
**On `main`:** the 7-segment life bar (`HP_MAX` 14), the diagnostics log with the `?diag=1`
panel (ADR 0010, PR #18), the pen-test container (#33) and the docs-only e2e skip (ADR 0011,
second amendment, #40).
**This phase: map select and King Karrot** (ADR 0014, accepted 2026-12-21). PR A
`feat/map-select` is merged (PR #41), PR B `feat/carrot-king` (PR #42, 668215d) and PR C
`feat/final-hero-select`, hero select before every attempt at King Karrot (PR #44, 68195bb). The
real-device check B7 is still open.
**Now:** `fix/held-keys-and-pause` (PR #45), built and reviewed, with the review fixes J1, J2 and J4 to
come (plan below).

## Held keys, pause and blocked storage (`fix/held-keys-and-pause`)

One small bug fix PR, approved by the user on 2026-12-23. The fixed behaviour is in
docs/spec/controls.md. No ADR, because no design changes. Nothing new is stored or logged. The bindings
fix makes the "for the current visit" promise in privacy.md true, and the review added how it works.

Decisions:

- **Puzzles** ignore every key repeat, for all three kinds. A press is only discarded when the browser
  marks it as a repeat, so quick typing loses nothing, even with the last letter still down. Held
  arrows are dropped too: the answers are a 2 by 2 grid that doesn't wrap, so holding never moved
  further than one press. Touch needs no change, because a tap already needs its own press and lift.
  There is no confirm delay, so a new press of Space just after the puzzle opens still answers.
- **Pause in touch mode** gets the same keys as keyboard mode, X or Backspace to quit included. The tap
  buttons stay as they are and no key hints are added, as on the other touch menus.
- **Bindings** stay in memory only after a write or removal fails. Until one works again, that copy
  wins over storage. When storage works, every scene still reads it, so a change made in another tab
  is picked up as today. A copy kept at all times would lose that. Reloading the page ends the visit.
- **The pause key held to resume** is included, because it is small: `menuKey` already does what is
  needed. It covers Pause, Esc and Sound on/off. Sound was not on the approved list. It has the same
  fault (N held to answer NO to the gold power-up turns the sound off), and it is one more word in the
  same line. Jump, attack, special, aim and movement keep today's behaviour.
- **One helper:** `menuKey` moves to `src/controls.ts` as `freshKey`. Puzzles, Pause and Controls act
  on key events and not on `JustDown`, so each keeps its own `repeat` check.

Steps, in order. H1 changes only `src/` files that aren't tests, and H2 only tests.

- [x] H1 `game-dev` (322a7f7, 4ffdf27): `src/controls.ts`, `src/scenes/PuzzleScene.ts`, `src/scenes/MenuScenes.ts`,
      `src/scenes/GameScene.ts`, `src/constants.ts`.
  1. `PuzzleScene.onKey` returns first when `ev.repeat` is true.
  2. `PauseScene.create`: only the drawing depends on touch mode. The keys are added in both modes, and
     the sound key redraws whichever sound label is showing.
  3. `src/controls.ts` keeps `visitBindings`, null at first. `saveBindings` sets it to a copy when the
     write throws, `resetBindings` sets it to the defaults when the removal throws, and a success in
     either clears it. `loadBindings` returns a copy of it when it is set, before touching storage.
  4. Export `freshKey(scene, code)`, moved from `menuKey`. `menuKeys` and the gold prompt's Y and N
     use it, `ActionKeys` uses it for `pause` and `mute`, and `GameScene` uses it for Esc. The other
     actions keep `addKey`.
  5. `MAP_TITLES.king` becomes `'Last Fight'`, in the title case of the other entries.
  - Check: `pnpm typecheck` and `pnpm lint` pass, and `pnpm check:bundle` after a build passes with
    the budget unchanged. In `pnpm test`, only failures that H2 fixes are allowed: the fake keys have
    no `on` yet, and coverage waits for the new tests.
- [x] H2 `test-writer` (f98ae97, about 6 s of journeys added): `src/controls.test.ts`, `src/constants.test.ts`, `tests/e2e/levels.spec.ts`,
      `tests/e2e/menus.spec.ts`, `tests/e2e/touch.spec.ts`, `tests/e2e/touch-king.spec.ts`.
  - Unit, bindings: `beforeEach` calls `resetBindings()` on the new working storage, which clears the
    memory copy, so no test-only export is needed. With all storage blocked, a changed key is still
    there on the next load, and reset gives the defaults on the next load. With only `setItem`
    failing, the changed key wins over the older stored one, and reset clears both. With only
    `removeItem` failing, reset still gives the defaults. A later write that works makes loads follow
    storage again, including a value another tab wrote. Changing a loaded or saved object doesn't
    change the memory copy.
  - Unit, keys: a repeat as the first event on the pause or sound key is not a press, a new press is,
    and a new press followed by repeats before it is read counts once. A repeat on jump still counts
    as today, and a repeat on attack or a move key still reads as held.
  - Unit, names: `MAP_TITLES.king` is `'Last Fight'`.
  - Riddle journey (`levels.spec.ts`, extended): press Space and keep it down, then place the hero and
    walk into the totem with D also down. With the puzzle open, send repeats of Space and D. The first
    option is still selected, `busy` is false and `mistakes` is 0. Then hold the wrong number through
    the feedback and send repeats on the next riddle: `mistakes` stays 1. Give the right answer with
    new presses of the arrows and Space.
  - Hangman journey (`levels.spec.ts`, extended): D held from the walk, with repeats, guesses nothing.
    Then send each different letter down without waiting and before the last one is up. All count.
  - Pause journey (`menus.spec.ts`, extended): P held to resume, with repeats, leaves the game running,
    and so does Esc. A new press of each still pauses.
  - Rebind journey (`menus.spec.ts`, extended): make `setItem` throw, rebind attack to G and leave.
    The Title's key line shows G, and storage still holds F.
  - Touch pause (`touch.spec.ts`, one new journey, landscape only): with X saved as the pause key, X
    pauses and resumes, the sound key changes the SOUND label, Esc resumes and Backspace quits to the
    Title. The tap journeys stay as they are.
  - Rename the journey in `touch-king.spec.ts` to "CONTINUE by tap lets the player go back, or keep
    the hero and start".
  - Check: `pnpm test:coverage` stays at 100%. The changed journeys pass with `--repeat-each=3` and at
    `E2E_FRAME_MS=66`, use no fixed waits and add at most 30 s. Send repeats only after the scene is
    active, and wait in frames. Undo each of these by hand once and see a test fail: the repeat check
    in puzzles, the Pause keys in touch mode, the memory copy, `freshKey` on pause and sound, `freshKey`
    on Esc, and the new title.
- [ ] H3 main session: `/review`, triage by `architect`, then `/spec-sync`. Update the
      `codebase-overview` skill only if its `src/controls.ts` row needs it. Review and triage are done
      (docs/reviews/2026-12-23-held-keys-and-pause-fixes.md):
  - [x] J1 `game-dev` (18a6a2b): a quit key that is never also a pause or sound key, a key check in `assignKey`, doc
        comments and the README row.
  - [x] J2 `test-writer` (351539e): tests for J1, the sound key after the gold prompt, key-up in the fake keys, and
        proof that repeats reach the puzzles.
  - [x] J3 architect: privacy.md, controls.md and this file.
  - [ ] J4 main session: `/spec-sync`.

FIX LATER from the PR #45 review:

- [ ] A test-only PR: nine specs ignore `E2E_FRAME_MS`, so a slow-frame run of them proves nothing. Move
      `throttleCpuFromEnv` into a shared Playwright fixture that every gameplay and touch spec imports.
      `production.spec.ts` stays out, because it has no `window.__game` (tests #3).
- [ ] With the next CI change: the comment in `.github/workflows/ci.yml` gives 6.6 min as the slowest
      shard. Shard 1 has since taken 14.2, 9.4 and 11.4 min. Look at the shard count again if it passes
      12 min twice in a row (perf #1).

## Map select and King Karrot (ADR 0014)

Design: docs/spec/game-design.md (Map select, King Karrot), docs/spec/controls.md (Map select),
docs/spec/privacy.md (Progress version 2). Steps, owners and acceptance checks: ADR 0014 build
plan. PR A `feat/map-select` first, then PR B `feat/carrot-king`.

- [x] User decisions (2026-12-21): defaults 1 to 3 and 5 to 11 accepted as proposed. Default 4
      changed: only rainbow (besides the heals) in his arena. Amended 2026-12-22 after play: 10 s
      rainbow, random spots, a timer, one item at a time (ADR 0014, Amendments).
- [x] B0 name search (2026-12-21): "The Carrot King" dropped (the villain of Carrot Kingdom,
      Atari 2600). The user chose King Karrot. Results in game-design.md (King Karrot, Names).
- [x] PR A, merged as #41: A1 save v2 and migration, A2 `MapSelectScene` and the new flow, A3 journeys, A4
      README and bundle, A5 review, triage, spec sync, skills (`game-rules` rules 3 and 8,
      `privacy-rules` key list, `codebase-overview`).
  - [x] A1 to A3 built: save v2 and migration, `MapSelectScene` and the new flow, journeys.
  - [x] Review fixes M1 to M9 in docs/reviews/2026-12-22-map-select-fixes.md (PR #41). M1 to M6,
        M8 and M9 by the builders, M7 (this spec sync) by the architect. After M9 global branch
        coverage is 100% and the threshold in `vitest.config.ts` is 100, so any new uncovered
        branch fails the run.
  - [x] User decisions (2026-12-22, map select review): CONTINUE uses the difficulty shown on the
        Title, which starts at the saved one and can be changed before CONTINUE. Every Game Over
        choice resets the score to 0. Recorded in ADR 0014 decision 2 and game-design.md (Map
        select, Difficulty).
  - [x] Bundle after the fixes: total 465.47 kB of 511 kB, game code 58.51 kB of 63 kB gzip.
        Goes in the PR description (A4).
- [x] PR C (`feat/final-hero-select`), merged as #44 (68195bb), steps in ADR 0014 (Hero select before
      the final fight):
  - [x] User decisions (2026-12-23): hero select before every attempt with the current hero already
        selected, and a hint that never names him.
  - [x] C1 `game-dev`: `'final'` mode in `SelectScene`, the save at the sixth boss end, text, README
        (8a84beb).
  - [x] C2 `test-writer`: four journeys changed, one new touch journey (0c4af2b). Results and the
        measured confirm delay are in ADR 0014.
  - [x] `game-dev`: Ant, Penguin and Mermaid descriptions for this screen, and no ice or water speed notes
        there (user, 2026-12-23, 6b9c20c).
  - [x] C3 main session: review and triage done (PR #44,
        docs/reviews/2026-12-23-final-hero-select-fixes.md). The `game-rules` and
        `codebase-overview` skills are updated. `/spec-sync` (2026-12-23) found no drift from
        this PR.
    - [x] H1 `game-dev`: held and doubled menu keys, Desert art only, tidy-ups, and `LAST FIGHT` on
          the Title row and the arena HUD (user, 2026-12-23) (f123ed3, 44a7b43).
    - [x] H2 `test-writer`: journey checks, and the sixth clear with storage blocked (cc1dc86).
    - [x] H3 architect: docs that follow H1 and H2.
  - [x] Shard 1 checked: 14.2 min on run 51221315524 was a slow runner. The next full run, 51229432133,
        took 9.4 min with all the new journeys (220 passed, 7 skipped, no retries).
- [ ] PR B (`feat/carrot-king`), merged as #42 (668215d), open items only on real devices:
  - [x] B1 to B4: map id and arena, art, the fight, banners, sound and log points. The user beat
        him with the Fairy on a dev build on 2026-12-22 and accepted the fight's feel.
  - [x] B5 journeys (ADR 0014, B5 journeys). The full local suite passes.
  - [x] Shard times checked on CI: no rebalance needed, and the king specs take 2.43 of the 3 min
        allowed (ADR 0014, B5 and B6 results).
  - [x] B6 W3 figures and the bundle budget (ADR 0014, B5 and B6 results).
  - [ ] B7 real-device check on a phone and a tablet. Not played on either yet.
  - [x] B8 review, pen test in the container, fixes K1 to K6 and spec sync K7
        (docs/reviews/2026-12-23-carrot-king-fixes.md).
  - [ ] FIX LATER, with B7: check that shots fired by a mini boss standing inside King Karrot,
        which break on him at once, don't look like a failed move.
  - [ ] FIX LATER: the mini Evil Pirate Queen's shot (`mini_bullet`) is only 12 by 9 px. Check it
        can be seen on a phone and make it bigger if not.

FIX LATER from the PR #42 review (docs/reviews/2026-12-23-carrot-king-fixes.md):

- [ ] With B7: timers at low frame rates, on every boss and older than PR #42. For about the first
      120 frames after the game starts or its tab regains focus, Phaser caps the frame delta that
      `delayedCall` counts. At 15 fps the 1300 ms death pause could then take about 5 s, and delayed
      shots could land during the next move. Ground warnings still match their shots. Worked out from
      the code and a failed journey, not seen on a device. More evidence (2026-12-23): a journey run at
      66 ms a frame logged the `stuckDying` warning (dying for 3.5 s, cleared at 4.1 s), most likely in
      the King Karrot TRY AGAIN journey. It came up again around TRY AGAIN in the 66 ms run after the PR
      #44 review fixes, and not at normal speed. Likely the same cause, not checked on `main`.
- [ ] With B7: ground warnings keep flashing up to about 1.4 s after a move is cancelled. The user
      looks at it, then remove them or accept it in a comment (code #4).
- [ ] Blocked storage loses changed key bindings on leaving the Controls screen. In
      `fix/held-keys-and-pause` (plan above).
- [ ] A `perf` PR: set the SPECIAL label's colour only when it changes, not every frame (perf #1),
      with the item below on setting its visibility once on touch (PR #8 review).
- [ ] A `fix(claude)` PR by the main session: `cat server.k*` and `cat <.env` pass the guard. Add
      hook tests (sec #2, older gaps).
- [ ] A `refactor` PR: heal kinds are checked twice and some casts have no reason beside them
      (code #5, #6). Move the enemy drop and puzzle reward rolls out of the scene into one pure
      function, tested for every map (tests #9).
- [ ] Hidden-tab clock test: check that a simulated hide stops Phaser's loop, then add one journey
      in a normal world (tests #5).
- [ ] With the next change to `explode` or the arena items: test one blast on both bosses, and the
      timer's picks during a rainbow (tests #6, #10).
- [x] Test blocked storage through to King Karrot (tests #8). Done in PR #44, step H2 (cc1dc86).
- [ ] Only if CI shows a retry in them: two journeys need several round trips within an item's 10 s
      (tests #13).

FIX LATER from the PR #44 review (docs/reviews/2026-12-23-final-hero-select-fixes.md), both older than
that PR, found by reading the code and now in `fix/held-keys-and-pause` (plan above):

- [ ] Puzzles act on key repeats, so Space held through a jump into the totem can answer a riddle and D
      held while walking can guess a letter. A wrong answer costs a segment.
- [ ] A pause key held to resume pauses the game again once the browser repeats it.

Seen while testing PR #44:

- [ ] Low priority: `scripts/ci-changes.test.mjs` once hit three 5 s timeouts when coverage ran beside
      typecheck, lint and the format check. It passed alone in 26 s. The cause is unknown. If it
      happens again, find the cause before raising the time limit.

Found by `/spec-sync` on 2026-12-23, all older than PR #44:

- [ ] Pause in touch mode ignores a physical keyboard: P or Esc pauses, but only a tap resumes, mutes or
      quits. In `fix/held-keys-and-pause` (plan above).
- [ ] The Controls screen moves with the arrows only, and controls.md says menus take WASD too. Add WASD
      or note the exception.
- [x] privacy.md: resetting the controls removes the key bindings from storage, and the "Written when"
      column didn't say so. Done with the PR #45 triage.

## Open questions (user)

- The gold switch screen counts up to 471,425 px of shared textures against `SHARED_ART_PIXELS`
  (283,258). It is mostly text and predates map select. No journey checks that screen. Leave it, or
  leave text out of the count.
- Branch protection: the repo went public on 2026-12-21, so rulesets are now available on GitHub
  Free. Which ruleset to add is the user's decision. Proposed: squash only, require `check`, `e2e`
  and `pr-title`, block force pushes and deletions. `e2e` is the gate job from ADR 0011. With it,
  a CODEOWNERS file that makes `.github/` need the owner's review, because a fork PR runs its own
  copy of the workflows (docs/reviews/2026-12-21-ci-skip-ci-on-description-edits-fixes.md).
- Custom domain: none for now. If one is bought later, buy it through Cloudflare or move its
  nameservers to Cloudflare (ADR 0002).

## TODO

### Coral Reef (PR #21, merged 2026-12-19)

- [x] Coral Reef: constants, level generation, art, enemies, obstacles, underwater movement,
      the Driftlight Empress (`BossKind` `'empress'`), hangman words, README rows (add-map
      checklist).
- [x] Penguin `waterSpeed` 4 in `src/constants.ts`, and the README hero notes say the Penguin is
      fast in water (reef and Desert lakes).
- [x] Reef log points from ADR 0010.
- [x] Move the three Victory journeys from the Cloud Palace boss to the Coral Reef boss, and
      add a journey for Storm King to Coral Reef level 1.
- [x] Review fixes R1 to R9 in docs/reviews/2026-12-18-coral-reef-fixes.md.
- [x] R10 (user): the per-world texture figure from 6 MB to 12 MB in `.claude/rules/phaser.md`
      and `.claude/agents/perf-reviewer.md`.
- [x] Trademark search for "Driftlight Empress" and "Driftlight" before the merge (the user's
      decision, 2026-12-18): web search and IP Australia quick search done, the user kept the
      name. Results in the Coral Reef Names section of docs/spec/game-design.md.
- [x] Real-device playtest of swimming on iPad and phone: tap per stroke, swim speeds (ADR 0009
      x0.7), undertow (Santa can't swim against a surge, ADR 0009), box jellyfish reaching the
      hero's height on hard, and the Empress's pull. Also watch for lava in the Desert not
      costing hp (flaky lava journey, below). The user reported on 2026-12-20 that the reef
      plays fine on a real device.
- [ ] Bug report from the 2026-12-20 playtest: on a Coral Reef level, after a riddle answered
      wrong and a death, the hero came back in Cloud Palace. A code read found no path that
      changes the map on a respawn or a TRY AGAIN, and a wrong answer cannot take the last hp.
      The likeliest cause is CONTINUE loading an older Cloud Palace save. Next time, ask whether
      it was TRY AGAIN or CONTINUE, and play with `?diag=1` to see the map at each level start.

### Before Mossvine Wilds

- [ ] B1 (ADR 0012 decision 5, build brief in ADR 0013, `perf/world-backgrounds`): texture
      memory is about 50 MB with four worlds (perf review 2026-12-18), possibly about 75 MB
      because `textures.addCanvas` also keeps an `ImageData` copy (ADR 0013 context, B1e
      measures it). Draw only the current world's three backgrounds, keep Desert and Tundra for
      the menus, register textures with `textures.create`, and free removed canvases. This also
      takes the reef's extra boot draws (perf #2) off boot.
  - [x] B1a `game-dev`: `src/art.ts` lifecycle (`useWorldBackgrounds`, `MENU_WORLDS`,
        per-map drawers, `textures.create`), boot and world art timing in the log.
  - [x] B1b `game-dev`: scenes call it (Game, Title, new-game Select, Controls, Victory, Game
        Over). Never the gold switch Select.
  - [x] B1c `test-writer`: `src/art.test.ts` with a fake canvas.
  - [x] B1d `test-writer`: `tests/e2e/world-art.spec.ts` and checks in existing journeys (keys,
        no missing textures, pixel budget). Review gaps P1 to P4 fixed.
  - [x] B1e `game-dev`: figures in ADR 0013 (B1 results) and the PR description. Boot plus the
        Title's art 347 to 61 ms (boot step alone 347 to 51), level background px 6,220,800 to
        1,555,200, level totals about 6.8M to 2.13M px, world draws 4 to 19 ms, the Title after
        a reef level 6 ms, `ImageData` objects 148 to 12. The shared art budget stays 640,154
        px (ADR 0013 decision 6).
  - [x] Review fixes P1 to P8 in docs/reviews/2026-12-19-perf-world-backgrounds-fixes.md.
  - [x] `.claude/rules/phaser.md` updated in this PR (Performance section).
  - [x] docs/spec/game-design.md (texture paragraph) and docs/spec/privacy.md (art timing in
        the log) updated in the review triage.
  - [x] After the merge: the `codebase-overview` and `add-map` skills updated (#28).
- [ ] Flaky lava journey: `tests/e2e/levels.spec.ts` 'lava costs three hits...' sometimes times
      out on CI's slow runner (about 15 fps). On 2026-12-19 the first lava fall never cost hp
      (line 103) and the retry passed. That part of the test matches main, so either the test's
      drop races the game or a real lava fall sometimes doesn't register at a low frame rate.
      PR #26 addresses it. Watch for lava not hurting during the device playtest.

### Mossvine Wilds (world 5, PR #32, merged 2026-12-20)

Design: docs/spec/game-design.md (Mossvine Wilds) and ADR 0012 (build brief tasks F1 to F14),
plus W1 to W3 from ADR 0013. Order and owners: the Mossvine Wilds build plan in ADR 0012. The
`MapId` and log category stay `'forest'`.

Decided by the user on 2026-12-20: pink passes through boulders, the nine hangman hints are
approved, and the merge waits for CI and review only, like Coral Reef (F6 and the phone W3 stay
open after the merge).

- [x] Spec sync drift: `COMMON_POWERS.forest` is `['blue', 'pink']`, `BOSS_NAMES.forest` is
      `'THE BABOON KING'` and the README Desert hazards read "Lava pits, lakes, cacti".
- [x] Review fixes M1 to M6 in docs/reviews/2026-12-20-feat-mossvine-wilds-fixes.md (merged in
      #32).

- [x] F1 constants (`MAP_NAMES.forest` and `MAP_TITLES.forest` to Mossvine Wilds), spawn
      tables, features (ravines, boulders, flytraps), seed 5000 + level x 37. Add the forest
      background drawer in `src/art.ts` in the same change that adds `forest` to `MAP_ORDER`,
      or a stored forest save throws on CONTINUE. Keep the B1c test that every map in
      `MAP_ORDER` has a drawer (security note, 2026-12-19 review).
- [x] F2 enemies: Venus flytrap, falling branch, fire ant group, mosquito, boulder, chimpanzee
      and evil fairy (levels 4 and 5).
- [x] F3 the Baboon King (`BossKind` `'baboon'`): toss (rocks), bark, pound, drum, chimps and
      fairies summons in turns. Each summon move spawns 2 of one kind, never the whole
      `BOSS_SUMMONS` list (ADR 0013, F3 slot). Add journeys for the Lava Monster, Queen and
      Storm King summons with F5 (tests #8 of the W1 review).
- [x] F4 hangman words, `buzz` and `bark` sounds, `forest` log points, README rows.
- [x] F5 journeys: Victory moves to the Baboon King, Driftlight Empress to Mossvine Wilds level 1,
      a touch run, pink ending inside a boulder.
- [ ] F6 real-device check (fire ants under the touch pads, branch warnings, walking against the
      bark on touch). Does not block the merge (user, 2026-12-20).
- [x] Web and IP Australia register search for "Mossvine Wilds", "Mossvine", "Baboon King" and
      "The Baboon King" before the merge (2026-12-20). No live mark or game with these names. The
      user decided on 2026-12-20 to keep both names. Results in the Mossvine Wilds Names section
      of docs/spec/game-design.md. Never shorten the boss to "Baboon" on screen (a live US mark
      for game software).
- [x] Rename "Forest Grove" to "Mossvine Wilds" in `src/constants.ts` (already in the code), the
      docs, README and the `game-rules` skill.

Per-world art and budgets (ADR 0013), part of this phase:

- [ ] W1 all per-world art drawn per world, in its own PR `perf/world-art` merged before
      `feat/mossvine-wilds` (in progress, W1 build brief in ADR 0013). `useWorldArt` takes typed
      `MapId`s only. If a caller ever passes a value from storage or the URL, validate it first
      or leave it out of the error message (privacy #2 of the 2026-12-19 review).
  - [x] W1a `game-dev`: world draws with an ownership mark, `useWorldArt`, `worldKeys`,
        `missingWorldTextures` (dev check at the world draw), `WORLD_BOSS`, `BOSS_SUMMONS`,
        `worldEnemyKinds`, scenes renamed, GameScene calls it first in `create()`.
  - [x] W1b `test-writer`: unit tests in `src/art.test.ts` and `src/game/level.test.ts`.
  - [x] W1c `test-writer`: journeys, `texturePixels` split into backgrounds, world and shared.
  - [x] W1d `game-dev`: `SHARED_ART_PIXELS` 283,258 (peak 257,507 plus 10%). Figures go in the
        PR description.
  - [ ] Review fixes A1 to A6 in docs/reviews/2026-12-19-perf-world-art-fixes.md. `heart` and
        `spike` are deleted (unread) and dropped from the ADR 0013 shared list.
  - [ ] After the merge: the architect updates ADR 0013 decision 6 and `codebase-overview`.
        The main session updates `.claude/rules/phaser.md` and the `add-map` skill.
- [x] W2 CI bundle size check against a checked-in budget (`ci/bundle-size`). Phaser sits in
      its own `phaser-*.js` file, loaded at startup (user decision 4 in ADR 0013). Budget 499 kB
      total and 51 kB game code.
  - [x] Review fixes C1 to C3 in docs/reviews/2026-12-20-ci-bundle-size-fixes.md (PR #31).
  - [x] `feat/mossvine-wilds` bumps the bundle budget with `pnpm check:bundle --write` (da0d6a1:
        505 kB total, 57 kB game) and gives the growth of both numbers in the PR. Up to 25 kB gzip of game code is accepted, more
        goes back to the architect (ADR 0013 decision 6).
- [ ] W3 measure the Mossvine Wilds draw time (over 100 ms raises the loading card). Measure on
      a real mid-range phone as well as desktop Chromium at 4x throttle: W1's slowest change,
      Tundra to Cloud Palace, takes 29 ms on desktop and perhaps 60 ms on a weak phone (perf #1
      of the 2026-12-19 W1 review).
  - [x] Desktop (2026-12-20): Coral boss to Mossvine level 1 takes 13 ms, the slowest change is
        still Tundra to Cloud Palace at 31 ms, and the shared peak is 261,038 px. No world card
        needed. Figures in ADR 0013 (W3 results).
  - [ ] Real mid-range phone, in step 9 with F6. Does not block the merge.

Small items moved into this build (the user, 2026-12-19), F7 to F14 in ADR 0012:

- [x] F7 Shift as a second attack key and M as a second special key (the empty second slots in
      `DEFAULT_BINDINGS`, `src/controls.ts`). Update `docs/spec/controls.md`, the README
      controls table and the controls unit test. Players with saved bindings keep their own
      slots. Tapping Shift quickly can open Windows Sticky Keys. Spec, code, README and unit
      test done. A journey for Shift and M is review fix M5.
- [x] F8 move the special cooldowns from `applyCharacterCooldown` in `src/scenes/GameScene.ts`
      to `src/constants.ts` (code-style rule, found by the PR #20 spec sync).
- [x] F9 a `BossMove` string union and every boss's move queue in one place (Coral Reef review
      code #11). Before F3.
- [x] F10 pure helpers and tests for the urchin cycle and the crab's turn at a trench (tests #9).
- [x] F11 journeys for seaweed with and without pink (tests #9).
- [x] F12 constant texture key arrays in the shared `anim2` helper in `src/game/enemies.ts`
      (perf #4).
- [x] F13 reuse scratch arrays for `enemyList()` and the enemy shots copy in GameScene (perf #7).
- [x] F14 send the `/*` security headers on 404s from `tests/e2e/serve-dist.mjs` too (pen #1).

### Sugarplum Peaks (world 6, PR #39, merged)

Design: docs/spec/game-design.md (Sugarplum Peaks) and ADR 0012 (tasks S1 to S6). Order, owners
and acceptance checks: the Sugarplum Peaks build plan in ADR 0012 (steps 0 to 9), which also
takes Mossvine perf #1 and code #9 from the deferred list below (step 1). The `MapId` stays
`'candy'`. The user accepted the plan's decisions 1 to 7 on 2026-12-20.

- [x] Step 0: a fourth CI shard (PR #36).
- [x] Review fixes P1 to P6 in docs/reviews/2026-12-21-feat-sugarplum-peaks-fixes.md. P2
      confirmed the gap: forced to 120 fps, 5 s gave 552 updates but only 297 physics steps. Steps
      are now counted from Phaser's `worldstep` event through `StepMeter` in `src/game/steps.ts`,
      which also fixes the Baboon King's pound.
- [x] User decisions (2026-12-21): a walking reindeer also turns back at a caramel pit edge (in
      P1 and P5), and the 120 Hz physics-step fix (P2) goes in this PR.
- [x] `pen-tester` in the container before the merge. Rerun in the container on 2026-12-21: PASS
      with one info item (a correctly formed candy boss save is accepted, by design). Nothing to
      triage.
- [ ] Hazard journeys, second batch: 5 cracks and 6 rain gumballs below half health, the
      marshmallow hop, the elf's peppermint throw and the mini hop (tests #4, #5).
- [ ] Touch candy journey: the jump button clears a candy cane (tests #12). With S6.
- [ ] `bossSay` reuses one `Text` made at boss spawn instead of one per run (perf #3).
- [ ] A manual or nightly CI job running candy and forest journeys with `E2E_CPU_THROTTLE=80`
      (tests #9).
- [ ] A freshly spawned walking reindeer logs `state: 'idle'`, not `'walk'`, on its first pit-edge
      turn, because `idle` also runs the walk branch. The turn itself is right. Set `walk` at spawn
      or log the walk branch as `walk` (found while writing P5, 2026-12-21).

- [x] S1 constants (`MAP_NAMES` and `MAP_TITLES` to Sugarplum Peaks), spawn tables, features
      (caramel pits, peppermint canes, cream shooters), seed 6000 + level x 37.
- [x] Spec sync (2026-12-20): `COMMON_POWERS.candy` is `['pink', 'blue']` but the spec says
      `['blue', 'pink']` (pink on level 1, blue in the arena). Fix it with S1.
- [x] S2 enemies: whipped cream shooter, falling gumball, reindeer, marshmallow monster, candy
      cane statue, evil elf and gingerbread mini (levels 4 and 5).
- [x] S3 the Gingerbread Nutcracker (`BossKind` `'nutcracker'`): run, crack, hop, rain, minis
      and elves summons in turns. Check the 26-character name fits on a phone.
- [x] S4 hangman words, `boing` sound, `candy` log points, README rows.
- [x] S5 journeys: Victory moves to the Gingerbread Nutcracker, Baboon King to Sugarplum Peaks
      level 1, a touch run.
- [ ] S6 real-device check (gumball warnings beside the touch pads, jumping the Nutcracker's
      run).
- [x] Web and IP Australia register search for "Sugarplum Peaks", "Sugar Plum Peaks",
      "Gingerbread Nutcracker" and "The Gingerbread Nutcracker" before release (2026-12-21). No
      live mark or game with these names. The user decided on 2026-12-21 to keep both names.
      Results in the Sugarplum Peaks Names section of docs/spec/game-design.md. "Gingerbread
      nutcracker" is a common decoration description, so the boss art must not copy those
      decorations. Never show "candy" in a player-facing name (King holds CANDY for video games).
- [x] Rename "Candyland" in `src/constants.ts` (`MAP_NAMES`, `MAP_TITLES`). Already Sugarplum
      Peaks on main (checked 2026-12-20). The docs, README and the `game-rules` skill are renamed.

### Earlier

- [ ] Upgrade to TypeScript 7 as soon as typescript-eslint supports it. The weekly
      `typescript-7-watch` workflow opens an issue when that happens (ADR 0006).
- [ ] Check touch controls on a real iPhone (Safari, upright and sideways) and a real Android
      phone (Chrome: fullscreen and orientation lock after the first tap).
- [ ] Real-device check for ADR 0008 (touch mode follows the primary pointer), after the
      `fix/touch-detection-stylus` build: the 3rd gen iPad Pro with the Apple Pencil paired
      (Chrome and Safari) shows touch controls and tappable menus, the iPhone still does, and a
      stylus Android phone (Galaxy S Ultra or Note) does if one is available. If the iPad still
      gets keyboard mode, report it to the architect (ADR 0008 consequences).
- [ ] Rename the `touchOnly` export in `src/touch.ts` (for example to `touchMode`), now that a
      Pencil or trackpad iPad gets touch mode (ADR 0008). Kept out of the fix to keep its diff
      small. The "touch-only" wording in comments, rules, agents and CLAUDE.md is already done.
- [ ] Cloudflare dashboard: change the Worker's build command from `npm run build` to
      `pnpm build` (docs/spec/deployment.md).
- [ ] Add the per-PR coverage check for new code (90% lines, 85% branches).
- [ ] Flaky journey: `tests/e2e/diag.spec.ts:272` on `phone-landscape` failed once with "browser
      has been closed" on the dev server during the W2 review (2026-12-20), then passed 40 of 40
      on rerun. If it fails again, find the cause before adding retries.
- [ ] Bundle check blind spot: `scripts/check-bundle-size.mjs` counts `.js` files only. If CSS
      or files in `public/` ever ship, add them to the check (perf #4 of the W2 review).
- [ ] Upgrade pnpm from 10.28 to the current major in its own PR, with CI checking the lockfile.
- [ ] Run the local journeys in a container (the user's decision, 2026-12-21). Chrome can't start
      inside the Claude Code sandbox (its single-instance lock fails with "Operation not
      permitted"), so local e2e runs now go outside the sandbox. Plan: `architect` writes an ADR
      entry for Playwright's official Linux image with the dev server inside the container, like
      the pen-test container (#33). The hook that allows only the pen-test container commands
      needs one more allowed command, which the user adds. Its own small PR after map select.
- [x] Skip the journeys on a docs-only push to a PR whose previous head passed `e2e` on the same
      base tip (ADR 0011, second amendment 2026-12-21, revised the same day). PR #40, merged as
      28235b5. The base tip is the merge commit's first parent, recorded as a `ci-base-<sha>`
      artifact on every PR run, and runs are titled `CI, base <ref>`. Acceptance steps 1 to 8
      passed on 2026-12-21.
- [x] PR #40 acceptance step 9: a push to `main` still runs every shard. Checked 2026-12-22 on
      run 50816880980 for 28235b5: `check`, all four `e2e-shard` jobs and `e2e` ran and passed.
- [x] PR #40 review fixes (docs/reviews/2026-12-21-ci-skip-e2e-on-docs-only-pushes-fixes.md): C1
      (`game-dev`, logic to `scripts/ci-changes.sh`, same-repo filter, non-fatal upload, drop the
      `at` prefix from the guard, 1f6e4e8) and C2 (`test-writer`, `scripts/ci-changes.test.mjs`,
      3c7923d). C3 (docs) is done. Reruns on 2026-12-21: steps 1 and 2, a "Re-run all jobs" on the
      step 2 run and the description part of 8 all passed.
- [ ] Run actionlint and shellcheck in the `check` job (shellcheck also covers
      `scripts/ci-changes.sh`, which actionlint doesn't read), with a pinned binary or image and no new third-party
      action (PR #40 review, tests #5).
- [x] CI e2e headroom (PR #19, ADR 0011): Playwright shards on separate runners, one worker
      each, split by test (`fullyParallel: true`), with an `e2e` gate job that merges the blob
      reports on failure. `check` stays one job. Three shards at first, four since PR #36 (ADR
      0012 Sugarplum Peaks plan step 0, done): its last run took 4.5 to 6.6 minutes a shard
      (ADR 0011, note 2026-12-21).

### Deferred from the Mossvine Wilds review (docs/reviews/2026-12-20-feat-mossvine-wilds-fixes.md)

- [ ] Forest hazard journeys, second batch: fire ants turn at a ravine, the mosquito dart hurts,
      the chimp leap and the evil fairy bolt (tests #1).
- [ ] Touch forest journey: the jump button clears a boulder or ravine and the attack button
      defeats a fire ant (tests #6). With F6.
- [ ] `tests/e2e/reef.spec.ts` seaweed journey: assert the hero's right edge is within a few px
      of the seaweed body's left edge (tests #11).
- [ ] Find a Cloudflare docs source on whether `_headers` rules apply to 404s from Workers static
      assets (no `not_found_handling` set), and record it in `docs/spec/deployment.md`. Docs
      only, never a probe of the live site. If they don't apply, decide on `not_found_handling`
      in its own PR (sec #1).
- [ ] Build boss texture keys once, like the enemies' `setFrame2` (perf #1).
- [ ] Log the flytrap snap end and the bark push end when the flytrap dies or the boss is
      defeated mid-move (code #9).
- [ ] Plain loops instead of per-frame closures in `antHeading`, `crabHeading` and
      `branchLanded` (perf #2, #3).
- [ ] Physics runs in slow motion on slow devices: Arcade physics takes one 1/60 s step per drawn
      frame while timers run in real time (found by PR #32 CI, 2026-12-20). The Baboon King's
      pound was fixed on its own in PR #32. A global fix (physics stepped by real elapsed time)
      changes how every world plays on slow devices, so architect plans it with an ADR first.

### On hold: iPad touch controls stop working (user, 2026-12-17)

- [ ] On an iPad Pro (Chrome, Penguin, Cloud Palace boss), the touch controls sometimes stop
      answering after the hero dies while the joystick and SPECIAL are held. No tap works
      anywhere in the game, even in the middle of the screen, while the GAME OVER buttons still
      work. Going to the iPad home screen and back fixes it. Not reproduced in Chromium (12
      stress rounds with the Penguin on an iPad-sized screen). Next step agreed: touch logs, to
      show whether the browser, Phaser or the touch controls lost the touch. The user chose the
      on-screen panel on the live site with `?diag=1` (ADR 0010, option 1), merged in PR #18. Open question: does it happen with only two fingers down?
- [ ] Touches that start in the letterbox bars are ignored. On an iPad the 16:9 game leaves empty
      bars above and below it, right next to the joystick, ATTACK, SPECIAL and the menu button.
      A touch starting there reaches Phaser as `POINTER_DOWN_OUTSIDE`, which `TouchControls`
      doesn't listen for. Confirmed on a 1366 by 1024 touch screen. Fix: handle touches that
      start outside the canvas too, with an iPad-sized journey.

### Deferred from the PR #8 review (docs/reviews/2026-12-15-touch-controls-fixes.md)

- [ ] Coalesce `scale.refresh()` calls on rotation into one rAF. A short burst on rotation only.
- [ ] Build the hangman keys once per PuzzleScene, not per puzzle. A one-off cost of a few ms.
- [ ] Set the HUD special text visibility once and skip `setText` on touch. Negligible cost.
- [ ] Journey for the fullscreen and orientation-lock fallback (no `requestFullscreen`, `lock`
      rejects). Errors are already caught and the real-device check covers it for now.
- [ ] Run loaded key bindings through the duplicate-key check. Only reachable by editing storage,
      and Controls reset recovers.

### Deferred from the PR #8 re-review (docs/reviews/2026-12-15-touch-controls-rereview-fixes.md)

- [ ] Type the overlay data in GameScene (`data?: object`) per overlay key. No runtime effect.
- [ ] One loop over `owners` in TouchControls `sync()` and no result objects per touch event.
- [ ] Recentre the joystick knob when fingers are released on pause. Cosmetic.
- [ ] Keep "PAUSED" clear of the fading level banner. Cosmetic.
- [ ] Hide the touch pads behind the hangman panel and enlarge the landscape Title footer hint.
      Check both on the real-device pass.
- [ ] A journey that reaches GAME OVER through real damage (for example a pit level).

### Deferred from the PR #18 review (docs/reviews/2026-12-17-diagnostics-log-fixes.md)

- [ ] Guard `diagState()` in GameScene pause, resume, death and respawn with `log.on('info')`.
      Event paths only, a few small objects.
- [ ] Guard the level built data (`def.statics` filter) in GameScene `create()` with
      `log.on('info')`. Once per level.
- [ ] Add `log.tail(n)` so the `?diag=1` panel stops copying all 400 entries every 500 ms.
- [ ] Guard the boss move data object in `src/game/bosses.ts` `next()` with `log.on('info')`.

### Deferred from the PR #19 review (docs/reviews/2026-12-17-parallel-ci-tests.md)

- [ ] Before `e2e` becomes a required check: a gate skipped because the whole run was cancelled
      counts as passing in GitHub. Make the gate fail or rerun in that case (ADR 0011).
- [ ] Editing a PR description (the `edited` trigger) starts all four shards. Only `pr-title` needs
      that trigger. Planned on `ci/skip-ci-on-description-edits`: `pr-title` moves to its own
      workflow as one job with a title step and a base-change guard step, and `CI` drops
      `edited` (ADR 0011, amendment 2026-12-21). Review fixes S1 and S2 are done (5069238).
      The PR-event acceptance checks still run once the PR is open
      (docs/reviews/2026-12-21-ci-skip-ci-on-description-edits-fixes.md).

### Deferred from the PR #33 review (docs/reviews/2026-12-20-build-pen-test-container-fixes.md)

- [ ] Pin the pen-test base image by `@sha256:` digest as well as the tag (security #3). Do it
      before the next pen test that follows a Playwright bump. `pnpm check:docker` already
      accepts a digest suffix.
- [x] `pen-tester` doesn't run until the P4 guard rule for `docker` is in `.claude/hooks`
      (user). Added by the user in PR #33, with message arguments treated as data.

### Spec drift found by spec sync before the PR #8 merge (already on main)

Specs that say less than the code, or say it differently. The architect owns spec changes, and a
builder owns the test and code items. One docs PR can cover the spec and README items.

- [x] Spec: `docs/spec/game-design.md` doesn't say that solving a puzzle always drops a
      power-up (common 70%, gold 20%, rainbow 10%, `src/scenes/GameScene.ts`). The README
      already says puzzles drop power-ups.
- [ ] Spec: `game-design.md` gives the Fairy's special as hover only. The code and README also
      give her a double jump (`src/scenes/GameScene.ts`).
- [x] Spec: `game-design.md` names strong and weak maps but not their damage per hit: 1 hp on a
      strong map, 2 normal, 3 weak. Done with the 7-segment life bar (Damage section, now
      `src/game/health.ts`).
- [ ] Spec: `game-design.md` placement covers levels 1 to 5 only. The boss arena also places a
      common power-up (`src/game/level.ts`).
- [x] Spec: `docs/spec/deployment.md` and `docs/spec/privacy.md` describe the CSP as "'self'
      only". `public/_headers` also allows `data:` and `blob:` for images and media (art and
      sound drawn in code) and sets `object-src`, `base-uri` and `form-action` to `'none'`.
- [ ] Tests: `tests/e2e/production.spec.ts` doesn't check the COOP and CORP headers or
      `connect-src`, though `deployment.md` lists them.
- [x] README: "X quits to title while paused" misses that Backspace is used when X is bound to
      pause or sound (`src/scenes/MenuScenes.ts`).
- [ ] README: the maps table says 5 levels. The code has 6 per map, 5 plus the boss
      (`LEVELS_PER_MAP` in `src/constants.ts`).
- [x] Code comment: the `menuKeys` comment in `src/scenes/MenuScenes.ts` listed Enter, Space and
      J. Only Enter and Space confirm, as `controls.md` says. Fixed in PR #44.
- [x] Spec: `game-design.md` lists Cloud Palace obstacles as sky gaps, wind and statues. The
      code also places crumbling clouds (`src/game/level.ts`), which the README already calls
      vanishing clouds. (Found by the PR #15 spec sync, like the three items below.)
- [ ] Spec: `controls.md` doesn't say the Y and N keys answer the gold power-up prompt
      (`src/scenes/MenuScenes.ts`).
- [x] Spec: `controls.md` says puzzles take 1 to 4, or the arrows and Enter. WASD and Space also
      work (`src/scenes/PuzzleScene.ts`). Written with the `fix/held-keys-and-pause` plan.
- [ ] Code comment: `src/game/level.ts` says the rainbow power-up goes on level 3. The code places
      it on levels 3 and 5.
- [ ] Spec: `game-design.md` says a wrong puzzle answer "costs one segment per mistake". The
      code takes the total (`HIT` per mistake, never below 1 hp) when the puzzle is solved, while
      "-1 HIT" shows straight away (`src/scenes/GameScene.ts`, `src/scenes/PuzzleScene.ts`).
      Found by the Coral Reef spec sync (2026-12-18).
- [ ] Once the items above are done, run spec sync on `main` once to confirm a clean baseline.
