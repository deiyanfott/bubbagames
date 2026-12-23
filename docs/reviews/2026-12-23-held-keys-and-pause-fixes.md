# Fix list: held keys, pause and unsaved bindings (2026-12-23)

Triage of docs/reviews/2026-12-23-held-keys-and-pause.md (PR #45, `fix/held-keys-and-pause` at
bbe8f1d). Plan: docs/STATUS.md (Held keys, pause and blocked storage).

Of 13 findings, 9 are FIX NOW, 1 is FIX LATER and 3 are WON'T FIX. Security, performance, test quality
and privacy PASS. Code quality CONCERNS, for code #1.

Ids refer to the report: code #n, sec #n, perf #n, tests #n, privacy #n. Each was checked by reading the
code. Nothing was run for the triage. The local journey run and CI finished later and passed, so they
add nothing. The user approved the whole list on 2026-12-23.

Order: J1, then J2, then J4. J3 is done with this triage. J1 changes `src/` files that aren't tests and
the README, and J2 only tests. No coverage threshold may go down.

## Outcome (2026-12-23)

The sections below keep the original brief.

- J1 (18a6a2b) and J2 (351539e) are done. Every break listed in J2 failed a test.
- Unit tests: 1189 passed, coverage 100%.
- Local journeys: the changed ones with `--repeat-each=3` (12 of 12 passed) and at 66 ms a frame (4 of 4
  passed), and a regression run (74 passed, 3 skipped). J2 adds about 4 s, inside the 10 s limit.
- J4 is done. `/spec-sync` found nothing from this PR. It found older gaps in controls.md, privacy.md and
  game-design.md, which are fixed in this PR as docs edits only.
- CI on these commits was still running when this was written.

## FIX NOW

### J1. Quit key, key check and doc comments (code #1, #3, sec #1, comment part of code #2)

Owner: `game-dev`. Files: `src/controls.ts`, `src/scenes/MenuScenes.ts`, `README.md`.

1. **Quit key (code #1).** Add a pure, exported `pauseQuitKey(b: Bindings): number` to
   `src/controls.ts`. It returns the first of X, Backspace, Z, C and V that is bound to neither `pause`
   nor `mute`.
   - Those two actions have four slots between them, so one of the five is always free. Say so in a
     comment. Take the first item of a filtered list, so there is no fallback branch that a test can't
     reach.
   - It reads the loaded bindings, so ones already saved are covered. Nothing is refused or changed.
   - None of the five is in `RESERVED`. The Pause screen reads only the pause keys, the sound keys, Esc
     and the quit key, so nothing else there can clash. None of the five is a default game key, and
     all of them are on small tablet keyboards, unlike Delete, Home and End.
2. **Pause hint (code #1).** `PauseScene` uses `pauseQuitKey`. The keyboard hint names the key: `X`,
   `BACKSPACE` as today (not the short `BKSP` from `keyName`), `Z`, `C` or `V`, then
   ` - QUIT TO TITLE`. Touch mode still shows no hint.
3. **Key check (sec #1).** One helper decides whether a value is a key code from 1 to 511, and both
   `loadBindings` and `assignKey` use it. `assignKey` checks it first and returns
   `That key can't be used`, changing nothing. The message has no key name, because `KEY 0` means
   nothing to a player. This matters with working storage too: today such a key looks bound, then
   disappears on the next load. `loadBindings` accepts and logs exactly what it does now.
4. **Doc comments (code #3).** One or two TSDoc sentences each. `loadBindings`: returns a copy, and the
   copy kept for this visit wins over storage. `saveBindings`: if the browser won't save, the bindings
   still last until the page is reloaded. `resetBindings`: the same for a reset.
5. **Comment on `visitBindings` (code #2).** Say that it covers failed writes and removals only, not a
   read that fails after a write worked.
6. **README.** The Pause row says which key quits, matching controls.md.

Acceptance: `pnpm typecheck`, `pnpm lint` and the existing unit tests pass, and `pnpm check:bundle` after a
build passes with the budget unchanged. Coverage may be short until J2. By hand on the dev server: bind
Pause to X and Backspace, and Backspace resumes, Z quits and the hint says `Z - QUIT TO TITLE`.

### J2. Tests (tests #1, #2, #4, and tests for J1)

Owner: `test-writer`, after J1. Files: `src/controls.test.ts`, `tests/e2e/menus.spec.ts`,
`tests/e2e/levels.spec.ts`.

1. **Unit, quit key.** X with the default bindings. Backspace when X is a pause key, and when X is a sound
   key. Z when X and Backspace are both taken, on one action and split over the two. V when the first
   four are taken. A key bound to another action, such as jump, doesn't count. One case reads its
   bindings from storage.
2. **Unit, key check.** `assignKey` refuses 0, 512 and a fraction with `That key can't be used` and leaves
   the bindings unchanged. It accepts 1 and 511.
3. **Unit, key-up (tests #2).** Give `FakeKey` an `up()` that matches Phaser's `onUp`. For pause and for
   sound: a repeat is not a press, then release and press counts once.
4. **Gold prompt (tests #1).** Extend "NO keeps the current hero" in `menus.spec.ts`. Hold N through the
   answer until Game is active, send repeats with `waitFrames`, and the sound is still on. Release N,
   press it again, and the sound is off.
5. **Repeats arrive (tests #4).** In `levels.spec.ts`, count `keydown` events with `repeat` true while
   Puzzle is active, and expect more than 0 before checking that nothing changed, in the riddle and
   hangman journeys.
6. **Quit key, one new journey in `menus.spec.ts` (code #1).** With Pause saved as X and Backspace, the
   hint ends in `Z - QUIT TO TITLE`, Backspace resumes the level and it is still running, then X pauses
   and Z quits to the Title. The touch journey stays as it is and still covers quitting with Backspace.

Acceptance: `pnpm test:coverage` stays at 100%. The changed journeys pass with `--repeat-each=3` and at
`E2E_FRAME_MS=66`, with no fixed waits and at most 10 s added. Each of these breaks fails a test once by
hand, then is reverted: the old X or Backspace choice, no key check in `assignKey`, `freshKey` removed
from sound, and no repeats sent in the puzzle journeys.

### J3. Docs (privacy #1, #2, #3, and the rules in J1)

Owner: architect. Files: `docs/`. Done with this triage.

- [x] privacy.md: the key bindings are removed when the controls are reset (privacy #2). Bindings the
      browser won't save, and a reset it blocks, last until the page is reloaded or a later save or reset
      works (privacy #1 and #3).
- [x] controls.md: the quit key rule, the refused key message, and what a blocked reset does.
- [x] docs/STATUS.md: these steps and the later items.

The on-screen message `Controls reset to the defaults` stays (the optional part of privacy #1). It is true
for the visit. The old keys could come back only if removal fails while reading works. Full storage
doesn't stop a removal, and when storage is fully blocked there are no old keys to read.

### J4. Close

Owner: main session. Run `/spec-sync` after J1 and J2.

Acceptance: it reports nothing for this PR.

## FIX LATER

In docs/STATUS.md.

- **Tests #3, nine specs ignore `E2E_FRAME_MS`.** A test-only PR of its own. The better fix is a shared
  Playwright fixture that every gameplay and touch spec imports, so a new spec can't miss it. That
  touches every spec, and journeys that have never run on slow frames may fail for reasons that have
  nothing to do with this PR.

## WON'T FIX

- **Code #2, reads fail after a write worked.** Blocked storage normally fails for writes too, and then the
  memory copy is used. Covering this case needs a second copy with its own rules. J1 corrects the
  comment.
- **Tests #5, held keys on a brain teaser.** The repeat check runs before the puzzle kind is read, and
  teasers share the riddle's code, which has a journey.
- **Perf #1, shard 1 time.** The last full runs took 14.2, 9.4 and 11.4 min, and ADR 0014 asks for another
  look only after two runs in a row over 12 min. Keep watching. The outdated 6.6 min comment in
  `.github/workflows/ci.yml` is in docs/STATUS.md for the next CI change.
