# Fix list: lighter reviews and instructions (2026-12-24)

Triage of docs/reviews/2026-12-24-chore-claude-review-and-instructions.md
(`chore/claude-review-and-instructions` at 37c3c8b). Plan:
docs/reviews/2026-12-24-claude-instructions-plan.md.

**The user approved all of it on 2026-12-24.** The answers are under Open questions for the user.

Of 22 findings, 20 are FIX NOW, 2 are FIX LATER and none are rejected whole. Part of code #3 is
rejected. Three pairs are duplicates, so there are 19 separate points: 18 now and 1 later. All three
lenses have CONCERNS and none failed.

Ids refer to the report: code #n, sec #n, tests #n. Each finding was checked by reading the files.
Nothing was run.

## Decisions

| Finding  | Severity | Decision  | Reason                                                                                                                           |
| -------- | -------- | --------- | -------------------------------------------------------------------------------------------------------------------------------- |
| code #1  | medium   | FIX NOW   | True. Step 3 edits the code and step 4 asks for the plan. The fault is in the approved plan (P2)                                 |
| code #2  | medium   | FIX NOW   | True. game-design.md and ADR 0013 both give 6.2 MB of GPU texture plus 6.2 MB of canvas (P3)                                     |
| code #3  | low      | FIX NOW   | Same gap as tests #2, plus `check:shards` for the workflow. The `wrangler.jsonc` part is rejected, see below (P1)                |
| code #4  | low      | FIX NOW   | Same as sec #6 (P3)                                                                                                              |
| code #5  | low      | FIX NOW   | True. deployment.md sends more than 25 kB for a world to the architect, whatever the reason (P3)                                 |
| code #6  | low      | FIX LATER | Same as sec #4. The hook change belongs to the guard PR (plan, question 3). STATUS doesn't list it yet, so P5 adds it            |
| code #7  | low      | FIX NOW   | True. Step 7 is now the second look, so the way back would remove the wrong step (P5)                                            |
| code #8  | low      | FIX NOW   | True. The bullet contradicts the amendment below it (P5)                                                                         |
| code #9  | low      | FIX NOW   | True for both lines (P3)                                                                                                         |
| sec #1   | medium   | FIX NOW   | True. It adds a reviewer to the approved table, so see question 1 (P1)                                                           |
| sec #2   | low      | FIX NOW   | True. `src/save.ts` checks saves against six values from `src/constants.ts`. ADR 0004 repeats the condition (P1, P5, question 1) |
| sec #3   | low      | FIX NOW   | True for all four files. It adds to the approved list, so see question 2 (P1)                                                    |
| sec #4   | low      | FIX LATER | Same as code #6                                                                                                                  |
| sec #5   | low      | FIX NOW   | True. State the limit in the file. The check is there for stale images, and a read-only mount needs a guard change (P3)          |
| sec #6   | low      | FIX NOW   | Same as code #4 (P3)                                                                                                             |
| tests #1 | medium   | FIX NOW   | True for filtered container runs and uncommitted changes. Severity disputed for the CI part, see below (P1)                      |
| tests #2 | medium   | FIX NOW   | True. `scripts/ci-changes.sh` skips the journeys for `docker/` and `.dockerignore`, so nothing would run them (P1)               |
| tests #3 | medium   | FIX NOW   | True. FAIL also makes the change not small, which closes the gap (P1, P3)                                                        |
| tests #4 | medium   | FIX NOW   | True. The Tests step names none of the risks that the new step raises (P2)                                                       |
| tests #5 | low      | FIX NOW   | True. `worldKeys` takes a scene, and the journeys use `bgKeys` (P2)                                                              |
| tests #6 | low      | FIX NOW   | True. The hook exits unless a `.ts` file has uncommitted changes (P4)                                                            |
| tests #7 | low      | FIX NOW   | True. "Sprites" covers the two files in meaning, but nobody would guess it from their folder (P3, P4)                            |

**Tests #1, the CI part is low, not medium.** A skipped run is weaker evidence than it looks, but not
false evidence:

- `incremental` needs an earlier run whose `e2e` job passed for the same code on the same base tip.
- `whole-pr` means that no code changed in the PR. All the files in step 4's journey list count as
  code there. It can mislead only when there are uncommitted changes, or when the review has another
  base than the PR.

The container part is medium as reported: a run of one spec fits today's wording.

**Code #3, `wrangler.jsonc`.** No test or script reads this file, so there is no local test data to
collect. It still gets all five reviewers and always the full report.

**Tests #2, `tsconfig.json` and `pnpm-workspace.yaml`.** Both go in the journey list, because the image
is built from them. CI counts both as code, so a CI run can stand in for them. It can't for `docker/`
and `.dockerignore`.

## Steps

Order: P1 to P5, then P6. One commit for each of P1 to P5. The main session makes the edits in
`.claude/`, because the user approves each one. Run `pnpm format` after a table changes.

### P1. The review skill

Owner: main session. File: `.claude/skills/review/SKILL.md`.
Findings: code #3, sec #1, sec #2, sec #3, tests #1, tests #2, tests #3.

1. **Step 4, test data.** Replace the bullet that starts "Anything the game or its journeys" with:

   ```markdown
   - `docker/` or `package.json` changed: `pnpm check:docker`. `.github/workflows/ci.yml` changed:
     `pnpm check:shards`.
   - Anything the game, its journeys or their image are built from changed: the full journeys in the
     container (`.claude/rules/container-journeys.md`). That is `src/` apart from unit tests and
     `src/test-support/`, `public/`, `index.html`, `tests/e2e/`, `vite.config.ts`,
     `playwright.config.ts`, `tsconfig.json`, `package.json`, the lockfile, `pnpm-workspace.yaml`,
     `docker/` and `.dockerignore`.
   - An earlier run counts instead only if none of those files has changed since, uncommitted changes
     included. Give its run number or commit.
     - CI: every `e2e-shard` job ran and passed. A green `e2e` alone isn't enough, because it is also
       green when the shards were skipped. If it links an earlier run, check that one. CI never
       counts for `docker/` or `.dockerignore`, because it doesn't use the image.
     - Container: it was the full suite and passed by the rules in that file. Give the count from its
       `Running N tests` line.
   ```

2. **Table, new row** between the first and the second (sec #1):

   ```markdown
   | `src/save.test.ts`, `src/controls.test.ts`, `src/log.test.ts`, `src/diag.test.ts`, `tests/e2e/diag.spec.ts` | code, security, test |
   ```

   `src/log.test.ts` is added to the reviewer's four, because it checks that the log touches no
   storage or network.

3. **Table, the `src/game/` row** (sec #2). The condition becomes: "if no added or removed line
   touches a log call, storage, the URL, the network, the DOM, `import.meta.env`, dynamic code
   (`eval`, `new Function`) or a value that `src/save.ts` checks against (`MAP_ORDER`, hero ids,
   `DIFFICULTIES` keys, `LEVELS_PER_MAP`, `FINAL_MAP`, `BOSS_LEVEL`)".
4. **Small changes, the list of what is never small** (sec #3, tests #3). The end becomes:

   ```markdown
   the CI scripts, `.claude/hooks/`, `.claude/settings.json`, `.claude/agents/pen-tester.md`,
   `.claude/rules/container-journeys.md`, `docker/`, `.dockerignore`, `pnpm-workspace.yaml`, a
   lowered coverage threshold, a longer `coverage.exclude`, or a `pen-tester` review.
   ```

Acceptance: `pnpm test:hooks` and `pnpm format:check` pass. Three paper checks against the new text:
a change to only `docker/` asks for a container run, a change to only `src/save.test.ts` picks
security, and a container run of one spec doesn't count.

### P2. The add-map skill

Owner: main session. File: `.claude/skills/add-map/SKILL.md`.
Findings: code #1, tests #4, tests #5.

1. Swap steps 3 and 4, so the plan comes before any code. The opening line of the new step 3:

   ```markdown
   3. Six worlds are built in, so a seventh needs a plan from the architect. Stop here until the plan
      answers all of these:
   ```

   Its five bullets stay as they are. "Add, following how the Cloud Palace does it" becomes step 4,
   and its first bullet says "(step 3 says why)".

2. In the Tests step, `expectArt(page, worldKeys('<id>'))` becomes `expectArt(page, bgKeys('<id>'))`.
3. At the end of the Tests step, add:

   ```markdown
   Also cover what step 3 raises:

   - Map select reaches the new card by keyboard (`tests/e2e/map-select.spec.ts`) and by tap
     (`tests/e2e/touch-map-select.spec.ts`).
   - `src/save.test.ts`: a version 1 save doesn't mark the new world as cleared, and a save at King
     Karrot's arena without the new world does what the plan says.
   - `src/game/king.test.ts`: the phases and the new boss's `MINI_QUEUES` entry.
   - A touch journey in which ATTACK hurts the new boss, as in `tests/e2e/touch-reef.spec.ts`.
   ```

   The reviewer asked for the whole boss journey on touch. One hit is enough, because it proves the
   pads work in that fight and the keyboard journey beats the boss.

Acceptance: `pnpm test:hooks` and `pnpm format:check` pass. No step before the plan edits a file, and
every step number named in the text is right.

### P3. The agents and spec-sync

Owner: main session. Files: `.claude/agents/perf-reviewer.md`, `.claude/agents/pen-tester.md`,
`.claude/agents/test-quality-reviewer.md`, `.claude/agents/test-writer.md`,
`.claude/agents/game-dev.md`, `.claude/skills/spec-sync/SKILL.md`.
Findings: code #2, code #4, code #5, code #9, sec #5, sec #6, tests #3, tests #7.

| File                       | Change                                                                                                                                                                                                                                                                                             |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `perf-reviewer.md`         | "(one world's backgrounds are about 6 MB of GPU texture plus 6 MB of canvas, and only the current world's art may stay loaded, ADR 0013)" (code #2)                                                                                                                                                |
| `perf-reviewer.md`         | The FAIL line: "FAIL if a change would make the game stutter on a mid-range phone, leak memory across levels, raise `scripts/bundle-budget.json` without a stated reason, or add more than 25 kB (gzip) of game code for a world without the architect's yes (docs/spec/deployment.md)." (code #5) |
| `pen-tester.md`            | In the description, "Use before a release." becomes "Use only when the user asks for it." (code #4, sec #6)                                                                                                                                                                                        |
| `pen-tester.md`            | At the end of Source check: "The check finds a stale image, not hostile code. `/work` is writable, so code that ran in an earlier probe could have changed the list or a script." (sec #5)                                                                                                         |
| `test-quality-reviewer.md` | The FAIL line ends: "if coverage is below a threshold, if a threshold was lowered, or if `coverage.exclude` grew and nothing in the change records the user's yes." (tests #3)                                                                                                                     |
| `game-dev.md`              | After "Scenes read them.": "Coverage doesn't count `src/game/enemies.ts` and `src/game/bosses.ts`, so put a new rule in another file there, or give it a test of its own." (tests #7)                                                                                                              |
| `test-writer.md`           | Rewrap line 13 at 100 characters (code #9)                                                                                                                                                                                                                                                         |
| `spec-sync/SKILL.md`       | Rewrap line 12 at 100 characters (code #9)                                                                                                                                                                                                                                                         |

Acceptance: `pnpm test:hooks` and `pnpm format:check` pass. "before a release" is gone from
`pen-tester.md`. `qa-tester.md` keeps it, because CLAUDE.md sets no such limit for that agent.

### P4. The testing rule

Owner: main session. File: `.claude/rules/testing.md`. Findings: tests #6, tests #7.

1. The paragraph under Coverage becomes:

   ```markdown
   Every threshold in `vitest.config.ts` is 100%, checked in CI. Below it, the build fails. New files
   count from the start (ADR 0011, third amendment). The Stop hook checks it too, but only while a
   TypeScript file has uncommitted changes and no background agent is working. After any other
   change, such as one to `scripts/*.mjs` alone, run `pnpm test:coverage` yourself.
   ```

2. The first bullet becomes:

   ```markdown
   - Scenes, `src/ui/`, sprites (`src/game/enemies.ts` and `src/game/bosses.ts` too), art and page
     set-up are covered by Playwright journeys and not by line counts. `vitest.config.ts` lists them
     under `coverage.exclude`, with two thin script entries. Adding a file there lowers the bar, so it
     needs the user's yes. A new rule goes in a file that is counted, or gets a test of its own.
   ```

Acceptance: `pnpm test:hooks` and `pnpm format:check` pass. The bullet matches `coverage.exclude`.

### P5. Docs

Owner: `architect`. Files: `docs/STATUS.md`, `docs/decisions/0004-agent-workflow.md`,
`docs/reviews/2026-12-24-claude-instructions-plan.md`.
Findings: code #6, code #7, code #8, sec #2, sec #4.

1. **STATUS, the guard item** under Claude setup and hooks (code #6, sec #4). Add: "Take the live
   site out of `.claude/hooks/allowed-hosts.json`, correct its comment, and make the test `reading the
live game headers` in `hooks.test.mjs` expect a block. Agents may no longer read those headers
   (user, 2026-12-24)."
2. **STATUS, this phase.** Reviewed, with the counts from this list and what the user decided.
3. **ADR 0004, the bullet "Reviewers never fix"** (code #8). It becomes: "Reviewers never fix.
   `/review` consolidates their reports, the architect triages them into a proposed fix list, and
   builders fix only what the user approves. A small change has no report file and no fix list (see
   the amendment of 2026-12-24)."
4. **ADR 0004, the amendment's bullet on game rule files** (sec #2). Add dynamic code and the values
   that `src/save.ts` checks against to the condition, so it matches P1.
5. **The plan, Going back** (code #7). The line on the short way becomes: "Only the short way: in the
   review skill, remove step 8, the word 'Otherwise' in step 9 and the Small changes section. In
   CLAUDE.md step 4, remove '(not for a small change)'. Undo the matching lines in `architect.md`, the
   PR template and ADR 0004."

The tables and quotes in the plan stay as approved. ADR 0004 says that only the skill's copy counts.

Acceptance: `pnpm format:check` passes. The condition in ADR 0004 names the same things as the skill.

### P6. Check and open the PR

Owner: main session. No files.

- `pnpm test:hooks`, `pnpm lint` and `pnpm format:check` pass.
- `/spec-sync`, with its new step 6, shows no drift from this branch.
- The PR's journeys are skipped as `whole-pr`, because only docs and `.claude/` changed. That is
  expected here.

## Open questions for the user

**Answers (user, 2026-12-24):** 1 yes. 2 yes. 3 yes, all of P1 to P5 as written. The questions as
they were asked:

1. **May security also review two more kinds of change?** They are the tests of saves, key bindings,
   the log and the panel (sec #1), and lines in `src/constants.ts` that saves are checked against
   (sec #2). This widens the table you approved. I recommend yes. It costs one more reviewer on those
   changes. If no, items 2 and 3 of P1 and item 4 of P5 drop out.
2. **May the list of what is never small grow?** It would gain `.dockerignore`, `pnpm-workspace.yaml`,
   `pen-tester.md`, `container-journeys.md` (sec #3), a lowered coverage threshold and a longer
   `coverage.exclude` (tests #3). This also changes what you approved. I recommend yes. If no, item 4
   of P1 drops out, and the FAIL line in P3 still catches the two coverage cases.
3. **Do you approve the rest of P1 to P5 as written?** Name any item to leave out.
