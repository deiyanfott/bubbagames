# Fix list: random boss speech (2026-12-24)

Triage of docs/reviews/2026-12-24-feat-boss-speech.md (`feat/boss-speech`, PR #59, at 8638b2c).
**Proposal. Nothing is fixed until the user approves.**

There are 15 findings (5 medium, 10 low): 12 FIX NOW, 1 FIX LATER and 2 REJECT. The fixes are three
steps, S1 to S3. Each claim was checked by reading the code. Nothing was run.

## Decisions

| Finding  | Severity | Decision  | Reason                                                                                                                                                    |
| -------- | -------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| code #1  | low      | FIX NOW   | True. Correct the comment and the spec, and keep depth 4.5. Below 4 the Storm King's crown would hide part of his line (S1)                               |
| code #2  | low      | FIX NOW   | True, and nothing overlaps. Say in the spec that it is deliberate. Depends on question 2 (S1)                                                             |
| code #3  | low      | FIX NOW   | True. A stun on the frame he enters `run` uses up the shout's 900 ms, and the shout is a warning (S2)                                                     |
| code #4  | low      | FIX NOW   | True for `lines`, which holds the picker. `speech` and `bossSpeech()` are older than this PR, clear enough, and journeys read `speech`, so they stay (S2) |
| code #5  | low      | FIX NOW   | True. The position is set twice, and one place is shorter (S2)                                                                                            |
| perf #1  | medium   | FIX LATER | The rule isn't met: no shard passed 12 minutes on two runs in a row. Watch the next full run on `main`                                                    |
| perf #2  | low      | REJECT    | The three journeys are the only browser check that those bosses speak, and nobody has measured what cutting them saves                                    |
| perf #3  | low      | REJECT    | True, but it is at most about 96 small objects a line, and one pure function is easier to test than two                                                   |
| tests #1 | medium   | FIX NOW   | True. The line would end with the walk before the test looks (S3)                                                                                         |
| tests #2 | medium   | FIX NOW   | True. The hush comes on the line's first frame, so both waits end together (S3)                                                                           |
| tests #3 | medium   | FIX NOW   | True. On hard no speaking move lasts clearly longer than 1600 ms (S3)                                                                                     |
| tests #4 | medium   | FIX NOW   | True. The unit tests see only the argument, never the colour or depth (S3)                                                                                |
| tests #5 | low      | FIX NOW   | True. The spec says a defeat ends the shout at once, and only the Queen's line is tested (S3)                                                             |
| tests #6 | low      | FIX NOW   | True. A changed constant would change the tests with it (S3)                                                                                              |
| tests #7 | low      | FIX NOW   | True. A slow set-up can miss the first shout, and the second may not be drawn yet (S3)                                                                    |

### Depth of a random line (code #1)

- **Below 4:** behind enemies, and between 2 and 3 behind pickups too. But the boss is at 4, and a
  floating boss's line is held at y 128, over the top of his texture. Part of the text would be hidden.
- **Exactly 4:** the draw order would then depend on what was created first, and pickups at 3 would
  still be covered. Too easy to break.
- **4.5, as now (chosen):** the whole line can be read. For up to 1600 ms it can cover an enemy or a
  pickup that crosses it. The hero (5) and shots (6) are in front, and ground warnings are far below.

### First line beside the banner (code #2)

- **Keep it (recommended).** In the screenshots at phone size, King Karrot's banner ends at x 618 and
  his widest line starts at x 659. The Storm King's line sits above his banner. By the constants the
  Empress's line has the same height as his, but no screenshot of her was checked.
- **Hold it back.** The name has the screen to itself, but the boss first speaks on his next speaking
  move, about 8 s later. By the move lengths it is nearer 10 s for the Storm King. A quick win
  could then have no line at all.

### CI time (perf #1)

Shard 4 took 13m20s on `main` and then 11m23s on this PR, so the count starts again. Shard 1 took 11m42s
here, the same as in the first PR #58 run, before these journeys existed.

- **Keep the weights (recommended).** docs/spec/deployment.md asks for action only when the same
  shard's whole job passes 12 minutes on two full runs in a row.
- **New weights.** Shard 1 went from 7m20s to 11m42s over these four runs, and shard 4 from 10m33s to
  13m20s. Four runs with that spread can't separate runner speed from what a shard holds.
- **Fewer journeys.** Removing `desert`, `coral` and `forest` also moves other tests between shards, so
  shard 1 doesn't get shorter by their run time.
- **A fifth shard.** The user's decision, and the next thing to ask if the rule is met.

A change to `ci.yml` or ADR 0011 goes in its own PR.

## Questions for the user

1. **Are steps S1 to S3 approved?** Recommended: yes.
2. **May the Storm King, the Empress and King Karrot speak beside their opening banner?** Recommended:
   yes, with one sentence in the spec. If not, S1 step 3 is replaced by `firstAfterMs` 2500 for the Storm
   King and the Empress and 3200 for King Karrot in `src/game/speech.ts`, and the unit test for the
   Baboon King's wait covers all four.
3. **Is it all right to leave the CI shards as they are for now?** Recommended: yes. The rule isn't met.

## Steps

Line numbers are those at 8638b2c.

### S1. Comment and spec that say what a line can cover

Owner: `game-dev` for the comment, `architect` for the spec, main session for STATUS. Covers code #1 and #2.

1. `src/scenes/GameScene.ts`, the comment on `bossSpeech` (1126 to 1130):

   ```ts
   /**
    * The hidden text a boss speaks with. A warning, such as the Nutcracker's "CAN'T CATCH ME!", is
    * yellow and in front. A random line is white, behind the hero (5) and shots (6). It is in front of
    * the boss (4), or a floating boss would hide part of it, so it can cover an enemy or a pickup for
    * a moment.
    */
   ```

2. `docs/spec/game-design.md`, Boss speech, the point that starts "It is drawn behind the hero":

   ```markdown
   - It is drawn behind the hero and shots, and in front of the boss so that all of it can be read. It
     can cover an enemy or a pickup that crosses it for a moment. Ground warnings are far below it. It
     stays clear of the HUD and the touch controls.
   ```

3. Same section, after "The Baboon King's first line waits until 2500 ms into the fight, after the
   banner.": "The Storm King, the Driftlight Empress and King Karrot may speak while their banner is
   still up, because their lines don't overlap it." Only with a yes to question 2.
4. `docs/STATUS.md`: add the item under Fix later, and record `/review` without `pen-tester`, with the
   counts and what the user decided.

Check: `pnpm format:check` passes, and `grep -rn "warning marks" src/scenes/GameScene.ts
docs/spec/game-design.md` finds no claim about random lines.

### S2. Speech code in `Boss`

Owner: `game-dev`. File: `src/game/bosses.ts`. Covers code #3, #4 and #5.

1. Rename the private field `lines` to `linePicker`. `speech` and `bossSpeech()` keep their names.
2. `say()` sets the position once, after the text, because the clamp needs the text's width:

   ```ts
   /** Shows speech above the boss for `ms` from `t`. Art only. */
   private say(text: string, ms: number, t: number) {
     if (!this.speech) return;
     this.speech.setText(text).setVisible(true);
     if (this.linePicker) this.placeLine(this.speech);
     else this.speech.setPosition(this.x, this.y - SPEECH_RISE_PX);
     this.speechEndsAt = t + ms;
   }
   ```

   `enter()` then ends with `if (line !== undefined) this.say(line, LINE_MS, t);`.

3. `updateRun`, line 1098: `this.say(SHOUT, RUN_SHOUT_MS, t);`.

Check: `pnpm typecheck`, `pnpm lint` and `pnpm test` pass once S3 step 1 is in. Nothing else changes in
play.

### S3. Tests

Owner: `test-writer`, after S2. Covers tests #1 to #7 and the test for code #3. It adds no journey.

1. `src/game/bosses.test.ts`, the Nutcracker's shout (code #3, tests #5):
   - In the 900 ms test, measure from the first frame the shout shows (`fight.now`), not from
     `boss.stateAt`. Keep `near(..., 900)`.
   - New, world boss and mini: run until `boss.state` is `run` and the shout is still hidden, then set
     `stunnedUntil` to `fight.now + 900`. The shout shows after the stun, for 900 ms.
   - New, world boss and mini: `takeDamage(999)` during the shout hides it at once.
   - New: a stun of 2000 ms that starts during the shout doesn't cut it. It still ends at 900 ms.
2. Same file, the hush (tests #2). Keep the check that `hushLines()` hides a line at once. For the wait,
   use a new Empress fight on hard: from the first frame of a line run 3000 ms, call `hushLines()`, run
   until she speaks, and expect at least 6000 ms since the hush. Without the hold she would speak about
   4.9 s after it.
3. Same file, the length (tests #3, #6). For the Queen and the Baboon King at
   `DIFFICULTIES.easy.enemySpeed`: from the first frame of a line, run until it is hidden. Expect
   `near(..., 1600)` with the number written out, and `boss.state` still the speaking move.
4. `src/game/speech.test.ts`, "waits 6 s" (tests #6): use 6999 and 7000 in place of
   `1000 + LINE_GAP_MS - 1` and `1000 + LINE_GAP_MS`.
5. `tests/e2e/helpers.ts`, `SpokenLine` and `recordSpeech` (tests #4): also record `color`
   (`speech.style.color`) and `depth` when a line starts.
   - `tests/e2e/boss-speech.spec.ts`, the five world boss journeys: expect `#ffffff`, and a depth above 4
     (the boss) and below 5 (the hero).
   - `tests/e2e/candy.spec.ts`, line 790: expect `#fee761` and depth 9 for every shout too.
6. `tests/e2e/boss-speech.spec.ts`, `onNextLine` (tests #1): straight after the action, in the same
   handler, store `g.boss.speech.visible` on `window`. Both journeys that use it expect `false`.
7. `tests/e2e/candy.spec.ts`, before line 787 (tests #7): `await waitForLine(page);`, imported from
   `helpers`.

Check: `pnpm test:coverage` passes. In the container (`.claude/rules/container-journeys.md`),
`boss-speech`, `candy` and `touch-king` pass at normal speed and with `E2E_FRAME_MS=66`. Then make one
change at a time, see the named test fail, and revert it:

| Change                                                    | Must fail                          |
| --------------------------------------------------------- | ---------------------------------- |
| Pass `this.stateAt` to `say` in `updateRun`               | The shout after a stun             |
| Limit the `endSpeech` in `takeDamage` to random lines     | The shout on a defeat              |
| Let a stun cut any speech in `updateSpeech`               | The stun during the shout          |
| Remove the hold from `hushLines`                          | The Empress's wait after a hush    |
| Remove the `speechEndsAt` check from `updateSpeech`       | The 1600 ms tests on easy          |
| Change `LINE_GAP_MS` to 5000, then `LINE_MS` to 1200      | The tests with 7000 and 1600       |
| Remove `this.boss?.hushLines()` from `loseLife`           | The lost-life journey              |
| Swap the two colours in `bossSpeech`, then the two depths | A world boss journey and the shout |

tests #7 has no such change, because it removes a rare false failure.

## Fix later

For `docs/STATUS.md`, under CI and build:

```markdown
- [ ] Watch the shard times after the boss speech merges. Shard 4 took 13m20s on `main` at 109b94d and
      11m23s on the next full run, and shard 1 took 11m42s there. When the same shard's whole job
      passes 12 minutes on two full runs in a row, ask the user about a fifth shard. Add the runs to
      ADR 0011 in that PR (PR #59 review, perf #1).
```

## Acceptance

`pnpm typecheck`, `pnpm lint`, `pnpm test:coverage`, `pnpm check:shards`, `pnpm check:bundle` (after
`pnpm build`) and `pnpm format:check` pass, after `pnpm format` on the changed files (this file and the
report too). CI is green on the last commit with all four shards run. No new review round is needed: S2 is
a few lines in one file, and S3 tests the one change in play.
