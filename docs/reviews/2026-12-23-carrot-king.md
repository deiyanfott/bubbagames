# Review: King Karrot (`feat/carrot-king`, PR #42)

Date: 2026-12-23. Range: `main...feat/carrot-king` at b13cc71. **Overall verdict: CONCERNS**, the
worst of the six. Local paths are shortened and headings moved down one level. The reports are
otherwise unchanged.

| Lens                                   | Verdict  | Critical | High | Medium | Low | Info |
| -------------------------------------- | -------- | -------- | ---- | ------ | --- | ---- |
| Code quality (`code-reviewer`)         | CONCERNS | 0        | 0    | 2      | 5   | 0    |
| Security (`security-reviewer`)         | CONCERNS | 0        | 0    | 0      | 2   | 0    |
| Performance (`perf-reviewer`)          | PASS     | 0        | 0    | 1      | 1   | 0    |
| Test quality (`test-quality-reviewer`) | CONCERNS | 0        | 3    | 6      | 5   | 0    |
| Privacy (`privacy-reviewer`)           | PASS     | 0        | 0    | 0      | 3   | 0    |
| Penetration test (`pen-tester`)        | PASS     | 0        | 0    | 0      | 0   | 1    |

## Test results

Local, on b13cc71:

- Unit tests: 1138 passed, 0 failed. Coverage 100% on every measure.
- Journeys: 219 passed, 5 skipped, 0 failed, 0 flaky, 13.1 min.

CI run 51105376788, first attempt: `check` and shards 1, 2 and 4 passed in 10.1, 8.2 and 6.9 min.
Shard 3 was cancelled at its 20 min limit before any test started. `playwright install --with-deps`
spent the whole time downloading Ubuntu font packages from a slow mirror. The failed
jobs were rerun and passed: shard 3 took 7.7 min (51 passed, 5 skipped), and the `e2e` gate is green.
The journeys in the two King Karrot specs add about 2.6 min across the shards, inside the 3 min limit.

## Code quality

### Verdict: CONCERNS

I found no crash, softlock, lost save or unfinishable level. There is one small departure from the spec, one misplaced doc comment and some low-severity polish. This was a read-only review: I ran no tests and didn't play the game.

### Findings

| #   | Severity | File:line                                                        | Issue                                                                                                                                                                                                                                                                                                    | Suggested direction                                                                                                                                                              |
| --- | -------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | src/scenes/GameScene.ts:2041 and src/game/bosses.ts:488-497      | The spec says King Karrot can't be stunned until his intro ends. Elfvis's hip shake sets `stunnedUntil` whatever the boss's state, and the intro branch only ignores it while he rises. A hip shake within 230 px in the last 900 ms of the rise carries over and freezes the start of his first volley. | Clear `stunnedUntil` in `finishRise`, or don't set it on a boss in `intro`. If the world bosses should keep today's behaviour, limit the change to King Karrot. Add a unit test. |
| 2   | medium   | src/scenes/GameScene.ts:1020-1034                                | `checkRainbowEnd` was inserted between `checkPinkEnd` and its doc comment. The comment about a hero stuck in a blocker, logging under `forest` on every map, now describes `checkRainbowEnd`, which runs only in the arena and logs under `king`. `checkPinkEnd` has no comment.                         | Move the comment back above `checkPinkEnd`. Give `checkRainbowEnd` its own line if it needs one.                                                                                 |
| 3   | low      | src/game/bosses.ts:603-607                                       | The mini Evil Pirate Queen aims from `this.y - 20` but fires from `this.y - 10`, because only the spawn point is scaled by `sizeScale`. Her bullets fly on a line about 10 px lower than intended. The full-size boss is unchanged.                                                                      | Use the same scaled y for the angle and the spawn point.                                                                                                                         |
| 4   | low      | src/game/bosses.ts:865-869 and 1093-1097, GameScene.ts:1069-1075 | `cancelPending` stops roots and bolts from firing, but their ground warnings keep flashing for the rest of their time (up to about 1.4 s for roots in rage). After a phase start or a respawn, the player sees warnings that lead to nothing.                                                            | Remove the warnings when the move is cancelled, or accept this and say so in a comment.                                                                                          |
| 5   | low      | src/scenes/GameScene.ts:1585-1616                                | `collectPower` checks for the two heal kinds twice, and `healed ?? this.hp` is a fallback that can't be reached, because a null `healed` has already returned.                                                                                                                                           | Move the heal path into one helper that narrows the type once.                                                                                                                   |
| 6   | low      | src/game/bosses.ts:479, GameScene.ts:813-824 and 837-842         | New assertions (`as PastBoss`, `as Shot`, `as Foe`) have no reason beside them, which code-style.md asks for. Only the cast at bosses.ts:430 is explained.                                                                                                                                               | Put the `PastBoss` cast in one commented getter. Use `isShot` and `instanceof` in the new collider callbacks.                                                                    |
| 7   | low      | src/game/king.ts:281-283                                         | One doc comment covers two exports, so `HERO_GAP_Y_PX` has no TSDoc of its own.                                                                                                                                                                                                                          | Add a line for it.                                                                                                                                                               |

**Read and found sound**

- **`ArenaSlot`:** the 10 s life, the replace rules, the kept full heal, queue order, the gap between a pickup and the next update, and the first timed item all match the spec.
- **Life cycle:** `init` resets `boss`, `mini`, `arena`, `arenaPickup` and `rainbowWasOn`. TRY AGAIN builds a new slot. The boss end clears the item and queue. The resume listener is removed by its own handler, and the `VISIBLE` listener is added once.
- **`GameClock`:** I checked it against Phaser's `Clock`, `TimeStep` and `SceneManager` source. `init` sets `time.now` after Phaser's own start, and the wrapped `step` is the one the scene manager calls. I found no game code that mixes `time.now` with page or pointer time.
- **`levelDone` in the death timer:** neither respawn nor Game Over can follow a win. The next scene resets `dying` and starts with 3 lives.
- **Phase clamp and shield:** no hit can skip a phase. The shield drops once the mini boss is gone. `bossList` puts King Karrot first, so the blast that beats a mini boss can't also hurt him.
- **Mini boss shots:** they stop at his body and do him no damage. His own shots aren't matched.
- **Save validation:** `'king'` is accepted only with level 6 and all six worlds cleared.
- **The six worlds:** boss boxes, shot counts, lobs and boss art keep their old values. The new `noSolid` check on enemy shots affects only roots. The changes I found in the worlds are the intended ones: paused time, full boss entrances, and a win while dying.

**Not checked**

- Typecheck, lint, unit tests and e2e were not run.
- Feel, art and touch layout on a real device (B7 is still open).
- `docs.diff` was only searched for semicolon-joined sentences. I read the King Karrot, Health, Paused time, Difficulty, Map select and Saving sections and ADR 0014, but not STATUS, README or the other changed docs.
- In `src.diff`, I didn't read the unit test changes for art, constants, clock, health, king and level.
- Commit messages, beyond the five recent titles.

### Notes for architect

Fix 1 and 2 before merging. Both are small. 3 and 4 are worth doing if a builder is already in `bosses.ts`, and the rest can wait.
For the security reviewer: the `PHASER_KEY_READ` exemption in `.claude/hooks/guard.mjs:12` lets a bare `cat scene.key` or `cat texture.key` through in Bash. Its comment covers paths and quoted names but not that case.

## Security

### Verdict: CONCERNS

Two low findings, both in the dev-only Bash guard. Nothing in the shipped game.

### Findings

| #   | Severity | File:line                  | Issue                                                                                                                                                                                                                                                                                                                                                                                                   | Why it matters                                                                                                                                                                                                      |
| --- | -------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | .claude/hooks/guard.mjs:25 | `PHASER_KEY_READ` exempts more than bare `scene.key` and `texture.key`. `(?:\w+\.)*` also exempts dotted names (`cat prod.scene.key`, `cat server.pem.scene.key`). The `[\s=]` prefix exempts names with a space, even inside a quoted path (`cat "certs/prod scene.key"`), and assignments (`f=scene.key; cat certs/$f`). `cd certs && cat scene.key` also passes. The old check blocked all of these. | Key files ending in `scene.key` or `texture.key` can be read from any folder, which is wider than the exception the user knows about. The file still needs that unusual ending.                                     |
| 2   | low      | .claude/hooks/guard.mjs:25 | An exempt assignment can be turned into another key name by shell expansion: `f=scene.key; cat ${f/scene/server}` reads `server.key`. The old check blocked this command because it saw `=scene.key`.                                                                                                                                                                                                   | This is the one route I found from the exemption to an ordinary key file. It adds little real exposure, because the guard already misses `cat server.k*` and `cat <.env` (line 20). Those two gaps predate this PR. |

**Guard combinations that stay blocked** (regex traced by hand):

- `cat .env scene.key`, `cat scene.key .env`, `cat server.pem scene.key` and `cat scene.key server.key`. The replacement keeps the leading separator and does not consume the trailing one, so it cannot hide a neighbouring name.
- `.env.scene.key`, `scene.key.pem`, `my-scene.key`, `certs/scene.key` and `"scene.key"`.
- Read, Edit and Write calls do not use the exemption.

**Checked with no finding**

- **Save** (`src/save.ts:75-91`): `'king'` is accepted only with level exactly 6 and all six distinct worlds cleared. Partial, duplicate, unknown or `'king'`-containing cleared lists become empty, so the position falls back to map select. Map, character and cleared values are compared with known lists, and difficulty uses `Object.hasOwn`, so `__proto__` and `toString` are rejected. A player can hand-write a valid save that skips to the boss, which affects only their own game.
- **Dev URL and hooks**: `?map=king` sits behind `import.meta.env.DEV` (`src/scenes/MenuScenes.ts:134-136`). In production `params` is null and `isKing` is false. The `dist` app bundle on disk includes the King Karrot code, has no `__game` or `__log`, and its only `URLSearchParams` read is `diag === '1'`.
- **`?diag=1` panel**: the `king` entries hold only fixed names, difficulty, phase, health, timings, booleans and item positions in the arena. They hold no finger coordinates, stored text or free text. The panel still writes with `textContent` (`src/diag.ts:509`).
- **Headers, dependencies and secrets**: the PR does not change `public/_headers`, `wrangler.jsonc`, workflows, `package.json` or the lockfile. A pattern search of the added lines found no credentials, external URLs, local paths, `eval` or `innerHTML`.

**Not checked**

- I ran nothing: no hook tests, build, e2e tests or pen test. The guard results come from reading the regexes.
- I did not confirm that `dist` was built from the current HEAD, and I did not search the Phaser chunk.
- I searched the `art.ts` and `bosses.ts` diffs, the docs and most of the e2e specs for risky patterns, but did not read them in full.
- I did not check whether Claude Code's own `Read(**/*.key)` deny rule would also stop these Bash commands.
- I did not review unchanged workflows or Cloudflare settings, or anything on the live site.

### Notes for architect

Nothing here needs to block the merge. If you tighten the guard, exempt these reads only inside inline script text (`node -e`), and add tests for the finding 1 and 2 commands. Dropping `=` or the dotted prefix alone would break real reads such as `k = this.texture.key` and would still miss names with spaces. Otherwise, correct the comment at lines 22 to 24, which says paths and quoted names still count. Treat `cat <.env` and globs as a separate, older issue.

## Performance

### Verdict: PASS

I found no leaks across fights or TRY AGAINs, no unbounded growth, and nothing that should make a mid-range phone stutter. This comes from reading the diff, the surrounding code and the Phaser source. I ran and measured nothing.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                   | Issue                                                                                                                                                                                                                                                                                                                                                        | Estimated impact                                                                               |
| --- | ----------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| 1   | medium (older than this PR)         | src/scenes/GameScene.ts:932 | `drawHud` calls `hudText.special.setColor(...)` every frame. Phaser's `TextStyle.setColor` always calls `updateText()`, even when the colour is unchanged, while `setText` skips equal strings. The SPECIAL label is therefore redrawn every frame in every world, including on touch screens where it is hidden. Fix: call it only when the colour changes. | One small text canvas redraw per frame, 120 a second at 120 Hz. Cost on a phone not measured.  |
| 2   | low                                 | src/game/bosses.ts:888      | The King Karrot charge warning adds `Math.sin(age / 20) * 1.5` to `x` once per frame, so the shake depends on frame rate. The same pattern is already at lines 588 and 1035.                                                                                                                                                                                 | Calculated peak drift is about 3.6 px at 60 Hz and 7.2 px at 120 Hz. Visual only, no CPU cost. |

**Checked with no problem found**

- **Tweens and timers:** `collectPower` destroys a pickup without killing its endless bob tween, but Phaser completes a tween once its target has `isDestroyed`, so none build up. Ground warnings, bursts and the 70 ms hit tint all end.
- **Objects over a long fight:**
  - There is one item slot and one mini boss at a time.
  - The item queue can only receive the fight's fixed events, about 10 in total.
  - Enemy shots expire after 6 s and roots after 0.6 s.
  - The shield image is destroyed when each phase ends.
  - The log is a ring buffer of 400 entries.
- **TRY AGAIN:** Game Over and the arena both ask for `king` art only, so the textures stay resident and are not redrawn. `init()` resets the mini boss, slot and pickup references. The `resume` listener is removed before it is added again.
- **Clock hook:** `clockHooked` guards it, so the step wrapper and the `VISIBLE` listener are added once per page. The cost in every world is one extra call and a few number operations per frame, with no allocation.
- **Other worlds:** the new `bosses` group is empty in normal levels, and the arena checks return early.
- **120 Hz:** the moves and items use game time, and the stomp and charge limits use physics steps. Finding 2 is the only frame rate dependence I found in the new King Karrot code.
- **Art:** King Karrot's art is drawn only through `useWorldArt`, not at boot.
- **Download and builds:** the measured +7.76 kB gzip is well under 100 KB. The part of the tooling diff I read changes nothing that would noticeably add Cloudflare build minutes.

**Not checked**

- A real phone: GPU cost, heat, draw calls or battery. The figures you gave are desktop Chrome with CPU throttle, which does not slow the GPU.
- A heap snapshot over a long fight or repeated TRY AGAINs.
- A real 120 Hz display.
- Audio node clean-up in `sfx.ts`, beyond seeing that `heal` plays three short tones.
- CI run time of the new e2e journeys. I only skimmed the test diff.
- Your supplied measurements, which I took as given.

### Notes for architect

Nothing blocks the merge on performance. Finding 1 is a small fix that helps every world and can go in a separate `perf` PR. Finding 2 is optional. A heap check over about 10 TRY AGAINs and one run on a real phone would cover the main gaps.

## Test quality

### Verdict: CONCERNS

No FAIL condition is met. Coverage is 100% on all four measures (1292/1292 statements, 736/736 branches, 332/332 functions, 1121/1121 lines), above every tier in `.claude/rules/testing.md`. `vitest.config.ts` is unchanged in the diff, so no threshold was lowered. Saves and level generation have new tests, including tampered King Karrot saves. Key bindings and puzzles are not changed.

That 100% leaves out `GameScene.ts` and `bosses.ts` (excluded by config), where most of the new behaviour lives. The gaps are there. I read code and results only and ran nothing, so "stays green" below comes from reading the assertions, not from breaking the code.

Paths are relative to ``.

### Findings

| #   | Severity | File:line                                                                                                     | Gap                                                                                                                                                                                                                                                                                                                                                                      | Test that should exist                                                                                                                                                                                                                    |
| --- | -------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | high     | `src/game/bosses.ts:487-497`, `src/scenes/GameScene.ts:2041`                                                  | **Confirmed bug, no test.** The spec says he can't be stunned until his intro ends. Elfvis's special still sets `stunnedUntil` during the intro. The intro branch ignores it, then the first move sits behind the stun check while its age runs on.                                                                                                                      | Journey: Elfvis within 230 px, real special key in the last 900 ms of the intro. Assert that `stunnedUntil` is not in the future when the first move starts, and that the volley's first `babycarrot` appears on time.                    |
| 2   | high     | `src/scenes/GameScene.ts:1859-1868`                                                                           | Losing a life with lives left in his arena has no test. The spec says he keeps health, phase and shield, the mini boss keeps its health, lined-up shots don't fire, and the item slot carries on. Every king journey either keeps the hero safe or uses the last life. Removing both `cancelPending` calls, or destroying the mini boss on respawn, stays green.         | Journey: phase 1 with a damaged mini boss, 2 lives, `loseLife`, wait for `respawn`. Compare his hp, phase and shield, the mini's hp and the waiting item. Second case: die during `roots` and assert no `root` appears after the respawn. |
| 3   | high     | `src/game/bosses.ts` (`updateKarrot`, `startRoots`, `updateCharge`, `updateStomp`), `src/game/bosses.test.ts` | None of his four moves is checked. `BOSS_QUEUES.karrot` has no exact-order test, though all six world bosses do. Shot counts, root hitbox and 600 ms life, charge stops, soil waves, rage and the 3000 ms shield lob can all break unnoticed. So can the new `noSolid` filter on the shot and floor collider: without it, roots could break on the floor as they appear. | Unit: exact queue order. One journey over a full queue, like `candy.spec.ts:711`: 3 carrots, 3 roots still active after some frames, charge ends near x 110 or `W` - 110, 2 soil waves. Add one lob while shielded.                       |
| 4   | medium   | `tests/e2e/king.spec.ts:114-121`, `tests/e2e/king-helpers.ts:152`                                             | Mini bosses are beaten at once, so none is ever seen to attack. `MINI_QUEUES`, `shotCount` and the `mini_` art keys are unit tested, but nothing checks that `Boss` uses them. Journey 6 passes the literal `'mini_bullet'`. If `shotKey` dropped its prefix, real mini shots would fly through him and use art that isn't loaded, and that journey would still pass.    | Table-driven check per mini boss: it runs only its two moves, its shot keys start with `mini_`, and the count is right (2, or 6 orbs). A unit test with a mocked `game2`, as in `bosses.test.ts`, is cheaper than six journeys.           |
| 5   | medium   | `src/scenes/GameScene.ts` (`hookClock`, `VISIBLE` handler)                                                    | Paused time applies in every world, but the only journey is a rainbow in his arena with the Pause menu. `clock.test.ts` covers the arithmetic. The hidden-tab handler is separate wiring with no test, so deleting it stays green. Puzzle and gold switch share `onResume` with Pause, so they matter less.                                                              | Journey in a normal world: start a power-up, hide the page for a few seconds, show it, and assert the time left barely changed and `clock held` was logged. Check that the simulated hide really stops Phaser's loop.                     |
| 6   | medium   | `src/scenes/GameScene.ts` (`bossList`, `explode`)                                                             | The order "King Karrot first, then the mini boss" stops one blast beating the mini boss and also hurting him. Swapping it may not break the rule today, because the shield drops on his next update. No test shows it either way.                                                                                                                                        | Santa's gift explodes within 90 px of both with the mini at 1 hp. Assert the mini is beaten and King Karrot's hp is unchanged.                                                                                                            |
| 7   | medium   | `tests/e2e/king.spec.ts:97-126, 170, 337`                                                                     | `phase = 6` skips the real end of the fight. Journeys 7 and 11 are fine for their own rules, but no journey beats him after six real phases.                                                                                                                                                                                                                             | At the end of journey 2, after phase 6's `shield off`, deal one more heavy hit and wait for `defeated` in the log. Costs almost nothing.                                                                                                  |
| 8   | medium   | `tests/e2e/map-select.spec.ts:405`                                                                            | The spec says a visit with blocked storage still reaches King Karrot and Victory. The existing journey stops at two worlds.                                                                                                                                                                                                                                              | With storage blocked, set `cleared` to five worlds in the scene, beat the sixth boss and assert map `king`, 3 lives and the score carried over.                                                                                           |
| 9   | medium   | `src/game/level.test.ts` ("is the only map that places or drops a heal")                                      | It checks `COMMON_POWERS` and placed pickups. The literal `'gold'` and `'rainbow'` branches in `onEnemyKilled` and `puzzleSolved` are out of its reach, so the spec's claim about drops and puzzle rewards is only partly tested.                                                                                                                                        | Move both reward rolls into a pure function and test every map across the roll range.                                                                                                                                                     |
| 10  | low      | `tests/e2e/king.spec.ts:190-192`                                                                              | Fixing `arena.random` at 0 is a fair shortcut for the slot rules, and item spots stay random. It does mean the real `has('rainbow')` argument in `tickArenaItems` is never tested.                                                                                                                                                                                       | With a roll of 0.7 and a rainbow active on the hero, assert the timed item is a heal.                                                                                                                                                     |
| 11  | low      | `tests/e2e/king.spec.ts:310`, `:273`, `tests/e2e/touch-king.spec.ts:82`                                       | Weak assertions. `maxX < king.x` also passes if the shot dies where it was fired. `rainbow ended` `ms` is the constant, not a measurement (the `span` checks are the real ones). `hp <= 166` can't fail once phase 1 has started.                                                                                                                                        | Add a lower bound on `maxX`. Drop the `ms` check. Record his hp at phase start and assert it is the same when the shield drops.                                                                                                           |
| 12  | low      | `src/scenes/GameScene.ts` (`onBossDefeated`, `tickArenaItems`, `drawMiniBar`)                                 | Not asserted: item and queue cleared as he falls, the blink reaching the sprite, the mini boss's name and bar, and "KING KARROT" on his bar and banner.                                                                                                                                                                                                                  | Add the item check to the Victory journey and the two name checks to journey 2.                                                                                                                                                           |
| 13  | low      | `tests/e2e/king.spec.ts:128-145`, `tests/e2e/touch-king.spec.ts:89-120`, `king.spec.ts:382`                   | Slow-CI risk. The first two need several browser round trips within an item's 10 s life. If it expires, `takeItem` throws or takes a different item. The CONTINUE check must read `intro` within 2 s of the arena starting. CI's one retry could hide this.                                                                                                              | Place a fresh item just before each pickup, and record the boss's first state in the page instead of after `waitForScene`. Check this head's CI run for retries.                                                                          |
| 14  | low      | `.claude/hooks/guard.mjs` (`PHASER_KEY_READ`)                                                                 | By my reading, a bare `cat scene.key` or `cat server.scene.key` in Bash is now exempt and allowed. The hook tests cover only the path, quoted and `my-scene.key` forms.                                                                                                                                                                                                  | Add both to the `blocked` list, then tighten the pattern.                                                                                                                                                                                 |

**Input modes.** Touch covers real attacks and a held jump to a shelf. On the keyboard, no king journey uses a real attack or the shelf jump. `candy.spec.ts:917` covers a real keyboard attack on a world boss through the same collider, so I rate this low.

**Time that could be saved**

- Three gameplay journeys beat King Karrot only to reach Victory (`menus.spec.ts:228`, `world-art.spec.ts:228`, `king.spec.ts:356`). Merging the first two saves one page load, a 2 s intro and a 3.4 s boss end.
- The 6 s menu wait in CONTINUE (`king.spec.ts:375`) could be about 3 s, since the intro is 2 s. ADR 0014 asks for 6 s or longer, so the architect must agree.
- `touch-king.spec.ts` runs in both phone projects. One orientation may be enough for the shelf test.

These savings are small next to the 13.1 min run. They could offset part of the journeys proposed above.

### Notes for architect

Fix finding 1 with its test, then add findings 2 and 3 before merge. Finding 7 is nearly free, and finding 4 fits in unit tests, which keeps the 3 minute CI limit in reach.

Not checked: the CI run for this head (still running), shard balance, repeat or throttled runs, `test-writer`'s seven manual breaks, the art itself, real devices, and older specs beyond the parts I searched.

## Privacy

### Verdict: PASS

No personal data is stored, logged or sent. The diff adds no storage key, network call, dependency or SDK. The three findings are wording gaps in privacy.md, all low.

### Findings

| #   | Severity | File:line                                              | Data involved                     | Issue                                                                                                                                                                                                                                                                                                         | Fix direction                                                                                                                         |
| --- | -------- | ------------------------------------------------------ | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | src/scenes/GameScene.ts:386, docs/spec/privacy.md:80   | Page visibility (tab shown again) | privacy.md lists page visibility only as something read "with diagnostics on". The new game clock listens to Phaser's `VISIBLE` event on every visit, so paused time doesn't count. It has a game purpose and stores nothing. Its `clock held` log entry holds only the fixed text `tab hidden`.              | Say in Device information that the game reacts to the tab being shown again on every visit, to hold game time. No code change needed. |
| 2   | low      | docs/spec/privacy.md:106-108, src/game/king.ts:369-385 | `king` log fields                 | The list doesn't match the code exactly. `mini defeated` records whether the heal was `placed` or `queued`, which isn't listed. "For each arena item ... its length in ms" is true only for rainbow, and position is recorded only when an item is placed. All of it is game state.                           | Add "whether a heal was placed or queued", and limit length to rainbow and position to placed items.                                  |
| 3   | low      | docs/spec/privacy.md:14 and :32                        | Progress save                     | The inventory row says "world and level in progress or on map select" and doesn't name King Karrot's arena, though line 48 does. By my count, a King Karrot save with six cleared worlds is up to 137 characters and a world save up to 139, against "at most about 130". The size gap is older than this PR. | Name the arena in the row and change the size to "about 140".                                                                         |

### Notes for architect

**Save**

- The key is still `bubbagames.biomebound.v2`, with the same six fields: `v`, `character`, `difficulty`, `cleared`, `map`, `level`. The only new value is `map` `'king'`.
- On load, `'king'` is accepted only with level 6 and all six worlds cleared. Otherwise it falls back to map select. It is never valid in `cleared`. This matches privacy.md and has unit tests.
- The chosen difficulty is saved, not the forced hard.

**Erasing**

- `clearProgress()` runs only on a confirmed Reset Progress and just before Victory after King Karrot. The sixth world boss no longer erases the save. The arena start writes it instead.
- Game Over and BACK TO TITLE keep the King Karrot save.
- `clearProgress()` removes both the v2 and v1 keys. Its log entry holds only a validated map and level.

**Log**

- All 12 `kingLog` methods record numbers, true or false, or fixed game words. Positions are game coordinates of items, not fingers.
- Entries go to the 400-entry memory buffer only. In production the log is off without `?diag=1`.
- The other new entries or fields are `move stopped`, `mini` on `move`, `boss end` as a `death timer` value, and `clock held`. All are game state, apart from the visibility point in finding 1.

**Network and dependencies**

- The changed-file list has no `package.json`, lockfile, `public/_headers` or `wrangler.jsonc`, so there is no dependency, CSP or Cloudflare settings change.
- A search of the diff's added and removed lines found no fetch, XHR, WebSocket, beacon, URL, cookie or new storage call. The new heal sound is made in code.
- The `map=king` URL shortcut stays behind `import.meta.env.DEV`.

**Personal details in the public repo**

- I found no names, emails, home paths or IP addresses in the diff. The docs say "the user" with play dates and "beat him with the Fairy", which identifies nobody.

**For the security reviewer, not a privacy finding**

- `.claude/hooks/guard.mjs` now lets Bash commands name a bare `scene.key` or `texture.key`, including prefixed names such as `prod.scene.key`. A real key file with such a name would get past the Bash check. The tracking SDK list is unchanged.

**Not checked**

- I ran nothing: no tests, build, browser storage or network capture. This is from reading and searching only.
- I relied on the supplied `full.diff` and did not regenerate it from git.
- I did not read the `art.ts`, `level.ts` and `bosses.ts` diffs or most of the unit test diffs in full. I searched them for the patterns above, and checked the log calls in `bosses.ts`.
- I did not check commit messages, commit author details, the PR #42 description or its comments for personal details. These are public too.
- I did not check the live site or the Cloudflare dashboard.

## Penetration test

### Verdict: PASS

I tested `feat/carrot-king` at b13cc71, built inside the pen-test container. Pre-flight passed on all three probe runs (non-root, loopback only, no secrets or repo data, server returned 200, Chromium had no page errors). There are no low, medium, high or critical findings.

### Findings

| #   | Severity         | Target                     | Steps to reproduce                                                                                       | Evidence                                                               | Fix direction                              |
| --- | ---------------- | -------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ------------------------------------------ |
| 1   | Info (by design) | `bubbagames.biomebound.v2` | Hand-write a well-formed save with all six worlds in `cleared`, `map: 'king'`, `level: 6`, then CONTINUE | Opens the King Karrot arena. Only the player's own browser is affected | None. There is no backend to check against |

#### What was checked

**Saves: 71 cases, 0 failures.** Each was loaded, then ENTER was pressed. The scene was read from the `?diag=1` panel. No case caused a page error, crash, CSP violation, network request, prototype pollution, or stored text in the panel.

- **Opens map select:** `map: 'king'` with a wrong-type, out-of-range or missing level, or with `cleared` in any of these states:
  - missing, empty, or only five worlds
  - duplicate, unknown or extra worlds
  - `'king'` inside it, `__proto__`, wrong types or markup
  - 300,000 entries, or a 4 MB string
- **Also opens map select:** `map` as `King`, `"king "`, `['king']`, markup, `__proto__`, `toString` or a 4 MB string, and a king position carried under a `__proto__` key.
- **Treated as no save:** wrong `v`, bad `character` (including `king` and `__proto__`), non-object JSON, broken JSON, and 100,000-deep nesting.
- **v1 save naming `king`:** rejected at levels 1 and 6 and with a full `cleared` list. The v1 key is removed and no v2 save is written. A valid v1 candy save still migrates.
- **Opens the arena:** only saves with a valid king position. Extra fields, a bad `difficulty` or a `constructor` key did not block it or do harm.

**URL shortcuts.** `?map=king` alone and with `level`, `char` and `diff` in several combinations stays on the Title and writes no save. The same holds for `map=candy&level=6`, `level=6`, `touch=1&log=debug` and a markup map value.

**Diagnostics.**

- In the arena with `?diag=1`, about 45 s of keyboard play covered king moves, a mini boss, item expiry and deaths. A separate run went to game over and retried.
- A short touch-emulated run also reached the arena.
- The panel showed only game, device and log state. It stayed within 24 lines of 64 characters with no child elements. There were no requests, CSP violations or page errors.
- The same keyboard play without `?diag=1` gave no panel and no game console output.
- Nine other `diag` values, including `true` and `<b>x</b>`, show nothing. `?diag=1&diag=2` shows the panel because the first value wins, which is harmless.

**Key bindings.** Nine tampered sets were loaded in the arena: wrong types, prototype keys, a 4 MB string, reserved keys, 300,000 entries, markup, array, null and broken JSON. No errors or injection.

**Build.**

- `dist` has no `__game`, `__log`, source maps, `sourceMappingURL`, `localhost` or `?map=`.
- The app bundle has one `URLSearchParams` read, `diag`.
- The secret scan matched only the word "password". It is not in `src`, and Phaser's source uses it for its loader option.
- The app bundle's one `fetch(` is Vite's module preload helper.

**Headers, CSP and framing.**

- All 8 `/*` headers match `public/_headers` exactly on every path tried, 404s included. Path traversal attempts return 404.
- The CSP blocks inline script, inline handlers, `eval`, `new Function`, and scripts, images and fetches from other origins.
- A page on another local port could not frame the game. A control frame loaded normally.

**Storage and dependencies.** With `localStorage` blocked, the Title loads with no errors. The game stored one key and no cookies. `pnpm audit`: no known vulnerabilities.

### Not tested / blocked

- Nothing was blocked by a hook or permission rule.
- Beating King Karrot and the victory scene were not reached, because production has no dev handle to shorten the fight.
- Only Chromium was used. Touch was emulated, not a real device.
- The live site was not contacted. Header results come from the local server, so Cloudflare's handling of 404 headers stays unconfirmed, as `serve-dist.mjs` already notes.

### Notes for architect

- A rejected king position is not rewritten when loaded. The bad text stays in storage and is rechecked each time until the next save. No action needed.
- An `eval` check run directly inside Playwright's `page.evaluate` wrongly reports that `eval` is allowed. Run from a page timer, it is blocked with `EvalError`. This matters if an e2e test is ever added for it.

Clean-up: `docker ps` shows no containers running. The image `bubbagames-pentest:latest` remains locally and holds the game source and build. It was not pushed or shared. No repo files changed. Probe scripts are in `<scratchpad>/review-b/pt`.
