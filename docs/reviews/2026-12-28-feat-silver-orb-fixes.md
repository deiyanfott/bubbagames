# Fix list: silver orb in King Karrot's arena (2026-12-28)

Triage of `docs/reviews/2026-12-28-feat-silver-orb.md` (branch `feat/silver-orb`, PR #84, reviewed at
4879670).

**Approved by the user on 2026-12-28:** F1 to F5, the one rejection and the longer wait for a heal
(question 2).

13 findings, 2 medium and 11 low: 12 fix now (test #4 and #5 only in part), 0 later, 1 rejected. No privacy or
security FAIL. No rule of play changes. All fixes fit in one push.

## Questions for the user

1. May F1 to F5 go ahead? Recommendation: yes.
2. A mini boss's heal can wait longer than the 10 s given in the plan's question 3. That is the longest wait
   behind an unclaimed orb alone. If other items are already waiting or queued, each can add up to 10 s, so
   about 20 s with one of them. Is that still fine? Recommendation: yes. It already works that way in the rainbow
   phases, and picking items up brings the heal at once. F4 corrects the text either way.

## Decisions

| Finding                                    | Severity | Decision             | Reason                                                                                                                                                                                     |
| ------------------------------------------ | -------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| code #1: cost leaves out the timed rainbow | low      | FIX NOW, F4          | The user judges the balance from this text                                                                                                                                                 |
| code #2: "at most 10 s later" is too short | low      | FIX NOW, F4          | True only with nothing else ahead. The plan had the same mistake                                                                                                                           |
| code #3: ADR 0014 lines without a pointer  | low      | FIX NOW, F4          | One of them already points to amendment 5                                                                                                                                                  |
| code #4: long line in the skill            | low      | FIX NOW, F5          | Only a rewrap                                                                                                                                                                              |
| code #5: comment above the wrong lines     | low      | FIX NOW, F3          | Move two lines                                                                                                                                                                             |
| perf #1: two lists built every frame       | low      | FIX NOW, F1          | The gain is tiny, but `.claude/rules/phaser.md` asks for it, this PR edits both lines, and F2 and F3 test them                                                                             |
| perf #2: shard weights from 2026-12-26     | low      | REJECT               | The slowest shard job took 8:33 against the 12 minute mark. ADR 0011 already says when to set new weights                                                                                  |
| test #1: four heroes not checked           | medium   | FIX NOW, F2          | One hero put back on `playerShot` would pass every test                                                                                                                                    |
| test #2: tint, ring and blink not checked  | medium   | FIX NOW, F2 and F3   | They are how the player knows the orb runs                                                                                                                                                 |
| test #3: pickup only at 1 hp               | low      | FIX NOW, F2          | One argument in the new journey                                                                                                                                                            |
| test #4: hip shake, slide and dash         | low      | FIX NOW, F2, in part | The hip shake costs one key press in the new journey. Slide and dash use a fixed 2 in `touchEnemy`, away from any attack code, so they stay as they are                                    |
| test #5: three rules without a check       | low      | FIX NOW, F2, in part | The second orb is checked. The other two are covered: the 75% share is tested for any amount, and damage settled on landing already fails the check of a bubble in the air as the orb ends |
| test #6: broken versions ran too early     | low      | FIX NOW, F3          | F2 and F3 change these files, so the breaks must run on the final version anyway                                                                                                           |

## Steps

Order: F1, F2, F3, then the container runs. F4 and F5 can go at any time.

### F1. Build the two lists once (`game-dev`)

File: `src/scenes/GameScene.ts`, performance #1. Under `type TimedPower`:

```ts
/** The power-ups the HUD counts down, in the order it shows them. */
const HUD_POWERS: readonly TimedPower[] = ['pink', 'blue', 'rainbow', 'silver'];
/** The power-ups that draw a ring around the hero. Rainbow tints the hero instead. */
const RING_POWERS: readonly TimedPower[] = ['pink', 'blue', 'silver'];
```

`drawHud` and `drawAura` loop over them with `for (const k of ...)`, which also drops the closure. Nothing else
in the loops changes.

**Check:** `pnpm typecheck`, `pnpm lint` and `pnpm test` pass. The HUD text and ring checks in F3 pass.

### F2. One journey for all six heroes (`test-writer`)

Files: `tests/e2e/king.spec.ts`, and `KingScene` in `tests/e2e/king-helpers.ts`. This covers test #1, #3, #4,
part of #5 and the tint half of #2.

**One journey that switches hero in place, not one for each hero.** Separate journeys cost about 8 to 10 s
each for the arena intro, so 40 to 50 s for five more. One journey costs one intro and about a second a hero.
It is also safe: the switch goes through `finishGoldSwitch(id)`, the game's own code for the gold power-up,
and not by writing `charDef`. The rule under test still runs in full for each hero: a real key press, `attack`, the
shot, the collision or Santa's `explode`, then `takeDamage`.

New journey, "a silver orb doubles the normal attack of every hero, and shows on it":

1. Open the arena as the Ant with the Baboon King first, as the Mermaid journey does, and start phase 1. Get to
   the silver orb with `takeUntil(page, 'phase')`, then `takeItem(page, 14)`. Check that `hp` is 14 and
   `powers.silver` is above `time.now` (test #3).
2. Call `placeSilver()` and `takeItem(page, 14)` again. `powers.silver` must be later than before, and at most
   10,000 ms after `time.now` (test #5).
3. Set-up shortcuts, as in the Mermaid journey: `powers.silver` far ahead and 200 hp for the mini boss. Then
   `standMiniInRange(page, 60)`, once. The bite reaches 45 px in front of the hero, and the mini Baboon King is
   48 px wide, so 60 px suits every hero without the two touching.
4. Record every shot from here on (see Reading the tint).
5. For each hero below: `finishGoldSwitch(id)`, then `keepSafe`, because the switch shortens the invulnerable
   time to 1.5 s. Note the number of hits so far. Hold `q` with `page.keyboard.down` until there is one hit more,
   then let go. Read that hit only. End with `waitNoShots`.
6. Last, still as Elfvis: note the number of hits, press `e`, and the next hit is exactly 1 (test #4). It must come
   last, because the hip shake replaces the mini boss's long stun with 900 ms.

| Order | Hero    | First hit | Without the orb |
| ----- | ------- | --------- | --------------- |
| 1     | Ant     | 5.6       | 2.8             |
| 2     | Penguin | 3.6       | 1.8             |
| 3     | Fairy   | 2         | 1               |
| 4     | Santa   | 9.6       | 4.8             |
| 5     | Mermaid | 3.6       | 1.8             |
| 6     | Elfvis  | 4.8       | 2.4             |

Write the doubled numbers in the test, and don't work them out with `attackDamage`. Hold the key, because a
short press can fall inside the last hero's cooldown (620 ms for Santa) and throw nothing. At 100 ms a frame one
hold can throw several shots, so read only the first new hit. The bite and the soundwave are safe there too: the
physics runs at least once on a new shot before the game removes it.

**Reading the tint.** Checked in Phaser 4.3.0 (`node_modules/phaser/src/gameobjects/components/Tint.js` and
`src/renderer/TintModes.js`): `setTint` writes `tintTopLeft` and the other three corners, and `setTintMode`
writes `tintMode`. `MULTIPLY` is 0 and `FILL` is 1. An untouched shot has 0xffffff and 0. Don't use `isTinted`, which
doesn't tell the two modes apart.

Listen to the scene's `postupdate` and keep a `Map` from each shot in `playerShots.getChildren()` to its
`texture.key`, `tintTopLeft` and `tintMode`, written again on every frame. A shot is thrown in `update` and can
only hit from the next physics step, so each one is seen at least once, however short its life. Put the recorder
in one helper, because F3 uses it too.

Expected for every recorded shot: `tintTopLeft` is `POWERS.silver.color` and `tintMode` is 1. The keys seen
must be exactly `bite`, `fish`, `sparkle`, `gift`, `bubble` and `wave`, so an empty record can't pass.

**Check:** passes three times in a row, and at 100 ms a frame. Break `src/scenes/GameScene.ts` in each of these
ways, one at a time, and put it back each time. The new journey must fail:

| Broken copy                                                          | What must fail                |
| -------------------------------------------------------------------- | ----------------------------- |
| `playerShot` for `attackShot`, for one hero at a time (all six)      | That hero's hit, and the tint |
| The `setTint` line in `attackShot` removed                           | The tint                      |
| `.setTintMode(Phaser.TintModes.FILL)` removed                        | `tintMode`                    |
| Silver refused at a full bar, as heals are                           | Step 1                        |
| `Math.max(this.powers[kind], now)` plus the length in `collectPower` | Step 2, about 20 s left       |
| `takeDamage(attackDamage(1, this.has('silver')))` in the hip shake   | Step 6, a hit of 2            |

### F3. The ring, untinted shots and the breaks (`test-writer`)

File: `tests/e2e/king.spec.ts`. No new journey and no new wait.

1. **Untinted shots** (test #2), in the Mermaid journey with F2's recorder. The bubble thrown with the orb on is
   silver and FILL, and the one in the air as the orb ends still is on its last frame. The `tidal` shot and the
   next bubble have 0xffffff and 0.
2. **Ring and blink** (test #2), in "a rainbow and a silver orb run together for 10 s each". It already plays a
   real orb to its end. On each `postupdate`, read `aura.commandBuffer`, the list that `Graphics` draws from.
   `clear()` empties it, and `drawAura` fills it again each frame. A silver ring is there when, for some `i`:

   ```ts
   // LINE_STYLE is 6 and ARC is 0 in Phaser's graphics/Commands.js. A ring is LINE_STYLE, width, colour,
   // alpha, BEGIN_PATH, ARC, x, y, radius.
   buffer[i] === 6 && buffer[i + 2] === silver && buffer[i + 5] === 0 && buffer[i + 8] === 32;
   ```

   This reads what is drawn, so a line style without a circle doesn't count. Count the frames with and without
   a ring by the time left on the orb, once it has been picked up:

   | Time left    | Expected                                             |
   | ------------ | ---------------------------------------------------- |
   | Over 2100 ms | At least one frame with a ring, and none without     |
   | 1 to 1900 ms | At least one frame with a ring, and one without      |
   | 0 or less    | At least one frame without a ring, and none with one |

   The 100 ms on each side of 2 s keeps the check off the edge. At 100 ms a frame the blink, which
   changes every 120 ms, still shows both states in 1.9 s.

3. **Comment** (code #5), in the Game Over journey: move the `silverUntil` line and its `expect` above the
   comment "Set-up shortcut: a hurt mini boss, a waiting full heal...", under `takeItem`.
4. **Breaks again** (test #6): run the broken copies below on the final files.

**Check:** each broken copy fails in the journey named:

| Broken copy                                                             | Journey that must fail                |
| ----------------------------------------------------------------------- | ------------------------------------- |
| `'silver'` left out of `RING_POWERS`                                    | Rainbow and silver together, no ring  |
| `left > 0` alone as the ring's condition, so it never blinks            | Rainbow and silver together, blink    |
| The `strokeCircle` call removed                                         | Rainbow and silver together, no ring  |
| The doubling and tint moved into `playerShot`                           | Mermaid, tidal wave damage and tint   |
| `attackDamage` always returns the plain damage                          | Mermaid, first bubble                 |
| Damage settled on landing: `shotHits` doubles, and `attackShot` doesn't | Mermaid, bubble thrown before the end |

At the end, `git diff src/` shows only F1.

### F4. Correct the docs (main session)

`docs/spec/game-design.md`, the paragraph after the event item list (code #2). Replace it with:

> So a mini boss beaten while its phase's rainbow or silver orb still waits brings its heal after that orb goes.
> With nothing else ahead, that is at most 10 s later. An item that was already waiting or queued, such as a full
> heal from the timer, can add up to 10 s of its own.

`docs/decisions/0014-map-select-and-king-karrot.md`:

- Amendment 13, from "The cost:" to the end (code #1 and #2), becomes: "The cost: a mini boss's heal can wait up
  to 10 s behind an unclaimed orb, and longer when other items are already ahead of it. The orb can also
  replace a waiting starting heal, timed small heal or timed rainbow. The phase rainbows already work that way."
- Decision 4 (code #3): "only the rainbow power-up appears, and" becomes "only the rainbow power-up appears (and
  a silver orb since amendment 13), and". "is in amendments 2 to 6" becomes "is in amendments 2 to 6 and 13".
- Input and budgets (code #3): "Heals and the rainbow are picked up" becomes "Heals, the rainbow and the silver
  orb are picked up".

**Check:** the text matches `isKept`, `bring` and `update` in `src/game/king.ts`, and `pnpm format:check` passes.

### F5. Rewrap the skill (main session)

File: `.claude/skills/game-rules/SKILL.md`, end of rule 10 (code #4). Same words, new line breaks:

```md
    gone after 10 s. Each mini boss brings an orb, silver and rainbow in turns. Game Over there offers
    TRY AGAIN and BACK TO TITLE. The user accepted how the fight feels, so any tuning needs their yes
    (ADR 0014).
```

**Check:** `git diff --word-diff` shows no changed word, and `pnpm format:check` passes.

## What to run again

- Before the push: `pnpm typecheck`, `pnpm lint`, `pnpm test:coverage`, `pnpm format:check`, `pnpm check:shards`,
  and `pnpm check:bundle` after a build.
- In the container, following `.claude/rules/container-journeys.md`:
  1. The new journey and the two changed in F3.1 and F3.2, with `--repeat-each=3`.
  2. The broken copies of F2 and F3. Each needs its own build. Run only the journey named.
  3. Last, on the final code: `king.spec.ts` in full, which also matches `touch-king.spec.ts`, once at normal speed
     and once with `E2E_FRAME_MS=100`. The second one closes test #6, so don't leave it to the nightly run.
- Push F1 to F5 together, once. CI then runs in full.
- **CI time:** about 15 to 20 s more, on one shard, all from F2. This is an estimate from the intro time and not
  measured. The shard jobs have over 3 minutes to spare. Put the new times in the PR.
- **No second review.** The only game code change is F1, two constants with the same contents, and the broken
  copies show that the new checks work. If a broken copy passes, or a fix needs more game code than F1, stop and
  ask for one.

## Before the merge

- [x] The user approves F1 to F5 and answers question 2.
- [ ] F1 to F5 are done and their checks pass.
- [ ] `/spec-sync` finds no drift. Its changes go into the same push.
- [ ] CI is green on the last commit.
- [x] The user has played the fight and accepts how it feels (2026-12-28).
