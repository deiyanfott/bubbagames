# Fix list: slow motion on slow devices (2026-12-27)

Triage of docs/reviews/2026-12-27-fix-slow-motion.md (`fix/slow-motion`, PR #73, at 5caec48).
**Approved by the user on 2026-12-27**, with yes to both questions.

The report has 13 findings, all low: 9 FIX NOW, 1 FIX LATER and 3 REJECT. No step changes `src/`, a workflow
or the number of tests. The architect read the files behind each finding and ran nothing.

## Questions for the user

1. **May F1 to F3 go ahead, with the one item for later and the three rejections?** Recommendation: yes.
   Nothing here blocks the merge, but F1 makes the new test steadier and F2 adds a safety note to your
   device check.
2. **May the nightly run on slow frames also get the reef journeys, later and in a PR of its own?**
   Recommendation: yes, once a trial run shows that they fit its 22 minute limit. The trench test was
   wrong on slow frames and no regular run showed it. A yes only adds the item to STATUS.md.

## Decisions

| Finding     | Severity | Decision  | Reason                                                                                                                                                               |
| ----------- | -------- | --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| code #1     | low      | FIX NOW   | True. Two passages in ADR 0014 state the old delay with no pointer to amendment 12 (F2)                                                                              |
| code #2     | low      | FIX NOW   | True. The same in ADR 0012, at the rule and at the line on the global fix (F2)                                                                                       |
| code #3     | low      | FIX NOW   | True. This PR corrects both places, so the sentence belongs in the past tense (F2)                                                                                   |
| code #4     | low      | FIX NOW   | True. After the merge both items would describe a fault that is gone (F3)                                                                                            |
| code #5     | low      | FIX NOW   | True. 0.92 and 95% are both estimates. The measured ratio replaces the one in the test (F1, F2)                                                                      |
| code #6     | low      | REJECT    | Optional by the reviewer's own words. The specs already use this pattern, and a type for two uses adds as much as it saves                                           |
| security #1 | low      | FIX NOW   | True. The user runs the command for the device check, so the warning belongs there (F2)                                                                              |
| perf #1     | low      | REJECT    | No fault. Full speed from the first frames is the purpose of the change, and slow devices already carry this load after 120 frames. The device check covers the rest |
| perf #2     | low      | FIX NOW   | True. One sentence on what is not measured (F2)                                                                                                                      |
| test #1     | low      | FIX NOW   | True. One set-up check stops the journey from passing when `focus` no longer reaches Phaser (F1)                                                                     |
| test #2     | low      | FIX NOW   | True. One stall on a CI runner could fail the journey with nothing wrong in the game (F1)                                                                            |
| test #3     | low      | REJECT    | See below                                                                                                                                                            |
| test #4     | low      | FIX LATER | True, but older than this PR, and the damage and the return are checked. It goes to STATUS.md, Tests (F3)                                                            |

**Is the page-load case worth a journey now? No.** It needs the slow frames in place before the game boots, a
second page load and a new test. A load and a return both go through `resetDelta` with the same `panicMax`,
and the journey for the return fails when the setting is gone. The load itself was measured by hand: the
confirm delay straight after a page load is 448 to 457 ms, against about 2.2 s before. So the comment in
`src/main.ts` holds.

There are no privacy findings, and privacy.md needs no edit.

## Steps for this PR

`test-writer` owns F1. The main session owns F2 and F3. F1 comes first, because F2 needs its figures. Push
once, after all three: F1 changes a test, so the push reruns every shard.

### F1. The new journey (test #1, test #2, code #5)

File: `tests/e2e/levels.spec.ts`, the test "on slow frames, movement keeps up with the clock right after a
return to the game". Don't add a test.

- **Focus.** Before the dispatch, set a flag from `game.events.once('focus', ...)`. Return it with the
  figures, and check it first: `expect(focused, 'set-up: Phaser heard the focus event').toBe(true)`.
- **Stalls.** Add a constant with this comment:

  ```ts
  /** Phaser gives physics nothing like the full time of a frame longer than this (ms, `fps.min` 5). */
  const DROPPED_FRAME_MS = 200;
  ```

  In `onUpdate`, for each frame after the one that sets `start`, add `game.loop.rawDelta` to a `droppedMs`
  when it is over that limit. Take `droppedMs` off `gameMs` before resolving. The check that `gameMs` is over
  1980 ms stays, on the reduced figure. It keeps the ratio with the cap at about 0.5 at most, even with
  many stalls.

- **Ratio.** Print `physicsMs / gameMs` with a temporary line in the container's copy, and note the lowest and
  highest of five runs at normal speed and five with `E2E_FRAME_MS=66`. Then replace "About 0.92 is expected,
  because Phaser averages 10 frames and starts from short ones." in the comment on `KEEPS_UP` with:

  ```text
  It is a little under 1, because Phaser averages 10 frames and starts from short ones (measured: <low>
  to <high>, ADR 0017).
  ```

  Use the figures at normal speed. If any run is under 0.85, stop and ask the architect.

**Check:** 5 of 5 pass at normal speed and 5 of 5 with `E2E_FRAME_MS=66`. In the container's own copy, never in
the repo, one change at a time:

- Without `fps: { panicMax: 0 }`, it fails on the ratio.
- Without the line that dispatches `focus`, it fails on the new set-up check.
- With one frame held for 1000 ms during the count, it passes. With `droppedMs` also left out, it fails.

`pnpm typecheck` and `pnpm lint` pass, and `pnpm check:shards` lists as many tests as before.

### F2. The ADRs (code #1, #2, #3, #5, security #1, perf #2)

`docs/decisions/0014-map-select-and-king-karrot.md`:

- Status: "Amended 2026-12-22 after B1 to B4 were built and the user played the fight (see Amendments)."
  becomes "Amended 2026-12-22 after B1 to B4 were built and the user played the fight, and on 2026-12-23 and
  2026-12-27 (see Amendments)."
- "The delay is longer on a slow device just after a page load (C1 and C2 results)." becomes "The delay was
  longer on a slow device just after a page load (C1 and C2 results), until amendment 12."
- "The last one is long because Phaser counts about 16.7 ms a frame for the first 120 frames after a load,
  however long each one takes." becomes "The last one was long because Phaser counted about 16.7 ms a frame
  for the first 120 frames after a load, however long each one took. It no longer is (amendment 12)."

`docs/decisions/0012-forest-and-sugarplum-shared-rules.md`:

- "- **Frame rate.** CI runs at about 15 fps" becomes "- **Frame rate** (the reason given here is wrong, see
  the amendment of 2026-12-27). CI runs at about 15 fps".
- "That fix needs its own ADR." becomes "That fix needs its own ADR (now ADR 0017)."

`docs/decisions/0017-slow-motion-on-slow-devices.md`:

- Context: "STATUS and ADR 0012 say that Arcade physics takes one 1/60 s step per drawn frame while timers run
  in real time. That is wrong." becomes "Until this ADR, STATUS and ADR 0012 said that Arcade physics takes one
  1/60 s step per drawn frame while timers run in real time. That was wrong."
- Option 2, at the end of the Burst point, add: "More steps also make a frame longer, but the 200 ms rule stops
  that from growing without end. What a step costs on a real phone is not measured. The device check (step 7)
  would show a problem."
- Step 7, after "`?map=desert&level=1&char=ant&diff=easy&diag=1`.", add: "Use a trusted home network, not
  public or guest Wi-Fi, because everyone on it can open the dev build while the server runs. Stop the server
  (Ctrl+C) after the check."
- Results, at the end of the point on the new journey, add, with the figures from F1: "With the fix it reached
  `<low>` to `<high>`, and `<low>` to `<high>` with another 66 ms (five runs each)."

**Check:** `pnpm format`, then `pnpm format:check`. The dash check finds nothing, and no `<low>` or `<high>` is
left in the ADR or the test.

### F3. STATUS.md (code #4, test #4)

File: `docs/STATUS.md`.

- Under Needs its own plan, replace the item "Physics runs in slow motion on slow devices" with:

  ```markdown
  - [ ] On a slow device, a visible game whose window isn't in focus still runs in slow motion. Phaser caps the
        frame delta there, for physics and `delayedCall` alike, while deadlines run in real time. Left as it is
        until a device check shows a problem (user, 2026-12-26, ADR 0017). Not known: how often a phone or
        tablet takes the focus away from a visible game.
  ```

- Under Needs a real device, replace the item "With B7: timers at low frame rates" with:

  ```markdown
  - [ ] With B7: timers at low frame rates, on every boss (PR #42 review). Until #73, Phaser capped the frame
        delta that `delayedCall` counts for about 120 frames after a load or a return to the game. At 15 fps
        the 1300 ms death pause could then take about 5 s, and delayed shots could land during the next move.
        On the device, check that neither happens. Still open: journeys at 66 ms a frame logged the
        `stuckDying` warning around TRY AGAIN (2026-12-23). TRY AGAIN didn't start the cap, so it may have
        another cause. Look for the warning in the next run at 66 ms.
  ```

- Under Tests, add:

  ```markdown
  - [ ] The trench journey in `reef.spec.ts` compares the hero's place only with the point logged in the same
        hit, so a wrong saved point goes unnoticed. Also check that `backX` is before the trench and matches the
        last `respawn point saved` entry (PR #73 review, test #4).
  ```

- Only if the user says yes to question 2, under CI and build, add:

  ```markdown
  - [ ] Add `reef.spec.ts` to the nightly `slow-frames.yml`, in a PR of its own, once a trial run shows that it
        fits the 22 minute limit (PR #73 review, user 2026-12-27).
  ```

- Replace the open `/review` line. Adjust the counts if the user decides otherwise:

  ```markdown
  - [x] `/review`: 13 findings, 9 fixed, 1 for later (Open items, Tests) and 3 rejected
        (docs/reviews/2026-12-27-fix-slow-motion-fixes.md)
  ```

**Check:** as for F2. The line for the user's device check stays open.

## Before the merge

- [x] F1 to F3 done. `git diff 5caec48 --stat -- src .github` shows nothing.
- [x] The report has the result of CI run 52026976392.
- [ ] **The user's check on a real slow phone or tablet (ADR 0017, step 7).** Only the user can close it. It is
      also the only look at what a physics step costs on a real device.
- [ ] The last commit is green in `check`, in all five `e2e-shard` jobs and in `e2e`.
