---
name: review
description: Run the review lenses that fit the changed files, in parallel, and give the user one set of findings. Reviewers only report, and nothing is fixed here.
argument-hint: '[base-branch, default main] [all]'
disable-model-invocation: true
---

Review the current changes. Arguments: `$ARGUMENTS`. The word `all` is not a branch: it means all five
reviewers. What is left is the base (use `main` if empty).

1. Get the change set: `git diff --stat <base>...HEAD` and `git diff <base>...HEAD`, plus any
   uncommitted changes from `git status`. List the changed files.
2. If the branch changes what ships to the live site, ask the user whether to add `pen-tester`. It
   runs only in the container.
3. Choose the reviewers (below). Tell the user who runs, who doesn't and why.
4. Reviewers can't run commands, so get their test data through `output-summariser`:
   - `.claude/` changed: `pnpm test:hooks`.
   - `src/`, `scripts/`, tests or config changed: `pnpm test:coverage`, with the pass and fail counts
     and the coverage table.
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
   - Docs only: none.
5. Launch the chosen reviewers **in parallel**, giving each the list of changed files and the diff
   (and the test data to `test-quality-reviewer`).
6. The SubagentStop hook already sends back a report without a verdict and findings table once. If a
   report is still malformed, say so with the findings. If the hook warns that it couldn't read a
   transcript, check that report by hand.
7. If a reviewer says that one who was skipped should look, run that one now.
8. Small change (below): follow the short way and stop there.
9. Otherwise, write the consolidated report to `docs/reviews/<YYYY-MM-DD>-<branch>.md`:
   - A summary table: lens | verdict | count of critical/high/medium/low, and who was skipped
   - Each lens's report, unchanged

   Hand it to the `architect` agent to triage into a fix list. Then tell the user the overall verdict
   (worst of all lenses), the paths of the report and fix list, and any open questions.

Do not change any code in this skill.

## Choosing the reviewers

Each changed file takes the first row that matches, from the top. Run every reviewer named for any
of the files.

| Changed file                                                                                                                                                                                                                                                                                                                                             | Reviewers                                                |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| `docs/spec/privacy.md`, `docker/`, `.dockerignore`, `tests/e2e/production.spec.ts`, `tests/e2e/serve-dist.mjs`                                                                                                                                                                                                                                           | All five                                                 |
| `src/save.test.ts`, `src/controls.test.ts`, `src/log.test.ts`, `src/diag.test.ts`, `tests/e2e/diag.spec.ts`                                                                                                                                                                                                                                              | code, security, test                                     |
| `*.test.ts`, `src/test-support/`, the rest of `tests/`                                                                                                                                                                                                                                                                                                   | code, test                                               |
| `src/game/`, `src/constants.ts`, `src/puzzles.ts`, `src/sfx.ts`, if no added or removed line touches a log call, storage, the URL, the network, the DOM, `import.meta.env`, dynamic code (`eval`, `new Function`) or a value that `src/save.ts` checks against (`MAP_ORDER`, hero ids, `DIFFICULTIES` keys, `LEVELS_PER_MAP`, `FINAL_MAP`, `BOSS_LEVEL`) | code, performance, test                                  |
| `.github/` and `scripts/` (not their `.md` files), `playwright.config.ts`, `vitest.config.ts`, `eslint.config.mjs`, `tsconfig.json`                                                                                                                                                                                                                      | code, security, performance, test                        |
| `.claude/`, `CLAUDE.md`                                                                                                                                                                                                                                                                                                                                  | code, security, test                                     |
| `.gitignore`                                                                                                                                                                                                                                                                                                                                             | code, security, privacy                                  |
| `docs/spec/deployment.md`, and an ADR that describes a security or privacy control                                                                                                                                                                                                                                                                       | code, security, and privacy if the control is about data |
| Other `.md` files                                                                                                                                                                                                                                                                                                                                        | code                                                     |
| Anything else: the rest of `src/`, `public/`, `index.html`, `wrangler.jsonc`, `package.json`, the lockfile, `vite.config.ts`, new kinds of file                                                                                                                                                                                                          | All five                                                 |

All five also run for:

- a new world, boss, screen or stored value, whatever its files
- anything unsure: a file fits no row, two people could place it in different rows, or the change does
  more than its files suggest (a test that turns off a check, a move between folders)
- `all` in the arguments, or a request in plain words

## Small changes

Decide once the reports are in. A change is small when all of these are true:

- One fix, clean-up, test or docs change, up to 200 changed lines outside docs and tests.
- No reviewer said FAIL. No finding is high or critical. None from security or privacy is medium.
- At most five findings are medium or are proposed as fix now.
- It has none of these: a new feature or world, a new or changed ADR decision, saves or stored keys,
  `docs/spec/privacy.md`, `public/_headers`, `wrangler.jsonc`, a new dependency, `.github/workflows/`,
  the CI scripts, `.claude/hooks/`, `.claude/settings.json`, `.claude/agents/pen-tester.md`,
  `.claude/rules/container-journeys.md`, `docker/`, `.dockerignore`, `pnpm-workspace.yaml`, a
  lowered coverage threshold, a longer `coverage.exclude`, or a `pen-tester` review.
- The user hasn't asked for the full report.

When unsure, it is not small.

The short way, with no report file and no fix list:

1. Show the user each verdict, who was skipped, and **every finding**, a row each: lens, number,
   severity, file, issue, proposal (fix now, fix later, reject) and reason. Leave out no finding and
   change no severity.
2. The user says what gets fixed. Nothing is fixed before that, and builders fix only that.
3. Add the fix later items to docs/STATUS.md. List the findings and decisions in the PR text.

Ask the `architect` only when a finding needs a change to the spec or an ADR, a proposal is in doubt,
or the user wants a second view. If the answer makes the change larger than small, go back to step 9.
