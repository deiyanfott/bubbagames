# Status

**Live:** https://bubbagames.deiyanfott.workers.dev with Desert, Tundra and Cloud Palace, on
keyboard and touch (PR #8).
**This phase: Coral Reef (world 4)**, in progress on `feat/coral-reef`. Designed in
docs/spec/game-design.md (Coral Reef section) and ADR 0009 (fully underwater on the lake swim
rules). The same phase shortens the life bar from 10 segments to 7 (`HP_MAX` 14) on every world
and level, the user's decision of 2026-12-17 (game-design.md, Health and Damage). The life bar
ships first in its own PR from `main`, then the reef.
**Proposed:** an in-memory diagnostics log (ADR 0010), its own PR from `main`.
**Next:** Forest Grove and Candyland, one at a time.

## Open questions (user)

- Diagnostics log (ADR 0010): how to view it on the iPad. 1) an on-screen panel on the live
  site with `?diag=1` (recommended, changes CLAUDE.md rule 6), 2) console only through Safari's
  Web Inspector on a Mac, or 3) a panel on the dev build opened over Wi-Fi with `pnpm dev --host`.
- Forest Grove and Candyland: enemies, hazards, bosses and power-up effects are not designed yet.
- Branch protection: not available on a private repo with GitHub Free. Revisit if the repo goes
  public or moves to GitHub Pro (ruleset: squash only, require `check` and `pr-title`, block force
  pushes and deletions).
- Custom domain: none for now. If one is bought later, buy it through Cloudflare or move its
  nameservers to Cloudflare (ADR 0002).

## TODO

### 7-segment life bar (its own PR from main, first)

- [ ] Life bar to 7 segments: `HP_MAX` 14, HUD draws `HP_MAX / HIT` segments, amber at 4 hp,
      damage per hit and hits-to-die as in game-design.md (Health, Damage). Hazards keep three
      hits. README "Lives" line and the `game-rules` skill still say 10 segments.

### Diagnostics log (its own PR from main, ADR 0010)

- [ ] User chooses how to view the log (Open questions). Then the architect accepts ADR 0010,
      adds the Diagnostics section to docs/spec/privacy.md and, for option 1, the coordinator
      asks the user to approve the CLAUDE.md rule 6 change and updates the pen-tester and
      security-reviewer agents and the code-style rule.
- [ ] Build `src/log.ts`, `src/diag.ts` and the log points (ADR 0010, Build brief). The module
      and log points can start before the viewing answer.
- [ ] Real-device run on the iPad with the log on: reproduce the touch bug and send a screenshot.

### Coral Reef (feat/coral-reef, after the life bar)

- [ ] Coral Reef: constants, level generation, art, enemies, obstacles, underwater movement,
      the Driftlight Empress (`BossKind` `'empress'`), hangman words, README rows (add-map
      checklist).
- [ ] Penguin `waterSpeed` 4 in `src/constants.ts`, and the README hero notes say the Penguin is
      fast in water (reef and Desert lakes).
- [ ] Reef log points from ADR 0010, if the logging PR is merged first.
- [ ] Move the three Victory journeys from the Cloud Palace boss to the Coral Reef boss, and
      add a journey for Storm King to Coral Reef level 1.
- [ ] Trademark search for "Driftlight Empress" and "Driftlight" (IP Australia register and the
      web) before release.
- [ ] Real-device playtest of swimming (tap per stroke on iPad and phone, swim speeds, undertow).
- [ ] Texture memory: about 24 MB with four worlds. Draw only the current world's backgrounds if
      `perf-reviewer` flags it, and before Forest Grove.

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

### Spec drift found by spec sync before the PR #8 merge (already on main)

Specs that say less than the code, or say it differently. The architect owns spec changes, and a
builder owns the test and code items. One docs PR can cover the spec and README items.

- [ ] Spec: `docs/spec/game-design.md` doesn't say that solving a puzzle always drops a
      power-up (common 70%, gold 20%, rainbow 10%, `src/scenes/GameScene.ts`). The README
      already says puzzles drop power-ups.
- [ ] Spec: `game-design.md` gives the Fairy's special as hover only. The code and README also
      give her a double jump (`src/scenes/GameScene.ts`).
- [x] Spec: `game-design.md` names strong and weak maps but not their damage per hit: 1 hp on a
      strong map, 2 normal, 3 weak (`src/scenes/GameScene.ts`). Now in game-design.md, Damage.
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
