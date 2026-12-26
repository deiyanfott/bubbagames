# Fix list: the missing browser journeys (2026-12-26)

Triage of docs/reviews/2026-12-26-test-missing-journeys.md (`test/missing-journeys`, PR #67, at 0362291).
**Approved by the user on 2026-12-26: F1 to F6 and the five rejections.**

The report has 26 findings (4 medium, 22 low). Three pairs say the same thing, which leaves 23: 18 FIX NOW,
none for later and 5 REJECT. Counted singly, 21 findings are fixed and 5 rejected. The fixes are six small
steps, F1 to F6. No step changes `src/`, `ci.yml` or the number of tests. The architect read the code behind
each finding and ran nothing.

## Questions for the user

1. **May F1 to F6 go ahead, with the five rejections?** Recommended: yes. F1 matters most, because that
   journey can fail on correct game code.

## Decisions

| Finding              | Severity | Decision | Reason                                                                                                                                                                                                        |
| -------------------- | -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| code #1, tests #1    | medium   | FIX NOW  | True. Phaser emits `update` before the scene's own update, so a hop is stamped one frame late. Recording the call itself also covers a missed hop, which `postupdate` would not (F1)                          |
| tests #2             | medium   | FIX NOW  | True. Only state names are kept, so a warning of 0 ms passes, and a player needs the warning to dodge (F1)                                                                                                    |
| tests #3             | medium   | FIX NOW  | True. Nothing tests that `onEnemyKilled` drops what it rolled. One more kill in the same journey does (F3)                                                                                                    |
| tests #4             | low      | FIX NOW  | True. The dart's speed can be read in the same journey. Its reach can't, because a slow page moves it less far (F2)                                                                                           |
| tests #5             | low      | FIX NOW  | True, but not as suggested. On slow frames a second shot can be fired before the first one lands, so "all shots up to the hit" would fail in the nightly job. Compare the shots of the first attack only (F1) |
| tests #6             | low      | FIX NOW  | True. The test itself holds the frames back, so the title claims too much (F3)                                                                                                                                |
| tests #7             | low      | FIX NOW  | True. Wait for the held frame and not for 300 ms (F3)                                                                                                                                                         |
| perf #3              | low      | FIX NOW  | True. 1,500 ms is still three times the slack, and F3 edits these lines anyway (F3)                                                                                                                           |
| tests #8             | low      | FIX NOW  | True. The gap is read once, after the key is up (F4)                                                                                                                                                          |
| tests #9             | low      | FIX NOW  | The lower bound becomes the spec's 800. No upper bound: a hop has to land first, and that takes several times as long on slow frames, so a bound would test the machine (F1)                                  |
| code #2, security #3 | low      | FIX NOW  | True. Both comments point to an item this PR removes (F5)                                                                                                                                                     |
| code #3, tests #10   | low      | FIX NOW  | True. The comment sits above the wrong test (F4)                                                                                                                                                              |
| code #5              | low      | FIX NOW  | True. One item says it all (F6)                                                                                                                                                                               |
| code #6              | low      | FIX NOW  | True. One value passed in (F3)                                                                                                                                                                                |
| security #1          | low      | FIX NOW  | True. After a bump, the message tells people to do the very thing ADR 0015 warns about (F5)                                                                                                                   |
| security #2          | low      | FIX NOW  | True. The first sentence says more than was checked (F6)                                                                                                                                                      |
| security #4          | low      | FIX NOW  | True. One sentence, where someone reverting would read it (F6)                                                                                                                                                |
| perf #1              | low      | FIX NOW  | The real factor is known now, 1.58. The weights stay (F6)                                                                                                                                                     |
| code #4              | low      | REJECT   | The gap is real and written down. A recorded pair is also kept by hand, and the message in F5 speaks up at the moment of the bump                                                                             |
| code #7              | low      | REJECT   | Optional. `standBeforeBlocker` and `waitForBlocker` already hold the shared part. The few finger steps left read better in the journey                                                                        |
| security #5          | low      | REJECT   | Preview builds are off, and the row shows the dashboard's own default                                                                                                                                         |
| perf #2              | low      | REJECT   | "About 42" is close enough to 43.5, and nothing else in this list touches `ci.yml`                                                                                                                            |
| tests #11            | low      | REJECT   | Answered: the log of run 51886188822 shows no failed try and no flaky test                                                                                                                                    |

No finding concerns players' data or the live game.

## Steps for this PR

`test-writer` owns F1 to F4, the main session F5 and F6. Prove each new assert by breaking the rule in the
container's own copy, never in the repo. Push once, after all six, because a change to tests or scripts
reruns every shard.

### F1. Warnings, hops and shots in `spawnWatched` (code #1, tests #1, #2, #5, #9)

Files: `tests/e2e/helpers.ts`, `tests/e2e/candy.spec.ts`, `tests/e2e/forest.spec.ts`.

In `WatchedFoe`, update the comments and change two fields:

```ts
/** Every state it entered up to the first hit, in order, with the game time. */
states: { name: string; atMs: number }[];
/** Each shot fired up to the first hit, with the states the enemy had entered by then. */
shots: { tex: string; after: string[] }[];
```

In `spawnWatched`:

- `setState2` stores `{ name: s, atMs: t }`. The game compares the same `t`, so the frame rate adds no error.
- `enemyShot` stores `{ tex: String(args[0]), after: seen.states.map((s) => s.name) }`, and only while there
  is no `seen.hit`.
- Remove `wasRising` and the `update` listener, and `events` from the type. Wrap the body's `setVelocity`
  instead, and add it to the type:

  ```ts
  const setVelocity = foe.body.setVelocity.bind(foe.body);
  foe.body.setVelocity = (x, y) => {
    // Noted in the call itself, so it has the hop's own game time and a slow page can't miss one.
    if (y < 0 && !seen.hit)
      seen.leaps.push({
        atMs: g.time.now,
        isTowardHero: Math.sign(x) === Math.sign(g.player.x - foe.x),
      });
    return setVelocity(x, y);
  };
  ```

  The three walkers call `setVelocity` with a negative y only to hop. A flyer does it whenever it climbs, so
  say in the comment on `leaps` that it means nothing for flyers.

In the journeys:

- Compare names with `states.map((s) => s.name)`.
- After the names, assert `states[1].atMs - states[0].atMs` is at least the spec's warning, as a named
  constant with the number written out and not imported from `src/`: marshmallow 400, elf 300, chimp 300, evil
  fairy 400.
- Leave the mosquito's warning out. Its states come from a clock, so the time between two frames can be
  under 300 ms with correct code. `src/game/forest.test.ts` covers its phases.
- Evil fairy: `expect(shots.filter((s) => s.after.length <= 2)).toEqual([{ tex: 'thornbolt', after: ['flash', 'idle'] }])`.
  The elf the same, with `peppermint` and `['throw', 'run']`. The filter leaves out the next attack, which can
  start before the first shot lands on slow frames. Say so in a comment.
- Mini: the gap is at least 800, written out from the spec. Remove the import of `MINI_HOP_GAP_MS`.

**Check:** the five journeys (marshmallow, elf, mini, chimp, evil fairy) and the mosquito pass with
`--repeat-each=5`, at full speed and with `E2E_FRAME_MS=66`. In the container's copy, each of these makes its
journey fail: each of the four warnings at 0, `MINI_HOP_GAP_MS` at 400, a second `enemyShot` call for the
fairy and for the elf, and the fairy firing when the flash starts.

### F2. The mosquito's dart speed (tests #4)

File: `tests/e2e/forest.spec.ts`, the mosquito journey. In its `update` listener, while `fly.state` is
`dart`, keep the highest `Math.hypot(velocity.x, velocity.y)` of its body on `window`. Add `velocity` to the
enemy body in `ForestScene`. After the hit, assert that it is close to 360 (px/s, from the spec, on normal).
At that speed 500 ms cover 180 px at full speed, more than the roughly 150 px it hovers away. Keep the set-up
that puts it at 45 px, and say in its comment that the speed stands in for the reach.

**Check:** passes with F1's runs. Fails with `MOSQUITO_DART_SPEED` at 180 in the container's copy.

### F3. Drops, lava and the hidden tab (tests #3, #6, #7, code #6, perf #3)

File: `tests/e2e/levels.spec.ts`.

**Drops.** `fixRolls` takes the roll as a parameter. After the first kill and `freeRolls`:

1. Spawn a second scorpion the same way and keep a reference to it on `window`. Then `fixRolls(page, 0.05)`,
   which is under the 10% for a common power-up. Always call `freeRolls` between two `fixRolls`, or the fixed
   roll is saved as the real one.
2. Beat it with the same `holdUntil`.
3. Assert one pickup, `COMMON_POWERS.desert[0]`, whose x equals the scorpion's last x. A destroyed sprite
   keeps its x.
4. `freeRolls`, and clear `pickups` so the totem's check still sees only its own reward.

Change the title to say what is checked, for example "a beaten enemy and a solved puzzle each drop by their
own odds". Extend the comment on `DROP_ROLL`, and name the new roll too.

**Lava.** Pass `HP_MAX` into `dropIntoLava`'s page function in place of the 14.

**Hidden tab.**

- Title: "time in a hidden tab takes nothing off a power-up".
- Put `held` on `window` and replace the 300 ms wait with a `waitForFunction` for `held.length > 0`, with
  `polling: 100` and `GAME_WAIT_MS`. Never poll with `raf` there, because the frames are held. Remove
  `HIDDEN_FRAME_MS` and its comment.
- `HIDDEN_MS` becomes 1,500. Keep the frame check, with the message "set-up: no frames while hidden".

**Check:** the drop, lava and hidden tab journeys pass with `--repeat-each=5`, at full speed and with
`E2E_FRAME_MS=66`. In the container's copy, the drop journey fails without the two drop lines in
`onEnemyKilled`, and the hidden tab journey fails without `this.clock.resumed()` in `hookClock`.

### F4. The seaweed's edge and a comment (tests #8, #10, code #3)

File: `tests/e2e/reef.spec.ts`, "seaweed stops a hero without pink". Replace `waitFrames(page, 30)` with one
`page.evaluate` that listens to the scene's `update` 30 times, with `d` still down, and returns the largest
absolute gap between the seaweed's left and the hero's right edge. Then remove the listener. Assert that gap
against `SEAWEED_EDGE_SLACK_PX` in place of the single reading after the key is up. If correct code goes past
4 px, stop and report the number. Don't raise the slack.

File: `tests/e2e/touch.spec.ts`, line 350. Move the comment about `openPuzzle` and `dropPower` down to just
above `riddle answers and hangman letters are tapped`.

**Check:** the seaweed journey passes with `--repeat-each=5`, at full speed and with `E2E_FRAME_MS=66`. It
fails in the container's copy with a line in `GameScene.update` that puts the hero 12 px back on every tenth
update.

### F5. The digest message and two stale comments (security #1, #3, code #2)

- `scripts/docker-versions.mjs`, line 34. The last sentence of the message becomes: "Change the tag and the
  sha256 digest together in docker/pen-test/Dockerfile (ADR 0015)."
- `scripts/docker-versions.test.mjs`, "names both Playwright versions on a mismatch": also expect the message
  to contain `digest`.
- `scripts/README.md`, line 42 becomes: "A Playwright bump from Dependabot fails this check until the same PR
  changes the tag in the Dockerfile. Change the digest with it. The check can't tell whether the two belong
  together, and an old digest keeps the old image. ADR 0015 says how to get the new one."
- `tests/e2e/production.spec.ts`, line 26. The last sentence becomes: "What is known about Cloudflare and a
  404 is in docs/spec/deployment.md, Security headers."
- `tests/e2e/serve-dist.mjs`, line 40 becomes: "What is known about Cloudflare's own 404s is in
  docs/spec/deployment.md, Security headers."

**Check:** `pnpm exec vitest run scripts/docker-versions.test.mjs scripts/check-docker-versions.test.mjs`
passes, and the new assert fails with the old message. `pnpm check:docker` and `pnpm test:coverage` pass.

### F6. The docs (security #2, #4, code #5, perf #1)

**`docs/spec/deployment.md`**, the start of the paragraph on a 404 (security #2):

```markdown
By Cloudflare's public code and a local run, a 404 gets the same security headers. Cloudflare's docs don't say
so. In the code, `handleRequest` in
```

The rest of the paragraph stays, with its last sentence on the live site.

**`docs/decisions/0011-parallel-ci-tests.md`** (security #2, perf #1). In the `_headers` row, "Answered on
2026-12-26" becomes "Answered on 2026-12-26 from public code and a local run, not from the live site". In the
note of 2026-12-26, the last paragraph becomes:

```markdown
The table was made before CI had run the 16 new journeys that aren't skipped. It counts them with the median
of four runs in the container, times 1.74, about 1.8 minutes in all. In the first full run (51886188822) the
new and changed journeys took 1.58 times as long as in the container, corrected for the speed of each runner,
so the guess was a little high and the weights stay. The five jobs took 8.0, 8.1, 9.5, 9.9 and 8.8 minutes.
The last column comes from the model above, with the 30 runner speeds of the six runs, and has the same
limits. With 8.6 minutes a shard as the limit, as above, about 2.5 minutes of new tests still fit.
```

**`docs/decisions/0005-pnpm-and-strict-tooling.md`** (security #4). At the end of the last bullet, add:

```markdown
A revert of #66 removes the package, so first set the dashboard's command back to `npx wrangler deploy`, or
every deploy fails.
```

**`docs/STATUS.md`**:

- Security #2: the line on `_headers` becomes "The question about `_headers` on a 404 answered from
  Cloudflare's public code and a local run, not from the live site (docs/spec/deployment.md, Security
  headers)".
- Code #5: add "Not for now (user, 2026-12-26)." to the end of the accessibility item, and remove the loose
  line below it.
- Replace the open `/review` line. Adjust the counts if the user decides otherwise:

  ```markdown
  - [x] `/review`: 26 findings, 21 fixed and 5 rejected
        (docs/reviews/2026-12-26-test-missing-journeys-fixes.md)
  - [ ] Green CI on the last commit, and the merge
  ```

**Check:** `pnpm format`, then `pnpm format:check`, and the dash check finds nothing.

## Before the merge

- F1 to F6 done, as far as the user approved them. `git diff main --stat -- src` shows nothing.
- `pnpm typecheck`, `pnpm lint` and `pnpm test:coverage` pass.
- One full run in the container passes: 280 tests, 267 passed and 13 skipped. The candy and forest files also
  pass once with `E2E_FRAME_MS=66`, because only the nightly job would show a failure there.
- The last commit is green in `check` and in all five `e2e-shard` jobs, and its log shows no flaky test.
