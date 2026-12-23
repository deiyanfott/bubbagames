# Plan: hooks that work and don't raise false alarms (2026-12-23)

Branch `fix/claude-hooks`, from `main` at aae140e. An outside review of the Claude setup found the
faults below, and the main session checked them. The user said go for this plan on 2026-12-23. The
build waited for their yes (U0), which came the same day with two choices: the stop checks wait while
a background agent works, and a trimmed command that asks to leave the sandbox goes to the user.

PR title: `fix(claude): make the hooks work in zsh and stop false alarms`.

In scope: `trim-output.mjs`, `session-start.mjs`, `reviewer-format.mjs`, `stop-checks.mjs`, tests
for `format.mjs`, and four `description` lines. Out of scope: `guard.mjs`, `settings.json`, permissions,
and the hook items under Claude setup and hooks in docs/STATUS.md.

No new dependency. No ADR: each choice is small, easy to undo and explained here.

This plan comes from reading the hooks, their tests and one real subagent transcript. Nothing was
run. What still has to be seen is in U1.

## Rules for every step

- Owner: the main session, with the Edit tool. The user approves each `.claude/**` edit.
- All tests go in `.claude/hooks/hooks.test.mjs`, which `pnpm test:hooks` and CI already run. A new
  test file would need a change to `package.json`, and that starts the full journeys on CI. Changes
  under `.claude/` and `docs/` alone skip them.
- `runHook` gets an optional second set of environment variables, so a test can point a hook at a
  throwaway project folder or a stand-in `pnpm`.
- Each hook that exports a function for its tests still runs as a child process in at least one
  test. If the "run only as a hook" check at its end were wrong, it would do nothing in silence.
- Each break is made by hand, seen to fail the named test, and reverted.

## Steps

### U1. Look before building

Files: none kept. The main session finds out:

1. **What a Stop input holds while a background agent works.** Add one temporary line to
   `stop-checks.mjs` that writes the input's keys, and the shape of any list in it, to the
   scratchpad. Stop once with a background agent at work and once without. Never write message text.
   Compare with the hooks page of the Claude Code docs, then remove the line.
2. **What SubagentStop gives.** The same for `reviewer-format.mjs`, with one reviewer: is
   `agent_transcript_path` there, and is the `SubagentHandback` call already in the file when the
   hook runs?
3. **Prettier as a YAML parser.** `prettier.format(text, { parser: 'yaml' })` must throw on
   `description: a: b`. U4 depends on it.
4. **The exit code of `pnpm test`** for a script that ends with `exit 3`.

Acceptance: the four answers are added to this file, and the temporary lines are gone.

**Answers:**

1. The docs say that Stop and SubagentStop inputs have `background_tasks`, a list of tasks at work
   with a `type` and a `status`. A look at a SubagentStop input showed one running reviewer and none
   of the many agents that had finished. The Stop input itself was not looked at.
2. `agent_transcript_path` is there, and the `SubagentHandback` call was in the file when the hook
   ran. A new message to an agent that is used again can be a `queued_command` attachment.
3. Prettier's YAML parser rejects an unquoted colon and accepts the quoted text.
4. `pnpm test` with a script that ends in `exit 3` exits with 3.

### U2. `trim-output.mjs`

Today's wrapper uses a temporary file and a variable called `status`. Both are the fault. The new
one uses neither:

```bash
(set -o pipefail; <command> 2>&1 | LC_ALL=C awk '<keep the last 120 lines, then print them>')
```

- `set -o pipefail` works in bash and zsh. The pipe then ends with the command's own exit code.
- `awk` keeps the last lines in memory and counts them all, so the "[trimmed: ...]" line stays.
- There is no file to make, so nothing can stop the command from running and showing its output.
- `TRIMMABLE` stays as it is. The approval stays too, except that a command that asks to run outside
  the sandbox goes to the user. The `awk` program is fixed text, with no part of the command in it.
- The C locale stops `awk` from failing on text that isn't valid UTF-8.

Tests, in bash and in zsh:

| Test                                                                                                 | Break                                       |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| A passing command: exit 0, and its output shows                                                      | Name a variable `status` again              |
| A failing command: the same exit code as without the wrapper, and its output shows                   | Remove `pipefail`                           |
| 300 lines on stdout and stderr: the last 120 and the trimmed line. 120 lines: all, no trimmed line   | Keep 119 lines. Drop `2>&1`                 |
| `TMPDIR` is a folder that doesn't exist: the output still shows                                      | Go back to a temporary file                 |
| The wrapped text sets no variable and has no `$(` and no `mktemp`. Needs no shell, so it always runs | Go back to the old wrapper                  |
| `pnpm lint > x`, `pnpm lint \| cat` and a command with a second line are not rewritten               | Allow any character after the script's name |

The present test passes on any exit code but 0, so it passed with the fault. It is replaced.

**CI may have no zsh.** The zsh tests are then skipped with the reason "zsh is not installed", which
the test report counts. On macOS a missing zsh fails, because that is where Claude Code uses it. The
test on the wrapped text covers CI. Installing zsh on the runner is not worth a download from the
Ubuntu mirrors, which have cost us a whole shard before.

### U3. `session-start.mjs`

A pure function takes the text of STATUS.md and returns:

1. The text under `# Status`, before the first `##` heading (Live, On main, This phase).
2. For each `##` section other than Open items and Finished phases: its heading and its unticked
   steps, nested ones too, each cut to about 300 characters at a word.
3. For each `###` and `####` group under Open items: its name and how many items are open. A group
   without tick boxes counts its top-level bullets.
4. One line that says the items are in docs/STATUS.md.

It never prints more than 4,000 characters. If it has to cut, it cuts at the end of a line, says so,
and always keeps the pointer.

| Test                                                                                   | Break                               |
| -------------------------------------------------------------------------------------- | ----------------------------------- |
| A small STATUS: the intro, the unticked steps and the right counts, and no ticked step | Count ticked items                  |
| No current phase: it says so, and the counts still show                                | Print an empty phase                |
| "Open items" renamed: it says the heading was not found, and never shows a count of 0  | Treat a missing heading as no items |
| No file: one line that says it is missing, exit 0                                      | Remove the check for the file       |
| A very long STATUS: at most 4,000 characters, whole lines, pointer kept                | Remove the limit. Cut in mid line   |
| The real docs/STATUS.md: under 4,000 characters, and it has the text "Open items"      | Rename the heading in the function  |

### U4. Frontmatter

Files: `.claude/agents/code-reviewer.md`, `perf-reviewer.md`, `game-dev.md`,
`.claude/skills/add-map/SKILL.md`. Put the `description` in single quotes, with no other change.

The test parses the frontmatter of every agent, skill and rule:

| Way                                    | For                                        | Against                                                                                     |
| -------------------------------------- | ------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `yaml` as a direct dependency          | Gives the values                           | A new package for one test, and the user's yes                                              |
| `yaml` as it is now                    | Nothing to add                             | It is not in the top folder of `node_modules`, and another package's update could remove it |
| Prettier's YAML parser (chosen)        | A direct dependency already. A full parser | Says only valid or not. U1 checks that it rejects our fault                                 |
| Our own rule: no unquoted `: ` in text | No parser needed                           | Catches one kind of fault only. The fallback if U1 item 3 fails                             |

Agents and skills must have frontmatter with `name` and `description`, and the name must match the
file or folder. Rules may have none.

Tests: every real file passes, and at least one of each kind was found. A text with an unquoted
colon, one with no closing `---` and one with no `description` are each rejected.
Breaks: remove the quotes from `game-dev.md`. Point the search at an empty folder.

### U5. `reviewer-format.mjs`

**Finding the report.** Use the message of the last `SubagentHandback` call in
`agent_transcript_path`, because that is what the caller gets. Without one, use
`last_assistant_message`. Only a call after the last message to the agent counts, because an agent
that is used again has its older reports in the same file. A tool result is not a message to the
agent. (Corrected after the review, code #2. The first version had the order the other way round.)

**When it can't tell:**

| What it finds                                                 | What it does                                          |
| ------------------------------------------------------------- | ----------------------------------------------------- |
| A delivered report in the right format                        | Lets the agent stop                                   |
| A delivered report in the wrong format                        | Sends it back once, and says what is missing          |
| A readable transcript with no delivered report, no valid text | Sends it back once, as today                          |
| No path, no file, or no line it can read                      | Lets the agent stop, with a short warning to the user |

The last row is on purpose. A false alarm costs a whole second report, and the main session reads
every report anyway. If U1 shows the call can arrive in the file late, the hook tries again for up
to one second first.

**A valid report** has one `## Verdict:` line that starts with one of the three words, and a
`## Findings` section with something in it. A note after the word is fine, such as "PASS (was
FAIL)". The template's list of all three is not. A table header and its line of dashes alone
don't count. "No findings." does, and so does a row of dashes.

The reason sent back asks the agent to deliver the report again with `SubagentHandback` if it has
that tool.

| Test                                                                          | Break                                   |
| ----------------------------------------------------------------------------- | --------------------------------------- |
| "Verdict: PASS \| CONCERNS \| FAIL" is sent back                              | Check for the first word only           |
| An empty findings section, and a table with only its header, are sent back    | Check for the heading only              |
| "No findings." and a row of dashes are accepted                               | Ask for a file and line in each finding |
| Closing text only, with a good report delivered through the tool, is accepted | Read `last_assistant_message` only      |
| A bad delivered report is sent back                                           | Accept any `SubagentHandback` call      |
| An older good report, then a new message and no new report, is sent back      | Take the last call wherever it is       |
| A broken line in the transcript is passed over                                | Parse without catching the error        |
| A missing transcript lets the agent stop, with the warning                    | Send it back                            |

The test transcripts are made up, in the shape seen in U1. No real transcript goes into the repo.

### U6. `stop-checks.mjs`

**Reuse a pass.** The checks still run only while a TypeScript file is uncommitted. Before they run,
the hook makes one hash. If it is the hash of the last pass, the hook ends at once.

- **In the hash:** the path and content of every file git tracks or would add, except `*.md` files
  and `docs/`. That covers TypeScript, `.mjs`, the shell scripts, `ci.yml` and the config files,
  which the unit tests read too. A short list of file types would miss some. A deleted file counts
  as deleted. Also the Node version and `node_modules/.pnpm/lock.yaml`, which changes when other
  packages are installed.
- **Kept in** `node_modules/.cache/claude-hooks/stop-checks.json`: the hash only. Git ignores it,
  each worktree has its own, and a fresh install clears it.
- **Never a failure as a pass.** The hash is written only after all three checks passed, and only if
  a second hash taken then is the same. If a file changed during the checks, nobody knows which
  version passed, so nothing is written. This also covers Vitest raising a threshold in
  `vitest.config.ts`.
- If the hash or the file can't be made or read, the checks run as today.
- It is a time saver and no proof. Anyone who can write to `node_modules` could fake it. CI runs
  every check again.

**A subagent at work.** Whether the hook can know this is not confirmed, so U1 looks. The plan does
not guess:

- If the input names running subagents, and the docs say so too: the hook skips the checks, says so
  in one line and records no pass. The agent's end wakes the main session, and the checks run at the
  next stop.
- If not: the checks run as today. Marker files written when agents start and stop would need new
  hooks in `settings.json`, and a crashed agent would leave a marker that turns the checks off. So
  they are not used.
- Either way the failure message adds one sentence: if a background agent is still editing that
  file, leave it alone and say so.

Tests use a throwaway git folder and a stand-in `pnpm` that notes each call:

| Test                                                                              | Break                             |
| --------------------------------------------------------------------------------- | --------------------------------- |
| No uncommitted TypeScript file: no check runs                                     | Remove the test for changed files |
| A changed file: lint, typecheck and coverage run. A second stop runs nothing      | Never read the stored hash        |
| After a pass, a change to `.ts`, `.mjs`, `ci.yml` or the lockfile runs them again | Hash only `.ts` files             |
| After a pass, a change to a `.md` file runs nothing                               | Hash every file                   |
| Each check failing: exit 2, its name and output, and the next stop runs it again  | Write the hash before the checks  |
| A file that changes during a check: no pass is stored                             | Skip the second hash              |
| A broken store: the checks run                                                    | Trust any store file              |
| `stop_hook_active`, and no `node_modules`: exit 0, no check                       | Remove each guard                 |
| Only if U1 finds the field: a running agent skips, and stores no pass             | Store a pass when skipping        |

### U7. Tests for `format.mjs`

No change to the hook. With stand-in `prettier` and `eslint` programs in a throwaway folder:

| Test                                                                         | Break                            |
| ---------------------------------------------------------------------------- | -------------------------------- |
| A `.ts` file goes through both, a `.md` file through Prettier only           | Swap the two lists of file types |
| Lint problems come back as extra context, with exit 0                        | Exit 2 on lint problems          |
| A missing file, an unknown file type and missing tools: exit 0 and no output | Remove the check for the file    |

### U8. Try it, review it, open the PR

1. `pnpm test:hooks`, `pnpm lint` and `pnpm format:check` pass.
2. Try each hook in a new session, as listed below.
3. Run `/review` and triage it, then `/spec-sync`. No `pen-tester`: nothing here ships to the site.
   The fix list is docs/reviews/2026-12-23-fix-claude-hooks-fix-list.md, steps V1 to V6.
4. Open the PR. CI skips the journeys, because only `.claude/` and `docs/` change.

## Trying each hook before relying on it

A saved hook file works at once, in this session too, so each is tried as a copy first. Copy the
whole `.claude/hooks` folder to the scratchpad, change the copy and pipe a made-up input into it.
Then make the same edit in the repo, in one Edit call per hook, so no half-written file is live.

| Hook              | Then see it work                                                                                                                                                                 |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `trim-output`     | `pnpm typecheck` in the Bash tool, sandbox on: output and exit 0. Then with a planted type error: not 0                                                                          |
| `session-start`   | A new session shows the phase, its open steps and the counts                                                                                                                     |
| `reviewer-format` | One reviewer on a small diff ends without being sent back                                                                                                                        |
| `stop-checks`     | Two stops with one uncommitted `.ts` change: the second is quick. Then break a test: the stop is refused. Then stop with a background agent at work: "skipped" (review, code #9) |
| `format`          | Unchanged. An edit still comes back formatted                                                                                                                                    |

## Turning back

- One hook: put its old text back with the Edit tool. Each hook is its own commit, so
  `git revert` of that commit works too, outside the sandbox and with the user's yes.
- After the merge: a revert PR. `main` then has the old hooks again.
- `stop-checks` alone: delete its file in `node_modules/.cache/claude-hooks`, and every check runs.
- Don't turn all hooks off in the settings. That would turn off `guard.mjs` as well.

## Risks

- **Approved commands now run.** `trim-output` has approved these pnpm scripts all along, but in zsh
  they failed at once. The list is the same. It takes flags that write files (`pnpm lint --fix`) and
  flags that load and run a file (`--config`). For most scripts `settings.json` allows the same. For
  `build` it allows only the plain command, so there the hook approves more than the settings do
  (review, sec #1, #4). Step V1 of the fix list closes that. A command that asks to run outside the
  sandbox goes to the user.
- **Output comes at the end,** as today. A command stopped by a time limit shows nothing, and one in
  the background looks as if it hangs (review, code #7, step V1).
- **The transcript's format is not a promise.** At 79fcade the hook warns and lets reports through
  only when no line is JSON. After any other change it would send every reviewer back once (review,
  code #1). Step V3 makes it warn for an unknown shape too. A new name for the hand-over tool would
  still send reviewers back.
- **A stored pass can hide a flaky test** until a file changes. CI still runs it.
