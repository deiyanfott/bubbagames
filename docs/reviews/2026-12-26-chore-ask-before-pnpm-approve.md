# Review: ask before pnpm approves packages (PR #70)

Branch `chore/ask-before-pnpm-approve` against `main` (da55c09), at ded0a39, on 2026-12-26.

| Lens         | Verdict  | Critical | High | Medium | Low |
| ------------ | -------- | -------- | ---- | ------ | --- |
| Code quality | PASS     | 0        | 0    | 0      | 3   |
| Security     | CONCERNS | 0        | 0    | 1      | 4   |
| Test quality | CONCERNS | 0        | 0    | 1      | 1   |

Skipped: performance and privacy, because only a Claude setting and a docs file change, and `pen-tester` (user).

Test data: the hook tests passed (768 tests, 767 passed, 0 failed), and CI is green (run 51940823231) with the
browser journeys skipped, because no game code changed.

After the reviews, the user tried `pnpm approve-builds` in a new session and a prompt appeared. It was in auto
mode.

In the reports, paths are relative to the repo and headings are one level lower. Nothing else is changed.

## Code quality

### Verdict: PASS

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                          | Issue                                                                                                                                                                                                                                                                                                                                                                                                | Suggested direction                                                                                                                              |
| --- | ----------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | low                                 | docs/STATUS.md:168 to 171                          | The old checklist item was "The Cloudflare build after the merge succeeds and its log shows pnpm 12.31.0 (user)". The PR removes it and records only that the build succeeded. The log half is dropped without a word. ADR 0005 (line 119) says Cloudflare's Corepack version isn't known, so the version in the log is useful evidence. From what I was given, the user confirmed only the success. | Ask the user whether the log shows pnpm 12.31.0. If yes, say so in the finished phase, as #66 does for wrangler. If it wasn't checked, say that. |
| 2   | low                                 | docs/decisions/0005-pnpm-and-strict-tooling.md:132 | The amendment still calls the first deploy "the real test" and gives no result. The wrangler amendment records its result in the same place (line 97).                                                                                                                                                                                                                                               | Optional: add "It succeeded (user, 2026-12-26)", plus the version if finding 1 confirms it.                                                      |
| 3   | low                                 | docs/decisions/0004-agent-workflow.md:27 to 29     | The summary of what the settings ask about names adding packages and running npx or wrangler, but not approving a package's scripts or skills, or updating pnpm. It is a summary and not a full list, so this is a small drift.                                                                                                                                                                      | Optional: add "approving package scripts or skills" to the sentence, here or in `/spec-sync`.                                                    |

**Checked and fine**

- `.claude/settings.json:41 to 45`: valid JSON, in `ask`, straight after `Bash(pnpm dlx *)`. The five lines match the approved text in docs/reviews/2026-12-26-build-pnpm-12-fixes.md exactly, order included.
- The syntax matches the neighbouring rules. By my knowledge of Claude Code, a trailing ` *` also matches the command with no arguments, so `pnpm approve-builds` alone should prompt. `pnpm approve *` doesn't cover `approve-builds`, so the separate line is needed. I didn't run this. The open item at STATUS.md:31 tests it.
- No `allow` rule overlaps the new lines. `hooks.test.mjs:1739` compares only the `allow` list, which is unchanged, so no test needs an edit.
- STATUS.md agrees with the repo on the `main` commit (da55c09), pnpm 12.31.0 (`package.json:45`, Dockerfile line 16), the review counts (15 findings: 11 fixed, 3 rejected, 1 on permissions) and the approval date. The finished open item is gone and the Dependabot item is kept.
- No writing-style faults in the added text.

**Not checked:** I have no shell, so I didn't run `pnpm test:hooks` or read the commit message body. The fix list names `pnpm test:hooks` as a check for this PR, and STATUS.md doesn't list it.

### Notes for architect

Nothing blocks the merge. Settle finding 1 with one question to the user. Findings 2 and 3 are optional one-line edits.

## Security

### Verdict: CONCERNS

Nothing got looser. The diff only adds five `ask` entries, and `allow`, `deny` and the hooks are unchanged. The five entries are correct for what they name. The concern is that two of pnpm's four commands, `pnpx` and `pn`, still have no rule.

I read files only and ran nothing. Points marked "from general knowledge" about Claude Code's rule matching were not tested here.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                   | Issue                                                                                                                                                                                                                                                       | Why it matters                                                                                                                                                                                                                                                   |
| --- | ----------------------------------- | --------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | medium                              | .claude/settings.json:45    | `Bash(pnx *)` is listed, but its other spelling `pnpx` is not. `Bash(npx *)` and `Bash(pnpm dlx *)` don't match `pnpx` either. The changelog (line 3503) calls `pn`, `pnpx` and `pnx` aliases.                                                              | `pnpx <pkg>` downloads and runs a package, which is what lines 39, 40 and 45 are meant to ask about. An agent could type it without meaning to get round a rule. Suggested: `Bash(pnpx *)`. The gap is older than this PR.                                       |
| 2   | low                                 | .claude/settings.json:35-47 | `pn` is the short name of `pnpm`, so `pn approve-builds x`, `pn dlx x`, `pn add x` and `pn self-update` match no `ask` entry.                                                                                                                               | One `Bash(pn *)` entry closes all of them. The project never uses `pn`, so it adds no prompts to normal work. The gap is older than this PR.                                                                                                                     |
| 3   | low                                 | .claude/settings.json:40    | `pnpm create <starter>` has no entry. The changelog (line 1240) groups it with `pnpm dlx` and `pnx`.                                                                                                                                                        | It also downloads and runs a package. Suggested: `Bash(pnpm create *)`. The gap is older than this PR.                                                                                                                                                           |
| 4   | low                                 | .claude/settings.json:41-43 | The same approval can be written without these commands: `pnpm config set` with a dotted key such as `allowBuilds.esbuild` (changelog lines 635 and 735), or an edit to `pnpm-workspace.yaml`, which is not among the `Edit` entries at lines 25-33.        | `allowBuilds` in `pnpm-workspace.yaml:16-18` is what refuses the `esbuild` and `workerd` scripts. A file edit shows in the PR diff, so review is a second control. Suggested, if the user wants it: `Edit(./pnpm-workspace.yaml)` and `Bash(pnpm config set *)`. |
| 5   | low                                 | docs/STATUS.md:31           | The open check tries `pnpm approve-builds` in "a new session" and doesn't say in which permission mode. ADR 0004 (`docs/decisions/0004-agent-workflow.md:357`) says auto mode can run a push without showing the prompt, although `git push *` is in `ask`. | A pass in the default mode would not show that the entries work in auto mode. Say which mode was tried, and try auto mode too. Until then, don't treat these entries as a hard block.                                                                            |

### What was checked

- **With and without arguments:** from general knowledge, a pattern ending in a space and a star matches the bare command and the command with arguments. So `Bash(pnpm approve-builds *)` should cover `pnpm approve-builds`, `pnpm approve-builds --all` and `pnpm approve-builds -g`. The user's check at STATUS.md:31 covers the bare form.
- **Both approve entries are needed:** the space before the star is a word boundary, so `pnpm approve *` does not match `pnpm approve-builds`.
- **`pnpm permissions *`** covers `permissions approve`. It also asks for the read-only `list` and `check`, which is harmless. `pnpm ignored-builds` only lists, so it needs no entry.
- **Options or `pm` before the subcommand** (`pnpm -g approve`, `pnpm --dir . approve-builds`, `pnpm pm approve`) don't match, because the patterns match from the start of the command. ADR 0004:358-359 already records this limit for `git -C . push`. I would not add entries for each one.
- **`pnpm add --allow-build=<pkg>`** is already covered by `Bash(pnpm add *)`.
- **Allow list:** its pnpm entries are exact strings, and none overlaps the new entries. `trim-output.mjs` rewrites only the check scripts, so it can't approve these commands.
- **Deny list:** no overlap.
- **Guard hook:** `guard.mjs` has no rule for approving or running packages, apart from tracking SDK names in `add`, `i` and `install`. For a normal sandboxed call the `ask` entries are the only project rule here. The guard blocks these commands outside the sandbox (`guard.mjs:404`).
- **Tests:** `hooks.test.mjs:1738` compares only the `allow` list in full, so nothing there should break, and nothing would notice if an `ask` entry were removed. I did not run the tests.
- **Secrets, CSP, dependencies and workflows:** not touched by this diff.

### Notes for architect

Prioritise #1 and #2: two lines, `Bash(pnpx *)` and `Bash(pn *)`, cover the other two command names. They go beyond the list the user approved, so they need the user's yes. #3 and #4 are optional, and #5 is a wording change to the check.

## Test quality

### Verdict: CONCERNS

Neither finding is a FAIL condition. No game code, save, key binding, level or puzzle logic changed.

### Findings

| #   | Severity (critical/high/medium/low) | File:line                                 | Gap                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Test that should exist                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --- | ----------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | medium                              | docs/STATUS.md:31                         | The manual step can report a pass that proves nothing. `pnpm approve-builds` is not in the `allow` list, so in the default permission mode I expect Claude Code to prompt even without the new entry. In auto mode the entry might not prompt at all: ADR 0004 (docs/decisions/0004-agent-workflow.md:357) records that `git push *` is on the `ask` list and that auto mode can still run a push without showing the prompt. The step names no mode and no comparison. | Name the mode in the step. In a new session on this branch, in the mode the user normally works in (auto mode if they use it), have the agent run `pnpm approve-builds`. Check that the prompt comes from the `ask` rule, and decline it. If the prompt doesn't name the rule, run the same command on `main` in the same mode: only a difference shows that the entry works. If auto mode shows no prompt, record that limit and don't tick the step. |
| 2   | low                                 | .claude/hooks/hooks.test.mjs:1734 to 1758 | No test would notice a lost or misspelt `ask` entry. The settings tests compare `permissions.allow` in full and check one `deny` entry. Nothing reads `permissions.ask`, so deleting all five new lines leaves `pnpm test:hooks` green. The 767 passes say nothing about this change.                                                                                                                                                                                   | Worth one short test beside the `deny` test, such as `the settings ask before pnpm approves packages or fetches a program`. Loop over the five new entries and `Bash(pnpm dlx *)`, with `assert.ok(permissions.ask.includes(rule), rule)`. It catches removal and later typos. It can't show that Claude Code matches the pattern or prompts, so it doesn't replace the step in finding 1. Pinning the full `ask` list isn't needed.                   |

**Coverage:** the diff touches no TypeScript, scripts, tests or `vitest.config.ts`. All thresholds there are still 100, and `coverage.exclude` didn't grow. I had no measured coverage figure and couldn't run `pnpm test:coverage`. CI is reported green on ded0a39.

**Not checked:** I ran nothing. The one hook test that neither passed nor failed is unidentified. The file has conditional skips for a refused sandbox folder and for a missing shell, and neither concerns the settings.

### Notes for architect

Fix the wording of the manual step first, before the user runs it, because it is the only check that the prompt appears. The `ask` test is a few lines and optional for this merge, but it is the only automatic protection against losing an entry.
