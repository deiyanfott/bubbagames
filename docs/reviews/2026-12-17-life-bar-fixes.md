# Fix list: PR #17 life bar of 7 segments (2026-12-17)

Triage of the two review reports for branch `feat/life-bar-7` (test quality and code review).
Both are CONCERNS with no blockers. No privacy or security finding was raised, and the change
adds no stored data.

16 findings: 15 FIX NOW in four items, 1 done in this triage, 0 FIX LATER, 0 REJECT. No questions
for the user. The life bar length (7) was the user's decision and nothing here changes it.

Finding ids: TQ = test-quality-reviewer, CR = code-reviewer.

## FIX NOW, in order

Do them top to bottom. F1 adds the pure life bar function that F3 tests, so the code comes first.
The high findings (TQ1, TQ2) are what make the 7-segment guards meaningful: today the hazard path
and the HUD loop could both regress with every test still green.

### F1. Life bar state in `health.ts`, and comment and naming clean-ups (TQ2, TQ3, TQ7, CR1, CR2, CR3, CR4)

- Owner: game-dev
- Files: `src/game/health.ts`, `src/constants.ts`, `src/scenes/GameScene.ts`
- Fix, TQ2 and TQ3: add a pure `lifeBar(hp)` to `health.ts` that returns one entry per segment,
  `{ fill: 'full' | 'half' | 'empty', isLow: boolean }`, `LIFE_SEGMENTS` long. `drawHud` runs every
  frame, so build the arrays for every hp from 0 to `HP_MAX` once at module load and return the
  prebuilt one (clamp hp into range). `drawHud` loops over the returned array, not over a count,
  and takes the colour from `isLow` and the width from `fill`. No allocation per frame
  (`.claude/rules/phaser.md`, Performance).
- Fix, TQ7: remove `hitsToLoseLife` from `health.ts`. Only tests use it, and the code-style rule
  bans dead code. F3 moves the arithmetic into the test.
- Fix, CR3: name the 1 and 3 in `damagePerHit` as `STRONG_HIT` and `WEAK_HIT` in `constants.ts`
  next to `HIT`, with TSDoc citing `docs/spec/game-design.md` (Damage).
- Fix, CR1: drop "Was 10 segments until ... 2026-12-17" from the `HP_MAX` comment (no change logs
  or dates in comments, `.claude/rules/comments.md`). The history already sits in the spec.
- Fix, CR4: add to the `LIFE_SEGMENTS` doc comment that `HP_MAX` must be a multiple of `HIT`.
- Fix, CR2: rewrite the `BAR` comment to say why, with no history and no hard-coded count: the
  segment size keeps the bar inside the 300 px HUD panel.
- Check: `pnpm typecheck` and `pnpm lint` pass. `drawHud` contains no array literal, `.map` or
  `new`. The F3 tests and existing journeys pass.

### F2. Rewrap the game-rules skill (CR7)

- Owner: main session (the architect may not edit `.claude/skills/game-rules`)
- Files: `.claude/skills/game-rules/SKILL.md`
- Fix: the commit was said to have rewrapped it, but line 14 on the branch is still about 110
  characters ("start of every level. **3 lives.** A midpoint checkpoint ..."). Rewrap rule 2 to
  100 characters. No wording change.
- Check: `pnpm format` leaves the file unchanged and no line exceeds 100 characters.

### F3. Unit tests for the life bar and damage (TQ2, TQ3, TQ4, TQ7, CR5)

- Owner: test-writer
- Files: `src/game/health.test.ts`
- Tests for `lifeBar`, TQ2 and TQ3: length 7. hp 14: all full, none low. hp 13: six full, the last
  half. hp 5: two full, one half, not low. hp 4: two full, low. hp 1: first segment half and low,
  the rest empty. hp 0: all empty. The same hp returns the same array twice (no allocation).
- TQ4: keep one pin (`LIFE_SEGMENTS` is 7, the user's rule) and delete the other constant pins,
  which the behaviour tests above now cover.
- TQ7: replace the `hitsToLoseLife` cases with a table test of the spec's Damage table: for each of
  strong, normal and weak, `Math.ceil(HP_MAX / damagePerHit(...))` and the same for
  `hazardDamage` give 14, 7, 5 and 5, 3, 2.
- CR5: type the test heroes' `strong` and `weak` as `MapId[]` and drop the `as Parameters<...>[0]`
  cast.
- Check: the tests fail if the HUD threshold changes from `<=` to `<`, if the half segment is
  dropped, or if `LIFE_SEGMENTS` changes. Coverage thresholds are raised, not lowered.

### F4. Journeys for hazards, a strong hero, respawn and the puzzle floor (TQ1, TQ5, TQ6, TQ8, CR6)

- Owner: qa-tester
- Files: `tests/e2e/levels.spec.ts`, `tests/e2e/helpers.ts`
- CR6 first: add `dying` to `GameSnapshot` in `helpers.ts` and replace the local `state()` cast in
  `levels.spec.ts` with `gameSnapshot`.
- TQ1, high: the Penguin (weak in the Desert, 9 hp per hazard) falls into a real pit or lava in a
  Desert level. Find the spot from the level definition, and place the hero above it as a set-up
  shortcut with a comment saying so. Assert hp goes 14 to 5 after the first fall, and the second
  fall loses a life. Wait with `waitForFunction`, not sleeps.
- TQ5: a strong hero case. One enemy hit leaves hp 13 (the half segment).
- TQ6: in the existing weak hero journey, wait for the respawn after the fifth hit and assert hp 14,
  lives 2, not dying.
- TQ8: in the riddle journey, set hp to 2 as a set-up shortcut, answer wrong, and assert hp 1 and
  lives unchanged (a wrong answer never takes the last hp).
- Check: all pass in the gameplay project. With `hazardDamage` swapped for `3 * HIT` locally, the
  TQ1 journey fails. This does not close the STATUS item for a journey that reaches GAME OVER
  through real damage, which stays open.

### Done in this triage (architect)

- CR8: "1½ segment" is now "1½ segments" in the Damage table of `docs/spec/game-design.md`.

## FIX LATER (added to docs/STATUS.md)

None.

## REJECT

None.

## Done (builder, 2026-12-17)

All FIX NOW items, F1 to F4, are done.

- F1: `lifeBar(hp)` in `src/game/health.ts` returns prebuilt segment arrays and the HUD draws from
  it. `STRONG_HIT` and `WEAK_HIT` are named in `src/constants.ts`. `hitsToLoseLife` moved into
  the test. Comments fixed.
- F2: the game-rules skill line is rewrapped.
- F3: `src/game/health.test.ts` tests the bar at 14, 13, 5, 4, 1, 0, below 0 and above the
  maximum, that it returns the same array, and the Damage table through `damagePerHit` and
  `hazardDamage`.
- F4: journeys in `tests/e2e/levels.spec.ts` for a weak hero's fifth hit and full-bar respawn, a
  strong hero's 1 hp hit, two lava falls, and a wrong answer at 2 hp leaving 1 hp. `dying` is in
  `GameSnapshot`.
- Mutation check: with hazards reverted to `3 * HIT`, the lava journey fails. Its first version
  polled for hp 5 and passed on a later hit with the bug in place, so it now waits for the first
  hit and asserts its exact result.
