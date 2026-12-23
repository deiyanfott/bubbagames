# Fix list: hero select before King Karrot (2026-12-23)

Triage of docs/reviews/2026-12-23-final-hero-select.md (PR #44, `feat/final-hero-select` at b39feb6).
Design: ADR 0014, Hero select before the final fight.

All 18 findings are fixed in this PR, tests #6 in part. Code #3 was the user's decision, answered
below. Two related gaps found while checking are FIX LATER. Security, performance and privacy PASS.
Code and test quality CONCERNS. Nothing blocked the merge on its own.

Ids refer to the report: code #n, perf #n, tests #n, privacy #n. Each was checked by reading the code
and the installed Phaser source. Nothing was run for the triage. The local journey run and CI finished
later and passed, so they add nothing.

Order: H1, then H2, then H3. H1 changes only `src/` and H2 only `tests/`, so they can't clash. The
sixth clear journey fails between H1 and H2, because H1 changes the art it checks. No coverage
threshold may go down.

## Outcome (2026-12-23)

The sections below keep the original brief.

- H1 (f123ed3, 44a7b43) is done as written, with option B for code #3. Game code is 65.24 of 72 kB.
- H2 (cc1dc86) is done, all six items, with one new journey. Each of the seven breaks listed in H2
  failed a journey. So did an extra one, the boss end reading storage without a catch.
- Local runs, with no retries: the changed journeys with `--repeat-each=3` (27 passed), at 66 ms a
  frame (9 passed) and a regression run (129 passed, 3 skipped). Unit tests: 1157 passed, coverage
  100%. CI on these commits was still running when this was written.
- The whole PR adds about 20 s of journeys locally, inside the 1 minute limit.
- H3 is done. The architect's spec sync for this PR is part of it. The user's `/spec-sync` run is
  still to come.
- Shard 1 took 14.2 min on run 51221315524, probably a slow runner. The `stuckDying` warning came up
  again in the 66 ms run around TRY AGAIN, and not at normal speed. Both are in docs/STATUS.md.

## Question for the user (code #3)

**Answered 2026-12-23: B, and the user approved the whole fix list.**

A player who leaves hero select on their first visit now sees `CONTINUE  (FINAL BOSS, FAIRY)` on the
Title before meeting King Karrot. Before this PR they had always seen the arena first. It doesn't
name him, but it says more than the hint the user approved.

| Option                                                   | Title row                       | Arena HUD    |
| -------------------------------------------------------- | ------------------------------- | ------------ |
| A. Leave it, and list it in the spec as a second hint    | `CONTINUE  (FINAL BOSS, FAIRY)` | `FINAL BOSS` |
| B. Change `MAP_NAMES.king` to `LAST FIGHT` (recommended) | `CONTINUE  (LAST FIGHT, FAIRY)` | `LAST FIGHT` |
| C. Change the Title row only                             | `CONTINUE  (LAST FIGHT, FAIRY)` | `FINAL BOSS` |

**Recommendation: B.** It repeats the approved hint and nothing more, it is one line, and the Title
and the arena keep the same name. Both labels are 10 characters, so the layout doesn't change.
`MAP_NAMES.king` shows in only those two places (`src/scenes/MenuScenes.ts:225` and
`src/scenes/GameScene.ts:911`). One test asserts it, `tests/e2e/king.spec.ts:480`. No unit test does.

If B: `game-dev` changes `src/constants.ts` in H1, `test-writer` changes that line in H2, and the
architect changes game-design.md (King Karrot, "In code") in H3. If the answer comes later, it is a
small commit of its own. H1 doesn't wait for it.

## FIX NOW

### H1. Menu keys, menu art and tidy-ups (code #1, #2, #4, #5, #6, perf #1)

Owner: `game-dev`. Files: `src/scenes/MenuScenes.ts`, `src/scenes/ControlsScene.ts`, and
`src/constants.ts` only for option B.

1. **One helper for a menu key (code #1).** Move the repeat check out of `menuKeys` into a small
   function that adds a key and discards a press that is a browser repeat. `menuKeys` and the gold
   prompt's Y and N use it.
2. **Pause (code #1).** Resume (the bound keys and Esc), sound and quit act on `down` events. Each
   handler returns early when the event's `repeat` is true. Don't use `JustDown` here.
3. **Controls (code #1).** `handle` gets raw `keydown` events, so Enter held on the Title's CONTROLS
   row opens a slot and then binds Enter to it. Ignore a repeat while waiting for a key, and
   otherwise ignore every repeat except the four arrows, which keep scrolling when held as today.
   An ignored repeat still calls `preventDefault`, or a held Space could scroll the page.
4. **Two keys in one frame (code #2).** `menuKeys` reads every key of the action before deciding, as
   `ActionKeys.pressed` does: `.map(...)`, then `.some(Boolean)`.
5. **Menu art (perf #1).** `'final'` mode asks `useWorldArt` for `['desert']`. `'new'` keeps
   `MENU_WORLDS`, and `'switch'` still asks for nothing. Leaving to the Title then draws Tundra, as
   leaving map select already does. That is one short draw on a rare path, against a saving on every
   retry and about 12 MB while the screen is open.
6. **Tidy-ups.** Hints go in the same module constant as the title and subtitle, as `keyboardHint`
   and `touchHint`, with a name that covers both (code #5). The speed notes comment moves to the
   `blurb` line (code #6). The `tapHero` comment says a tap on the picked hero starts and a tap on
   another picks it (code #4).

No fresh press is lost. A real press always has `repeat` false. Phaser emits `down` for the first
event after a key was up, and `keyup` resets a key whose repeat was discarded, so the next press
counts. A blurred window resets every key too.

Acceptance: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass, and `pnpm check:bundle` after a build
passes with the budget unchanged. By hand on the dev server: hold P in a level and Pause stays open,
release and press P and the game resumes. Hold Enter on CONTROLS and no key changes. Then rebind one
key with fresh presses, and hold Down to scroll the rows.

### H2. Journeys (tests #1 to #9)

Owner: `test-writer`, after H1. Files: `tests/e2e/king.spec.ts`, `tests/e2e/candy.spec.ts`,
`tests/e2e/touch-king.spec.ts`, `tests/e2e/menus.spec.ts`, and the helpers if needed. Only the
blocked storage journey is new. The rest goes into journeys that exist.

1. **Sixth clear, `king.spec.ts`.**
   - For each hero in the loop, the details hold `finalBlurb ?? blurb` and "No hero is strong or weak
     in this fight.", and never `Speed on ice`, `Speed in water` or `Strong in:`. Check the title,
     subtitle and keyboard hint once (tests #1).
   - Count `keydown` events with `repeat` true for both held keys while Select is active, and expect
     more than 0 of each (tests #4).
   - After the reload, change DIFFICULTY from easy to normal on the Title, go back to CONTINUE and
     start. `arena difficulty` has `chosen` `normal` and `used` `hard`, and the save has `normal`
     (tests #2).
   - The art in memory is now Desert only (perf #1).
2. **CONTINUE, `king.spec.ts`.** Check that the highlighted hero is `FAIRY + 1` before Esc (tests #7).
3. **TRY AGAIN in `king.spec.ts`, and `candy.spec.ts`.** In the arena, check the save's `cleared`
   order, difficulty and hero (tests #8).
4. **Touch, `touch-king.spec.ts` (tests #3, and the delay part of #6).** First visit: tap Santa, which
   only picks him, then BACK, and the save is unchanged. Second visit: pause the scene's clock in its
   `create` event (`select.time.paused = true`), so the delay can't end. Expect `confirmReady` false,
   tap the current hero and expect Select to stay open. Let the clock run, wait for ready, tap the
   same card once, and expect the arena with the same hero. This adds no arena start.
5. **Menu keys, `menus.spec.ts` (tests #5, code #1, #2).**
   - Gold switch: hold N with repeats from before the prompt opens, and it stays open. Release N.
     Then send Enter, a repeat of Enter and Space in one frame. The hero cards show and the switch is
     not used up. Then pick a hero as now.
   - Pause: hold P with repeats and Pause stays open. Release, press P, and the game resumes.
   - Controls: hold Enter with repeats from the Title into Controls. No slot is waiting and nothing is
     saved. Then rebind attack as now.
6. **New, `king.spec.ts`: the sixth clear with storage blocked (tests #9).** Set the Game scene's
   `cleared` to five worlds as a set-up shortcut, beat the sixth boss, pick another hero, and expect
   the arena with that hero and all six worlds in `cleared`. docs/STATUS.md set this test for the next
   change to map select or saving (PR #42 review, tests #8), and this PR is that change.

Acceptance: passes with `--repeat-each=3` and at `E2E_FRAME_MS=66`, with no fixed waits. Each of these
breaks fails a journey once by hand, then is reverted: the normal description in `'final'` mode,
`save.difficulty` in place of the Title's, the confirm guard moved to the keyboard path only, no
repeat check on Y and N, on Pause and on Controls, and `.some(JustDown)` put back. The whole PR stays
within 1 extra CI minute (about 12 s is used).

### H3. Docs and spec sync (code #1, #7, perf #1, privacy #1)

Owner: architect. Files: `docs/`.

- [x] Done with this triage: the data flow sentence in privacy.md (privacy #1), the ADR sentence that
      said privacy.md doesn't change, and the stale `menuKeys` item in docs/STATUS.md (code #7).
- [x] After H1 and H2: the key repeat sentence in controls.md gains its one exception, arrows on the
      Controls screen (code #1). The ADR's backdrop and journey 1 say Desert only (perf #1). The ADR's
      journey list matches H2. The user's answer to code #3 goes in game-design.md.

Acceptance: `/spec-sync` reports nothing for this PR. The main session changes the `game-rules` and
`codebase-overview` skills (step C3).

## FIX LATER

In docs/STATUS.md. The reviewers didn't raise these. All were found by reading the code, and all are
older than this PR.

- **Held keys in puzzles.** `PuzzleScene` acts on key repeats, so Space held through a jump into the
  totem can answer a riddle, and D held while walking can guess the letter D. A wrong answer costs a
  segment. It is worth its own small `fix` PR soon, with a journey. It is left out here because it
  changes a scene this PR doesn't touch.
- **Pause key held to resume.** `GameScene` resets its keys on resume, so a pause key held past the
  browser's repeat delay pauses the game again. After H1 it stays paused, where today it flickers.
  Fix it in `ActionKeys` and the Esc check, with unit tests.

## WON'T FIX

- **Tests #6, second half (NEW GAME after leaving the final select).** `SelectScene.init` sets the
  hero, the step and `confirmReady` from the mode on every visit, and existing journeys check the new
  game screen. The delay restarting is covered in H2.
