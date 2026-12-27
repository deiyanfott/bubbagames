# Review: short key taps (2026-12-27)

`fix/short-key-taps` against `main`, PR #79, at b7ab6e6. The reviewers only read files and changed nothing.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | CONCERNS | 0        | 0    | 2      | 5   |
| Security     | PASS     | 0        | 0    | 0      | 0   |
| Performance  | PASS     | 0        | 0    | 0      | 1   |
| Test quality | CONCERNS | 0        | 0    | 3      | 7   |
| Privacy      | PASS     | 0        | 0    | 0      | 0   |

Overall: **CONCERNS**. Skipped: `pen-tester` (the user's choice). Test finding 4 is "low to medium" in its report and counted
as low here. File paths are shortened to the repo, and headings are two levels deeper. Nothing else is changed.

## Code quality

#### Verdict: CONCERNS

No crash, softlock, lost save or unfinishable level. The core change is correct. One small regression around overlays (#1) and one spec promise that isn't true on touch (#2) are worth settling before merge. I read code only and ran nothing.

#### Findings

| #   | Severity | File:line                                                                                            | Issue                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Suggested direction                                                                                                                                                             |
| --- | -------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium   | `src/controls.ts:295-302`, with `src/scenes/GameScene.ts:869`, `:1648`, `:1733`                      | `wentDown` survives Phaser's `resetKeys`. The puzzle opens from a physics overlap and the gold Select from a `delayedCall`. Both run in the scene's UPDATE event, before `sceneUpdate` in the same `Systems.step`. `pauseUnder` pauses, Phaser's PAUSE listener resets every key and `releaseAll` clears touch, but `update()` still runs once. On `main` it then reads no keyboard input. Now any jump, attack or special pressed since the last frame still fires as the overlay opens. The special's cooldown is spent. A jump overrides the `setVelocity(0, 0)` in `openPuzzle`, and it is a full jump, because `reset()` also cleared `_justUp`. The window is one frame, so it matters most on the slow devices this PR targets. | Also run `forget` on the scene's `PAUSE` event and remove it on `SHUTDOWN`. Add a unit test: tap, emit `pause`, then `pressed` and `isDown` are false.                          |
| 2   | medium   | `docs/spec/game-design.md:60-62`, `docs/decisions/0018-very-slow-frames.md:114`, `docs/STATUS.md:38` | The spec now names "one known exception" at 100 ms a frame, but the known lost touch attack tap is a second. `GameScene.ts:2401` reads attack through `isDown`, and `TouchState.isDown` (`src/touch.ts:47`) keeps nothing after the finger lifts. ADR line 114, "Touch keeps the press", holds for jump and special only. I found the gap recorded in none of STATUS, controls.md, game-design.md or ADR 0018. It also leaves the two input modes different (CLAUDE.md rule 5).                                                                                                                                                                                                                                                        | List it as a known exception, correct the ADR line and add an open item to STATUS. Or fix it here, if the user wants, by having `TouchState.isDown` also count an unread press. |
| 3   | low      | `src/controls.ts:281-302`                                                                            | Game `BLUR` calls `resetKeys` too, without clearing `wentDown`. A key pressed in the same frame as the focus loss acts once in the next update, which may be on return to the tab. On `main` it was dropped. It is a real press and acts only once, so the harm is small.                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Decide with #1. Either clear on blur as well, or say in the comment that this is accepted.                                                                                      |
| 4   | low      | `tests/e2e/levels.spec.ts:363-377`                                                                   | Possible flake, not observed. `readyHero` lifts the hero to `GROUND_Y - 60`, then waits for `blocked.down`. That flag stays true from the last physics step until the next one, so the wait can pass before he has fallen. A Space tap would then arrive in mid-air and fail the jump check.                                                                                                                                                                                                                                                                                                                                                                                                                                           | Wait at least one frame between placing and checking, or place him on the floor.                                                                                                |
| 5   | low      | `docs/spec/controls.md:81`, `tests/e2e/helpers.ts:156`                                               | "Menus, pause and sound need the key to be down when a frame starts" is too wide. The Controls screen (`ControlsScene.ts:80`) acts on `keydown` events, so a tap within one frame counts there. Puzzles (`PuzzleScene.ts:92`) do too, and the text doesn't mention them.                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Name the exceptions: the Controls screen and puzzles act on the key press itself.                                                                                               |
| 6   | low      | `tests/e2e/levels.spec.ts:324-327`, `:342`, `:383`                                                   | `SLOWEST_FRAME_MS` and `CLOCK_MARGIN_MS` now exist in three spec files (also `candy.spec.ts:52`, `:424` and `king.spec.ts:671`, `:673`). The empty `__tap` object is written out twice in the new code.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Export the two constants from `helpers.ts`. Reset `__tap` in one place.                                                                                                         |
| 7   | low      | `.claude/skills/codebase-overview/SKILL.md:71-75`, `docs/spec/game-design.md:92`                     | The step-timing text and the Coral Reef row have nothing to do with key taps (git.md: one logical change per PR). The reef row does match `src/game/level.test.ts:178`. I didn't check the bear and queen timing claims.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Keep them if they come from `/spec-sync`, and say so in the PR description.                                                                                                     |

#### Checked and fine

- **Single count:** `pressed` consumes both `JustDown` and `wentDown`, so a normal press counts once. Browser repeats of a held key don't emit `down` again, because `emitOnRepeat` is false.
- **Held keys:** a key held through an overlay still counts for play after its first repeat, as the spec says. Pause and mute are left out of `wentDown`.
- **Pause key and resume:** when `update()` itself opens Pause, it returns early and POST_UPDATE clears the set in the same step. A paused scene's keyboard plugin skips events and moves past them, so nothing from the overlay arrives on resume.
- **Tapped jump:** `_justUp` survives the tap, so the jump is cut to 260 px/s in the same update, as documented.
- **Restart and clean-up:** Phaser destroys the Key objects on shutdown, which removes the `down` listeners. The POST_UPDATE handler is stable and removed by reference. The SHUTDOWN handler is `once`.
- **Dying or level done:** unread taps are dropped at POST_UPDATE, matching `touch.endFrame`.
- **Style:** the new comments explain why and link the ADR. I found no `any` and no writing-style breaches in the new text.

#### Notes for architect

Fix #1 first: it is about two lines plus a test, and could cover #3. For #2, the user should choose between documenting the touch gap and fixing it, because the 10 frames a second promise currently overstates touch.

## Security

#### Verdict: PASS

#### Findings

| #    | Severity | File:line | Issue                | Suggestion |
| ---- | -------- | --------- | -------------------- | ---------- |
| none |          |           | No security findings |            |

#### What I checked

I read the full diff and the related code. I ran nothing: no tests, no build and no inspection of the bundle.

- **Input handling** (`src/controls.ts:281-320`): `wentDown` only holds `Action` ids from the fixed `ACTIONS` list, so no player or stored text gets in and it can't grow past 6 entries. It is cleared on every `POST_UPDATE`, and that listener is removed by reference on `SHUTDOWN`. Pause and mute skip it (line 292).
- **Saved bindings** (`src/controls.ts:124-172`): validation is unchanged. Only the known action ids are read, key codes must be whole numbers from 1 to 511, and reserved or repeated keys are rejected. Prototype keys are not accepted as data.
- **Dev-only code**: the only `window.__game` use the PR adds is in `tests/e2e/levels.spec.ts`. `window.__tap` is also only there. The `src/main.ts:62` guard is untouched.
- **URL parameters**: none added. `diag` is still compared with `=== '1'` (`src/diag.ts:43`).
- **CSP, network and DOM**: `public/_headers` is unchanged and still strict. The diff adds no requests, `innerHTML`, inline styles or scripts.
- **Supply chain and config**: no change to dependencies, workflows, `wrangler.jsonc`, hooks or permissions. The one `.claude/` change describes how the code works and gives agents no new instruction.
- **Public repo**: a search of the diff for home and temp paths, email addresses and common secret or token patterns found nothing.

#### Notes for architect

Nothing to fix for security.

## Performance

#### Verdict: PASS

Read from the diff, the source and the installed Phaser code. Nothing was run or profiled.

#### Findings

| #   | Severity | File:line                                                         | Issue                                                                                                                                                                                                                                                                                                                                                             | Suggestion                                                                                                                                                                                                                             |
| --- | -------- | ----------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | low      | tests/e2e/levels.spec.ts:417 (new journey, diff lines 394 to 417) | CI time. 30 s in the container is about 47 s on GitHub, using the 1.58 factor in ADR 0011 (note of 2026-12-26). That uses about a third of the 2.5 minutes of room the note gave for new tests, and the other journeys added since then use some too. The previous slowest shard (9 min 30 s) plus 47 s is about 10 min 20 s, if the journey lands in that shard. | No change before merging. Read the three remaining shard times. Work out new weights only if the same shard's whole job passes 12 minutes on two full runs in a row, or the whole run passes 15 minutes (docs/spec/deployment.md:105). |

#### Checked, no problem found

- **Work per frame:** one `Set.clear()` on `POST_UPDATE`, one `Set.has` when no key is held in `isDown`, and one `Set.delete` in `pressed`. The new code creates no arrays or closures per frame. The `map` and `some` calls in `pressed` and `released` were there before.
- **Work per key press:** Phaser's `Key.onDown` emits `down` only when the key was up (`emitOnRepeat` is off here), so a held key's repeats don't call the new listener.
- **Listeners over restarts:** `KeyboardPlugin.shutdown` calls `removeAllKeys(true)`, and `Key.destroy` removes the key's listeners, so the `down` handlers go with the keys. The `POST_UPDATE` handler is removed on `SHUTDOWN` by its own reference, and the `SHUTDOWN` handler is a `once`. `GameScene.ts:540` is the only place in the game that creates `ActionKeys`.
- **Memory:** the Set holds at most six action names, and the old object can be freed after a restart.
- **Bundle:** up 0.10 kB gzip (0.27 kB raw). `scripts/bundle-budget.json` is not in the diff, and there are no new dependencies.
- **Start-up, textures, Workers Builds:** no change to art or build steps. The journeys run on GitHub, so they use no Cloudflare build minutes.
- **Nightly `Slow frames` run:** it runs only the candy, forest and reef journeys, so the new one in `levels.spec.ts` doesn't lengthen it.

#### Notes for architect

Nothing to fix for performance. The 12 minutes in the brief is the trigger for new weights, not a hard limit: the job's time limit is 20 minutes (`ci.yml:164`). Three shards were still running when I was briefed, so this PR's slowest shard is not confirmed.

## Test quality

#### Verdict: CONCERNS

Nothing meets a FAIL condition. The new key handling has unit tests that fail on the old code (8 by your data), and broken copies fail the journey. I ran nothing. Your numbers are quoted as given, and the findings come from reading the code.

**Coverage:** 100% as reported: statements 1399, branches 814, functions 355, lines 1213. `vitest.config.ts` is not in the diff, so `coverage.exclude` did not grow and no threshold was lowered. All are still 100, including the per-file ones for `src/controls.ts`.

#### Findings

| #   | Severity      | File:line                                                     | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Test that should exist                                                                                                                                                                                                                      |
| --- | ------------- | ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium        | `src/touch.ts:47`, `src/scenes/GameScene.ts:2401`             | **Touch attack taps look lost in the same way, and nothing tests it.** `touch` keeps a press only for `pressed()` (jump, special). Attack reads `isDown`, which is false once the finger lifts within the frame. ADR 0018 line 114, "Touch keeps the press", is therefore true only for jump and special. Left, right and aim read `isDown` too. The gap was there before this PR.                                                                                                      | A `touch.test.ts` or `controls.test.ts` case: `touch.set('attack', true)`, then `false`, then expect `isDown('attack')` for one update. Add a 100 ms ATTACK tap journey. If touch is out of scope, correct the ADR line and record the gap. |
| 2   | medium        | `tests/e2e/levels.spec.ts:499-512`, `playwright.config.ts:15` | **Little time margin.** A run takes about 30 s of the 60 s test timeout in the container. That is probably mostly 9 good tries, but up to 30 are allowed. On a runner with frames over 100 ms, or with many split taps, the timeout can hit before the `set-up:` message on line 511.                                                                                                                                                                                                   | Split it into one test per key, or lower `MAX_TRIES`, or set a justified `test.setTimeout`. Splitting also lets CI shard it.                                                                                                                |
| 3   | medium        | `tests/e2e/levels.spec.ts:442-446, 505-509`                   | **The journey does not check that a tap ends.** The flags latch on the first action. If the real `POST_UPDATE` clear stopped working, attack would repeat by itself and later attack taps would pass by accident. Only unit tests with a fake emitter and a mocked event name cover the clear.                                                                                                                                                                                          | After the `q` tap, wait a few frames and assert `actionHeld(page, 'attack')` is false. Or reset `attackReadyAt` and assert no second attack.                                                                                                |
| 4   | low to medium | `tests/e2e/levels.spec.ts:459-481`                            | **Possible false failure on the first Space tap.** `setPosition` does not clear Arcade's `blocked.down`, and the hero starts on the ground. If the wait reads the old value before the next physics step, `readyHero` returns with the hero about 36 px in the air. At 100 ms a frame there is no ledge grace, so the jump is refused. It cannot cause a false pass. Your passing runs suggest it is rare or does not happen. I did not confirm how early Playwright's first poll runs. | Wait for at least one physics step (`g.physicsSteps`) after `setPosition` before trusting `blocked.down`, or place him at standing height.                                                                                                  |
| 5   | low           | `tests/e2e/levels.spec.ts:443, 485`                           | The spec now says a tapped jump is a low one, but the journey accepts any rise over 200 px/s, so a full jump passes. The unit test checks `released()` only, not the jump.                                                                                                                                                                                                                                                                                                              | Record the fastest rise at `postupdate` and assert it is no more than 260 px/s (small tolerance).                                                                                                                                           |
| 6   | low           | `src/controls.test.ts:464`                                    | `FakeKey.on` ignores the event name and calls every listener on `down()`. If `ActionKeys` listened to a wrong event, the unit tests would still pass. The journey would catch it for jump, attack and special, but not for left, right or aim.                                                                                                                                                                                                                                          | Store listeners by event name, or use the `EventEmitter` already imported.                                                                                                                                                                  |
| 7   | low           | `src/controls.test.ts:469-477`                                | `FakeKey.down()` does not clear `upOnce`, but Phaser's `Key.onDown` sets `_justUp = false`. A test of tap, then press and hold, would see a release that the real game does not.                                                                                                                                                                                                                                                                                                        | Clear `upOnce` in `down()`, then add: tap, then press and hold in the same frame, expect `released('jump')` to be false.                                                                                                                    |
| 8   | low           | `src/controls.ts:281`, `src/controls.test.ts`                 | Phaser resets keys on blur, pause and sleep, but `wentDown` is not cleared then. A pause during an update is safe, because `Systems.step` still emits `POST_UPDATE`. A key pressed just before a blur can act for one update on return. The fake has no `reset()`, so this is untested.                                                                                                                                                                                                 | Decide the wanted behaviour, then add a unit test for a press followed by a key reset.                                                                                                                                                      |
| 9   | low           | `tests/e2e/levels.spec.ts:507`                                | If neither key event reaches the page, both frames are -1 and the try counts as "within one frame". It then fails as "Space jumps", which blames the game for a set-up fault.                                                                                                                                                                                                                                                                                                           | Skip or fail the set-up when `downFrame` is -1.                                                                                                                                                                                             |
| 10  | low           | `tests/e2e/levels.spec.ts:436`                                | `for (const e of g.enemies.getChildren()) e.destroy()` removes from the list it is looping over, so it can skip enemies. The hero is invulnerable, so the effect should be small.                                                                                                                                                                                                                                                                                                       | Loop over a copy: `[...g.enemies.getChildren()]`.                                                                                                                                                                                           |

**What holds up**

- **Regressions:** removing the kept press fails both the unit tests and the journey. Removing only the `isDown` part fails on attack in the journey, and on attack, aim, left and right in the unit tests. Unit tests also cover the forgotten unread tap, the held key not counting twice, pause and mute staying as they were, and the listener being removed at shutdown.
- **Accidental pass:** apart from finding 3, I found none. Split taps are not counted, 3 real ones are required, and flags and cooldowns are reset before each try. A tapped jump is still at 260 px/s at `postupdate`, so the 200 limit works.
- **Fakes against Phaser:** the main behaviour matches `Key.js`, `JustDown.js` and `Systems.js`: `down` fires once until the key is up, `onUp` drops the unread press, `JustDown` is used up on reading, and `POST_UPDATE` follows the scene's update. Findings 6 to 8 are the differences.

**Not verified:** CI shards 2 to 4 and the full container run at 100 ms were still running.

#### Notes for architect

Decide finding 1 first: fix touch attack taps here, or correct the ADR and track it. Then fix findings 2 to 4, which are small changes to the new journey, and wait for the two unfinished runs before merging.

## Privacy

#### Verdict: PASS

#### Findings

| #    | Severity | File:line | Data involved | Issue               | Fix direction |
| ---- | -------- | --------- | ------------- | ------------------- | ------------- |
| none |          |           |               | No privacy findings |               |

What I checked in the full diff, plus `docs/spec/privacy.md`, `src/controls.ts` and a search of `src/`:

- **Memory only:** `wentDown` (`src/controls.ts:281`) is a private `Set<Action>`. It holds action names such as `jump`, never key codes, times or order. It is cleared after every scene update (line 300), and `pressed` removes an entry when it reads it.
- **Bound play keys only:** the new listeners sit on the keys bound to jump, attack, special, aim and movement. Pause and sound are skipped.
- **Storage:** no new writes or keys. The bindings code for `bubbagames.controls.v1` is unchanged, and the inventory in privacy.md still matches.
- **Logging:** no log calls added. The existing log calls in `controls.ts` still hold only reason codes, operation names and error names, no key codes.
- **Network, SDKs, device data, Cloudflare:** the diff has no requests, dependencies, device reads, header changes or `wrangler.jsonc` changes.
- **Tests:** the `window.__tap` probe in `tests/e2e/levels.spec.ts` keeps frame numbers and true/false flags in the test page. It is not in `src/`.
- **Public repo:** the diff has no names, emails, home paths, credentials or device identifiers. The docs add only PR numbers, commit hashes, dates and test counts.

#### Notes for architect

- `docs/spec/privacy.md` needs no change. The set is brief game input state and is neither stored nor logged.
- Not checked: commit author details, the PR description on GitHub and runtime behaviour. I read files only and ran nothing.
