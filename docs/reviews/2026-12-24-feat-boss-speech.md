# Review: random boss speech (`feat/boss-speech`, PR #59)

Reviewed at 8638b2c against `main` (109b94d) on 2026-12-24.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | PASS     | 0        | 0    | 0      | 5   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | CONCERNS | 0        | 0    | 1      | 2   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |
| Test quality | CONCERNS | 0        | 0    | 4      | 3   |

Skipped: `pen-tester` (user, 2026-12-24).

Test data, all at 8638b2c:

- `pnpm test:coverage`: 1518 passed, statements 1377/1377 and branches 798/798.
- CI run 51616290183: `check` and all four `e2e-shard` jobs ran and passed, 260 journeys.
- Container: the speech journeys at normal speed and with `E2E_FRAME_MS=66`, all passed.

Whole-job times of the last four full runs, for performance #1:

| Run         | Commit            | Shard 1 | Shard 2 | Shard 3 | Shard 4 |
| ----------- | ----------------- | ------- | ------- | ------- | ------- |
| 51608622665 | df4c00d (PR #58)  | 11m42s  | 9m54s   | 11m33s  | 10m33s  |
| 51613410878 | f5c57ac (PR #58)  | 7m20s   | 8m57s   | 8m22s   | 11m26s  |
| 51616048753 | 109b94d (`main`)  | 11m39s  | 7m33s   | 6m30s   | 13m20s  |
| 51616290183 | 8638b2c (this PR) | 11m42s  | 8m53s   | 9m12s   | 11m23s  |

The reports below are unchanged, except that paths are relative to the repo and headings are one level
lower.

## Code quality

### Verdict: PASS

I found no crash, softlock, lost save or unfinishable level. All findings are low. I only read the code and ran no tests. Pixel overlaps are worked out from the constants and about 11 px per letter at 18 px (24 px at 40 px), not seen on screen.

### Findings

| #   | Severity | File:line                                                           | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Suggested direction                                                                                                                                                                             |
| --- | -------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `src/scenes/GameScene.ts:1126-1136`, `docs/spec/game-design.md:121` | The comment says a random line is behind "warning marks" and "never covers what the player has to see". That is only partly true at depth 4.5. Ground warnings (`GameScene.ts:1103`) and pickups (`:1607`) are at depth 3, and enemies are at 4 (`src/game/enemies.ts:381`). A line is therefore drawn over a flying enemy or an arena heal it crosses. Ground warnings never meet a line, because they sit at y 392 and lines stay above about y 240.                                                                                                                            | Lower the depth to between 2 and 3, which puts it behind all of these. Or correct the comment and the spec to name what it can cover.                                                           |
| 2   | low      | `src/game/speech.ts:49, 58, 80`, `docs/spec/game-design.md:115-117` | Three bosses can speak while an opening banner is up, but only the Baboon King is held back. The Storm King and the Empress start `drift` at about 1600 ms, and their banner fades out at 2400. Their line is clamped to y 128, about 25 px above the banner. King Karrot's first line starts at about 2000 ms, and his name banner lasts until 3200. Both are near y 210 to 227, but his widest line starts at about x 658 and the name ends at about x 614. So nothing overlaps, but the line competes with the name. The spec and the `0` values don't say this is deliberate. | User's choice. Either give these three a `firstAfterMs` past their banner (2500, and about 3200 for King Karrot), or add a sentence saying they may speak beside it because they don't overlap. |
| 3   | low      | `src/game/bosses.ts:1098`                                           | The Nutcracker's shout now ends 900 ms after the run began. On `main` it ended 900 ms after the shout appeared. If Elfvis's special (900 ms stun) lands in the frame he enters `run`, step 0 is delayed until the stun ends. The shout then shows for about one frame, where `main` showed it for 900 ms. The crouch warning (450 ms) still plays. It takes a one-frame coincidence, but it is an exception to "shout unchanged".                                                                                                                                                 | Pass `t` instead of `this.stateAt`. The unit test at `src/game/bosses.test.ts` that measures 900 ms from `stateAt` may then be a frame off.                                                     |
| 4   | low      | `src/game/bosses.ts:340-343`, `src/scenes/GameScene.ts:1131`        | Three similar names mean different things. `Boss.speech` is the Text, `Boss.lines` is a `BossSpeech` (the picker, not lines), and `GameScene.bossSpeech()` returns a Text.                                                                                                                                                                                                                                                                                                                                                                                                        | Rename for the role, such as `speechText`, `linePicker` and `makeSpeechText()`.                                                                                                                 |
| 5   | low      | `src/game/bosses.ts:385-391, 512-513`                               | `say()` sets an unclamped position, and `enter()` then calls `placeLine()` to replace it. A future caller of `say()` could miss the clamp.                                                                                                                                                                                                                                                                                                                                                                                                                                        | Set the position in one place, for example by letting `say()` choose the clamped place when `this.lines` is set.                                                                                |

#### Checked and fine

- **Move end and phase start:** `enter()` ends any speech first, so a new move, `call` and `shield` all clear it.
- **Stun:** the line goes on the boss's next update and does not come back. King Karrot's intro has no line.
- **Defeat:** `takeDamage` hides the text at once, including the Nutcracker's shout and in the 1300 ms before `destroy`.
- **Lost life:** `loseLife` hushes the boss for 6 s, which covers the 1300 ms death and the "LIVES LEFT" banner. A last life goes to GameOver, and the next fight builds a new boss.
- **Time up:** the game has no level timer, so this path does not exist.
- **Mini, shutdown and restart:** a beaten mini destroys its own text. The scene destroys it on shutdown, and `init` clears `boss` and `mini`. The old timer is gone, so nothing outlives the scene.
- **Pause:** the deadline uses the game clock, which stands still while paused. The line stays frozen under the overlay with the boss, as the shout already did.
- **No warning on the body:** true for all six speaking moves. `walk`, both `drift` moves, `toss` and `volley` have no tint, shake or special frame. The Queen's `shoot` waits 300 ms before its first bullet, but shows nothing on her body.
- **Baboon King's delay:** correct. His line is at about y 224, level with the banner, and a wide line would overlap it.
- **Walls and HUD:** the clamp keeps every line 8 px from the sides and below the boss bars.
- **Later banners:** a power-up banner can cover a line, because banners are at depth 110. A line can never cover a banner.
- **Input modes, types and docs:** nothing depends on the input mode. There is no `any` or unsafe cast in `src`. The spec table matches `BOSS_SPEECH` line for line, and I found nothing wrong in STATUS.

### Notes for architect

Nothing blocks the merge. Finding 1 is the most useful fix, since one depth value makes the comment true. Finding 2 needs a decision from the user, and finding 3 is a one-word change that restores `main`'s behaviour.

## Security

### Verdict: PASS

### Findings

| #   | Severity | File:line | Issue       | Why it matters |
| --- | -------- | --------- | ----------- | -------------- |
| -   | -        | -         | No findings | -              |

What I checked, by reading the full diff and searching `src/`. I ran no build and did not inspect a bundle.

- **Text source:** every random line is a constant in `src/game/speech.ts`. The only choice is `Math.random` picking an index. No URL, storage or player input reaches the text.
- **DOM and network:** lines go through Phaser `setText` on the object made by `GameScene.bossSpeech`. The diff adds no DOM write, request or storage access, and `src/` has no `innerHTML` or `fetch(`.
- **Dev-only code:** the diff adds no `window` global or URL parameter read in shipped code. `window.__game` and `window.__log` stay behind `import.meta.env.DEV` (`src/main.ts:59`). `__spoken` and `__begun` exist only in `tests/e2e/`. `diag` is still the only parameter read in production, compared with `=== '1'` (`src/diag.ts:43`).
- **Test support:** in `src/`, only `*.test.ts` files import `src/test-support/`, so nothing the game imports pulls it into the build.
- **Config:** the diff touches no dependency, lockfile, `public/_headers`, `wrangler.jsonc`, workflow or `.claude/` file, and contains no secrets.

### Notes for architect

Nothing to prioritise from a security view.

## Performance

### Verdict: CONCERNS

The game code is fine on a phone and does not leak. The one concern is CI time: seven new boss journeys land in shard 1, already the slowest. I read the code and did not profile, run the journeys or see this PR's own CI run. Times below are estimates.

### Findings

| #   | Severity | File:line                                                               | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Estimated impact                                                                                                                                                                                                                                                                                   |
| --- | -------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | tests/e2e/boss-speech.spec.ts:79 to 142, .github/workflows/ci.yml:184   | Playwright gives each shard a run of consecutive tests, and `boss-speech.spec.ts` sorts first, so all 7 of its tests fall in shard 1. The weights stay at 48:50:75:74. With 258 tests (249 plus 9), shard 1 goes from about 48 to 50 tests. It gains these 7 and passes about 5 to shard 2. ADR 0011 has shard 1 at a median of 11.6 minutes and calls it "the one to watch". The new tests wait on real boss cycles. The longest are King Karrot (rise, 6.5 s wait, mini fight, then the next volley) and the Baboon King (his first toss is too early, so he speaks on the second). | The 7 tests add about 1.5 to 2.5 min. The 5 that move out take away about 1 min (shard average 11 s a test). Net 0.5 to 1.5 min, so a slow runner would put shard 1 at about 12 to 13 min. Two such runs in a row meet the rule in `docs/spec/deployment.md`. The 20 min job limit is not at risk. |
| 2   | low      | tests/e2e/boss-speech.spec.ts:79 to 99                                  | Five journeys, one per world, repeat much of what the unit tests in `bosses.test.ts` cover for every boss: own lines, speaking move only, inside the screen sides, below y 128. The browser adds the real font width and the real scene.                                                                                                                                                                                                                                                                                                                                              | Keeping two (the widest line, and the Baboon King for the banner wait) would save about 0.5 min in shard 1. This is a coverage trade, so it is the architect's call.                                                                                                                               |
| 3   | low      | src/game/speech.ts:96 (`linePlace`), called from src/game/bosses.ts:404 | Returns a new `{ x, y }` each frame a line shows. This goes against the letter of the "nothing that allocates per frame" rule in `.claude/rules/phaser.md`.                                                                                                                                                                                                                                                                                                                                                                                                                           | At most about 96 small objects per line (1600 ms at 60 fps), with at least 6 s between lines. Too small to notice. Fix only for consistency, for example with two number functions, `lineX` and `lineY`.                                                                                           |

**Checked, no problem found**

- **No line showing:** `updateSpeech` is one visibility check and returns. No allocation.
- **Line showing:** two comparisons, `linePlace` and `setPosition`. The text is not redrawn, because `setText` runs only when a line starts.
- **`setText` as a move starts:** one canvas redraw and texture upload of a single 18 px line, about 265 px wide at most by the test's 11 px a letter. Probably under 1 to 2 ms on a mid-range phone, at most once per 6 s. Phaser skips it when the text is unchanged, so the Nutcracker's repeated shout costs nothing after the first.
- **Minis:** five of the six kinds now make no `Text`. On `main` each made one, so this is a small saving. Only the mini Nutcracker keeps his.
- **Leaks:** none found. `Boss.destroy` destroys the text on defeat (after 1300 ms) and for minis (at once), and scene shutdown destroys it on restart. Phaser's `preDestroy` frees the canvas and texture. Replacing the `delayedCall` with `speechEndsAt` also removes one timer and closure per shout.
- **Ending while the hero is dying:** `boss.update` still runs then, so speech can't get stuck on screen.
- **Logging:** this PR adds no log calls to the game code. The existing `move` entry is still behind `log.on('info')`.
- **Bundle:** game code grows 1.00 kB gzip to 67.10 of 72, all JavaScript is 473.58 of 519, and the budget file is unchanged. No new dependencies, textures or `generateArt` work.
- **Phone journey (`touch-king.spec.ts`):** one test in each phone project, in the later shards (3 and 4). Roughly 10 s each.
- **Cloudflare build minutes:** nothing here changes them.

### Notes for architect

Finding 1 first: read shard 1's whole-job time on this PR's full run. If it is over 12 minutes, move the first cut (fewer tests in shard 1) in this PR, or take finding 2. The spec makes a fifth shard the user's decision. Finding 3 is optional.

## Privacy

### Verdict: PASS

### Findings

| #    | Severity (critical/high/medium/low) | File:line | Data involved | Issue | Fix direction |
| ---- | ----------------------------------- | --------- | ------------- | ----- | ------------- |
| None |                                     |           |               |       |               |

### Notes for architect

Checked by reading the full diff, `docs/spec/privacy.md` and searching `src/`. I ran no tests and did not read the review file that STATUS.md links to.

- **Storage:** the PR adds no storage calls. The last line index and the quiet time are private fields in `BossSpeech` (`src/game/speech.ts`), in memory only. localStorage is still used only in `src/save.ts` and `src/controls.ts`, so the inventory needs no change.
- **Network and SDKs:** none added. There is no new dependency, and `public/_headers` and `wrangler.jsonc` are unchanged. The text is drawn on the canvas, with no browser speech API.
- **Log:** no new or changed log entries. Spoken lines are not logged. The existing boss `move` entry's data is unchanged.
- **Lines:** all 31 are fixed strings in code. None contains a name, stored value, device detail or typed input. Three are questions or tease the player ("WHO BROUGHT THE ICE?", "WHO ATE MY FIGS?", "YOU FORGOT A RAINCOAT"), but they are fiction and there is nowhere to answer. The only inputs to the pick are `Math.random`, the boss's move and game time.
- **Test recorders:** `window.__spoken` and `window.__begun` are set only by the Playwright helpers in the test page. They are not in `src/`.
- **Public docs:** the changed parts of STATUS.md and game-design.md hold no names, emails, home folder paths or account ids. They refer to "user" with a date only, as the existing docs do.

## Test quality

### Verdict: CONCERNS

Nothing meets a FAIL condition. The main gap is the lost-life rule. The tests named after it still pass if the call in `GameScene.loseLife` or the hold inside `hushLines` is removed. I worked this out by reading the code. I ran no tests and tried no mutations.

Coverage as you gave it on 8638b2c: statements 1377/1377, branches 798/798, functions 347/347, lines 1197/1197, all 100%. 1518 passed, 0 failed. `coverage.exclude` and the thresholds did not change (`vitest.config.ts` is not in the diff). `speech.ts` is counted. `bosses.ts` and `GameScene.ts` are not, so findings 1 to 5 can't show up in the 100%.

### Findings

Paths are relative to the repo.

| #   | Severity | File:line                                                                | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Test that should exist                                                                                                                                                                                                                                                         |
| --- | -------- | ------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium   | tests/e2e/boss-speech.spec.ts:101 (rule at src/scenes/GameScene.ts:1885) | The lost-life journey passes without `this.boss?.hushLines()`. The life is lost on the first frame of a line. Without the call, the line ends with the walk at 1500 ms. The test looks only after the respawn (1300 ms) plus 1500 ms, about 2.8 s in. The normal 6 s gap already rules out a second line by then. Nothing else tests the call.                                                                                                                        | In the `postupdate` handler of `onNextLine`, read `g.boss.speech.visible` straight after `g.loseLife('boss')`, store it, and expect `false`. This needs no extra waiting.                                                                                                      |
| 2   | medium   | src/game/bosses.test.ts:795                                              | "Stays quiet for a whole gap" passes if `hushLines` no longer calls `lines.hold`. The hush comes on the frame the line begins, so the normal gap ends at the same moment. `BossSpeech.hold` has its own test, but its use in `Boss` does not.                                                                                                                                                                                                                         | Hush the Empress about 3 s after her line began, then expect the next line at least 6000 ms after the hush. By my reading her next `drift` starts about 7.9 s after the line, so without the hold she would speak too early. This also covers a life lost while no line shows. |
| 3   | medium   | src/game/bosses.test.ts:720 to 747                                       | The 1600 ms cut-off is barely tested. At hard speed `walk` and `drift` last 1500 ms and `volley` about 1240 ms, while `shoot` and `toss` last about 1612 and 1608 ms. The move ends the line at almost the same frame, so rounding decides whether a missing cut-off is noticed. The journeys run on easy, where `shoot` and `toss` last over 2.2 s, but they don't check how long a line shows. A line that vanishes after one frame would pass for most bosses too. | At easy speed, expect a Queen or Baboon King line to end about 1600 ms after it began, while he is still in `shoot` or `toss`. Use the `near` check the shout test has.                                                                                                        |
| 4   | medium   | src/scenes/GameScene.ts:1131 to 1137                                     | White and behind, against yellow and in front, is untested. Unit tests check only the `'line'` or `'warning'` argument passed to a fake. Swapped colours or a line at depth 9 would pass everything.                                                                                                                                                                                                                                                                  | Record `depth` and `style.color` in `recordSpeech`. Expect white and a depth below the hero's in a world boss journey, and `#fee761` at depth 9 in the candy journey. This needs no new journey.                                                                               |
| 5   | low      | src/game/bosses.test.ts:778, 822 to 843                                  | The shout's text and 900 ms are tested, for both the world boss and the mini. Its end on defeat is not. Only the Queen's line is, so limiting `endSpeech` to random lines would leave the shout up. That a stun does not cut the shout is also untested.                                                                                                                                                                                                              | Beat the Nutcracker, world and mini, during the shout and expect it hidden at once. Stun him during the shout and expect it to stay until 900 ms.                                                                                                                              |
| 6   | low      | src/game/speech.test.ts:80 to 105, src/game/bosses.test.ts:745           | The tests compare against `LINE_GAP_MS` and `LINE_MS`, never 6000 and 1600. Changing either constant away from the spec could go unnoticed.                                                                                                                                                                                                                                                                                                                           | Use the literals 6000 and 1600 in one test each, as the 2500 and 900 ms tests do.                                                                                                                                                                                              |
| 7   | low      | tests/e2e/candy.spec.ts:788                                              | `spoken.length >= 1` relies on `recordSpeech` starting before the first shout ends (about 2.5 s of game time). The check runs when the second `run` is logged, which can be before the second shout is drawn. A slow set-up could then fail with 0 lines. It can't pass falsely.                                                                                                                                                                                      | Wait for a recorded line with `waitForLine` before reading.                                                                                                                                                                                                                    |

**What would be caught**

- Speaking move only, no repeat and the clamp are covered. `nextLineIndex`, `BossSpeech` and `linePlace` are tested with fixed random sources and literal positions.
- Following the boss, a stun, defeat of a world boss, silent minis and phase start are covered. The King Karrot journey also catches a line that runs on into `call`.
- The Baboon King's 2500 ms is covered. Without the hold he would speak at his first `toss`, about 1.6 s in.

**Randomness**

I found no unit test that random picks can make fail. Exact picks use fixed sources, and the loops over whole fights check only things true for every line. The no-repeat check in the fight loop is weak alone, because a broken rule repeats only 1 time in 5. The fixed tests in `speech.test.ts` cover it.

**Journeys that check nothing**

- `linesFromAction` can't pass empty. If the action never ran, `__begun` would be undefined and the whole list would come back, but the earlier wait for `respawn` or `phase start` would time out first.
- A line already showing when `recordSpeech` begins is still recorded with its text and move. Only its earlier frames are missed.
- Finding 1 is the one journey that passes without testing its rule.

**Font size**

No journey taps a text or expects an exact text size. The bounds checks do read real text boxes, but the clamp uses the real width. The vertical limits have room: line centres are at y 128 or lower on screen, against a bar bottom of 77 and a control top of 352. I see no breach of `.claude/rules/testing.md`.

**Keeping two of the five world boss journeys**

- Unit tests already run the real `Boss` class for all five: lines, move, gap and clamp. The journeys add the real scene, real text width and real position.
- Cutting to two loses the browser check that each of the other three maps' bosses speaks. It loses no rule, provided the two are one floating and one ground boss.
- Keep `cloud`. The Storm King hovers so high that his line is held at the top limit, nearest the boss bar. `coral` repeats that case.
- Keep `tundra` as the ground boss. `desert` already runs in the lost-life journey, though that one doesn't check the text. `forest` checks no banner, and the unit test covers the 2500 ms.
- The saving is unmeasured. Shards are split by weight (48:50:75:74), so removing three tests also moves other tests between shards. Shard 1 won't simply get shorter by their run time.
- The 12 minute rule is not met. The slowest shard also took 11m42s on the PR before (run 51608622665, docs/reviews/2026-12-24-perf-clean-up.md). For the next step, docs/spec/deployment.md says to ask the user about a fifth shard.

### Notes for architect

Fix 1 and 2 first: they are small and the lost-life rule has no working guard today. Then 3 and 4, which extend existing tests.
Cutting to `cloud` and `tundra` is acceptable on test grounds, but get per-journey times from the CI report before deciding, because the gain is unknown.
