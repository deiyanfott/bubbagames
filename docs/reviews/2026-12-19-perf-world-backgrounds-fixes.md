# Fix list: per-world backgrounds (2026-12-19)

Triage of the review of `perf/world-backgrounds` (B1, uncommitted on the branch at review time,
base `a15a4a5`). Design: ADR 0013 (B1 build brief) and ADR 0012 decision 5.

8 FIX NOW, 2 FIX LATER, 4 REJECT. Security and performance PASS. Code, test quality and privacy
CONCERNS. No privacy or security FAIL.

Finding ids refer to the review: code #n, perf #n, tests #n, privacy #n. Fix ids are P1 to P8.
Order: game-dev does P5 and P6 first. test-writer does P1 to P4 in parallel, but writes the P4
partial-redraw test against P5's behaviour. game-dev does P7 last, on the final code, because the
figures go in the PR description and ADR 0013. Journeys follow the testing rule: no
`scene.start`, use `waitForScene` and named wait constants from `tests/e2e/helpers.ts`, and every
journey stands alone. No coverage threshold may go down.

State (2026-12-19): P1 to P8 done. test-writer and game-dev reported P1 to P7 with all checks
green. The architect finished P8 with the B1e figures. P7 confirmed 581,958 px at Cloud Palace
level 1 and found a higher peak, 609,398 px. `SHARED_ART_PIXELS` stays 640,154 (ADR 0013
decision 6), so test-writer has no follow-up.

## Questions for the user

None. Everything in the review is settled by ADR 0012, ADR 0013 or this triage (see Decisions).

## FIX NOW

### P1. Desert to Tundra journey, and one copy of each boss journey (code #1, #2, tests #1, #3)

- Owner: test-writer
- Files: `tests/e2e/helpers.ts`, `tests/e2e/levels.spec.ts`, `tests/e2e/world-art.spec.ts`
- Fix: move `defeatBoss` and `waitForMap` into `helpers.ts` with TSDoc. Add `expectArt` before
  and after the world change inside the two existing journeys in `levels.spec.ts` ('beating the
  Tundra boss moves on to the Cloud Palace' and the Storm King journey). Delete the two copies in
  `world-art.spec.ts` (Tundra to Cloud, Storm King to Coral). Add a new journey in
  `levels.spec.ts`: `?map=desert&level=6`, `defeatBoss`, `waitForMap('tundra')`, then
  `expectArt(worldKeys('tundra'))` and check the last `world art` log entry is
  `{ maps: 'tundra', drawn: 3, removed: 3 }`. That is the acceptance test the ADR 0012 B1 row
  names, and the only world change between two `MENU_WORLDS`.
- Check: `pnpm test:e2e` passes. `world-art.spec.ts` has no boss journey left, and grep finds
  `defeatBoss` defined only in `helpers.ts`. The Desert journey fails if `useWorldBackgrounds`
  keeps the Desert layers (try once by hand, then revert).

### P2. `missingTextures` catches cards and freed textures (code #3, tests #2)

- Owner: test-writer
- Files: `tests/e2e/helpers.ts`
- Fix: recurse into `Container.list`, so the hero cards on the new-game Select are checked.
  Also report any object whose `texture.key` is no longer in `textures.exists()`, which is the
  "background freed while still shown" case (the object keeps its old key, not `__MISSING`).
  Each entry names the scene key, the object type and the texture key, and the TSDoc says so.
- Check: the existing journeys pass. A throwaway check (by hand, then reverted) that removes
  `bg_desert_sky` while the Title shows it makes `missingTextures` report it.

### P3. Journey gaps for each caller and the edge cases (tests #4, #5, #6, #8)

- Owner: test-writer
- Files: `tests/e2e/world-art.spec.ts`
- Fix:
  - tests #4: in the CONTINUE and Victory journeys, assert one `world art` entry per scene start
    and its deltas. From a fresh load, Title gives `{ maps: 'desert,tundra', drawn: 6,
removed: 0 }`, then CONTINUE into a coral save gives `{ maps: 'coral', drawn: 3,
removed: 6 }`.
  - tests #5: before starting a coral level from the Title, keep a reference in the page to the
    source canvas of `bg_desert_sky` (through dev `window.__game`). After the level starts,
    check its `width` and `height` are 0. A documented set-up shortcut.
  - tests #6: on a reef level, lose a life with lives above 1 (`loseLife`), wait for the
    respawn, then `expectArt(worldKeys('coral'))` and check no new `world art` entry has
    `drawn` above 0.
  - tests #8: in the Title pixel test, also assert `shared <= SHARED_ART_PIXELS`.
- Check: the new assertions pass on all shards. The tests #5 check fails if the zeroing in
  `removeBackground` is removed (try once by hand, then revert).

### P4. Unit test edges and test comments (tests #7, code #4 test part, code #8)

- Owner: test-writer
- Files: `src/art.test.ts`, `tests/e2e/world-art.spec.ts` (comment only)
- Fix:
  - Replace the `'forest'` literal with an unknown id cast with a comment (for example
    `'nowhere' as MapId`), so the test doesn't break when Mossvine Wilds adds its drawer. The
    test that every map in `MAP_ORDER` draws three layers stays: it is the guard the security
    lens asks to keep for F1.
  - `useWorldBackgrounds(scene, [])` removes every `bg_` key. `['coral', 'coral']` draws 3.
  - After P5: with one coral layer removed by hand, a call for `['coral']` reports `drawn: 3`,
    `removed: 2` and leaves the two old canvases zeroed.
  - code #8: a one-line comment on the top-level `await import('./art')` saying why it isn't a
    static import (the fake canvas must be installed first), or a static import if nothing
    depends on the order.
  - The `SHARED_ART_PIXELS` comment says the figure was measured on this branch (not on main),
    names ADR 0013 decision 6, and keeps 640,154 unless P7 reports a different figure.
- Check: `pnpm test:coverage` passes with no threshold lowered.

### P5. Freeing on a partial redraw and the small drawing canvas (code #4, perf #3)

- Owner: game-dev
- Files: `src/art.ts`
- Fix: in `useWorldBackgrounds`, when a kept map has some layers missing, remove its remaining
  layers through `removeBackground` (so their canvases are zeroed) before its drawer runs, and
  count `drawn` as the layers the drawer made (3 per drawer call). In `pixelCanvas`, set
  `small.c.width` and `small.c.height` to 0 after `drawImage`, with a comment linking ADR 0013
  decision 2 (already worded in the ADR).
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass, including the P4 partial-redraw test.

### P6. art.ts clean-ups (code #5, #6, #7, #12)

- Owner: game-dev
- Files: `src/art.ts`
- Fix:
  - code #5: move `bands` (with `aw` and `ah`) to module level and use it from both drawers.
  - code #6: the file header says shared art is drawn at boot and backgrounds per world through
    `useWorldBackgrounds` (ADR 0013).
  - code #7: throw an `Error` naming the key if `textures.create` returns null, in place of the
    optional chain.
  - code #12: the `MENU_WORLDS` TSDoc names the Controls screen too. The `removeBackground` doc
    gives the Safari reason and links ADR 0013 decision 2.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. Grep finds no `texture?.add` and no
  "All game art is generated at boot" in `src/art.ts`.

### P7. B1e figures for the PR description (perf #1, #2)

- Owner: game-dev
- Files: none in the repo (the PR description). The scratch measurements are in
  /private/tmp/claude-501/s/782023204101/scratchpad/b1-measurements.md.
- Fix:
  - perf #1: on the branch, read the Title's first `world art` ms (Desert and Tundra drawn cold)
    from the log in the same five loads, and report boot as `boot art` plus that figure, with the
    median and range. The headline "284 to 50 ms" must not go into the PR or the ADR as it is.
  - perf #2: add the Title after a reef level (6 layers redrawn), median of 5.
  - Recheck the `main` column before it is quoted. Twelve 960 by 540 layers are 6,220,800 px,
    but the table gives 4,665,600 px for them and 5,186,327 px for every texture on main. It
    also gives 121 textures on main against 138 on the branch, though the branch holds 6 fewer
    layers. Either the script filtered main differently or the labels are wrong. Say which.
  - Confirm the shared art figure: the largest non-background pixel count in a level on the
    branch after P5 and P6 (the scratch file gives 573,723 to 581,856 at level 3, and the test
    measured 581,958 at Cloud level 1). Also give the Title's non-background count (about
    603,536 from the scratch figures), which P3 now bounds by the same budget.
- Check: the PR description holds the boot sum, each world's draw ms, the Title after reef,
  corrected main figures, pixel counts and the heap result. If the largest level figure is not
  581,958, tell test-writer and the architect: `SHARED_ART_PIXELS` becomes that figure times 1.1,
  rounded up, and ADR 0013 decision 6 changes to match.

### P8. Spec, privacy, ADR and STATUS updates (code #9, #10, privacy #1, perf #1 wording)

- Owner: architect (done in this triage, except the last bullet)
- Files: `docs/spec/game-design.md`, `docs/spec/privacy.md`,
  `docs/decisions/0013-per-world-assets-and-budgets.md`, `docs/STATUS.md`
- Done:
  - privacy #1: privacy.md "What a log entry may hold" lists art timing: whole milliseconds from
    `performance.now()`, texture count, map ids kept, layers drawn or removed, and never finer
    timings or other performance or memory APIs.
  - code #9: the game-design.md texture paragraph is rewritten in the present tense for B1.
  - code #10: STATUS ticks B1a to B1c and the phaser.md update, drops phaser.md from "After the
    merge", lists P1 to P8 and rewraps the long lines (lines 8, 75 and 78 to 93 before the
    edit). The game-design.md line the review names is a table row, which Prettier formats.
  - ADR 0013: decision 2 covers the small canvas and the partial redraw (P5). Decision 6 gives
    the shared art figure (581,958 px) and budget (640,154 px), and its check now covers the
    Title. The B1e row says boot includes the Title's first `world art` and asks for the Title
    after a reef level. The "After B1 merges" paragraph no longer gives phaser.md to the main
    session.
- Done after P7: ADR 0013 has a B1 results section with the final figures, and decision 6
  keeps 640,154 px with the peak (609,398 px at Coral Reef level 6 with the Penguin) and the
  reason. game-design.md and STATUS quote the same figures. The earlier main column (284 ms,
  4,665,600 px, 5,186,327 px, 121 textures) came from a stale pre-reef `main` and is quoted
  nowhere.
- Check: `/spec-sync` after P1 to P7 finds no drift on these points. Grep finds no "Every
  texture is drawn at boot" in `docs/spec`.

## Decisions

- code #11 (F7 to F14 moved into the Mossvine Wilds build in ADR 0012 and STATUS): a note in the
  PR description is enough, no split. The user asked for the move in the same turn as starting
  B1, it is docs only, it touches none of the B1 files' code paths, and reverting either part
  later doesn't need the other. A separate PR would cost another CI run for a few lines of
  docs. The PR description says it is bundled at the user's request, and the squash commit body
  repeats it, so `git log` on `main` shows why ADR 0012 changed in a `perf` commit.
- Shared art budget: 640,154 px (581,958 measured on the branch plus 10%, rounded up). It is
  measured on the branch, not on main, because after B1 shared art is what boot draws plus the
  per-world sprites W1 has not moved yet, and main still holds every background. P7 confirmed
  581,958 at Cloud Palace level 1 but found boss levels peak at 609,398 and the Title after a
  level at 618,584. The budget still covers both, so it stays (ADR 0013 decision 6 gives the
  options). Confirmed, no constant change.
- tests #2 (removed-while-shown): fixed now in P2, not at W1. B1 is the change that frees
  textures, so this is when the helper must catch a freed texture still on screen.
- perf #3: fixed now in P5. It is one line in `pixelCanvas`, which boot and the world drawers
  both use, so W1 gains nothing by waiting.

## FIX LATER (added to docs/STATUS.md)

| Id                         | Finding                                                                                            | Where it goes                                            |
| -------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| privacy #2                 | A map id in the "no background drawer" error message                                               | W1: `useWorldArt` takes typed ids only, or validates     |
| security note (no finding) | Adding `forest` to `MAP_ORDER` before it has a drawer makes a stored forest save throw on CONTINUE | F1: add the drawer in the same change, keep the B1c test |

## REJECT

- perf #4: the GPU texture and canvas are freed. The leftover `glTextureUnits` pointer holds tens
  of bytes and no pixels, and clears when another texture binds to that unit.
- perf #5: a confirmation, not a finding. Removal runs before drawing and scene order is safe.
- code #11 split: see Decisions. A PR description note and the squash commit body cover it.
- game-design.md line 404 wrap (part of code #10): it is a Markdown table row, and Prettier sets
  table width.
