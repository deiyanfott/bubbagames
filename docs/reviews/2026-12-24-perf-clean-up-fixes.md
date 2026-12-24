# Fix list: performance and clean-up (2026-12-24)

Triage of docs/reviews/2026-12-24-perf-clean-up.md (`perf/clean-up`, PR #58, at df4c00d).
**Proposal. Nothing is fixed until the user approves.**

There are 19 findings (4 medium, 15 low): 12 FIX NOW, 4 FIX LATER and 3 REJECT. The fixes are three
steps, H1 to H3. The privacy reviewer's optional note is in H1 too, and needs its own yes. Each claim was
checked by reading the code. Nothing was run.

## Decisions

| Finding  | Severity | Decision  | Reason                                                                                                                   |
| -------- | -------- | --------- | ------------------------------------------------------------------------------------------------------------------------ |
| code #1  | low      | FIX NOW   | True. `death timer` and `move stopped` build their data every time. Narrow the text, because both are rare events (H1)   |
| code #2  | low      | FIX NOW   | True. The journey sets the state that it then checks (H3)                                                                |
| code #3  | low      | FIX NOW   | True. Three places in `king.ts` still spell out the pair that `HealKind` names (H2)                                      |
| code #4  | low      | FIX NOW   | True. The argument is optional in the type this PR adds (H2)                                                             |
| code #5  | low      | FIX NOW   | True. This PR wrote the wording, and the code logs only when the last of the two ends (H1)                               |
| code #6  | low      | FIX NOW   | True. This PR made `crabHeading` read the floor (H2)                                                                     |
| code #7  | low      | FIX NOW   | True, but it can't happen: the arena has no spawns or summons. The comment says so, and the code stays (H2)              |
| perf #1  | low      | FIX LATER | True. `feat/boss-speech` gives a text only to bosses that speak, so doing it here would be written twice                 |
| perf #2  | low      | REJECT    | Wrong premise. The log is `off` in production without `?diag=1`, so the guards do save the work (report, Correction)     |
| perf #3  | low      | REJECT    | True, but it is one extra redraw on two frames per special. The reviewer asks for no change                              |
| perf #4  | low      | REJECT    | Checked, no change needed. The slowest shard took 11m42s, and the limit in docs/spec/deployment.md is 12 minutes, not 9  |
| tests #1 | medium   | FIX LATER | True. `feat/boss-speech` replaces the timer and tests the shout and the clean-up. Tests here would be written twice      |
| tests #2 | medium   | FIX NOW   | True. This is the one case where the new rule differs from warning at either end (H3)                                    |
| tests #3 | medium   | FIX NOW   | True. The label is this PR's main gain, and a lost reset would leave it white after a restart (H3)                       |
| tests #4 | medium   | FIX NOW   | Same as code #2 (H3)                                                                                                     |
| tests #5 | low      | FIX LATER | True, but older than this PR. Both scene calls were untested before, and the odds now have unit tests                    |
| tests #6 | low      | FIX LATER | True, but older than this PR, which only renamed the flag                                                                |
| tests #7 | low      | FIX NOW   | True. This PR rewrote `branchLanded`, and its edges are cheap to test (H3)                                               |
| tests #8 | low      | FIX NOW   | True. This PR changed what the panel is given, and a short unit test covers it (H3)                                      |
| privacy  | optional | FIX NOW   | True. The log holds a reindeer's state, and the list names only enemy kind. The wording changes, not what is logged (H1) |

## Questions for the user

1. **Are steps H1 to H3 approved?**
2. **May `docs/spec/privacy.md` say "enemy kind and state"?** Recommended: yes. The entry already
   exists, so nothing new is recorded. If not, H1 step 3 is left out.
3. **May this PR merge before the boss speech has tests?** Recommended: yes. tests #1 is medium, and the
   tests are in `feat/boss-speech`, the next PR. Until that merges, no test would notice if the
   Nutcracker's shout didn't show or didn't go away.

## Steps

Line numbers are those at df4c00d.

### H1. Docs that say what the code does

Owner: main session. Covers code #1 and #5, and the privacy note.

1. `docs/STATUS.md`, lines 28 and 29:

   ```markdown
   - [x] The `loseLife`, `respawn`, `pauseUnder`, `onResume`, level `built` and boss `move` entries build
         their data only when the log records them, and the `?diag=1` panel copies only the entries it
         can show
   ```

2. `docs/spec/game-design.md`, lines 614 and 849: "Hero inside a blocker when the last of pink and
   rainbow ends". Line 614 keeps its "(shared with Sugarplum Peaks)".
3. `docs/spec/privacy.md`, first point under What a log entry may hold: "enemy kind" becomes "enemy kind
   and state". Only with a yes to question 2.
4. `docs/STATUS.md`: add the items under Fix later, and tick `/review` with the counts and what the user
   decided.

Check: `pnpm format:check` passes, and `grep -n "pink or rainbow ends" docs/spec/game-design.md` finds
nothing.

### H2. Types and comments

Owner: `game-dev`. Covers code #3, #4, #6 and #7. No change in play.

1. `src/game/king.ts`: line 153 becomes `export type ArenaItem = HealKind | 'rainbow';`. `healPicked`
   (line 371) and `healPassed` (line 374) take `kind: HealKind`.
2. `src/scenes/GameScene.ts`, line 2177: `this.pauseUnder('Pause');`. If the compiler refuses it, keep the
   argument and remove the `?` from `OverlayArgs`.
3. `src/game/reef.ts`, line 1: "Pure rules for the Coral Reef crab and urchin, kept apart from Phaser so
   tests reach them."
4. `src/game/drops.ts`, the comment on `rollDrop`. After "gives null for a common roll." add: "Its gold
   and rainbow rolls are never used, because no enemy spawns there."

Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass, and
`grep -n "'heal' | 'fullheal'" src/game/king.ts` finds only the `HealKind` line.

### H3. Tests for what this PR changed

Owner: `test-writer`. Covers code #2 and tests #2, #3, #4, #7 and #8. It adds one journey and extends
three.

1. `tests/e2e/candy.spec.ts`, the walking reindeer journey: delete line 417 (`setState2('walk')`) and keep
   the `nextAction` line. The comment at 409 becomes: "Set-up shortcut: a reindeer 150 px before the pit
   and the hero beyond it, so it walks at the pit in the state it spawns in. Its next paw is put off for
   good."
2. `tests/e2e/forest.spec.ts`, the boulder journey for `pink` and `rainbow`. The other power-up now ends
   first, with the hero already inside the boulder:
   - Where the hero is put inside the boulder, turn the other power-up on and leave `power` on.
   - `waitFrames(page, 3)`, set the other one to 0, and `waitFrames(page, 3)` again.
   - Expect no `hero inside blocker` warning so far.
   - Then set `power` to 0. The rest of the journey stays.
3. `tests/e2e/menus.spec.ts`, a new journey: "the SPECIAL label is green when ready, also after a
   restart, and grey while it cools down". It polls `hudText.special` for its `text` and `style.color`:
   - Start `?map=desert&level=1&char=mermaid&diff=easy`. Her cooldown of 8 s leaves time to read it.
     Expect READY and `#63c74d`.
   - Press P, then X, and Enter on CONTINUE. Expect READY and `#63c74d` again. Leave while the label is
     ready, or the test can't catch a lost reset.
   - Hold M until the cooldown starts. Expect a number of seconds and `#8b9bb4`.
   - Set-up shortcut: set `specialReadyAt` to 0. Expect READY and `#63c74d`.
4. `tests/e2e/touch.spec.ts`, after the SPECIAL tap at line 160: expect `hudText.special.visible` to be
   false.
5. `src/game/forest.test.ts`, in `branchLanded`:
   - Floor, for a step that ends at `GROUND_Y`: true at x 0 and 299, false at 300.
   - Platform, for the long step from `GROUND_Y - 200` to `GROUND_Y - 80`: true at x 100 and 196, false
     at 197.
   - The same platform with `segs: []`: true at x 150.
6. `src/diag.test.ts`, beside the refresh test: with the panel on, log 30 `info` entries, `e0` to `e29`,
   and advance 500 ms. The panel contains `e29` and has exactly `PANEL_MAX_LINES` lines.

Check: `pnpm test:coverage` passes. In the container (`.claude/rules/container-journeys.md`), the four
changed specs pass, `candy` and `forest` also with `E2E_FRAME_MS=66`. Then make one change at a time, see
the named test fail, and revert it:

| Change                                                        | Must fail                     |
| ------------------------------------------------------------- | ----------------------------- |
| Drop the `reindeer` line from the constructor in `enemies.ts` | The walking reindeer journey  |
| Make `checkPassEnd` warn when either power-up ends            | Both boulder journeys         |
| Drop `this.specialShownReady = undefined` from `buildHud`     | The new SPECIAL label journey |
| Drop `.setVisible(!touchMode)` from the label                 | The touch journey             |
| Swap `<` and `<=` at the right edges in `branchLanded`        | The new edge cases            |
| Give the panel `log.tail(5)`                                  | The new panel test            |

## Fix later

perf #1 and tests #1 are done by `feat/boss-speech` and need no entry in STATUS. Check both in the review
of that PR.

For `docs/STATUS.md`, under Tests:

```markdown
- [ ] Journeys for the two drop calls in GameScene: with `Math.random` fixed at 0.5, a solved puzzle
      leaves a common power-up at the totem and a beaten enemy leaves nothing (PR #58 review,
      tests #5).
- [ ] Boulder journey: end the power-up inside the boulder twice in one life and see one warning, then
      see a second one after a respawn. Today it ends once, so "only once" proves nothing (PR #58
      review, tests #6).
```

## Acceptance

`pnpm typecheck`, `pnpm lint`, `pnpm test:coverage`, `pnpm check:shards` and `pnpm format:check` pass, after
`pnpm format` on the changed files (this file and the report too). CI is green on the last commit with all
four shards run. No new review round is needed, because nothing changes in play. After the merge,
`feat/boss-speech` is rebased on `main`.
