# Fix list: map select and the version 2 save (2026-12-22)

Triage of the review of `feat/map-select` (PR #41, ADR 0014 PR A) at ef3a764, against `main`.
Design: docs/spec/game-design.md (Map select), docs/spec/controls.md (Map select),
docs/spec/privacy.md (Progress version 2) and the PR A build plan in ADR 0014.

6 FIX NOW (M1 to M6), one spec sync batch (M7), 5 FIX LATER, 4 REJECT. Security PASS. Code,
performance, test quality and privacy CONCERNS. No privacy or security FAIL. pen-tester was not
run, by the user's choice for this PR. It runs in the container at B8.

Finding ids refer to the review: code #n, sec #n, perf #n, tests #n, privacy #n. Duplicates are
merged: the cleared list in storage (code #1, perf #2), the CONTINUE label (code #2, tests #7),
the shard times (perf #3, tests #9) and the privacy.md drift (code #8, sec #1, sec #2,
privacy #1 to #3).

Order: game-dev does M1 first, then M2 to M4 (M4 waits for the answer to question 2). test-writer
does M5 after M1 to M4 and M6 at any time. `/spec-sync` (M7) runs last, because M1 changes when
the save is read. No coverage threshold may go down.

## Questions for the user

1. code #9: CONTINUE uses the difficulty shown on the Title, not the one in the save. The Title
   starts with the saved difficulty, so this only differs when the player changes it before
   CONTINUE. This was already how resuming a level worked before this PR. ADR 0014 says "a run
   keeps its difficulty until a new game", which the code doesn't follow. **Recommendation: keep
   the code and change the wording** to "a run keeps its difficulty unless the player changes it
   on the Title before CONTINUE". The selector is on screen with the saved value, so ignoring a
   visible change would look like a bug, and a child stuck on hard can drop to easy without losing
   their cleared worlds. The new difficulty is written to the save at the next level start. If
   the user agrees, the architect amends ADR 0014 decision 2 and game-design.md (Map select,
   Difficulty) and no code changes. If the user wants the save's difficulty to win, game-dev uses
   `save.difficulty` in both CONTINUE branches and the Title hides or disables the selector while
   CONTINUE is selected (an M3 addition).
2. code #4: after Game Over, MAP SELECT keeps the score but TRY AGAIN resets it to 0.
   game-design.md says the score carries on through the session, without saying what Game Over
   does to it. **Recommendation: Game Over resets the score to 0 on every choice.** Losing the
   score is the usual cost of a Game Over, it matches TRY AGAIN as it worked before this PR, and
   the score is never saved, so CONTINUE already starts at 0. The architect then adds "Game Over
   resets the score" to the Lives row in game-design.md, and game-dev passes 0 from MAP SELECT
   (M4). If the user prefers the score to carry through Game Over, TRY AGAIN passes the score
   instead.

## FIX NOW

### M1. Keep the cleared list in scene data (code #1, perf #2)

- Owner: game-dev
- Files: `src/scenes/GameScene.ts`, `src/scenes/MapSelectScene.ts`, `src/scenes/MenuScenes.ts`,
  `src/main.ts` only if a shared type lives there
- Why now: with storage blocked, privacy.md says the game still plays for the visit. Today every
  boss win reads `[]` from storage and adds one world, so the list never passes 1 and Victory
  can't be reached in that visit.
- Fix: `cleared` travels in the scene data that MapSelect, Game and GameOver already pass to each
  other, the way `score` does. Storage is read only by the Title (CONTINUE, the label, RESET
  PROGRESS) and by a dev URL start, which starts with the saved list or `[]`. Boss end computes
  `addCleared(data.cleared, map)` and checks `allCleared` on that value, then writes the save.
  The level start writes the save from scene data and no longer calls `loadProgress()`. Remove the
  extra save in `MapSelectScene.start()` if the level start already writes the same position.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. Grep shows no `loadProgress` in
  `GameScene.ts` outside the dev URL start, and none in `MapSelectScene.ts` or the GameOver scene.
  The M5 blocked-storage journey passes.

### M2. A blocked v1 removal never loses a v2 save (tests #1, privacy note on `migrate`)

- Owner: game-dev
- Files: `src/save.ts`, `src/save.test.ts`
- Fix: move the leftover `removeItem(KEY_V1)` out of the read `try` into its own `try` that logs
  `storage blocked` with `op: 'remove'` and still returns the v2 save. In `migrate`, a failed v1
  removal logs `op: 'remove'`, not `'write'`.
- Check: unit test "still returns the v2 save when removing the leftover v1 key is blocked" (both
  keys seeded, `removeItem` throws, the v2 Progress comes back, one `storage blocked` entry with
  `op: 'remove'`). A unit test for the `migrate` removal label. `src/save.ts` stays at 100% on all
  four measures.

### M3. Title and Game Over menu fixes (code #2, #3)

- Owner: game-dev
- Files: `src/scenes/MenuScenes.ts`
- Fix:
  - code #2: when `save.map` is null the CONTINUE label reads `CONTINUE  (MAP SELECT, <hero>)`.
    Remove the stale A2 comment above it. A save with a level keeps today's label.
  - code #3: in touch mode, the Game Over tap button that matches `index` is highlighted the way
    the keyboard rows are, so a physical keyboard's Up and Down show what Enter will pick.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. The M5 label assert passes. A
  phone-landscape screenshot of Game Over after one Down press shows MAP SELECT highlighted.

### M4. Small code tidy-ups (code #4 code side, #5, #6, #7, perf #1)

- Owner: game-dev
- Files: `src/save.ts`, `src/game/map-select.ts`, `src/game/map-select.test.ts`,
  `src/scenes/MapSelectScene.ts`, `src/scenes/MenuScenes.ts`
- Fix:
  - perf #1: in `'return'` mode map select calls `useWorldArt(this, ['desert'])`, not
    `MENU_WORLDS`. `'new'` mode is unchanged. The Title already redraws its own menu worlds.
  - code #4: apply the user's answer to question 2 to both Game Over choices (recommended: MAP
    SELECT passes score 0, like TRY AGAIN).
  - code #5: narrow inline in `parse` (`if (isMapId(p.map) && isLevel(p.level))`) and drop both
    casts.
  - code #6: a one-line TSDoc on `CardMove`. Remove the `'king'` branch and parameter type from
    `gameOverChoices`. PR B adds it with `'king'` in `MapId` (B1). No dead code in PR A.
  - code #7: rename `data2` to `run`, with a comment that `init` always sets it.
- Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. The dev texture check passes on map
  select in both modes. The M5 art assert after a boss win passes.

### M5. Journeys and asserts for the new flow (tests #2, #5, #7, #8, code #1 and #4 test side)

- Owner: test-writer, after M1 to M4
- Files: `tests/e2e/map-select.spec.ts`, `tests/e2e/touch-map-select.spec.ts`,
  `tests/e2e/levels.spec.ts`, `tests/e2e/helpers.ts`
- Fix:
  - tests #2: beat a boss with a known score, start another world from map select, expect
    `gameSnapshot().score` unchanged and lives 3.
  - code #1: with `localStorage.setItem` and `getItem` made to throw (an init script), beat two
    bosses in one visit and expect map select to show both CLEARED. Seed the in-memory list
    through the dev hook as a labelled set-up shortcut if beating two bosses is too slow.
  - code #4: one Game Over journey expects the score the user chose (question 2) after MAP SELECT
    and after TRY AGAIN.
  - tests #7: the "CONTINUE from a map select save" journey asserts the Title row reads
    `CONTINUE  (MAP SELECT, <hero>)`.
  - tests #8: "picking Coral Reef" checks a `scene` `map select` log entry with `map: 'coral'`.
  - tests #5: the Storm King journey goes on to `startWorld(page, 'coral')` and
    `expectArt(bgKeys('coral'))`, which also covers the M4 art change after a boss win.
- Frame rate: wait on log entries and game state with `polling: 'raf'`, limits at least 4x the 60
  fps game time.
- Check: the new and changed journeys pass with `--repeat-each=3`. Putting the
  `loadProgress()` read back at boss end makes the blocked-storage journey fail (once by hand,
  then revert). Total shard time grows by at most 1 minute over 28.8 min. Report the shard times.

### M6. Save unit test tightenings (tests #3, #4)

- Owner: test-writer
- Files: `src/save.test.ts`
- Fix:
  - tests #3: "still returns the save when the write of v2 is blocked" also expects the v1 key
    kept and a `storage blocked` entry with `op: 'write'`.
  - tests #4: "migrates only once" expects the v1 key gone after the first load and no second
    `save migrated` entry after the second load.
- Check: `pnpm test` passes. Each new assert fails once by hand (keep v1 removal off, then the
  blocked-write log off), then revert.

### M7. Spec drift, for `/spec-sync` (code #8, sec #1, sec #2, privacy #1 to #3, STATUS)

- Owner: `/spec-sync` in A5, after M1 to M4 merge into the branch. Not a builder task.
- Files: `docs/spec/privacy.md`, `docs/spec/game-design.md`, `docs/spec/controls.md`,
  `docs/STATUS.md`
- Fix:
  - privacy #1, sec #1: the inventory row names `bubbagames.biomebound.v2` as the progress key,
    with v1 read once for migration and then removed. Drop "not built yet" and "When it is built".
  - privacy #2: Reset Progress removes the v2 key and any leftover v1 key.
  - sec #2: "Written when" and "Read when" match the code after M1 (the Title, boss end, level
    start, Game Over MAP SELECT, and migration).
  - code #8, privacy #3: rewrite the `save migrated` fragment as a full sentence. The game-state
    log bullet names the cleared count, the map select mode, the Game Over choice and `select`
    with level `0` for a save on map select.
  - game-design.md line 149: "designed, not built" becomes built in PR A (King Karrot still PR B).
    Apply question 1 and 2 answers to the Difficulty and Lives rows.
  - controls.md lines 42, 47 and 118: drop "not built yet" for map select and Game Over. King
    Karrot's arena lines stay marked as PR B.
  - STATUS: game code 58.50 kB gzip, total 465.46 of 511 kB.
- Check: `/spec-sync` reports no drift on these points.

### M8. Local journey runs leave the production server running (user request, 2026-12-22)

- Owner: qa-tester, after M5 and M6 are committed.
- Found in the session, not by a lens: an agent's journey run was wrapped in `timeout`, which
  killed Playwright before it could stop its web servers. `serve-dist.mjs` on port 4173 was
  left orphaned for about 10 hours, held the background task's output open, and was reused by
  later runs (`reuseExistingServer: !process.env.CI`). A reused 4173 server also skips
  `pnpm build`, so the local `production` project tests whatever `dist/` holds.
- Files: `playwright.config.ts`, `.claude/rules/testing.md`
- Fix:
  - The 4173 web server never reuses an existing server, so every local run builds and serves
    fresh, and a leftover fails the run with "port in use". Port 5173 keeps reuse so
    `pnpm dev` can run alongside.
  - testing.md (Journeys) says to limit a run with Playwright's `--global-timeout`, not a shell
    `timeout` or a kill, so Playwright always stops its servers.
- Check: `pnpm test:e2e --project=production` passes twice in a row and no `serve-dist.mjs` or
  vite process is left afterwards. With a server started by hand on 4173, the run fails with a
  port-in-use error.

### M9. Remove the unreachable branches (user decision, 2026-12-22)

- Owner: game-dev.
- Found when M4 removed two covered branches and global branch coverage fell to 99.38%, under the
  99.39% threshold. The four uncovered branches cannot be reached, so no test can cover them:
  `src/game/level.ts` line 423 (`end > segStart` in `closeSeg`, always true because the next
  feature starts at least 3 tiles after the previous segment ends), `src/diag.ts` line 338
  (`room > 0`, 10 status lines plus at most 8 watchdog lines never fill 24) and lines 360 and 454
  (`?? 'unknown'` and `?? ''` after `split(...).pop()`, which always returns a string).
- Fix: remove the guards and rewrite the fallbacks so they have no branch and the same
  behaviour. If removing a guard depends on an invariant, say so in a short comment. Then raise
  the global branch threshold in `vitest.config.ts` to the new value (100 if every branch is
  covered), so any new uncovered branch fails the run straight away.
- Check: `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage` pass. The level generation and diag
  unit tests pass unchanged.

## Not on this list

- privacy #4 and the `game-rules` skill (rules 3 and 8): the main session updates both skills at
  A5, as the build plan says.
- `codebase-overview`: the architect updates it at A5 for `MapSelectScene.ts` and
  `src/game/map-select.ts`.

## Decisions

- code #1 is fixed in this PR, not deferred. It is the only finding that changes what a player
  can reach, and PR B builds King Karrot on the same `cleared` flow, so fixing it later means
  fixing it twice.
- perf #2 is merged into M1: once `cleared` is in scene data, the level start has no reason to
  read storage.
- Bundle (perf #4): 58.50 kB of 63 kB leaves 4.5 kB, enough for these fixes. PR B raises the
  budget at B6 with `pnpm check:bundle --write`, as ADR 0013 decision 6 allows. Nothing to do now.

## FIX LATER (added to docs/STATUS.md)

| Id                | Finding                                                       | Where it goes                                          |
| ----------------- | ------------------------------------------------------------- | ------------------------------------------------------ |
| perf #3, tests #9 | Slowest e2e shard went from about 7 to 9.0 min                | PR B, before B5: rebalance the shards                  |
| tests #6          | No journey for Victory after a sixth clear that isn't candy   | PR B, B5: the King Karrot trigger after a Desert clear |
| privacy note king | `parse` accepts only `MAP_ORDER` maps, not a King Karrot save | PR B, B1 (already in its task)                         |
| pen test          | pen-tester not run for PR A (user's choice)                   | PR B, B8 in the container                              |
| bundle (perf #4)  | 4.5 kB left under the game-code budget                        | PR B, B6 `pnpm check:bundle --write`                   |

## REJECT

- code #1 and perf #2 as separate items: merged into M1.
- code #2 and tests #7 as separate items: merged into M3 and M5.
- code #8 and privacy #3 as separate items: merged into M7.
- perf #3 and tests #9 as separate items: one FIX LATER row.
