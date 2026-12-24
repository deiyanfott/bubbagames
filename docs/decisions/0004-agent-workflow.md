# 0004 Agent workflow, review lenses and guardrails

Status: accepted (2026-12-14), amended 2026-12-24 (reviews fit the change, and how the guard reads
a command)

## Decision

Adopt the agent setup from the Fuel + EV Finder project, adapted for a browser game:

- 11 project subagents in `.claude/agents`:
  - Planner: architect.
  - Builders: game-dev, test-writer, qa-tester.
  - Report-only checks on Opus: code-reviewer, security-reviewer, perf-reviewer,
    test-quality-reviewer, privacy-reviewer, pen-tester.
  - Helper on Haiku: output-summariser, for verbose output.
- Reviewers never fix. `/review` consolidates their reports, the architect triages them into a
  proposed fix list, and builders fix only what the user approves. A small change has no report file
  and no fix list (see the amendment of 2026-12-24).
- The architect, specs and ADRs are in place now so the same process carries over if the game
  later grows a mobile app. A `mobile-dev` builder is added at that point.
- Skills: `review`, `spec-sync`, `codebase-overview`, `add-map`, and the `game-rules` and
  `privacy-rules` reference skills.

## Guardrails (layered)

1. Permission rules in `.claude/settings.json` deny secrets and force-push. They ask before editing
   `.claude/`, CLAUDE.md, the licence, the privacy spec, `_headers`, `wrangler.jsonc` or CI,
   adding packages, running npx or pushing. Only the project's check scripts are pre-approved.
2. `guard.mjs` PreToolUse hook: blocks secrets access, analytics, ads and tracking SDKs,
   destructive deletes, download-and-run, network calls to hosts outside `allowed-hosts.json`,
   security tools aimed at anything other than localhost or *.test, em or en dashes in edits and
   commit text, `docker` commands that aren't on its list, and commands outside the sandbox that
   aren't on a short list.
3. Bash sandboxing per machine, as in the Fuel + EV Finder setup (strict sandbox mode and a strict
   network allowlist in `~/.claude/settings.json`).
4. Sandboxing is not a security boundary on its own, so run `pen-tester` inside a container or VM.
5. The Stop hook runs lint, typecheck and unit tests with coverage when TypeScript changed. It skips
   them when the same files have passed before, and while a background agent is working. The
   SubagentStop hook enforces the reviewer report format.

## Known limits

- Hooks and permission rules match what they can see. An obfuscated command could slip past
  `guard.mjs`. Sandbox and container are the backstop.
- Hooks run outside the sandbox with the user's permissions, so changes to `.claude/hooks` need review.

## Amendment (2026-12-24): reviews fit the change

Approved by the user on 2026-12-24. Until now the `/review` skill asked for all five reviewers, a
report file and a fix list every time, for a one-line change too.

**Which reviewers run:**

| Option                              | For                                            | Against                                                          |
| ----------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------- |
| All five, always                    | Nothing to choose, so no wrong choice          | Reviewers read changes that have nothing for them                |
| By the files changed (chosen)       | The same change always gets the same reviewers | A table to keep up to date. A finding outside it could be missed |
| By the main session's own judgement | Fits any change                                | It often wrote the change, and nobody can check the choice       |

- The table is in `.claude/skills/review/SKILL.md`, and only that copy counts. A file not in it,
  a doubt, or a request from the user means all five.
- The game rule files may go without security and privacy if no added or removed line touches a log
  call, storage, the URL, the network, the DOM, `import.meta.env`, dynamic code (`eval`,
  `new Function`) or a value that `src/save.ts` checks against (`MAP_ORDER`, hero ids,
  `DIFFICULTIES` keys, `LEVELS_PER_MAP`, `FINAL_MAP`, `BOSS_LEVEL`).
- On six past PRs (#42, #45, #47, #48, #49 and #50) the table would have missed no finding of medium
  or higher. It would have saved 2 of 30 reviewer runs there. The gain is in small changes, and no
  past PR tests those. The figures are in docs/reviews/2026-12-24-claude-instructions-plan.md.
- After ten reviews, or at the first bug a skipped reviewer would likely have found, look at the
  table again.

**What happens with the findings:**

- **A small change** has no report file and no fix list. The main session shows the user every
  finding, with a proposal for each. The skill says what is small, and what never is.
- **The user decides** what gets fixed, for small and larger changes. Builders fix only that.
- **The architect** triages larger changes into a fix list, as before. For a small one it is asked
  only when a finding touches the spec or an ADR, when a proposal is in doubt, or if the user asks.
- **The record** of a small change is its PR description. Findings for later go to docs/STATUS.md.
- **Reviewers still only report,** in the same format, and `reviewer-format.mjs` still checks it.

## Amendment (2026-12-24): how the guard reads a command

Until now `guard.mjs` searched the text of a command. `cat server.k*`, `cat <.env` and `doc''ker run`
all got past it (PR #42 review, sec #2, and PR #47 review, sec #3).

- **Words, not text.** `shell-words.mjs` splits a command the way a shell does. The guard then checks
  the words without quotes and backslashes, with brace lists written out.
- **Patterns.** A `*`, `?` or `[...]` that could stand for a secret file is blocked if it has a letter
  or digit of the file's ending, or three in a row of a name such as `id_rsa`. `server.k*` and `*key`
  are blocked. `server.*` is not, because `vite.config.*` looks the same.
- **Messages.** Only the message text of `git` and `gh` commands may mention `docker`. A message is
  checked too if it has a substitution, or if the command has a heredoc, a comment, `${...}` or a
  `$'...'` string. This can block a harmless command. Put long text in a file then.
- **The mounted folder** must exist under the user's own scratch root, with no link in its path. It is
  checked just before the command runs, so a change right after that is not seen.
- **The live site** is off limits to `curl` and `wget`, with or without `https://` and quotes, and to
  WebFetch (user, 2026-12-24). The WebFetch rule also blocks the address in the sandbox.
- **Length.** A command over 50,000 characters is blocked, because a slow check could run into the
  hook's time limit, and the command would then run.
- **Settings.** `pnpm` scripts are approved without arguments, because `--config` runs any file and
  `--output-file` overwrites one. `trim-output.mjs` approves file names after `test`,
  `test:coverage` and `lint`. Anything else goes through the normal permission check. The settings
  approve `git diff` and `git log` with any option, so the guard blocks `--output` for git.
- **Leaving the sandbox** (user, 2026-12-24). The guard blocks every command there except the container
  commands and the list in `.claude/hooks/outside-sandbox.mjs`: `git fetch`, `push` and `worktree`,
  `gh pr create`, `edit`, `view`, `list` and `checks`, and `gh run list`, `view` and `watch`, each with
  known options and piped into nothing but `head`, `tail` or `grep`. The user runs the rest with `!`.
  - The first version asked the user instead. In a live test in auto mode the command ran with no
    prompt, although Claude Code's docs say a hook's `ask` normally shows one.
  - The second version allowed most git and gh commands and refused a list of bad options. Its review
    found shorter spellings, filters that write files, and comments that hid a second command. So the
    check now accepts a small grammar and refuses whatever it can't read.

**What still gets past the guard inside the sandbox:** variables (`d=docker; $d info`), encoded text,
script files, `server?key`, `[[:alpha:]]`, `{a..z}`, zsh groups such as `(key|crt)`, `docker` named
with a pattern, and a secret file or `git --output` in or after a `$'...'` or `${...}`. There the guard catches mistakes and plain attempts. The sandbox is the boundary.

**What is left outside the sandbox:** git runs the programs that its own config and hooks name. The
sandbox refuses to change this repo's config and hooks, or to add a `commondir` file that points to
others (checked 2026-12-24). Another folder has its own. `git worktree add` can write to any new folder.
The PR text file is checked once, before a permission prompt opens. A swap after that is not seen, so
the gap lasts until the prompt is answered. The file is allowed only in the first command of a line, so
a slow command can't make the gap longer.

**How this is tested.** Every serious hole found in the second version of this check, and in the first
form of the grammar, came from reading a line in another way than the shell. `hooks.test.mjs` makes
thousands of odd lines and compares the words the check reads with what bash and zsh pass on.
