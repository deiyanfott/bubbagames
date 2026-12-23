# Fix list: touches beside the game and polish (2026-12-23)

Triage of docs/reviews/2026-12-23-touch-letterbox-and-polish.md (PR #49,
`fix/touch-letterbox-and-polish` at cdb3d88). Design: ADR 0016.

Of 17 findings, 13 are FIX NOW, none are FIX LATER and 4 need no change. Code quality and test
quality have CONCERNS. Security, performance and privacy PASS. No lens failed. Reading the code for
code #1 also turned up a like fault in SPECIAL, which is fixed in the same step.

Ids refer to the report: code #n, tests #n, perf #n, privacy #n. The triage was done by reading the
code. Nothing was run.

## Decisions

| Finding    | Decision  | Reason                                                                                                            |
| ---------- | --------- | ----------------------------------------------------------------------------------------------------------------- |
| code #1    | FIX NOW   | A resting palm turns the hero or stops him. The rule is in ADR 0016, Two fingers on the joystick (O1, O2, O3)     |
| code #2    | FIX NOW   | The spec is corrected with this triage. The two `setAlpha(0)` calls stay, with a comment (O1)                     |
| code #3    | FIX NOW   | Comment and spec sentence only, see below (O1)                                                                    |
| code #4    | FIX NOW   | One doc comment for each exported constant (O1)                                                                   |
| tests #1   | FIX NOW   | Two thumbs moving in one event is normal play, and nothing covers it (O2)                                         |
| tests #2   | NO CHANGE | It took 18.2 and 20.8 s of its 60 s on CI, so time is no reason. A failure's line and trace name the overlay      |
| tests #3   | FIX NOW   | One more assertion (O2)                                                                                           |
| tests #4   | FIX NOW   | controls.md promises 18 px and nothing checks it (O3)                                                             |
| tests #5   | FIX NOW   | Two checks in a journey that exists (O3)                                                                          |
| tests #6   | FIX NOW   | The alpha is checked at the resume, and both tests run once on slow frames (O3, O4)                               |
| tests #7   | FIX NOW   | One tap at the end of the phone journey (O3)                                                                      |
| perf #1    | NO CHANGE | A few sums per finger. An extra condition would make `touchMove` harder to read                                   |
| perf #2    | FIX NOW   | Comment only, in lines O1 already changes                                                                         |
| perf #3    | FIX NOW   | Done with this triage: the times of run 51339301151 are in ADR 0011, New weights                                  |
| perf #4    | NO CHANGE | The reviewer asks for none                                                                                        |
| perf #5    | NO CHANGE | Inside both budgets                                                                                               |
| privacy #1 | FIX NOW   | Spec wording, done with this triage. Phaser keeps the last position of each finger too, so zeroing ours is no use |

**Code #3, how likely.** Very unlikely. The player must have bound a key that the browser gives no
code for, as the only key of an action, before #45 refused such keys. They must then have given one
of that action's default keys to another action. They lose their bindings on load but not the stored
copy, and can bind the keys again. Code that repairs such a save would need its own rules and tests,
so the comment is corrected and the code stays. The comment also warns about the case that could
matter later: a new action whose default key a player already uses.

**Security note.** The report has no finding, but a tappable element over the canvas would work the
game's controls. ADR 0016 now says so.

## Found during the build

- **Title hints overlapped.** The new journey (O3, item 5) found that the boxes of the two hint
  lines overlapped by about 1.6 px at 18 px. The first line moved from y 500 to 496 (8697db0).
- **Resting palm journey.** Its break only fails the journey when both the landing and the rejoin
  path are changed. The landing path alone is covered by the unit tests only.

All 17 unit test breaks and all O3 breaks were caught. There are now 1386 unit tests, with 100%
coverage. After O1 the bundle is 472.35 kB of 519, and the game code 65.87 kB of 72.

## Steps

Order: O1, then O2 and O3, O4, O5, O6, O7. Everything goes in one push, for one more full CI run.

### O1. The joystick rule and the comments

Owner: `game-dev`. Files: `src/ui/TouchControls.ts`, `src/touch.ts`, `src/controls.ts` and
`src/scenes/GameScene.ts` (comments only in the last three).

1. **Joystick (code #1).** Build ADR 0016, Two fingers on the joystick. A suggested shape:
   - `owners` can also hold `'idle'` for a finger. `Control` in `src/touch.ts` stays as it is.
   - Keep whether the finger with the joystick landed in a bar.
   - `claim()` is still called for a refused finger, with `'idle'`. The `down` entry, the claims
     count and the watchdog counter then work as for any other finger.
   - `steer()` is told whether the finger landed on the game (`downElement` is the canvas).
   - At most one finger has `'joy'`, so `up()` can keep centring the knob when that one lifts.
   - `releaseAll` still clears every entry, `'idle'` included. Phaser sends no lifts to a paused
     scene, so a kept entry could go stale.
2. **SPECIAL.** The game fires it on a new press only. A palm in the bar below holds it down, and a
   thumb on the button is then no new press. In `claim()`, a finger that lands on SPECIAL while
   another holds it counts as a new press. The cooldown still applies.
3. **Comments.**
   - `TouchControls.ts`: "so the position allocates nothing" in place of "so a move allocates
     nothing" (perf #2). Also the comment on `releaseAll`, if the rule changes what it says.
   - `touch.ts`: a doc comment on each exported constant (code #4).
   - `controls.ts`: a repeated key comes from an edited save, or from an action that fell back to
     default keys that another action uses. Adding an action could cause the second case (code #3).
   - `GameScene.ts`: at both `banner.setAlpha(0)` calls, that the next banner replaces this one, so
     its text must not return after the overlay (code #2).

Acceptance: `pnpm typecheck`, `pnpm lint` and the existing unit tests pass, with no existing test
changed. No new log entry holds a position. `pnpm check:bundle` passes after a build.

### O2. Unit tests

Owner: `test-writer`. File: `src/ui/TouchControls.test.ts`.

| Test                                                                                                                                                | Break that must fail it                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| The thumb steers right and a palm lands in the left bar: `right` stays held, also when the palm moves and lifts                                     | Let a bar landing take the joystick                   |
| A palm has the joystick from the bar and a thumb lands on the joystick: the thumb steers, and the palm's moves do nothing                           | Let the first finger always keep it                   |
| Then the thumb lifts: nothing is held, also after the palm moves. A new thumb steers at once                                                        | Let an idle finger from a bar rejoin                  |
| Then the palm lifts first instead: the thumb still steers                                                                                           | Centre the knob on any lift                           |
| Two fingers on the game: the newer steers, the older's moves do nothing. The newer lifts: nothing is held until the older moves, and then it steers | Remove the takeover, then remove the rejoin           |
| A finger slides from the empty part of a bar into the joystick's area while it is taken: it stays idle, also once the joystick is free              | Leave the finger unowned when refused                 |
| After a pause, the palm moves first and takes the joystick. The held thumb moves and takes it over                                                  | Allow a rejoin only when the joystick is free         |
| A slot that was idle is used by a new finger: the new finger is not idle                                                                            | Keep idle ids in a set that a landing doesn't clear   |
| The log says `down` and `up` with `control: 'idle'`, and no `up unowned`, for a refused finger                                                      | Skip `claim()` for a refused finger                   |
| A finger holds SPECIAL and a second one lands on it: `touch.pressed('special')` is true again. After one lifts, SPECIAL is still held               | Remove the new press                                  |
| Two fingers hold ATTACK and one lifts: ATTACK is still held                                                                                         | Release ATTACK on any lift                            |
| One `touchmove` event with two changed touches, an ATTACK finger and the joystick finger in a bar, in both orders: the joystick steers (tests #1)   | Read only `changedTouches[0]`, then `break` to return |
| The `touchmove` listener is added with `passive: true` (tests #3)                                                                                   | Remove the option                                     |

Acceptance: `pnpm test:coverage` passes and no threshold is lowered. Each break is made by hand,
seen to fail the named test, and reverted.

### O3. Journeys

Owner: `test-writer`. Files: `tests/e2e/touch-letterbox.spec.ts`, `tests/e2e/touch.spec.ts`,
`tests/e2e/menus.spec.ts`, `tests/e2e/touch-menus.spec.ts`.

1. **Resting palm (code #1), new, at the phone's size.** A palm lands in the left bar, then a thumb
   lands on the joystick and walks right. The palm moves and the hero keeps walking right. The thumb
   lifts, the palm moves again and the hero stands still. Break: let the first finger keep the
   joystick, both when a finger lands and when it moves.
2. **Menu button from a phone's right bar (tests #7).** A tap near x 1010, y 40 at the end of the
   phone journey opens Pause. Add the point to the list that is checked to be in a bar. Break:
   remove `isRight` from the menu rule in `barControl()`.
3. **Gold prompt (tests #5).** `padsShown` in the gold journey: hidden while Select is open, shown
   after it. Break: call `setVisible(false)` only for the other overlays.
4. **Level name after Pause (tests #6),** on the keyboard and on touch. Before resuming, add a
   one-time `resume` listener that notes the name's `visible` and alpha. It must be visible, with
   the alpha it had while paused. Break: set the alpha to 0 in `onResume`.
5. **Title hints (tests #4), new, in `touch-menus`.** With a saved game, so that every row shows,
   both hint lines are 18 px, lie inside 960 by 540, and overlap neither each other nor the last
   row's text. Compare bounds, never fixed widths. Break: move a hint up by 30 px.

Items 1 and 5 each add one journey to both phone projects, so expect 247 tests in all.

Acceptance: typecheck and lint pass. O4 passes.

### O4. Container run

Owner: `qa-tester`, by `.claude/rules/container-journeys.md`. No files.

- The full suite once: 0 failed, and passed plus skipped equals the count from O3.
- `touch-letterbox` three times at normal speed.
- `touch-letterbox`, `touch` and `menus` once with `E2E_FRAME_MS=66`. Report the slowest test.

Acceptance: all pass. Report each new journey's time, for O5.

### O5. Shard weights

Owner: `game-dev`, with the usual approval for `ci.yml`. File: `.github/workflows/ci.yml`.

The first run with 48:50:73:72 was even (ADR 0011, New weights), so keep its three cuts at the same
tests. Raise each shard's number by the new tests that fall in it. Check the new journeys' own
times: if one shard gets more than a minute of new tests, tell the architect before changing a cut.
The comment above `timeout-minutes` already says about 9 minutes a shard (e057d4f).

Acceptance: the weights add up to the full count, `pnpm check:shards` passes, and `--list` shows the
cuts at the same tests as before.

### O6. Docs

Owner: `architect`. Done with this triage: ADR 0016 (the joystick rule, SPECIAL, the note on page
elements), ADR 0010 (`idle`), ADR 0011 and deployment.md (the first run's times), controls.md,
privacy.md and STATUS. Done after O5: the new weights and count in ADR 0011 and deployment.md, ADR
0016 checked against the build, and the results in STATUS.

Acceptance: `pnpm format:check` passes, and the weights in the docs match `ci.yml`.

### O7. Push

Owner: main session. `/spec-sync`, then one push. Record the shard times of the new run in ADR 0011
with the next docs change, not with a push of its own.

Acceptance: `check` and `e2e` are green on the PR.
