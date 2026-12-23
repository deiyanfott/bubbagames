# Review: hero select before King Karrot (`feat/final-hero-select`, PR #44)

Date: 2026-12-23. Range: `main...feat/final-hero-select` at b39feb6. **Overall verdict: CONCERNS**, the
worst of the five. No finding is critical or high. `pen-tester` was left out with the user's
agreement: no new saved data, URL option, network use or package. Headings are moved down one level.
The reports are otherwise unchanged.

| Lens                                   | Verdict  | Critical | High | Medium | Low |
| -------------------------------------- | -------- | -------- | ---- | ------ | --- |
| Code quality (`code-reviewer`)         | CONCERNS | 0        | 0    | 0      | 7   |
| Security (`security-reviewer`)         | PASS     | 0        | 0    | 0      | 0   |
| Performance (`perf-reviewer`)          | PASS     | 0        | 0    | 0      | 1   |
| Test quality (`test-quality-reviewer`) | CONCERNS | 0        | 0    | 3      | 6   |
| Privacy (`privacy-reviewer`)           | PASS     | 0        | 0    | 0      | 1   |

## Test results

- Unit tests, local on b39feb6: 1157 passed in 28 files. Coverage 100% on every measure.
- Journeys, local on b39feb6: 219 passed, 7 skipped (all portrait), 0 failed, no retries, 13.2 min.
- CI run 51221315524: passed, 219 journeys passed and 7 skipped, no retries. Shards 1 to 4 took 14.2,
  8.4, 6.5 and 6.8 min. Shard 1 is over the 12 min mark in ADR 0014 for the first time. The ADR says to
  look again after two runs in a row, so check it on the next full run.

## Code quality

### Verdict: CONCERNS

No critical, high or medium findings. I found no crash, lost save, softlock or unfinishable level. This was checked by reading the code and the installed Phaser source. I ran nothing.

### Findings

| #   | Severity | File:line                                                                                                                 | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Suggested direction                                                                                                                                               |
| --- | -------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `src/scenes/MenuScenes.ts:638-639`, `787-788`, `911-921`, `docs/spec/controls.md` (hero select before the final fight)    | The spec now says "On every menu, a key held since before the menu opened does nothing until it is pressed again". That holds only for `menuKeys`. The gold prompt's Y and N keys are added separately with no repeat check. Both can be bound to game actions, so a held Y or N can answer the prompt, and N gives up the switch. Pause (`on('down', resume)`) and Controls (raw `keydown`) don't check for repeats either, so a held pause key can close Pause again. The behaviour is older than this PR. The claim is new.        | Move the repeat check into a small shared helper and use it for Y, N and the Pause keys. Or limit the sentence in `controls.md` to the menus that use `menuKeys`. |
| 2   | low      | `src/scenes/MenuScenes.ts:66`                                                                                             | `keys[name].some(JustDown)` stops at the first match, so two keys for one action pressed in the same frame count as two presses over two frames. On the gold prompt, Enter and Space together answer YES, then confirm the current hero on the next frame, which wastes the gold switch. In `'final'` mode the 500 ms guard covers it only at the start, and later the scene has already changed. `ActionKeys.pressed` (`src/controls.ts:230`) avoids this on purpose. The bug is older than this PR, but this PR changes the helper. | Read every key first, as `ActionKeys.pressed` does: `.map(JustDown).some(Boolean)`.                                                                               |
| 3   | low      | `docs/spec/game-design.md` (King Karrot status paragraph), `src/scenes/MenuScenes.ts:225`, `src/scenes/GameScene.ts:1446` | The spec says the only hint before he appears is hero select, "which says a last fight is coming but not who". The save is now written before the arena has ever opened. A player who presses Esc or closes the tab on that screen sees `CONTINUE  (FINAL BOSS, ...)` on the Title before meeting him. It gives no name, but it is a second hint, and it could not come before the arena until this PR.                                                                                                                               | Ask the user whether the row is fine. If so, add it to that sentence. If not, change the row's label.                                                             |
| 4   | low      | `src/scenes/MenuScenes.ts:831`                                                                                            | The `tapHero` comment "First tap picks a hero, a second tap on the same hero starts" is wrong for the final fight, where the current hero is already picked and one tap starts.                                                                                                                                                                                                                                                                                                                                                       | Say that a tap on the picked hero starts and a tap on another picks it.                                                                                           |
| 5   | low      | `src/scenes/MenuScenes.ts:501-514`, `606-619`                                                                             | The text for each mode is in two places: title and subtitle in the module-level `SELECT_HEADINGS`, hints in a second `Record<SelectData['mode'], ...>` rebuilt inside `create`. The hints are also a tuple read by `touchOnly ? 1 : 0`, which is harder to follow than named fields.                                                                                                                                                                                                                                                  | Put `keyboardHint` and `touchHint` in the same module constant.                                                                                                   |
| 6   | low      | `src/scenes/MenuScenes.ts:747-754`                                                                                        | The comment "their speed notes are left off there" sits above `extra`, which is built in every mode. The line that leaves it out is `blurb`, seven lines later.                                                                                                                                                                                                                                                                                                                                                                       | Move the comment to the `blurb` line.                                                                                                                             |
| 7   | low      | `docs/STATUS.md:469-470`                                                                                                  | The open TODO says the `menuKeys` comment wrongly lists J. This PR fixes that comment, so the TODO is stale.                                                                                                                                                                                                                                                                                                                                                                                                                          | Tick it in the C3 spec sync.                                                                                                                                      |

Checked, with no finding:

- **Three modes:** every `mode` and `sw` check in `SelectScene` handles `'final'` correctly. `finishSwitch` and the Yes/No step run only for `'switch'`.
- **State reset:** `init` resets `index`, `confirmReady`, `step`, `yesNo` and the object lists. `cards`, `info`, `bars` and the keys are rebuilt in `create`. The 500 ms timer belongs to the scene clock, so it ends with the scene.
- **Confirm guard:** keys and taps both go through `chooseHero`, so both are guarded. An early press is used up and does not fire later.
- **Key repeat listener:** Phaser emits `down` once per press and sets `originalEvent` first, so a real press followed by repeats is kept. Keys belong to one scene and are destroyed with their listeners at shutdown, so listeners don't build up.
- **Save and data passed on:** the save at the sixth boss matches the one `GameScene.create` writes, and `save.ts` accepts it. The score carries only after the sixth boss. CONTINUE uses the Title's difficulty, as the spec says. Lives and the life bar start full.
- **`index` lookup:** `findIndex` has no fallback for -1, but `current` always comes from a validated save or the running hero, so I found no way to reach it.
- **Paths into the arena:** all three player routes open the screen. Only the dev-only URL skips it. None of the screen's text names him.

`.claude/skills/game-rules/SKILL.md:11` still says "One hero for the whole game". That is already listed under step C3.

### Notes for architect

Nothing blocks the merge. Do 1 and 2 together, since both are small changes to the menu key code, and put 3 to the user. The rest are comment and tidy-up edits.

## Security

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line | Issue       | Why it matters |
| --- | ----------------------------------- | --------- | ----------- | -------------- |
| -   | -                                   | -         | No findings | -              |

What was checked, by reading the code. Nothing was built or run, and the production bundle was not inspected.

- **Tampered save into `'final'` mode:** `src/scenes/MenuScenes.ts:343` opens it only when `loadProgress()` returns `FINAL_MAP`. `src/save.ts:75` allows that only at level 6 with all six worlds cleared. The other values are checked too:
  - The hero must be a known id (`src/save.ts:83`), so `findIndex` at `src/scenes/MenuScenes.ts:548` can't return -1 from a stored value.
  - Difficulty uses `Object.hasOwn` (`src/save.ts:31`), so `__proto__` and `toString` fall back to normal.
  - The cleared list must be known, distinct worlds (`src/save.ts:46`).
  - Score is never read from storage.
- **New save write** (`src/scenes/GameScene.ts:1446`): it holds only the existing `Progress` fields, and `toStored` picks the fields one by one. No new data is stored.
- **Rendered text:** the new strings are constants in Phaser text objects. The stored values that reach this screen are key bindings, which `loadBindings` checks as integers from 1 to 511 and shows as key names. There is no `innerHTML` in `src/`.
- **Log entries:** `final select open` and `final hero` hold a hero id and a boolean only.
- **URL parameters and dev-only code:** no new reads. `diag` is still the only production parameter, compared with `=== '1'` (`src/diag.ts:43`). `map`, `level`, `char`, `diff`, `touch`, `log`, `window.__game` and `window.__log` stay behind `import.meta.env.DEV`. `window.__earlySpace` is set only in `tests/e2e/candy.spec.ts`.
- **CSP and headers, Cloudflare config, dependencies, workflows:** none are in the diff. `public/_headers` is still strict, and the change needs no inline code or other origin.
- **Secrets and local paths:** a search of the diff for local paths, tokens, keys and URLs found none.

### Notes for architect

No security work is needed before merge. If `'final'` mode gets another entry point, keep passing it only values from `loadProgress()` or a running game, because `SelectScene.init` does no validation itself.

## Performance

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                      | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                         | Estimated impact                                                                                                                                                                                                                                                                                                                                                                                                     |
| --- | ----------------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low                                 | `src/scenes/MenuScenes.ts:563` | `'final'` mode calls `useWorldArt(this, MENU_WORLDS)`, which draws Desert and Tundra, but the screen shows only the Desert backdrop. Each TRY AGAIN now removes the arena art, draws both menu worlds, then removes them and draws the arena again. Before this PR, TRY AGAIN drew nothing, because Game Over keeps the arena art. `src/scenes/MapSelectScene.ts:49` already avoids this by asking for `['desert']` when it isn't a new game. | Adds about 60 ms per retry at 4x CPU throttle, split over two scene changes: about 30 ms for the menu worlds and 28 ms for the arena. Both are under the 100 ms budget. Tundra also holds about 12 MB (three layers, canvas plus GPU) that nobody sees while the screen is open. Using `['desert']` would save roughly half the menu draw and that 12 MB. The cost is that Esc to the Title then has to draw Tundra. |

The timings are estimates from figures in the ADRs, not measured on this branch. The arena's 28 ms is from ADR 0014 B6. The 30 ms is ADR 0013 W3's boot plus Title art (49 ms) minus boot art (18 ms).

Checked by reading the code, with no problem found:

- **Texture memory across TRY AGAIN:** `useWorldArt` removes every world not asked for and zeroes its canvases before drawing, so the total doesn't grow with each retry. I didn't take a heap snapshot.
- **`menuKeys` listeners:** there are 12 small listeners per menu. Phaser's `KeyboardPlugin.shutdown` calls `removeAllKeys(true)`, and `Key.destroy` removes each key's listeners, so they go with the scene.
- **Confirm timer:** there is one `delayedCall` per opening. Phaser's `Clock.shutdown` destroys it if the player leaves early, and `init` resets `confirmReady`.
- **Work per frame:** `update()` is unchanged. Cards, bars and text redraw only when the selected hero changes. The screen adds no tweens or groups.
- **Boot:** `generateArt` is unchanged, and there are no new textures or dependencies.
- **Bundle:** game code grows 0.40 kB gzip to 65.18 of 72 kB. All JavaScript is 472.14 of 519 kB.
- **Saving:** there is one extra `saveProgress` call, at the sixth boss's end. It runs once, not per frame.
- **Cloudflare build minutes:** no build step or dependency changed in the source diff, so I expect no real effect.

### Notes for architect

Nothing blocks the merge. Finding 1 is optional: ADR 0014 amendment 11 chose `MENU_WORLDS` on purpose, so switching `'final'` mode to `['desert']` also needs that ADR line changed and the journey check on resident menu art looked at.

## Test quality

### Verdict: CONCERNS

No blocking gap. The save at the sixth boss, all three entry points, both keyboard guards, the score, lives and hero are asserted on real state. The gaps are text, touch-only paths and one difficulty path.

I read the code and tests and ran nothing. The coverage and pass counts are the ones you supplied.

**Coverage:** 1157 unit tests passed in 28 files, at 100% lines, functions, statements and branches. That meets every tier in `.claude/rules/testing.md` (85/80 overall, 95/90 for saves, keys, levels and puzzles). `vitest.config.ts` has every threshold at 100, so none is lowered. Scenes are not gated, so the journeys are the only cover for `src/scenes/`. The new `finalBlurb` data counts as covered without any assert on it.

### Findings

| #   | Severity | File:line                                                                                            | Gap                                                                                                                                                                                                                                                                                                                            | Test that should exist                                                                                                                                                                                                                                                                                  |
| --- | -------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `tests/e2e/king.spec.ts:152-160`, `src/scenes/MenuScenes.ts:746-758`, `src/constants.ts:132,147,197` | The three final descriptions, the hidden ice and water notes, and "No hero is strong or weak in this fight." are never asserted. The loop only checks that forbidden words are absent. Showing the normal `blurb`, speed notes and Strong/Weak lines would still pass. The final title, subtitle and hints are also unchecked. | In the existing six-hero loop, read `selectState(page).detail` for each hero. Expect `finalBlurb ?? blurb` and the "No hero is strong or weak" line. Expect no `Speed on ice`, `Speed in water` or `Strong in:`. Check the final title once. No extra page load.                                        |
| 2   | medium   | `src/scenes/MenuScenes.ts:343-349`, `tests/e2e/king.spec.ts:162-181`                                 | CONTINUE should use the difficulty shown on the Title. Every CONTINUE here leaves it at the saved value, so passing `save.difficulty` in place of `this.difficulty` would pass. I found no other journey that changes DIFFICULTY and then continues.                                                                           | After the reload in the sixth clear journey, change DIFFICULTY from easy, return to CONTINUE and start the arena. Expect `arena difficulty` `chosen` and the save to have the new value, with `used` still `hard`.                                                                                      |
| 3   | medium   | `tests/e2e/touch-king.spec.ts:112-137`, `src/scenes/MenuScenes.ts:832-841,860`                       | Every tap waits for `confirmReady`, so the 500 ms guard is never tested for taps. Keyboard and tap share `chooseHero` today, but moving the guard into `update()` would leave taps unguarded and pass. One tap on the already highlighted current hero, which the touch hint describes, is also untested.                      | On touch, tap the current hero's card while `confirmReady` is false and expect Select to stay open. Make the tap land inside the delay by dispatching it from the scene's `create` event or holding the timer, not by racing it. Then wait for ready, tap once and expect the arena with the same hero. |
| 4   | low      | `tests/e2e/king.spec.ts:118-147`                                                                     | The held-key check never proves that Select received repeats. If none arrived, it would still pass. The manual break shows it works today. The candy journey has this kind of check (`__earlySpace`).                                                                                                                          | Count `keydown` events with `repeat` true for both keys while Select is active, and expect more than 0 before asserting the index.                                                                                                                                                                      |
| 5   | low      | `src/scenes/MenuScenes.ts:58-65`                                                                     | `menuKeys` now affects Title, Select, map select, Game Over and Victory. Existing journeys cover fresh presses there. A held key is tested only on the final select. The commented case, a real press followed by a repeat in the same frame, has no test.                                                                     | Hold Space into Game Over or map select and expect no choice, then release, press again and expect it to work. Separately, send a fresh `keydown` and a repeat in one frame and expect one move.                                                                                                        |
| 6   | low      | `tests/e2e/king.spec.ts:485-496`, `src/scenes/MenuScenes.ts:549`                                     | The screen opens twice in one session here, but nothing checks that the delay restarts. If `confirmReady` stayed true from the first visit, `waitFinalSelect` would return at once and the test would pass. Final select followed by NEW GAME in one session is also untested.                                                 | Record `confirmReady` in the second visit's `create` event and expect false. After one Esc from final select, open NEW GAME and expect index 0, no `(NOW)` and the new game title.                                                                                                                      |
| 7   | low      | `tests/e2e/king.spec.ts:488-491`                                                                     | "Another hero is highlighted" is assumed. If the Right press were missed, a save written by Esc would hold the same hero and the check would pass.                                                                                                                                                                             | Assert `finalSelect(page).index` is `FAIRY + 1` before pressing Escape.                                                                                                                                                                                                                                 |
| 8   | low      | `tests/e2e/king.spec.ts:634-657`, `tests/e2e/candy.spec.ts:1004-1009`                                | After TRY AGAIN, and after going straight from the sixth boss into the arena, the save's `cleared` order and difficulty are not checked. That order sets the mini boss order. Only the CONTINUE route checks them.                                                                                                             | Add `storedSaveV2` checks for `cleared`, `difficulty` and the picked `character` at both points.                                                                                                                                                                                                        |
| 9   | low      | `src/scenes/GameScene.ts:1445-1460`                                                                  | The sixth clear with storage blocked is untested. The equivalent map select path is tested in `tests/e2e/map-select.spec.ts:405`.                                                                                                                                                                                              | Block storage, beat the sixth boss, and expect final select to open and the arena to start with the picked hero.                                                                                                                                                                                        |

**Checked, no finding**

- **Portrait:** the new touch test is landscape only. The same `SelectScene` layout and hero taps run in both orientations through `tests/e2e/touch-menus.spec.ts:222`, so the skip is reasonable.
- **Gold switch and new game:** NO, YES plus another hero, KEEP, BACK and Esc are covered by existing keyboard and touch journeys.
- **Waits and frame rate:** the diff adds no bare timeouts. It waits on scenes, logs, frames or `confirmReady`. `press()` has short fixed holds from before this PR, backed by a frame count.
- **Synthetic `keydown` in `candy.spec.ts`:** justified, because a real key can't reliably land in the build frame. The `isDown` check proves Phaser received it. It does not pin the delay's length, so a much shorter delay could pass.
- **The two eslint disables (`candy.spec.ts:949,998`):** acceptable. Phaser reads `keyCode`, the comment above the first says so, and each covers one line.

### Notes for architect

Prioritise 1, 2 and 3. Findings 1 and 2 fit in the existing sixth clear journey, and 3 in the existing touch journey.
Findings 4, 7 and 8 are small asserts worth taking in the same pass. 5, 6 and 9 can wait.

## Privacy

### Verdict: PASS

No personal data is stored, logged or sent. The PR adds no network call, SDK, storage key, save field or device read. There is one low-severity doc gap.

### Findings

| #   | Severity | File:line                    | Data involved                                  | Issue                                                                                                                                                                                                                                                                                                                                                             | Fix direction                                                                                                                          |
| --- | -------- | ---------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | `docs/spec/privacy.md:34-36` | Progress save (hero, difficulty, cleared list) | The data-flow paragraph says "Map select, Game and Game Over" take these values from the scene that started them. Hero select in `'final'` mode now does too (`src/scenes/MenuScenes.ts:662-674`), and passes them on without writing. The paragraph is incomplete, not wrong: no value comes from storage except through the Title's validated `loadProgress()`. | Add one sentence: hero select before the final fight takes the same values, writes nothing, and the arena start saves the chosen hero. |

### Notes for architect

- **"Written when" column: still correct.** The new write at `src/scenes/GameScene.ts:1446-1452` is covered by "a world boss is beaten". The chosen hero is saved by "a level starts". Going back from the screen writes nothing. The new write holds only the five inventoried progress fields. The carried score stays in memory and is not saved.
- **Log values: all allowed as worded.**
  - `hero` is listed game state.
  - `kept` is a true or false value, covered by "flags such as `dying`". Naming it in privacy.md is optional.
  - `next: 'Select'` is a scene key.
  - The extra `save saved` entry holds only map `king` and level 6.
  - On CONTINUE, the logged hero comes from storage but has passed validation. The "never hold" rule's examples of loggable stored values name only maps and levels, but its test is "a known game value", which a hero id meets.
- **Keys pressed: nothing kept or logged.** The `menuKeys` listener (`src/scenes/MenuScenes.ts:61-65`) reads only the `repeat` flag, to discard the press. It is on the fixed menu keys, not all typing. privacy.md needs no change for it.
- **Tests and docs:** a search of the full diff for home and private paths, email addresses, URLs and the account name found nothing. Docs refer only to "the user". The `__earlySpace` window field is in test code only.
- **ADR 0014** says privacy.md stays as it is. That holds for the inventory and log rules. If finding 1 is fixed, adjust that sentence.
- **Not checked:** commit messages, commit author details and the PR description, because the diff doesn't include them. This was a read of the code, and no tests were run.
