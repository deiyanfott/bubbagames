# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with Desert, Tundra and Cloud Palace, on
keyboard and touch (PR #8).
**This phase: Coral Reef (world 4)**, in progress on `feat/coral-reef`. Designed in
docs/spec/game-design.md (Coral Reef section) and ADR 0009 (fully underwater on the lake swim
rules). The same phase shortens the life bar from 10 segments to 7 (`HP_MAX` 14) on every world
and level, the user's decision of 2026-12-17 (game-design.md, Health and Damage). The life bar
ships first in its own PR from `main`, then the reef.
**Proposed:** an in-memory diagnostics log (ADR 0010), its own PR from `main`.
**Next:** Mossvine Wilds (world 5, renamed from "Forest Grove", a Steam game's title) and
Sugarplum Peaks (world 6, renamed from "Candyland", a Hasbro trademark), designed together on `docs/forest-sugarplum-design` (game-design.md and
ADR 0012) and built one at a time after the reef, each in its own PR.

## Open questions (user)

- Diagnostics log (ADR 0010): how to view it on the iPad. 1) an on-screen panel on the live
  site with `?diag=1` (recommended, changes CLAUDE.md rule 6), 2) console only through Safari's
  Web Inspector on a Mac, or 3) a panel on the dev build opened over Wi-Fi with `pnpm dev --host`.
- Pink in Mossvine Wilds and Sugarplum Peaks: decided by default (not asked separately) to pass
  through boulders and candy cane statues, the pattern of every other world. The user can change
  it before the builds.
- Branch protection: not available on a private repo with GitHub Free. Revisit if the repo goes
  public or moves to GitHub Pro (ruleset: squash only, require `check`, `e2e` and `pr-title`,
  block force pushes and deletions). `e2e` is the gate job from ADR 0011.
- Custom domain: none for now. If one is bought later, buy it through Cloudflare or move its
  nameservers to Cloudflare (ADR 0002).

## TODO

### Coral Reef (feat/coral-reef)

- [ ] Coral Reef: constants, level generation, art, enemies, obstacles, underwater movement,
      the Driftlight Empress (`BossKind` `'empress'`), hangman words, README rows (add-map
      checklist).
- [ ] Penguin `waterSpeed` 4 in `src/constants.ts`, and the README hero notes say the Penguin is
      fast in water (reef and Desert lakes).
- [ ] Reef log points from ADR 0010.
- [ ] Move the three Victory journeys from the Cloud Palace boss to the Coral Reef boss, and
      add a journey for Storm King to Coral Reef level 1.
- [ ] IP Australia register search for "Driftlight Empress" and "Driftlight" before release. The
      web search (2026-12-18) found no game or product with either name.
- [ ] Real-device playtest of swimming (tap per stroke on iPad and phone, swim speeds, undertow).
- [ ] Texture memory: about 24 MB with four worlds. Draw only the current world's backgrounds
      before Mossvine Wilds, in `perf/world-backgrounds` (ADR 0012, task B1).

### Mossvine Wilds (world 5, `feat/mossvine-wilds` after the reef and B1)

Design: docs/spec/game-design.md (Mossvine Wilds) and ADR 0012 (build brief tasks F1 to F6). The
`MapId` and log category stay `'forest'`.

- [ ] F1 constants (`MAP_NAMES.forest` and `MAP_TITLES.forest` to Mossvine Wilds), spawn tables, features (ravines, boulders, flytraps), seed 5000 + level x 37.
- [ ] F2 enemies: Venus flytrap, falling branch, fire ant group, mosquito, boulder, chimpanzee
      and evil fairy (levels 4 and 5).
- [ ] F3 the Baboon King (`BossKind` `'baboon'`): toss (rocks), bark, pound, drum, chimps and
      fairies summons in turns.
- [ ] F4 hangman words, `buzz` and `bark` sounds, `forest` log points, README rows.
- [ ] F5 journeys: Victory moves to the Baboon King, Driftlight Empress to Mossvine Wilds level 1,
      a touch run, pink ending inside a boulder.
- [ ] F6 real-device check (fire ants under the touch pads, branch warnings, walking against the
      bark on touch).
- [ ] IP Australia register search for "Mossvine Wilds", "Mossvine", "Baboon King" and "The
      Baboon King" before release. The web search (2026-12-18) found no game or product with
      these names. Never shorten the boss to "Baboon" on screen (a live US mark for game
      software).
- [ ] Rename "Forest Grove" to "Mossvine Wilds" in `src/constants.ts`, done in F1. The docs, README
      and the `game-rules` skill are renamed.

### Sugarplum Peaks (world 6, `feat/sugarplum-peaks` after Mossvine Wilds)

Design: docs/spec/game-design.md (Sugarplum Peaks) and ADR 0012 (tasks S1 to S6). The `MapId`
stays `'candy'`.

- [ ] S1 constants (`MAP_NAMES` and `MAP_TITLES` to Sugarplum Peaks), spawn tables, features
      (caramel pits, candy cane statues, cream shooters), seed 6000 + level x 37.
- [ ] S2 enemies: whipped cream shooter, falling gumball, reindeer, marshmallow monster, candy
      cane statue, evil elf and gingerbread mini (levels 4 and 5).
- [ ] S3 the Gingerbread Nutcracker (`BossKind` `'nutcracker'`): run, crack, hop, rain, minis
      and elves summons in turns. Check the 26-character name fits on a phone.
- [ ] S4 hangman words, `boing` sound, `candy` log points, README rows.
- [ ] S5 journeys: Victory moves to the Gingerbread Nutcracker, Baboon King to Sugarplum Peaks
      level 1, a touch run.
- [ ] S6 real-device check (gumball warnings beside the touch pads, jumping the Nutcracker's
      run).
- [ ] IP Australia register search for "Sugarplum Peaks", "Sugar Plum Peaks", "Gingerbread
      Nutcracker" and "The Gingerbread Nutcracker" before release. The web search (2026-12-18)
      found no game using them. "Gingerbread nutcracker" is a common decoration description, so
      the boss art must not copy those decorations. Never show "candy" in a player-facing name
      (King holds CANDY for video games).
- [ ] Rename "Candyland" in `src/constants.ts` (`MAP_NAMES`, `MAP_TITLES`), done in S1. The docs,
      README and the `game-rules` skill are renamed.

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
- [ ] Upgrade pnpm from 10.28 to the current major in its own PR, with CI checking the lockfile.
- [ ] In progress on `ci/parallel-tests` (PR #19): CI e2e headroom. Decided by the user (run the
      tests in parallel): three Playwright shards on separate runners, one worker each, split by
      test (`fullyParallel: true`, 30 tests a shard), with an `e2e` gate job that merges the blob
      reports on failure (ADR 0011, accepted). `check` stays one job. Acceptance check passed
      (10.5 minute run). Review fixes in docs/reviews/2026-12-17-parallel-ci-tests.md.

### On hold: iPad touch controls stop working (user, 2026-12-17)

- [ ] On an iPad Pro (Chrome, Penguin, Cloud Palace boss), the touch controls sometimes stop
      answering after the hero dies while the joystick and SPECIAL are held. No tap works
      anywhere in the game, even in the middle of the screen, while the GAME OVER buttons still
      work. Going to the iPad home screen and back fixes it. Not reproduced in Chromium (12
      stress rounds with the Penguin on an iPad-sized screen). Next step agreed: touch logs, to
      show whether the browser, Phaser or the touch controls lost the touch. The user chose the
      on-screen panel on the live site with `?diag=1` (ADR 0010, option 1), being built on
      `feat/diagnostics-log`. Open question: does it happen with only two fingers down?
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
- [ ] Editing a PR description (the `edited` trigger) starts three shards. Only `pr-title` needs
      that trigger. Skip the journeys on `edited` without leaving the gate red.

### Spec drift found by spec sync before the PR #8 merge (already on main)

Specs that say less than the code, or say it differently. The architect owns spec changes, and a
builder owns the test and code items. One docs PR can cover the spec and README items.

- [ ] Spec: `docs/spec/game-design.md` doesn't say that solving a puzzle always drops a
      power-up (common 70%, gold 20%, rainbow 10%, `src/scenes/GameScene.ts`). The README
      already says puzzles drop power-ups.
- [ ] Spec: `game-design.md` gives the Fairy's special as hover only. The code and README also
      give her a double jump (`src/scenes/GameScene.ts`).
- [x] Spec: `game-design.md` names strong and weak maps but not their damage per hit: 1 hp on a
      strong map, 2 normal, 3 weak. Done with the 7-segment life bar (Damage section, now
      `src/game/health.ts`).
- [ ] Spec: `game-design.md` placement covers levels 1 to 5 only. The boss arena also places a
      common power-up (`src/game/level.ts`).
- [ ] Spec: `docs/spec/deployment.md` and `docs/spec/privacy.md` describe the CSP as "'self'
      only". `public/_headers` also allows `data:` and `blob:` for images and media (art and
      sound drawn in code) and sets `object-src`, `base-uri` and `form-action` to `'none'`.
- [ ] Tests: `tests/e2e/production.spec.ts` doesn't check the COOP and CORP headers or
      `connect-src`, though `deployment.md` lists them.
- [ ] README: "X quits to title while paused" misses that Backspace is used when X is bound to
      pause or sound (`src/scenes/MenuScenes.ts`).
- [ ] README: the maps table says 5 levels. The code has 6 per map, 5 plus the boss
      (`LEVELS_PER_MAP` in `src/constants.ts`).
- [ ] Code comment: the `menuKeys` comment in `src/scenes/MenuScenes.ts` lists Enter, Space and
      J. Only Enter and Space confirm, as `controls.md` says.
- [ ] Spec: `game-design.md` lists Cloud Palace obstacles as sky gaps, wind and statues. The
      code also places crumbling clouds (`src/game/level.ts`), which the README already calls
      vanishing clouds. (Found by the PR #15 spec sync, like the three items below.)
- [ ] Spec: `controls.md` doesn't say the Y and N keys answer the gold power-up prompt
      (`src/scenes/MenuScenes.ts`).
- [ ] Spec: `controls.md` says puzzles take 1 to 4, or the arrows and Enter. W, S and Space also
      work (`src/scenes/PuzzleScene.ts`).
- [ ] Code comment: `src/game/level.ts` says the rainbow power-up goes on level 3. The code places
      it on levels 3 and 5.
- [ ] Once the items above are done, run spec sync on `main` once to confirm a clean baseline.
