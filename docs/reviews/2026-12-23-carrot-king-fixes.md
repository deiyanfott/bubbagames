# Fix list: King Karrot (2026-12-23)

Triage of the review of `feat/carrot-king` (PR #42, ADR 0014 PR B) at b13cc71, against `main`.
Design: docs/spec/game-design.md (King Karrot, Paused time), docs/spec/privacy.md and the PR B build
plan in ADR 0014.

6 FIX NOW (K1 to K5 in this PR, K6 in its own `ci/` PR), one spec sync batch (K7), 9 FIX LATER, 5
REJECT, 2 questions. Performance, privacy and penetration test PASS. Code, security and test
quality CONCERNS. No privacy or security FAIL.

Finding ids refer to the review: code #n, sec #n, perf #n, tests #n, privacy #n. Each accepted
finding was checked by reading the code. Nothing was run. Duplicates are merged: the hip shake
(code #1, tests #1) and the guard exemption (sec #1, sec #2, tests #14, and the notes in the code
and privacy reports).

The user has played and accepted the fight. No item here changes difficulty, timing or power-up
rules beyond restoring the written stun rule (K1).

Order: game-dev does K1 and K3 together. test-writer does K4 after K1, then K5. The main session
does K2 at any time, after the answer to question 1. K6 is a separate branch and blocks nothing.
K7 runs last, when the user types `/spec-sync`. No coverage threshold may go down.

## Outcome (2026-12-23)

The sections below keep the original brief. What differs from it:

- Question 1: the user chose to remove the exemption. Question 2: the mini Pirate Queen's aim stays
  as it is.
- K1 (7068d7f), K2 (435e30f), K3 (d97ecdb) and K4 (c6ea4e5) are done as written.
- K5 (58d3751, fed03d4) is done, with the lost-life journey redesigned. Its brief assumed that the
  1300 ms death timer ends before the first root is due. That holds only near 60 fps, and the
  journey failed on CI (run 51200551646). `delayedCall` counts Phaser's smoothed frame delta, while
  boss moves use the frame timestamp. The journey now lines the roots up just before the respawn, so
  it doesn't depend on frame rate. The rainbow journey was changed for the same reason. Set
  `E2E_FRAME_MS` (`tests/e2e/helpers.ts`) to run journeys at a low frame rate.
- K6 (f25053d) went into this PR at the user's request, not its own. Run 51206768743 passed all four
  shards with no retries, and the browser install took 6 to 9 s a shard. Courier New and monospace
  fall back to the same fonts with and without the Ubuntu packages. The temporary comparison is
  reverted (7f45c90). ADR 0011 has a note.
- Budget: the king and touch-king specs take 2.43 of the 3 min. Shards 1 to 4 took 8.1, 8.5, 8.6 and
  9.7 min in that run, so there is still no rebalance.
- K7 is done, with two more FIX LATER items in docs/STATUS.md: timers at low frame rates, and key
  bindings when storage is blocked. Both are older than this PR.

## Questions for the user

1. Guard hook (K2): remove the `scene.key` and `texture.key` exemption, or keep a narrow one?
   **Recommendation: remove it.** The reasons are in K2. The cost is that an inline command naming
   `this.texture.key` is blocked again, so such a script goes in a file first.
2. code #3: the mini Evil Pirate Queen aims from 20 px above her centre but fires from 10 px above
   it, so her bullets fly about 10 px lower than aimed. **Recommendation: leave it.** The fight was
   accepted with these bullets, and correcting the line changes how they are dodged. If the user
   wants it fixed, game-dev uses `this.y - 20 * this.sizeScale` in the angle too
   (`src/game/bosses.ts`, `shoot`), and the user plays her phase again. The full-size boss doesn't
   change either way.

## FIX NOW

### K1. A hip shake in his intro no longer stuns him (code #1, tests #1)

- Owner: game-dev, including the unit test
- Files: `src/game/bosses.ts`, `src/game/bosses.test.ts`
- Confirmed: Elfvis's special sets `stunnedUntil` to 900 ms ahead on any boss in range. The intro
  branch ignores it, but the check after it then holds his first volley. The volley's age keeps
  running, so after a long enough stun the carrots due by then leave on consecutive frames instead
  of 320 ms apart.
- Fix: set `this.stunnedUntil = 0` in `finishRise`, with a comment naming the spec rule. Don't
  change the special in `GameScene.ts`.
- World bosses keep today's behaviour. The spec gives them no such rule. Their intro sits behind
  the stun check, so a stun can only delay the first move, never bunch its shots. Only King Karrot
  calls `finishRise`.
- Check: a unit test with a fake host puts him in `intro` with `stunnedUntil` 900 ms past the end
  of the rise, updates past `RISE_MS`, and expects the first `babycarrot` on the next update and
  the second one a full gap later. It fails without the fix. A unit test is enough, because the
  special's own code doesn't change, and it adds no journey time. `pnpm typecheck`, `pnpm lint` and
  `pnpm test` pass.

### K2. Remove the Phaser key exemption from the guard (sec #1, sec #2, tests #14)

- Owner: main session, because builders are kept out of `.claude/`. The user approves the edit.
- Files: `.claude/hooks/guard.mjs`, `.claude/hooks/hooks.test.mjs`
- Confirmed: `PHASER_KEY_READ` applies to the whole Bash command, so every command in sec #1 and
  sec #2 passes. The older check blocked them.
- Why not a narrower rule:
  - `node -e` text alone isn't a safe boundary. In double quotes the shell still runs
    `node -e "$(cat scene.key)"`, and a script can read `'certs/prod scene.key'`.
  - Closing those means refusing `$`, backticks and backslashes in double quotes, any key name
    inside a JavaScript string, and anything after the script. What is left covers few real
    scripts.
  - Heredocs need more: the delimiter must be quoted, the hook must find where the text ends, and
    it must know that `node` and not `cat` or `sh` reads it. That is a small shell parser in a
    security check.
  - The exemption isn't needed. The guard checks the path of a Write, not its content, so a script
    that says `this.texture.key` can be written to a file in the scratchpad and run with
    `node <file>`. The guard also never matched `(s.scene.key)`, where a bracket comes first.
- Fix: delete `PHASER_KEY_READ`, its comment and `withoutPhaserKeys`, and test `SECRET_PATH` on
  `cmd` again. Add to the block message: "A script that reads a Phaser `key` property belongs in a
  file."
- Check: `pnpm test:hooks` passes with these changes:
  - Blocked: `cat scene.key`, `cat texture.key`, `cat server.scene.key`, `cat prod.scene.key`,
    `cat server.pem.scene.key`, `cat "certs/prod scene.key"`, `f=scene.key; cat certs/$f`,
    `cd certs && cat scene.key`, `f=scene.key; cat ${f/scene/server}` and
    `node -e "$(cat scene.key)"`.
  - The two allowed `node -e` cases go. In their place, a Write of a scratchpad script whose
    content has `this.texture.key` is allowed.
  - The existing blocked cases stay.
- If the user keeps an exemption (question 1): exempt only a command that is exactly `node -e` and
  one quoted script, with the refusals above and no heredocs. All the blocked cases still apply.

### K3. Put two comments back in place (code #2, #7)

- Owner: game-dev, with K1
- Files: `src/scenes/GameScene.ts`, `src/game/king.ts`
- Fix: move the "When pink ends" comment from `checkRainbowEnd` back above `checkPinkEnd`. Give
  `checkRainbowEnd` one line saying it logs the end of a rainbow in King Karrot's arena. Split the
  shared comment so `HERO_GAP_X_PX` and `HERO_GAP_Y_PX` each have their own TSDoc line.
- Check: `pnpm lint` and `pnpm format:check` pass. The diff in both files is comments only.

### K4. Unit tests for his moves and the mini bosses (tests #3, #4)

- Owner: test-writer, after K1
- Files: `src/game/bosses.test.ts`, and a fake host in `src/test-support/` if the file gets long
- Fix: drive the real `Boss.update` with a fake host that records `enemyShot` calls and advances
  the clock and `physicsSteps` together.
  - Queue: `BOSS_QUEUES.karrot` in exact order.
  - Volley: 3 carrots 320 ms apart on hard, 5 in rage.
  - Roots: 3 (5 in rage), each after its warning, with `noSolid`, a 24 by 70 hitbox and a 600 ms
    life. After `cancelPending`, none fire.
  - Charge: no speed during the 450 ms warning, then a stop at x 110 or `W` - 110, or on time.
  - Stomp: two `soilwave` shots, one each way, on landing.
  - Shield: one carrot every 3000 ms while a mini boss lives.
  - Minis, one table row each: over a full cycle each runs only its two moves, every shot key
    starts with `mini_`, and the count is right (2, or 6 orbs for the Driftlight Empress). The
    Storm King's bolts don't fire after `cancelPending`.
- Check: `pnpm test:coverage` passes. Each of these breaks fails a test once by hand, then revert:
  drop the `mini_` prefix in `shotKey`, remove `noSolid`, swap two moves in his queue.

### K5. Journeys for a lost life and the real end of the fight (tests #2, #3, #7, #11, part of #12)

- Owner: test-writer, after K4
- Files: `tests/e2e/king.spec.ts`, `tests/e2e/king-helpers.ts`, `tests/e2e/touch-king.spec.ts`,
  `tests/e2e/menus.spec.ts`, `tests/e2e/world-art.spec.ts`
- Save time first:
  - Merge the `menus.spec.ts` Victory journey into the `world-art.spec.ts` one, keeping both sets of
    asserts (save present, then erased, then Title).
  - The CONTINUE journey waits 3 s on the menu, not 6 s. The architect agrees: any wait longer than
    the 2000 ms intro shows the bug it guards against.
  - The side-shelf journey runs in `phone-landscape` only. The pads journey keeps both.
- Then add:
  - tests #2, inside the Game Over and TRY AGAIN journey: in phase 1, damage the mini boss, place a
    full heal, set 2 lives and lose one. After `respawn`, his health, phase and shield, the mini
    boss's health and the waiting full heal are unchanged. Then lose the last life as today.
  - tests #2 and #3, one new journey: lose a life at the second carrot of his first volley. The
    1300 ms death timer then ends after the roots are cast and before the first is due (800 ms
    later). No `root` appears before his next move starts. Then call his `startRoots` as a labelled
    set-up shortcut and check in the page that a root stands for most of its 600 ms, which covers
    the floor filter. Losing the life during the roots would prove nothing, because the first ones
    fire before the respawn.
  - tests #7 and #12, at the end of the six-phase journey: after phase 6's `shield off`, one more
    heavy hit logs `defeated`, and no pickup is left. In the same journey, his bar reads KING
    KARROT and phase 1's mini bar reads its world boss's name.
  - tests #11: a lower bound on `maxX` (past the point it was fired from, near his body). Drop the
    `rainbow ended` `ms` check. In the touch journey, compare his health at phase start with his
    health when the shield drops.
- Frame rate: wait on log entries and game state with `polling: 'raf'`, limits at least 4x the 60
  fps game time. Trigger the lost life from an in-page update listener, not a browser round trip.
- Check: changed journeys pass with `--repeat-each=3`. With both `cancelPending` calls in `respawn`
  removed, the new journey fails (once by hand, then revert).
- Budget: the king and touch-king specs used about 2.6 of the 3 min on CI (2.12 min in shard 1,
  0.25 in shard 3, 0.21 in shard 4). That leaves about 0.4 min plus what the savings free up.
  Measure the same way after K5: add up those specs' test durations from the CI logs, and subtract
  the time the merged `menus.spec.ts` journey took before. Don't use shard times or the suite
  total, which vary by more than the budget. If the result is over 3 min, report it before cutting
  or adding anything.

### K6. Stop a slow font mirror using up a shard (CI, not a lens finding)

- Owner: game-dev, in its own PR: branch `ci/playwright-install`, title
  `ci: install only the browser for the journeys`. It is a separate change and needs its own CI run
  as proof. PR #42 passed on its second attempt and doesn't wait for it. Until it merges, rerun a
  failed job.
- Files: `.github/workflows/ci.yml`. The architect adds a note to ADR 0011, which says to keep
  `--with-deps`.
- Fix: `pnpm exec playwright install chromium` without `--with-deps`, and `timeout-minutes: 5` on
  that step. This drops the Ubuntu package download that hung. No new action.
- Why not a retry: it would probably use the same slow mirror, and a killed `apt` run can leave its
  lock behind for the next attempt.
- Not known yet: whether the runner image has every library and font Chromium needs. The game asks
  for Courier New, so a different fallback font could change text widths.
- Check: on the PR, `fc-match "Courier New"` prints the same font with and without the packages
  (temporary step, removed before merge). All four shards pass with no retries. If a library or the
  font is missing, keep `--with-deps` and only add a step limit of 6 min, so a slow mirror fails
  early and can be rerun.

### K7. Spec drift, for `/spec-sync` (privacy #1 to #3, ADR 0014, STATUS)

- Owner: architect, when the user types `/spec-sync`, after K1 to K5. Not a builder task.
- Files: `docs/spec/privacy.md`, `docs/decisions/0014-map-select-and-king-karrot.md`,
  `docs/STATUS.md`
- Fix:
  - privacy #1: Device information says the game reacts to the tab being shown again on every
    visit, to hold game time, and stores nothing.
  - privacy #2: the `king` log list adds whether a mini boss's heal was placed or queued. Length is
    for rainbow only and position for placed items only.
  - privacy #3: the progress row names King Karrot's arena. Recount the longest save, then correct
    "about 130" (the reviewer counted 139).
  - ADR 0014: journey 8 waits longer than the intro (3 s), not 6 s. The B5 limits record that no
    rebalance was needed, with the CI shard times and the measured total for PR B.
  - STATUS: close the rebalance item, record B8, and add the FIX LATER rows below.
- Check: `/spec-sync` reports no drift on these points.

## Decisions

- Shard balance: no rebalance. Shards 1 to 4 took 10.1, 8.2, 7.7 and 6.9 min on this head, against
  9.7, 8.7, 8.7 and 8.5 on PR #41. All are well under 15 min, and moving tests by hand shifts again
  with every new journey. Look again if a shard passes 12 min on two runs in a row.
- perf #1 goes in its own `perf` PR. It is older than this PR, affects every world and has no
  measured cost.
- Privacy #1 to #3 are wording gaps. No code changes.

## FIX LATER (added to docs/STATUS.md in K7)

| Id                 | Finding                                                                        | Where it goes                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| perf #1            | The SPECIAL label is redrawn every frame                                       | A `perf` PR: set the colour only when it changes, with the open STATUS item on hiding that text once on touch |
| sec #2, older gaps | `cat server.k*` and `cat <.env` pass the guard                                 | Main session, its own `fix(claude)` PR with hook tests. Older than this PR                                    |
| code #4            | Ground warnings keep flashing up to about 1.4 s after a move is cancelled      | With B7: the user looks at it on a device, then remove them or accept it in a comment                         |
| code #5, #6        | Heal kinds checked twice, and casts with no reason beside them                 | A `refactor` PR. No behaviour change, so it doesn't reopen reviewed code now                                  |
| tests #5           | The hidden-tab clock handler has no test                                       | First check that a simulated hide stops Phaser's loop, then one journey in a normal world                     |
| tests #6, #10      | One blast on both bosses, and the timer's picks during a rainbow, are untested | Next change to `explode` or the arena items                                                                   |
| tests #8           | Blocked storage is tested to two worlds, not to King Karrot                    | Next change to map select or saving. The list already travels in memory on the same path                      |
| tests #9           | Enemy drop and puzzle reward rolls sit in the scene                            | With the `refactor` PR: one pure function, tested for every map                                               |
| tests #13          | Two journeys need several round trips within an item's 10 s                    | Only if CI shows a retry in them. This head's run had no flaky tests                                          |

## REJECT

- perf #2: the charge shake depends on frame rate by a few pixels. It is visual only, world bosses
  do the same, and the user accepted the fight's feel.
- tests #1 as a journey: the unit test in K1 covers the changed line at no CI cost.
- tests #12, the item blink reaching the sprite: cosmetic, and not worth journey time.
- Pen test #1: a hand-written save can open the arena. By design, and it affects only that player's
  own browser.
- Duplicates as separate items: tests #1 is in K1, and sec #1, sec #2 and tests #14 are in K2.
