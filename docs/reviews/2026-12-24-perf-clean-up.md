# Review: performance and clean-up (`perf/clean-up`, PR #58)

Reviewed at df4c00d against `main` (c489b55) on 2026-12-24.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | PASS     | 0        | 0    | 0      | 7   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 4   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |
| Test quality | CONCERNS | 0        | 0    | 4      | 4   |

Skipped: `pen-tester` (user, 2026-12-24).

Test data, all at df4c00d:

- `pnpm test:coverage`: 1467 passed, statements 1356/1356 and branches 788/788.
- CI run 51608622665: `check` and all four `e2e-shard` jobs ran and passed (11m42s, 9m54s, 11m33s,
  10m33s), 250 journeys.
- Container, the affected specs: 125 journeys, 116 passed, 9 skipped, none failed.

## Correction to performance #2

The log is `off` in production unless the page is opened with `?diag=1` (`initialThreshold` in
`src/log.ts`). `info` is the default only in a dev build. So the `log.on('info')` guards do save the
work for players, at single events and not per frame.

The reports below are unchanged, except that paths are relative to the repo and headings are one level
lower.

## Code quality

### Verdict: PASS

All 11 items are done. I found no crash, softlock, save loss or change in play. This is from reading only: I ran no tests, typecheck, lint or journeys.

### Findings

All paths are under the repo.

| #   | Severity | File:line                         | Issue                                                                                                                                                                                                                                                                                                                                                          | Suggested direction                                                                                      |
| --- | -------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| 1   | low      | docs/STATUS.md:28                 | The claim is wider than the code. It says log data for deaths and boss moves is built only when recorded. The `death timer` entry (src/scenes/GameScene.ts:1887) and `move stopped` (src/game/bosses.ts:446) still build theirs every time. The original items only asked for the `diagState()` calls, the level built data and `enter()`, and those are done. | Narrow the wording to those entries, or guard these two as well.                                         |
| 2   | low      | tests/e2e/candy.spec.ts:409-417   | The walking reindeer journey still calls `setState2('walk')` after the spawn, and its comment says "the walk state it takes after a rest". That was the workaround for the bug fixed here. The `state: 'walk'` check at line 443 would pass without the fix at src/game/enemies.ts:386.                                                                        | Drop the call and correct the comment, so the journey covers the spawn state. For test-quality-reviewer. |
| 3   | low      | src/game/king.ts:371, 374         | `healPicked` and `healPassed` still spell out `'heal' \| 'fullheal'`, although this PR adds `HealKind` in the same file. `ArenaItem` (line 153) repeats the pair too.                                                                                                                                                                                          | Use `HealKind`, and `HealKind \| 'rainbow'` for `ArenaItem`.                                             |
| 4   | low      | src/scenes/GameScene.ts:2177      | `pauseUnder('Pause', undefined)` passes an argument that `OverlayArgs` (line 110) marks as optional.                                                                                                                                                                                                                                                           | Call `pauseUnder('Pause')`. If the compiler or linter needs the argument, remove the `?` and say why.    |
| 5   | low      | docs/spec/game-design.md:614, 849 | "When pink or rainbow ends" reads as if either end logs. The code logs only when the last of the two ends, as the comment on `checkPassEnd` says.                                                                                                                                                                                                              | "When the last of pink and rainbow ends".                                                                |
| 6   | low      | src/game/reef.ts:1                | The file header still says "Pure timing rules". `crabHeading` now also reads the level's floor through `solidAt`.                                                                                                                                                                                                                                              | "Pure rules for the Coral Reef crab and urchin".                                                         |
| 7   | low      | src/game/drops.ts:344-345         | The comment covers only the common roll in King Karrot's arena. `rollDrop('king', ENEMY_DROPS)` can still return gold or rainbow, while the spec (game-design.md:972) says no gold is dropped there. This can't happen today, because the arena has no spawns or summons, and the old code did the same.                                                       | Say in the comment that no enemy spawns there, or return null for that map.                              |

**Checked and correct**

- **Drops:** 10%, 2% and 0.7% for enemies, and 70%, 20% and 10% for puzzles, as in the spec.
- **Heals:** a full bar still leaves the pickup in place. Health before and after is logged correctly, then the banner shows. The 50 points now come just before the sound instead of just after, in the same call, so the player can't tell.
- **Crab, ant and branch:** same results at edges, including the platform and floor bounds in `branchLanded`.
- **SPECIAL label:** `buildHud` resets `specialShownReady`, so a restart colours the new Text. After a gold switch the next frame redraws the text and turns it green if it was on cooldown. On touch it is hidden once and never updated.
- **Boss speech:** a mini boss's defeat removes the timer and the Text at once. A main boss keeps both until its `destroy` 1300 ms later, and the 900 ms timer still hides the line. On scene shutdown Phaser clears both, and the timer callback touches only the Text.
- **Blocker warning:** `passWasOn` and `passWarned` reset in `init`, and `passWarned` also resets on respawn.
- **Reindeer:** `walk` runs the same branch `idle` did, so only the log changes.
- **`log.tail`:** right before and after the buffer wraps. 24 entries is always enough for the panel.
- **Overlay types and imports:** each key is tied to its data type. The new scene imports are type-only and `level.ts` doesn't import `reef.ts`, so there is no new runtime cycle.
- **Leftovers:** no references to `bossSay`, `BOSS_SAY_RISE_PX`, `checkPinkEnd` or the old pink fields remain in `src`, `tests` or `docs/spec`.

### Notes for architect

Nothing blocks the merge. Take 1 and 2 first: one is a claim that is too wide, the other leaves the reindeer fix untested. The rest are one-line edits.

## Security

### Verdict: PASS

### Findings

| #    | Severity (critical/high/medium/low) | File:line | Issue                | Why it matters |
| ---- | ----------------------------------- | --------- | -------------------- | -------------- |
| None |                                     |           | No security findings |                |

What I checked, by reading the supplied diff and searching `src/` (I ran no build or tests, and inspected no bundle):

- **Panel output:** `src/diag.ts:512` still writes with `textContent`. A search of `src/` found no `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(` or `new Function`.
- **`log.tail`:** `src/log.ts:219` only reads the in-memory ring buffer. The start index is clamped at 0, and `entries()` goes through the same code. `formatPanel` never has room for `PANEL_MAX_LINES` entries, so the panel loses nothing.
- **`log.on('info')` guards:** these only skip building log data. The production threshold is still `off` unless `?diag=1` is given (`src/log.ts:117`, `src/diag.ts:472` to `473`). The guarded entries keep the same fields as before, with no finger coordinates or stored text.
- **Dev-only code:** `window.__game` and `window.__log` are still inside the `import.meta.env.DEV` block at `src/main.ts:59`. The PR doesn't touch that file.
- **URL parameters:** the PR adds no reads. `diag` is still compared with `=== '1'` (`src/diag.ts:43`). The other reads are dev-gated: `src/log.ts:117`, `src/touch.ts:9`, `src/scenes/MenuScenes.ts:144`.
- **Storage and network:** the PR adds no storage access. I found no `fetch(`, `XMLHttpRequest`, `WebSocket` or `sendBeacon` in game code, only stubs in tests.
- **Overlay data:** `OverlayArgs` in `src/scenes/GameScene.ts` and the exported `SelectData` and `PuzzleData` are types only. They carry no untrusted input.
- **Config and supply chain:** the diff has no changes to `package.json`, the lockfile, `public/_headers`, `wrangler.jsonc`, `.github/` or `.claude/`, and I saw no secrets in it.

### Notes for architect

Nothing to prioritise from the security side.

## Performance

### Verdict: PASS

Checked by reading the diff, the changed code and Phaser's source. I did not run or profile anything, so the ms figures are estimates.

### Findings

| #   | Severity | File:line                                                               | Issue                                                                                                                                                                                                                                                                                                            | Estimated impact                                                                                                                                                                                                                                                                                              |
| --- | -------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `src/game/bosses.ts:363`                                                | Every boss and mini makes a speech `Text` in its constructor, but only the Nutcracker speaks today. Phaser makes it in full even for `''`: style, one font measure, canvas, texture entry, one redraw and one small GL texture. A mini's cost lands mid-fight, on a frame that also redraws the mini's HUD name. | Likely well under 1 ms on browsers with `actualBoundingBoxAscent`, at most once per phase (6 a fight). Older browsers use a `getImageData` pixel scan and pay more. No per-frame cost while hidden. Optional: create it on the first `say()`. That suits silent bosses, but moves the cost to the first line. |
| 2   | low      | `src/scenes/GameScene.ts:473, 575, 597, 1868, 1932` and `bosses.ts:473` | The `log.on('info')` guards save nothing by default. The default threshold is `info`, so the data is still built.                                                                                                                                                                                                | No gain in normal play, no harm. They are event paths only. Don't count them as a speed gain in the PR text.                                                                                                                                                                                                  |
| 3   | low      | `src/scenes/GameScene.ts:968-974`                                       | When SPECIAL flips between ready and cooling down, `setText` and `setColor` each redraw the label.                                                                                                                                                                                                               | Two redraws instead of one, on two frames per special. Not worth a change alone.                                                                                                                                                                                                                              |
| 4   | low      | `tests/e2e/forest.spec.ts:287`                                          | The boulder journey now runs twice (pink and rainbow), in the CI shards and in the nightly slow-frames run. The shards are weighted by test count, so one more test can shift the split.                                                                                                                         | One extra short journey. Not timed. Check the slowest shard on this PR's run against the 9 minute target.                                                                                                                                                                                                     |

#### Savings checked

- **SPECIAL label: real, and the largest gain here.** `TextStyle.setColor` calls `update(false)`, then `updateText()`, with no check for the same colour. The old code therefore redrew the canvas and uploaded a texture every frame, even on touch, where the label is hidden. `setText` returns early when the string is unchanged, so desktop now redraws about once a second during cooldown and not at all when ready. Touch does nothing. `specialShownReady` is reset in `buildHud`, so a restart is safe. The template string per frame was there before.
- **Boss speech reuse: real but small.** It saves one `Text` creation and destruction per Nutcracker run. Repeating the same line skips the redraw.
- **`antHeading`, `crabHeading`, `branchLanded`: real but small.** The closures are gone, with none added. `solidAt` is a plain loop and still runs once per call. `branchLanded` now also skips the floor scan until the branch reaches ground height.
- **`checkPassEnd`: no new cost that matters.** Each frame it does at most two number comparisons and allocates nothing. The enemy list is walked only on the frame the power-up ends.
- **`log.tail`: real, only with `?diag=1`.** It copies at most 24 entries every 500 ms instead of up to 400. `formatPanel` always has room for fewer than 24, so nothing is lost.

#### Leaks

None found. `Boss.destroy()` removes the timer and the text, and `Text.preDestroy` returns the canvas and destroys the texture. On scene shutdown the scene destroys both. At most two speech Texts are alive at once (King Karrot and one mini).

#### Bundle

66.10 kB of 72 for the game and 472.58 kB of 519 in total. The budget file is unchanged and there are no new dependencies.

#### Random speech in the later PR

This shape suits it. The cost is one Text per boss, one redraw and texture upload per new line, and one timer event per line, with no growth. Three things to keep:

- Pick the line once, on entering a move, never in the per-frame path.
- Keep the line lists as module constants.
- If speech should follow the boss, call only `setPosition` each frame, which is cheap. Don't call `setColor` or `setStyle` each frame, because both redraw every time.

### Notes for architect

Nothing blocks the merge. Finding 1 needs no change if the speech PR gives every boss lines. Otherwise create the Text on the first `say()`.

## Privacy

### Verdict: PASS

### Findings

| #   | Severity | File:line | Data involved | Issue       | Fix direction |
| --- | -------- | --------- | ------------- | ----------- | ------------- |
| -   | -        | -         | -             | No findings | -             |

### Notes for architect

I read the full diff, `docs/spec/privacy.md`, `src/log.ts` and `src/diag.ts`. I ran nothing: this is by reading only.

- **Storage and network:** the diff adds no storage, cookie or network call, no SDK, no dependency, and no header or Cloudflare change. The `saveProgress` call is untouched.
- **`log.tail`:** it reads the same in-memory buffer and returns the same fields as `entries()`. The panel has room for at most 13 entries, so passing it 24 shows the same text as before. It is still drawn with `textContent`.
- **`log.on('info')` guards** (boss move, level built, `pauseUnder`, `onResume`, `loseLife`, `respawn`): the keys and values are unchanged. On a normal production visit the log is `off`, so this data is no longer built at all.
- **`hero inside blocker` warning:** it now fires when rainbow ends too. It still holds only blocker kind, hero x and blocker x in game coordinates, which privacy.md allows. The log point tables in game-design.md match.
- **Power-up and heal entries:** same values after the refactor. The new boss speech `Text` and `PuzzleData` type hold no player input.
- **Optional spec wording, not caused by this PR:** the `reindeer pit edge` entry logs the enemy's state name and an outcome. This PR only corrects the first value from `idle` to `walk`. Both are plain game state, but the list under "What a log entry may hold" doesn't name enemy state. Adding "enemy state" there would make it exact.

## Test quality

### Verdict: CONCERNS

Nothing here meets a FAIL condition. The pure functions are well tested, but four of the changed scene behaviours have no test that would fail if they broke. I read the tests and ran nothing. The pass counts and coverage numbers are yours.

**Coverage:** statements 1356/1356 and branches 788/788, 100% (lines and functions weren't in the numbers I was given). `vitest.config.ts` isn't in the diff, so `coverage.exclude` didn't grow and no threshold dropped. The 100% says nothing about findings 1 to 5, because `src/scenes/**`, `bosses.ts` and `enemies.ts` are excluded.

### Findings

Paths are relative to `a snapshot of the commit`.

| #   | Severity | File:line                                                                              | Gap                                                                                                                                                                                                                                                                                                                           | Test that should exist                                                                                                                                                                                                                                                                                                                                  |
| --- | -------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `src/game/bosses.ts` `say()` and `destroy()`, `src/test-support/fake-boss-host.ts:202` | No test covers boss speech. No unit test or journey checks "CAN'T CATCH ME!", and the fake text's methods do nothing. The line could never show, never hide, or stay on screen after the boss is gone, and all tests would pass. The mini Nutcracker matters most, because he is destroyed while King Karrot's scene runs on. | A unit test with a recording fake text: shown with the right words on `run`, hidden after 900 ms, a second line cancels the first timer, `destroy()` removes text and timer, `destroy(true)` leaves both alone. Also one check in the Nutcracker journey (`tests/e2e/candy.spec.ts:722`) that the text is visible during the shout and hidden after it. |
| 2   | medium   | `src/scenes/GameScene.ts:1067` `checkPassEnd`, `tests/e2e/forest.spec.ts:287`          | Pink and rainbow are each tested alone. Pink ending while rainbow still runs is the case where the new rule differs from the old one, and it is untested. A version that warns whenever either one ends would pass both journeys.                                                                                             | With both on and the hero inside the boulder, end pink and wait some frames: no warning. Then end rainbow: exactly one warning.                                                                                                                                                                                                                         |
| 3   | medium   | `src/scenes/GameScene.ts:897` and `:967`                                               | No test reads the SPECIAL label. The scene object is reused on restart, so without the reset at line 897 the new label would keep its default colour. The touch and keyboard cooldown tests read only `specialReadyAt`.                                                                                                       | Keyboard journey: label is green and READY, turns grey with seconds after M, then turns green again. Restart the level and check it is green, not the default. Touch journey: the label is hidden.                                                                                                                                                      |
| 4   | medium   | `tests/e2e/candy.spec.ts:417`                                                          | I agree with the code reviewer. `setState2('walk')` sets the value that the last assertion (`state: 'walk'`, line 443) checks, so the journey passes without the `enemies.ts:386` fix. It is not high, because the turn itself is properly tested and the state only affects the log entry.                                   | Remove line 417 and correct the comment at 409. Keep the `nextAction` line. The existing assertion then tests the spawn state.                                                                                                                                                                                                                          |
| 5   | low      | `src/scenes/GameScene.ts:1436` and `:1732`                                             | `rollDrop` is tested, but its two calls are not. Swapping `ENEMY_DROPS` and `PUZZLE_REWARDS`, or losing a `dropPower` call, would pass. Puzzle journeys check `gateSolved` only, and I found no journey that checks a drop from a beaten enemy.                                                                               | With `Math.random` fixed at 0.5, a solved puzzle leaves a common power-up at the totem and a beaten enemy leaves nothing. Each table gives a different result at 0.5, so a swap fails.                                                                                                                                                                  |
| 6   | low      | `tests/e2e/forest.spec.ts` (end of the boulder journey, "And only once")               | The power-up ends once, so one warning is all that could be logged. `passWarned` could be removed and the check would pass. This gap is older than the PR, but the flag was renamed here.                                                                                                                                     | End the power-up inside the boulder twice in one life: one warning. After a respawn, a second warning is allowed.                                                                                                                                                                                                                                       |
| 7   | low      | `src/game/forest.test.ts:122`                                                          | `branchLanded` was rewritten, but no test sits on its edges: floor `x < s.x + s.w` (exclusive), platform `x <= p.x + p.w` (inclusive), or a platform above a ravine.                                                                                                                                                          | Cases at x = 0, 299 and 300 for the floor, at 100, 196 and 197 for the platform, and one platform with no floor under it.                                                                                                                                                                                                                               |
| 8   | low      | `src/diag.test.ts:958`                                                                 | `log.tail` is well tested, before and after wrapping. Its use in the panel is not: the refresh test checks status text and line count, so a panel passing too few entries would pass.                                                                                                                                         | Log more than 24 entries, advance 500 ms, and check that the panel shows the newest and fills its 24 lines.                                                                                                                                                                                                                                             |

**Regressions the tests would catch**

- **Drop chances:** each boundary is checked from both sides on every map, plus King Karrot's empty list.
- **Heals:** `isHeal` and `healedHp` have unit tests. The king journeys check the small and full heal, and the pass at a full bar.
- **Crab turning:** checked on both sides of the right-hand trench edge, and when backing away.
- **Ant turning:** the rule is checked both ways. The look-ahead sum moved into `enemies.ts`, outside the unit tests.
- **Log guards:** `loseLife`, `respawn` and boss `move` entries are still read by journeys at the recorded level. No test checks that the data isn't built when logging is off, which is acceptable for a performance change.

I found no real-clock dependence, new fixed waits or snapshot checks in the changed tests.

### Notes for architect

Do 4 first, since it is a one-line deletion. Then 2, 1 and 3, which cover behaviour this PR changed on purpose or could break without anyone noticing.
Findings 5 to 8 can go to `docs/STATUS.md` if the user prefers to merge sooner.
