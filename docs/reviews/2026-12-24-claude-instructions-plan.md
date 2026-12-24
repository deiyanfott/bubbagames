# Plan: lighter reviews and up-to-date instructions (2026-12-24)

Branch `chore/claude-review-and-instructions`, from `main` at e3b2e98. **The user approved this plan
on 2026-12-24 (C0), with the recommendation on all five questions.** C7 is not in this PR.

PR title: `chore(claude): fit reviews to the change and update instructions`.

| Item                                 | Steps  | My view                                         |
| ------------------------------------ | ------ | ----------------------------------------------- |
| 1. Fewer reviewers for small changes | C1, C2 | In                                              |
| 2. Lighter paperwork for small fixes | C1, C2 | In                                              |
| 3. Agents' instructions up to date   | C3, C5 | In                                              |
| 4. A routine for bugs                | C4     | In                                              |
| 5. Key files in `.gitignore`         | C7     | Dropped here. Goes in the next PR that has code |
| 6. Source check before a pen test    | C6     | In (user, 2026-12-24)                           |

Out of scope: `guard.mjs`, `settings.json`, every hook, `package.json`, `scripts/`, the visual
checklist for `qa-tester`, accessibility and all else on hold. Items 1 to 4 and 6 need none of them.

This plan comes from reading the files and the review reports. Nothing was run.

## Rules for every step

- The main session makes every edit in `.claude/` and CLAUDE.md with the Edit tool, because the user
  approves each one. The architect edits `docs/` and `codebase-overview`.
- CLAUDE.md, `working-style.md`, `writing-style.md` and `git.md` load in every session. None gets
  longer. Only CLAUDE.md changes.
- After each step: `pnpm test:hooks` (it parses the frontmatter of every agent, skill and rule) and
  `pnpm format:check`. A `description` that holds a colon stays in single quotes.
- One commit for each step, so each can be reverted alone.

## Item 1: which reviewers run

Each changed file takes the first row that matches, from the top. The reviewers for the change are
all those named for any of its files.

| Changed file                                                                                                                                                                               | Reviewers                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------- |
| `docs/spec/privacy.md`, `docker/`, `.dockerignore`, `tests/e2e/production.spec.ts`, `tests/e2e/serve-dist.mjs`                                                                             | All five                                                 |
| `*.test.ts`, `src/test-support/`, the rest of `tests/`                                                                                                                                     | code, test                                               |
| `src/game/`, `src/constants.ts`, `src/puzzles.ts`, `src/sfx.ts`, if no added or removed line touches a log call, storage, the URL, the network, the DOM or `import.meta.env`               | code, performance, test                                  |
| `.github/` (not its `.md` files), `scripts/` (not its `.md` files), `playwright.config.ts`, `vitest.config.ts`, `eslint.config.mjs`, `tsconfig.json`                                       | code, security, performance, test                        |
| `.claude/`, `CLAUDE.md`                                                                                                                                                                    | code, security, test                                     |
| `.gitignore`                                                                                                                                                                               | code, security, privacy                                  |
| `docs/spec/deployment.md`, and an ADR that describes a security or privacy control                                                                                                         | code, security, and privacy if the control is about data |
| Other `.md` files                                                                                                                                                                          | code                                                     |
| Anything else: the rest of `src/` (scenes, art, touch, controls, saves, log), `public/`, `index.html`, `wrangler.jsonc`, `package.json`, the lockfile, `vite.config.ts`, new kinds of file | All five                                                 |

- **Mixed changes** add up. Docs beside code add nothing, because `code-reviewer` runs anyway.
- **Unsure** means: a file fits no row, two people could place it in different rows, or the change
  does more than its files suggest (a test that turns off a check, a move between folders). Then all
  five run.
- **A new world, boss, screen or stored value** gets all five, whatever its files.
- **The user asks for all five** with `/review all`, `/review <base> all`, or in plain words.
- **A second look:** each reviewer already says when another should look. If that one didn't run, it
  runs then, before the findings go to the user.
- **`pen-tester`** is never in the table. The question to the user stays.
- The skill names the chosen reviewers, the skipped ones and the reason, before it starts them.

### Paper test

Reviewers skipped by this table, on every past review with a report. The main
session checked the file lists of these six against git (2026-12-24). #48 also changed
`package.json`, so it would have had all five.

| PR  | Changed                                    | Skipped              | Medium or higher in all | Missed | Low ones missed |
| --- | ------------------------------------------ | -------------------- | ----------------------- | ------ | --------------- |
| #42 | Scenes, bosses, art, saves, journeys       | None                 | 12                      | 0      | 0               |
| #45 | Controls, scenes, tests                    | None                 | 1                       | 0      | 0               |
| #47 | Dockerfile, `.claude/`, journeys, docs     | None                 | 10                      | 0      | 0               |
| #48 | Workflows, `scripts/`, `package.json`      | None                 | 7                       | 0      | 0               |
| #49 | Touch, controls, scenes, CI weights, tests | None                 | 3                       | 0      | 0               |
| #50 | `.claude/`, docs                           | Performance, privacy | 9                       | 0      | 2               |

- **No medium or higher finding is missed.** The two low ones: the time the hook tests take, and a
  failed check that runs again (#50, both won't fix).
- **The saving is small on these six:** 2 reviewer runs of 30. Four of them were large or touched
  scenes. The gain is in docs, tests, `.claude/` and comment changes, which had all five by the
  letter of today's skill.
- **Older reports** (#8, #18, #21, #27, #29, #31 to #33, #38 to #41, #44): none is missed. #38
  ran only code and security. The table would have added performance and test.
- **What a narrower table would have missed**, and why these rows are as wide as they are:
  - Without test on `.claude/`: 5 medium findings in #47 (three in a rule file) and 6 in #50.
  - Without performance on CI: 1 in #48. Without performance or privacy on `docker/`: 2 in #33.
  - Without privacy on `src/art.ts` and log calls: 1 in #27.
- **What the test can't show.** No past PR changed only the third row's files, only tests or only
  docs. The third row rests on this: `security-reviewer` has never had a medium finding in `src/`,
  and privacy had one, about a log entry, which the row's condition catches.

## Item 2: small fixes

The reviewers and their format don't change. `reviewer-format.mjs` checks each report as it arrives
and never looks for a file, so it needs no change. What changes is what happens after.

**Small** means all of these. The skill decides once the reports are in:

1. One fix, clean-up, test or docs change, up to 200 changed lines outside docs and tests. The
   200 is a starting value, not a measured one.
2. No reviewer said FAIL. No finding is high or critical. None from security or privacy is medium.
3. At most five findings are medium or are proposed as fix now.
4. It is not on the list below.

**Always the full paperwork:** a new feature or world, a new or changed ADR decision, a
change to saves or stored keys, `docs/spec/privacy.md`, `public/_headers`, `wrangler.jsonc`, a new
dependency, `.github/workflows/`, the CI scripts, `.claude/hooks/`, `.claude/settings.json`,
`docker/`, any review with `pen-tester`, and whenever the user asks. When unsure, full.

**The short way:**

1. The main session shows every finding in its answer, a row each: lens, number, severity, file,
   issue, proposal (fix now, fix later, reject) and reason. It gives each verdict and names the
   reviewers that were skipped. It leaves out no finding and changes no severity.
2. The user says what gets fixed. Nothing is fixed before that.
3. Builders fix what the user approved, and only that.
4. The main session adds the fix later items to docs/STATUS.md. The PR text lists the findings
   and what was decided, so there is a record without a file.

**The architect** isn't started for a small change. It is asked when a finding needs a change to the
spec or an ADR, when a proposal is in doubt, or when the user wants a second view. If its answer
makes the change larger than small, the full way applies.

This has one weak spot: the main session often wrote the change it now sorts findings for. That is
why the user sees every finding, rejected ones too, and not a selection.

None of the six PRs above would have been small. #50 is out because of the hooks, #45 because of
stored bindings. The short way is for changes like the open HUD label and comment items.

**Fits with:** CLAUDE.md, Workflow, step 4 and ADR 0004 say today that the architect always triages
and that builders fix only what is on the fix list. Both change in C2. Reviewers still only report.

## C1. `/review` and the reviewers (items 1, 2)

Owner: the main session.

**`.claude/skills/review/SKILL.md`.** Description: "Run the lenses that fit the changed files,
in parallel, and give the user one set of findings. Reviewers only report, and nothing is
fixed here." Argument hint: `[base-branch, default main] [all]`. The steps become:

1. Get the change set as today. `all` in the arguments is not a branch: it means all five reviewers.
2. If the branch changes what ships to the live site, ask the user whether to add `pen-tester`. It
   runs only in the container.
3. Choose the reviewers: the table and the lines under it from item 1. Tell the user who runs, who
   doesn't and why.
4. Get the test data through `output-summariser`:
   - `.claude/` changed: `pnpm test:hooks`.
   - `src/`, `scripts/`, tests or config changed: `pnpm test:coverage`.
   - Anything the game or its journeys are built from changed: the full journeys in the container.
     That is `src/` apart from unit tests and `src/test-support/`, `public/`, `index.html`,
     `tests/e2e/`, `vite.config.ts`, `playwright.config.ts`, `package.json` and the lockfile. A
     green CI run or container run of the same code counts, with its number or commit.
   - Docs only: none.
5. Launch the chosen reviewers in parallel, as today.
6. The note on the SubagentStop hook stays. New: if it warns that it can't read a transcript, check
   that report by hand.
7. Small change (the four points from item 2): follow the short way and stop there.
8. Otherwise: write the report file as today, name the skipped reviewers in its summary, hand it to
   the `architect`, and tell the user the verdict, both paths and any questions.

Step 4 replaces "If scenes, controls or `public/_headers` changed", which skips bosses, enemies and
level generation.

**The reviewers.** The table sends them files that their own lists don't mention:

| File                       | Change                                                                                                                                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `security-reviewer.md`     | Add: "Guardrails in `.claude/`: a hook, permission or agent instruction that allows more than it says, and steps that run commands outside the sandbox or the container."                                                                                          |
| `perf-reviewer.md`         | Replace "(each map is about 12 MB, mostly backgrounds)" with "(one world's backgrounds are about 6 MB, and only the current world's art may stay loaded, ADR 0013)". Add "CI time: the slowest shard, downloads without a time limit". See C3 for the bundle limit |
| `privacy-reviewer.md`      | Add: "log entries (`src/log.ts`): only what privacy.md, Diagnostics allows. No finger coordinates, stored text or key codes." ADR 0010 asks this reviewer for it, but its file never said so                                                                       |
| `test-quality-reviewer.md` | Add: "for `.claude/` changes, hook tests that would miss a break, and written steps that can report a pass that didn't happen". For the coverage lines, see C4                                                                                                     |

Check:

- In a new session, `/review` on this branch chooses code, security and test.
- `/review all` announces all five. Stop it there.

## C2. The workflow around it (items 1, 2)

**CLAUDE.md** (main session). Workflow steps 3 and 4 are five lines today and stay five:

```
3. `/review` runs the review lenses that fit the changed files (code quality, security, performance,
   test quality, privacy), and `pen-tester` only if the user wants it. **Reviewers only report.**
4. The user decides what gets fixed. `architect` triages the report into a fix list first. For a
   small change the findings stay in the answer, with no files (`/review` says what is small).
   Builders fix only what is approved.
```

**`.claude/agents/architect.md`** (main session). In the description, "after every /review" becomes
"after a /review that wrote a report". Under triage, add: "A small change has no report and no fix
list. You are then asked only about a finding that touches the spec or an ADR. Answer it, and write
no file for it unless the spec or an ADR changes."

**`.claude/agents/game-dev.md`** (main session). "Work only on tasks in the architect's plan or fix
list" gains "or on findings the user approved".

**`.github/pull_request_template.md`** (main session). "`/review` run, and the architect's fix list
is done" becomes "`/review` run, and all approved fixes are done. For a small change, findings and
decisions are listed above". A `.md` file, so CI still skips the journeys.

**`docs/decisions/0004-agent-workflow.md`** (architect). A dated amendment: reviewers are chosen by
the files changed, and a small change has no report or fix list. It gives the options (all five
always, by files, by the main session's judgement), and why the second. The bullet "Reviewers never
fix" points to it. No new ADR, because this changes the workflow ADR 0004 decided.

Check: no file says that every review ends in a fix list. Search for `fix list`, `every /review`
and `all review lenses` in `.claude/`, `CLAUDE.md`, `README.md` and `.github/`.

## C3. Instructions that are out of date (item 3)

Owner: the main session. All five points in STATUS are true. Each was checked against the code.

**From STATUS:**

| File                        | Fault                                                                 | Change                                                                                                                                                                                                                                                   |
| --------------------------- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `skills/add-map/SKILL.md`   | Written for a fixed order of worlds. Its hint names worlds that exist | The new step below. Hint: `[map-id]`                                                                                                                                                                                                                     |
| `skills/spec-sync/SKILL.md` | Doesn't check `codebase-overview`, which says it does                 | Add step 6: "`codebase-overview`: every path in its table exists, every file in `src/`, `scripts/` and `docker/` has a row or falls under one, and How a level runs matches the code." Step 1 also gains `src/game/map-select.ts` and `src/game/king.ts` |
| `skills/review/SKILL.md`    | Journey triggers too narrow                                           | Done in C1                                                                                                                                                                                                                                               |
| `agents/game-dev.md`        | Told to use `/add-map`, which only the user can start                 | "For a new map, follow the steps in `.claude/skills/add-map/SKILL.md`. Only the user can start `/add-map`."                                                                                                                                              |
| `rules/testing.md`          | Coverage tiers, but every threshold is 100%                           | Done in C4                                                                                                                                                                                                                                               |

New step in `add-map`, before Tests:

> Six worlds are built in, so a seventh needs a plan from the architect first. It must answer:
>
> - **Map select:** `CARD_YS` in `src/scenes/MapSelectScene.ts` has two rows of three. Where does a
>   seventh card go, on a phone too? Add its colour to `MAP_SWATCH`.
> - **Order:** add the id at the end of `MAP_ORDER`. A v1 save counts every world before its own as
>   cleared (`src/save.ts`), so a world put in the middle would be marked as beaten.
> - **King Karrot:** he opens when every world in `MAP_ORDER` is cleared. A saved game at his arena
>   would go back to map select until the new world is beaten. Is that wanted?
> - **His fight:** one mini boss for each world, but `KING_PHASE_PERCENTS` has six phases. The new
>   boss needs a `MINI_QUEUES` entry, and his arena must stay in its art budget.
> - **The text "six"** in the specs, the README, `game-rules` and `privacy-rules`.

**Found beyond the list:**

| File                                                                   | Fault                                                                                                                        | Change                                                                                                           |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `agents/perf-reviewer.md`                                              | "each map is about 12 MB" drawn at boot. Since ADR 0013 only the current world is loaded                                     | In C1                                                                                                            |
| `agents/perf-reviewer.md`                                              | FAIL above 100 KB. The real limits are `scripts/bundle-budget.json` and 25 kB of game code a world                           | "FAIL if ... or raises `scripts/bundle-budget.json` past what docs/spec/deployment.md accepts, without a reason" |
| `rules/phaser.md`                                                      | "Use the `add-map` skill", the same fault as `game-dev`. Two bullets under Input are split by an empty line                  | "Follow the steps in `.claude/skills/add-map/SKILL.md`". Join the list                                           |
| `skills/codebase-overview/SKILL.md`                                    | "New map: `/add-map <id>`", and missing files                                                                                | In C5                                                                                                            |
| `agents/qa-tester.md`                                                  | Desktop journeys leave out map select, the hero select before King Karrot and his fight                                      | Add them to the list                                                                                             |
| `agents/test-writer.md`                                                | "Meet the coverage tiers". Leaves out scripts, whose tests are `scripts/*.test.mjs`                                          | "Keep coverage at 100% (`.claude/rules/testing.md`)". Name the scripts                                           |
| `agents/code-reviewer.md`, `agents/game-dev.md`, `rules/code-style.md` | Game data "in `constants.ts`, `level.ts` and `puzzles.ts`". Rules also live in `king.ts`, `candy.ts`, `forest.ts` and others | "`src/constants.ts`, `src/puzzles.ts` and the rule files in `src/game/`"                                         |
| `agents/pen-tester.md`                                                 | "Always rebuild it before a pen test" sits on a line of its own in the middle of a bullet                                    | Join the lines. C6 touches the same bullet                                                                       |
| `agents/pen-tester.md`, `agents/qa-tester.md`                          | Both may read the live site's headers with curl. CLAUDE.md rule 8 says never to probe the live site                          | Remove it from both (question 3)                                                                                 |

Checked and still right: `comments.md`, `container-journeys.md`, `output-summariser.md`,
`security-reviewer.md` apart from C1, `game-rules`, `privacy-rules`, `git.md`, `working-style.md`,
`writing-style.md` and the rest of CLAUDE.md.

One stale comment is in code and stays out of this PR: `vitest.config.ts` names coverage tiers and
"the higher tier". It is in STATUS for the next PR that has code.

Check: open each file named in the new text and find the name. `/spec-sync` in C8 runs with its
new step.

## C4. `testing.md` (items 3, 4)

Owner: the main session. The rule loads only when tests are edited, so its length costs little.

**Coverage.** Replace the table and the sentence above it, and drop the bullet about minimums:

> Every threshold in `vitest.config.ts` is 100%, checked in CI and by the Stop hook. Below it, the
> build fails. New files count from the start.
>
> - Scenes, sprites, art and page set-up are covered by Playwright journeys and not by line counts.
>   `vitest.config.ts` lists them under `coverage.exclude`. Adding a file there lowers the bar,
>   so it needs the user's yes.

The bullets on shell scripts, on lines run and on never lowering a threshold stay. The heading stays
"Coverage". In `test-quality-reviewer.md`, "Check coverage against the tiers" becomes "Check that
coverage is 100% and that `coverage.exclude` didn't grow".

**Bugs.** A new section:

> ## Fixing a bug
>
> 1. Reproduce it, and write down the steps. If you can't, say so and stop. Add it to docs/STATUS.md
>    under Waiting for it to happen again. Don't fix a guess.
> 2. Write a test that the bug makes fail, and see it fail: a unit test for logic, a journey for
>    what only shows in the browser. If no test can catch it, such as a fault on one device, say
>    why in the PR.
> 3. Fix the cause. See the test pass, and run the tests around it.
> 4. Add a rule only when the same mistake could be made elsewhere. Put it in the rules that load
>    for that code, in one or two lines. For a one-off, the test is enough.

`game-dev.md` gains one line, because this rule doesn't load for files in `src/`: "For a bug, follow
Fixing a bug in `.claude/rules/testing.md`."

Check: the next real bug follows the four steps. Nothing to run now.

## C5. `codebase-overview` (item 3)

Owner: the architect.

- New rows: `src/game/health.ts`, `src/game/swim.ts`, `src/game/reef.ts`, `src/ui/tap.ts` and
  `src/style.css` (found while building).
- `scripts/` also holds the shard check and the Docker version check. `.github/` also holds the PR
  title check.
- "New map: `/add-map <id>`" gains "(the user starts it, and builders follow its steps)".
- Wrap the two very long lines under How a level runs.

Check: the new step 6 of `/spec-sync` finds nothing.

## C6. A source check before a pen test (item 6)

Owner: the main session. File: `.claude/agents/pen-tester.md` only.

**The gap** (PR #47 review, sec #7): agents share one image tag. Another agent's build, or a failed
build, leaves other code under the tag, and nothing in the pre-flight would notice.

**No change to `guard.mjs`, `settings.json`, `package.json` or the Dockerfile is needed.** The image
holds the source at `/home/pwuser/app` next to the build made from it. `.dockerignore` lets in the
files listed below. The allowed run command mounts the scratch folder at `/work` and starts any
script in it, so the list goes there. The check runs in the script, not in the `docker` command.

1. On the host, from the repo root and before the build, write the list:

   ```bash
   git ls-files -z --cached --others --exclude-standard -- package.json pnpm-lock.yaml pnpm-workspace.yaml index.html tsconfig.json ':(glob)*.config.ts' src public tests | xargs -0 shasum -a 256 > <scratch>/pt/source.sha256
   ```

2. Build the image, as today.
3. Begin `preflight.sh` and every probe script with this. Each run takes the image the tag points
   to at that moment, so checking once isn't enough:

   ```bash
   cd /home/pwuser/app || exit 1
   sha256sum --check --strict --quiet /work/source.sha256 || exit 1
   test "$(find package.json pnpm-lock.yaml pnpm-workspace.yaml index.html tsconfig.json ./*.config.ts src public tests -type f | wc -l)" -eq "$(wc -l < /work/source.sha256)" || exit 1
   ```

   The first check finds a changed or missing file. The second finds one that was deleted since.

If it fails, stop and report it. Don't write a new list to make it pass.

- `git ls-files` leaves out ignored files such as `.env`, so no secret is read. It lists new files
  that aren't committed yet, as the build does.
- A file that only one side has (a secret that `.dockerignore` drops but git doesn't ignore) fails
  the check. That is the safe side.
- The `pnpm audit` run has no mount, so it can't be checked. It reads only the lockfile. Run it
  straight after a run that passed.
- The list says nothing about the Dockerfile itself. Building it again covers that.
- Journeys don't get this check. Their rule is to build before every run and not to build from two
  worktrees.

Check, in the container, with no pen test:

| Try                                                                      | Expect                |
| ------------------------------------------------------------------------ | --------------------- |
| List, build, run a script with only the check                            | Exit 0                |
| Change a comment in a file in `src/`, write a new list, don't build, run | Not 0, names the file |
| Add an empty file in `src/`, write a new list, don't build, run          | Not 0                 |
| Undo both. Remove one line from the list, run                            | Not 0, from the count |

**Result (2026-12-24):** all four came out as expected in the container, and `src/` is unchanged. The
host's `shasum` and the image's `sha256sum` agree on the format.

## C7. Key files in `.gitignore` (item 5, not in this PR)

The user chose the next PR with code (2026-12-24). It is in docs/STATUS.md, Claude setup and hooks.

Owner: the main session. Add under Environment files: `*.pem`, `*.key`, `*.p8`. The main
session checked that no tracked file matches. `.dockerignore` has the same three.

**What it costs.** `.gitignore` counts as code in `scripts/ci-changes.sh`:

- One full run of the journeys on the PR and a second on `main` after the merge. Each takes about 9
  minutes in four shards. The minutes are free, because the repo is public.
- `privacy-reviewer` joins the review.

**How to keep it at one run on the PR.** Commit it first and open the draft PR with only that
commit. Wait for the green run before the next push. Each later push changes only `.claude/` and
docs, and reuses the last green run (ADR 0011). Two things break the chain: a push before the run is
green, and a merge to `main` in between. Both cost one more full run.

**My view:** leave it out and put it in the next PR with code, such as the test-only PR. There the
journeys run anyway and it costs nothing. It isn't urgent: no such file is in the repo, and the
guard already stops agents from reading or writing one. If the user wants it closed now, it fits
here for the cost above.

Check: read the three lines. The guard blocks any command that names such a file, so `git
check-ignore a.pem a.key a.p8` is for the user's own terminal, if they want it.

## C8. Try it, review it, open the PR

1. `pnpm test:hooks`, `pnpm lint` and `pnpm format:check` pass.
2. In a new session, run `/review` on this branch, so the skill reviews itself. It should pick code,
   security and test. It then has to take the full way, because C2 changes an ADR.
3. `/spec-sync`, with its new step.
4. Ask the user about `pen-tester` only if something ships to the site. Nothing does.
5. The user merges. CI skips the journeys on the PR and on `main`.

## Risks

- **A finding is missed because its reviewer didn't run.** The paper test shows none, but rests on
  few small changes. What limits it: unsure means all five, a reviewer can call in another, and
  the user can ask for all. After ten reviews, or at the first bug a skipped reviewer would likely
  have found, look at the table again.
- **The main session calls a change small too easily.** The exceptions are fixed, and the user
  sees every finding.
- **The table goes out of date** when files move. A file it doesn't name gets all five, so it fails
  towards more review.
- **Less history.** Small changes leave no file in `docs/reviews`. The PR text holds the record.
- **Instructions are not enforced.** An agent can overlook a rule. No hook checks the choice of
  reviewers, and this PR adds none.

## Going back

- Everything: revert the PR. No data, build or setting depends on it.
- Only the choice of reviewers: use `/review all` from then on, or revert C1's commit.
- Only the short way: in the review skill, remove step 8, the word "Otherwise" in step 9 and the
  Small changes section. In CLAUDE.md step 4, remove "(not for a small change)". Undo the matching
  lines in `architect.md`, the PR template and ADR 0004.
- C6 is a commit of its own.

## Questions for the user

**Answers (user, 2026-12-24):** 1 yes. 2 yes. 3 no, remove it from both files. 4 yes. 5 no, in the
next PR with code. The questions as they were asked:

1. **May game rule files (`src/game/`, constants, puzzles, sound) do without security and privacy,
   when no log, storage, URL or network line changes?** I recommend yes. No past PR tests it. If
   no, delete the third row, and they get all five.
2. **For a small change, may the main session propose fixes, without the architect?** I recommend
   yes: you see every finding and decide. If no, the architect sorts them in its answer, still
   without a file.
3. **May agents read the live site's headers with curl?** Two files say yes. CLAUDE.md rule 8 says
   never. I recommend no: remove it from both files. You can still check the headers yourself. The
   guard's list of allowed hosts would still let it through, and that belongs to the guard PR.
4. **C6, the source check, in this PR?** I recommend yes.
5. **C7, `.gitignore`, in this PR?** I recommend the next PR with code.
