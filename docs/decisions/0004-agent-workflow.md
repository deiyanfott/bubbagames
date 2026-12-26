# 0004 Agent workflow, review lenses and guardrails

Status: accepted (2026-12-14), amended 2026-12-24 (reviews fit the change, and how the guard reads
a command) and 2026-12-25 (targets with no scheme and harmful pushes, a broken guard blocks, and calls the
guard doesn't know).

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
   `.claude/`, CLAUDE.md, the licence, the privacy spec, `_headers`, `wrangler.jsonc`,
   `pnpm-workspace.yaml` or CI, adding packages, approving their scripts or skills, updating pnpm,
   running npx or wrangler, or pushing. Only the project's check scripts are pre-approved.
2. `guard.mjs` PreToolUse hook: blocks secrets access, analytics, ads and tracking SDKs, destructive
   deletes, pushes that overwrite or delete branches, download-and-run, network calls to hosts outside
   `allowed-hosts.json`, security tools aimed at anything other than localhost or *.test, em or en
   dashes in edits and commit text, `docker` commands that aren't on its list, and commands outside the
   sandbox that aren't on a short list.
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
  hook's time limit. Until the amendment on a broken guard, the command would then run. Now it is
  blocked without a reason, and this limit gives the reason at once.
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
script files, `server?key`, `[[:alpha:]]`, `{a..z}`, zsh groups such as `(key|crt)`, `docker` named with
a pattern, and a secret file or `git --output` in or after a `$'...'` or `${...}`. There the guard
catches mistakes and plain attempts. The sandbox is the boundary.

**What is left outside the sandbox:** git runs the programs that its own config and hooks name. The
sandbox refuses to change this repo's config and hooks, or to add a `commondir` file that points to
others (checked 2026-12-24). Another folder has its own. `git worktree add` can write to any new folder.
The PR text file is checked once, before a permission prompt opens. A swap after that is not seen, so
the gap lasts until the prompt is answered. The file is allowed only in the first command of a line, so
a slow command can't make the gap longer.

**How this is tested.** Every serious hole found in the second version of this check, and in the first
form of the grammar, came from reading a line in another way than the shell. `hooks.test.mjs` makes
thousands of odd lines and compares the words the check reads with what bash and zsh pass on.

## Amendment (2026-12-25): targets with no scheme, and harmful pushes

Approved by the user on 2026-12-25. It answers the PR #57 review, sec #1, sec #5 and tests #6. The tool
options were checked against each tool's own pages, and the file endings against IANA's list of
top-level domains. "Today" below means the guard before this change.

Two gaps inside the sandbox:

- `nikto -h example.com` passes. `hostsIn` needs `http(s)://` or `ws(s)://`, and the check for a bare
  target covers only `nmap` and `masscan`. The live site rule covers only fetch tools.
- `git push -uf origin main`, `git push origin +main` and `git -C . push --force` pass. The rule wants
  `git push` side by side, then `--force` or a separate `-f`.

### Options

| Option                                               | For                                                       | Against                                                                         |
| ---------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Use the `nmap` pattern for every tool                | One line                                                  | Blocks `ffuf -w words.txt -u http://localhost:4173/FUZZ` and `grep nikto x.txt` |
| A full option parser for each tool                   | Most exact                                                | 13 tools to keep up to date, and a missing option is a hole                     |
| One check on words, with short lists (chosen)        | Same rule for all, and it uses the splitter the guard has | Some file names need `./` in front                                              |
| Allow security tools only in the container, no check | The container has no network                              | Changes how the tools may be used, which neither item asks for                  |

**The old patterns stay as a second look.** The first version of this change took out `main`'s two text
patterns, one for force pushes and one for `nmap` and `masscan`. The PR #60 review found 21 commands
that `main` blocks and that version let pass, and two later looks found three more. The word checks lose
words that the shell keeps, for example after `$(...)`. Teaching `simpleCommands` to keep them would
touch the secret file and container checks too, and cases that nobody has found would stay open. So both
patterns look at the whole text again, next to the word checks, and the false alarms they give are
accepted.

**Rule for later changes.** A change to the guard may not let pass what the guard on `main` blocks, unless
this ADR names it. Before a pattern is replaced, give the same commands to the old and the new guard. The
rows in `blockedBefore` in `hooks.test.mjs` never go away. This change lets two groups pass on purpose:

- `http://[::1]:4173` for `curl` and the security tools, because `::1` is this computer.
- A commit message that mentions `docker` after `git --work-tree`, `--git-dir`, `--namespace`,
  `--config-env` or `--attr-source` with a value.

### Reading the command, shared by both rules

A new `allCommands(cmd)` in `shell-words.mjs` returns every simple command in the text:

- It starts from `simpleCommands`, which already splits at `;`, `&&`, `|`, line breaks and `$(`.
- A word with a space in it is read as a command too. That covers `bash -c "..."`, `eval "..."`,
  `env -S'...'` and `watch "..."` without a list of wrappers.
- **Text programs** are `grep`, `egrep`, `fgrep`, `rg`, `git` and `gh`, as the first word after any
  `NAME=value`. Their words with spaces are data, so they are read as commands only if they hold `$(`
  or a backtick. `echo` is not on the list, because `echo "..." | sh` runs its text.
- If `isHardToRead` is true, each line is also read by itself, as the secret file rule does. This is
  done once, for the whole command and not for nested text, so that the work can't double at each level.
- The command is also read a second time, with each substitution written as `x` and without redirects such as
  `2>&1`. The words after them then stay with their program. This reading can only add a block.
- Shell keywords such as `if`, `do` and `!` are skipped before the program's name is read.
- Backticks and `$(` count only where the shell runs them: not in single quotes, and not after a
  backslash. In a command that is hard to read they always count.

### Rule 1: targets of security tools

**Tools.** The 13 names in `ATTACK_TOOLS`, now in any case, because `Nikto` runs the same file on a
Mac. In a word, the name may have a folder before it and `.pl`, `.py` or `.sh` after it.

**The live site.** The live site rule applies if the text names a fetch tool or a security tool, and
the live address, with or without quotes. It comes first and gives its own reason.

**Which words are checked.** All words after the tool's name in the same simple command, unless a text
program starts that command. `sudo nikto`, `xargs nikto` and `python3 -m sqlmap` therefore count, and
`grep -n nikto README.md` doesn't. Quotes are already gone, brace lists are written out, and a list
such as `a,b` is checked part by part.

**1. The value of a target option must be local, whatever it looks like.** The options are `-h`,
`-host`, `--host`, `-u`, `-url`, `--url`, `-target`, `--target` and `-quickurl`, with a space or `=`
before the value. A missing value, or a next word that starts with `-`, is skipped, so `nmap -h` still
shows help. `nikto -h hosts.txt` and `nikto -h $HOST` are blocked: the guard can't see the target.

**2. Any other word is a target if it is shaped like one.** Also checked are the value in `--name=value`
and the rest of a joined short option (`-uexample.com`). First the scheme, the part up to the last `@`,
the port and the path are removed. What is left is a target if it is one of these:

| Shape                                                 | Examples                                            |
| ----------------------------------------------------- | --------------------------------------------------- |
| IPv4, also with ranges or stars                       | `192.0.2.1`, `192.0.2.1:80`, `192.0.2.1-50`         |
| IPv6, with or without brackets                        | `2001:db8::1`, `[2001:db8::1]:80`                   |
| Name with a dot, whose last part starts with a letter | `example.com`, `admin@example.com`, `example.com/a` |
| `localhost`, or a name with a port                    | `localhost`, `intranet:8080` (two letters or more)  |
| An address partly written                             | `192.0.2.$i`, `192.0.2.{1..9}`                      |

Any word with a scheme is a target, so `hydra ssh://intranet` is caught. A port that is only partly
written, such as `$PORT`, counts as well. Only the first tool name in a command is skipped, because a
later one can be part of a target: `example.com/nikto`.

**3. Options that take targets from elsewhere are always blocked,** because the guard would have to
read the file, which could change before the tool does. This is a small table, since short options mean
different things: `-l` is a list for `nuclei` and a login name for `hydra`.

| Tool      | Options                                                                  |
| --------- | ------------------------------------------------------------------------ |
| `nmap`    | `-iL`, `-iR` (random hosts), `--resume`                                  |
| `masscan` | `-iL`, `--includefile`, `-c`, `--conf`, `--resume`                       |
| `nuclei`  | `-l`, `-list`, `-uc`, `-uncover` (a search engine), `-config`, `-resume` |
| `sqlmap`  | `-l`, `-m`, `-r`, `-c`, `-g` (a search engine), `--openapi`              |
| `hydra`   | `-M`, also after options without a value, as in `-vM`                    |
| `ffuf`    | `-request`, `-config`                                                    |
| `wfuzz`   | `--recipe`                                                               |
| `zaproxy` | `-autorun`                                                               |

The guard also blocks `hydra -R`, `dirb -resume` and `nmap -resume`. The tools' own pages don't confirm
these three (checked 2026-12-25), and blocking them costs nothing here.

**4. A tool's name may not be put in a variable.** A word such as `n=nmap` before a command, or after
`export` or `env`, is blocked. It holds for all 13 tools.

**What is local.** `LOCAL_HOST` stays as it is: `localhost`, `127.x.x.x`, `::1`, `0.0.0.0`,
`*.localhost` and `*.test`. The pen-test container needs no more. Its probes use
`http://127.0.0.1:4173`, and the guard sees only the `docker run` line, never the script. Two details:

- A bare target with a network size is never local. `localhost/0` means every address there is.
- `hostsIn` reads the whole bracket of `http://[::1]:4173`, for `curl` as well. The bracket counts only
  when the address surely ends there. It also reads the host after the last `@`, because the part before
  it is a user name: `http://localhost:1@example.com`.

**A file name or a host.** In order:

1. After a target option it is a target.
2. A word starting with `/`, `./`, `../` or `~/` is a file. So is `docs/README.md`, because the part
   before the first `/` has no dot.
3. A word is a file if it ends in one of these, none of which is a top-level domain: `txt`, `lst`,
   `csv`, `json`, `xml`, `html`, `yaml`, `yml`, `conf`, `cfg`, `log`, `out`, `js`, `mjs`, `ts`, `nse`,
   `nmap`, `gnmap`.
4. Anything else is a target. `README.md`, `run.sh` and `x.py` can be real hosts, so the host wins.

When unsure, the guard blocks. A wrong block costs a `./`, and a wrong pass could probe someone else's
machine. The one exception is a bare word such as `intranet` with no option before it. It looks like
`dir` or `ssh`, so it passes (see Limits).

**What stays and what goes.** The check for `http(s)://` hosts anywhere in the text stays, because it
also sees places the words don't, such as a git alias. The `nmap` and `masscan` pattern stays too. The
message also says: "Write a file name as ./name, and give targets on the command line, not in a file or
variable."

### Rule 2: pushes that overwrite or delete

In each simple command that no text program other than `git` starts (`grep`, `egrep`, `fgrep`, `rg` or
`gh`), find the first `git` (any folder, any case) whose git command is `push`, so
`sudo -u git git push` counts. Global options before it are skipped, with their value for `-C`, `-c`,
`--git-dir`, `--work-tree`, `--namespace`, `--config-env` and `--attr-source`. `takesMessage` uses the
same helper. The push is blocked if any later word, with brace lists written out, is one of these:

| Spelling                                                              | Test on the word                          |
| --------------------------------------------------------------------- | ----------------------------------------- |
| `-f`, `-uf`, `-fu`, `-qfu`                                            | `/^-[^-o]*f/` (`-ofast` is a push option) |
| `--force`, `--force-with-lease[=...]`, `--force-if-includes`          | starts with `--forc`                      |
| `+main`, `+HEAD:main`, in any place                                   | starts with `+`                           |
| `--mirror` and its short forms such as `--mi`, which git also accepts | `--m`, `--mi` and so on up to `--mirror`  |

- `--mirror` counts, because it overwrites and deletes branches on the remote.
- `--force-with-lease` is blocked today and stays blocked.
- **Deletes** (`--delete`, `-d`, `:branch` and `--prune`) are blocked too, with a reason of their own. An
  agent has no need for them, the short list already refuses them outside the sandbox, and auto mode may
  not show the push prompt. The user can still delete a branch on GitHub or with `!`.

The old pattern stays as a second look at the whole text.

### How this is tested

`hooks.test.mjs` has the rows: every tool against a third party and against the live site, the ways to
write a target, the pushes, and what must stay allowed. The rows only pass text to the hook, so no tool
runs and no host is contacted. **`example.test` can't stand for a third party**, because the guard
counts every `*.test` name as local. `pnpm test:coverage` doesn't count the hooks, so over 100
deliberate breaks were made in copies while this was built. At least a dozen went unnoticed when tried,
and the reviews named more by reading. One was in code that another rule covered, so that code was
removed. The others led to new tests. The older breaks were not all repeated on the final version. The
tests of `main` were also run on the new guard. It blocked everything that they expect to be blocked.

### False alarms that remain

The first four come from the old patterns, and `main` had them too:

- `nmap` with a file name that has a dot, such as `-oN scan.txt`. Write `./scan.txt`.
- A commit message with `nmap` and a file name such as `README.md`. Write it to a file and use
  `git commit -F`.
- A push followed by `&& rm -f y` on the same line. Use two commands.
- Any text that quotes `git push --force`, in single quotes too. Write "forced push", or use a file.
- `xargs grep nikto README.md`, and a local address whose port is a variable (`dirb localhost:$PORT`).
- Help with its output sent to a file: `nmap -h 2>/dev/null`. The file reads as the value of `-h`. Leave
  the redirect out.
- Some word lists: `ffuf -w words.txt:FUZZ`, `-w a.txt,b.txt` and `wfuzz -z file,words.txt`. Write `./`
  before each file name, as in `./words.txt:FUZZ`.
- A header with a variable and no space: `ffuf -H Authorization:$TOKEN`. Write `-H "Authorization: $TOKEN"`.
- An unclear file name after a tool: `nikto -h localhost -o report.md`. Write `./report.md`.
- A heredoc, or a message built with `$(cat <<EOF ...)`, that quotes such a command. The guard can't tell
  whether that text is run. Write it to a file and use `git commit -F`.
- One line that names a security tool and the live address, even a search or a message. Use the Grep
  tool or a file. The same already holds for a message with a tool's name and an `https://` address.

### Limits

The guard still misses, inside the sandbox:

- Other variables, encoded text, script files, `nmap $T`, targets from `xargs` or backticks, and
  settings files that a tool reads by itself.
- A bare name with no option (`nmap intranet`) or joined to one (`sqlmap -uintranet`), and short number
  forms (`nmap 134744072`).
- For the 11 tools that the old pattern doesn't cover: a tool's name in a `for` list,
  `>grep nikto -h example.com`, hex or short addresses with no option before them, and
  `$(which nikto) -h example.com`.
- Words after a substitution that holds a quoted bracket: `git push origin $(echo ')') +main`.
- Substitutions nested deeper than five, and a target or a harmful option that a substitution prints.
- `gh pr merge --delete-branch` and `gh repo sync --force`. The short list refuses both outside the sandbox.
- Until the amendment on a broken guard, below: everything, if `guard.mjs` itself crashed. A crash now
  blocks the call.
- A tool that isn't on the list, or has another name. `curl example.com` with no scheme also passes, as
  it does today. So does an address for `curl` whose user name is `localhost` with a space, a quote or a
  shell character after it.
- What a tool contacts by itself, such as updates, or callback servers for `nuclei`.
- Programs that git starts: `git bisect run nikto -h example.com`, and aliases.
- A force push through an alias, git config (`remote.origin.mirror`), a variable, `git send-pack` or
  `gh api`.

What else is there, and how far it goes:

- **The sandbox's network rules** deny the live site. The settings a session can see (2026-12-25) name
  no other host, so don't count on them to stop a third party. Other hosts weren't tried, and must not
  be. For third parties, count only on the guard and CLAUDE.md rule 8.
- **The short list** refuses all security tools and force pushes outside the sandbox.
- **The settings** ask before `git push *`, but auto mode can run a push without showing the prompt.
  They deny `git push --force *` and `git push -f *`. They match
  the start of the command, so `git -C . push` may fit none of them.
- **The ruleset** on GitHub blocks force pushes to `main` only (ADR 0011). Other branches rely on the
  guard and the prompt.
- **CLAUDE.md rule 8** and the scope in `pen-tester.md` are instructions, not controls. Neither changes.

No permission setting changes.

### The user's decisions (2026-12-25)

- Deleting remote branches is blocked as well.
- Target lists in files are blocked even when every line is local. Our build has one address.
- The permission settings stay as they are.
- The four false alarms from the old patterns stay, and a crash of the guard gets its own PR.

## Amendment (2026-12-25): a broken guard blocks

Approved by the user on 2026-12-25. It answers the PR #60 review, sec #11. Claude Code blocks a call only when a
hook exits with 2. A guard that crashes, can't be imported or times out ends another way, and the call
goes ahead. The facts come from https://code.claude.com/docs/en/hooks, read on 2026-12-25, some from a
summary of that page.

### Options for blocking

| Option                                          | For                                                            | Against                                                                            |
| ----------------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| A. `"onFailure": "block"` in the settings       | One field. Also covers a timeout and a hook that can't start   | Needs Claude Code 2.1.295. The page doesn't say what an older version does with it |
| B. A catch-all in `guard.mjs`                   | Works on any version                                           | Misses a failed import, a syntax error, a timeout and missing node                 |
| C. A wrapper script that imports the guard      | Any version, and catches a failed import                       | One more file that can break. Misses a timeout and missing node                    |
| D. Bash fails closed, Edit and Write stay open  | The agent can repair the guard itself                          | Breaking the guard then switches off its checks on edits                           |
| E. `node guard.mjs \|\| exit 2` in the settings | Any version. Covers every crash and missing node, with no file | Misses a timeout, and relies on the hook running in a shell                        |
| **A and E together (chosen)**                   | Each covers what the other misses, and E can say what to do    | A long line in the settings                                                        |

On a version without `onFailure`, E should still block everything but a timeout, provided that version
accepts the unknown field. B and C add nothing to A and E.

D gives an agent something for breaking the guard. The settings don't deny edits to `.pem`, `.key` or
`.p8` files, and don't mention `.p12`, `id_rsa` or `.env.staging` at all. Only the guard covers those,
and only the guard looks for tracking SDKs in `package.json`.

### The change

The guard's entry in `.claude/settings.json` becomes:

```json
{
  "type": "command",
  "command": "node \"$CLAUDE_PROJECT_DIR/.claude/hooks/guard.mjs\" || { [ $? -eq 2 ] || echo 'The guard is broken, so nothing was checked and this call is blocked. Agent: stop, do not work around it, and give the user the error above. User: run this in your own terminal, in the project folder: git stash push -- .claude/hooks. If that does not fix it, see Repairing a broken guard in docs/decisions/0004-agent-workflow.md.' >&2; exit 2; }",
  "timeout": 30,
  "onFailure": "block"
}
```

- **The message** appears only when the guard is broken. A normal block exits with 2 and keeps its own
  reason. Node's error comes first and names the file and line. After a timeout, only Claude Code's own
  message shows.
- **Timeout: 30 seconds.** The slowest known input takes about 0.6 s, so this leaves room for a busy
  computer. The default of 600 would freeze a session for ten minutes. On a version without `onFailure`
  a shorter limit makes it easier to get past the guard, so it goes in only together with that field.
- **`trim-output.mjs` stays as it is.** If it breaks, the command runs untrimmed under the normal
  permission rules, and the guard has still checked it.
- **The length limit of 50,000 characters stays,** because it gives a clear reason at once. Its comment in
  `guard.mjs` says that the command would run after a timeout, so that comment changes.

### Repairing a broken guard

While the guard is broken, Read, Edit, Write, MultiEdit and Bash are all blocked, for subagents too. Grep
and Glob still work, so the agent can look for the fault and tell the user.

| Option                                              | For                                      | Against                                                                                |
| --------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------------- |
| The user restores it in their own terminal (chosen) | Always works, and an agent gains nothing | The user has to step in                                                                |
| A session with hooks turned off                     | The agent can do the repair              | No guard at all in that session, for any command. Only the sandbox and settings remain |
| The agent may edit `.claude/hooks` meanwhile        | No help needed                           | A second check that must be right when the first is broken, for a rare case            |

The last option would add little risk by itself, because the guard doesn't judge what a hook edit
does. It isn't worth the extra code.

| Cause                                              | What the user runs, in the project folder                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Half-finished edit or syntax error                 | `git stash push -- .claude/hooks`. It brings back the last commit and keeps the unfinished work                                                                                                                                                                                                                                                 |
| Conflict in a merge, rebase, cherry-pick or revert | Solve it in an editor, or end it with the command for what is running (`git status` names it): `git merge --abort`, `git rebase --abort`, `git cherry-pick --abort` or `git revert --abort`. The stash command fails here. **An abort drops the conflicts you already solved, and may not bring back work that was uncommitted before a merge** |
| Conflict after `git stash pop`                     | `git restore --source=HEAD --staged --worktree -- .claude/hooks`. There is nothing to abort, and the stash is kept. This drops other uncommitted changes in that folder                                                                                                                                                                         |
| The last commit is broken too                      | `git restore --source=<good commit> -- .claude/hooks`. This drops uncommitted work there, so stash first                                                                                                                                                                                                                                        |
| The settings line is wrong                         | `git restore --source=HEAD --staged --worktree -- .claude/settings.json`, then a new session if it isn't picked up. If the last commit is wrong too, name a good commit instead of `HEAD`. This drops other uncommitted changes in that file                                                                                                    |
| Node is missing                                    | Get `node --version` to work in a terminal, then start Claude Code again from there                                                                                                                                                                                                                                                             |

The stash, abort and `--source=HEAD` commands were tried in throwaway repositories on 2026-12-25. Don't
use the `git restore` line in a merge: the merge would then lose the other branch's hook changes without
a word.

The project folder is the one the session runs in, which matters with more than one worktree. New files
that were never added to git stay in `.claude/hooks`, and the stash may also list other staged changes.

The user can also type these commands with `!` in the session, because hooks don't run for those (tried on
2026-12-25 with Claude Code 2.1.358).

Each call starts the guard afresh, so a repaired file works at once. The agent can then read the stashed
work with `git stash show -p` and redo it in a safe order. Don't use `git stash pop`, because it brings
the fault back.

If nothing here works, the last resort is `claude --settings '{"disableAllHooks": true}'`. Only the user
starts it, uses it for the repair alone, and closes it after.

**Keeping it loadable.** `.claude/rules/claude-hooks.md` loads for `.claude/hooks/**`. It says how to
change the hooks so that the guard loads after every edit, and what an agent does if it breaks. Only
that copy counts.

### How this is tested

In `hooks.test.mjs`, which CI runs:

- The settings have exactly one guard entry, with the full matcher, `"onFailure": "block"` and a timeout of 30.
- The command is read from the settings and run by `/bin/sh` on a copy of the hooks in a temporary folder.
  It must exit with 2 and show the message, and the cause if there is one, for: a syntax error, a
  conflict marker in `shell-words.mjs`, a missing import, a missing `guard.mjs`, an error while running, another exit code, input that isn't
  JSON, a guard that kills itself, and a `PATH` without node.
- With the guard intact, an allowed call exits with 0 and prints nothing. A blocked one exits with 2 and
  shows only its own reason.

No test here can show that Claude Code itself obeys `onFailure`. The user tries that once, before the merge:

1. In a new empty folder outside the project, save this as `.claude/settings.json`, start Claude Code
   there and ask it to run `echo hello`. It must be blocked after about two seconds. If the setting
   doesn't work, the only effect is that `echo` runs.

   ```json
   {
     "hooks": {
       "PreToolUse": [
         {
           "matcher": "Bash",
           "hooks": [
             { "type": "command", "command": "sleep 20", "timeout": 2, "onFailure": "block" }
           ]
         }
       ]
     }
   }
   ```

   If `echo hello` runs, check that `/hooks` lists the hook and that `claude --version` is 2.1.295 or
   later, then try again. If it still runs, don't merge with `"timeout": 30`: a guard that hangs would let
   the call through after 30 seconds. The user then decides what replaces it.

2. In the project, check that `git status --short .claude` prints nothing. Add a line `<<<<<<<` to the top
   of `guard.mjs` in an editor. Ask the agent only for `echo hello`, and check that it is blocked with the
   message. Type `! echo hello` too, to learn whether hooks run for `!`. Then run
   `git restore .claude/hooks/guard.mjs` in your own terminal and check that `echo hello` works. The trial
   makes no stash, so it can't delete an older one.
3. Write the date, the output of `claude --version` and the result of both steps in `docs/STATUS.md`.

### Limits

- A guard that loads but does nothing, such as an empty `guard.mjs`, exits with 0, and the call runs. The
  same goes for one that was edited to allow more. The prompt before edits to `.claude/`, which auto mode
  may not show, and the review of hook changes are the controls there.
- An edit that takes the guard out of the settings, or a settings file that can't be read, may leave no
  hook at all. The tests catch the first in CI, not in the session.
- If the hook's shell itself is killed, only `onFailure` can help, and the page doesn't mention that case.
- Tools outside the matcher, such as Grep, Glob and WebFetch, never reach the guard, broken or not.
- A slow computer could hit the 30 seconds. The call is then blocked and can be tried again.
- A timeout depends on `onFailure` alone. If Claude Code ignores that field, a call gets past a hanging
  guard after 30 seconds.
- The part after `||` needs a shell that reads `sh` syntax. In fish or PowerShell only `onFailure` is left.
  The tests use `/bin/sh`, and which shell Claude Code picks on other systems wasn't checked.
- Empty or unknown input passed unchecked here. The next amendment blocks it.

## Amendment (2026-12-25): calls the guard doesn't know

Approved by the user on 2026-12-25. It answers the PR #61 review, sec #6. Until then the guard let a call
through when its input was empty or had other names than it expected. If a Claude Code update had renamed a
field, the guard would have checked nothing and said nothing.

### Options for unknown input

| Option                                         | For                                           | Against                                                                      |
| ---------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------- |
| Do nothing                                     | No work, and no update can stop our sessions  | After a rename the guard is off, and nobody notices                          |
| Warn, and let the call run                     | Work goes on                                  | The call has already run unchecked, and a warning is easy to miss            |
| Block all but the exact documented fields      | Notices every change, also in optional fields | Extra fields are normal (`allow_large`, `allowed_domains`), so it stops work |
| **Block when a field the guard reads is gone** | Blocks only what the guard can't check        | A rename stops every call of that tool until the user acts                   |

The last one was chosen. In about 16,700 real calls in this project, none would have been blocked.

### The rule

A call is blocked unless its tool is in this table and each field listed is text. "Not empty" means more
than spaces.

| Tool      | Not empty   | May be empty               |
| --------- | ----------- | -------------------------- |
| Bash      | `command`   |                            |
| Read      | `file_path` |                            |
| Edit      | `file_path` | `new_string`               |
| Write     | `file_path` | `content`                  |
| MultiEdit | `file_path` | `new_string` of every edit |

- **Only fields the guard reads.** It doesn't read `old_string`, so a change there blocks nothing. Extra
  fields never block.
- **An empty `command` or `file_path` is blocked.** Such a call does nothing useful, and none was seen. An
  empty `new_string` deletes text, and an empty `content` makes an empty file, so both are fine.
- **MultiEdit stays,** with `edits` as a list of at least one edit. The hooks page no longer lists the tool
  and it wasn't seen here, but taking it out would let through what `main` blocks on a version that still
  has it.
- **`dangerouslyDisableSandbox` gets no type check.** It is optional, so a missing one says nothing. Any
  value but an empty one, `0` or `false` already counts as outside the sandbox, also the text `"false"`.
- **Input that is empty, only spaces or `null`** gets the message below. Before this, the last two crashed the
  guard and were blocked with the advice to stash the hooks, which wouldn't have helped. Text that isn't JSON
  still counts as a broken guard.

### Where it goes

A new file, `.claude/hooks/tool-input.mjs`, holds the table and one function without side effects. It takes
the parsed input and returns what is wrong, or nothing. The lookup must not accept names every object has,
such as `constructor`. `guard.mjs` calls it before any other check and blocks with exit code 2, so the
settings line adds nothing to it. One other check changes: the one for tracking SDKs in `package.json` now
reads every text field. Before, an extra `content` on an Edit hid its `new_string`. So the change can only
block more.

### The message

After the usual `Blocked by .claude/hooks/guard.mjs:`

```text
the guard doesn't know this kind of call (<problem>), so it can't check it. The guard itself works, and
stashing the hooks won't help. Claude Code has probably changed what it sends. Agent: stop, do not work
around it, and give the user this message. User: ask the agent to try once more. If it is blocked again, see
"When Claude Code changes a call" in docs/decisions/0004-agent-workflow.md.
```

`<problem>` is, for example, `Bash has no text in "command", fields received: cmd, description`, or
`unknown tool "Shell"`. It names at most ten fields, cut to a safe length, and never shows a value,
because a value can hold a secret.

### When Claude Code changes a call

A rename blocks every call of that tool, in every session on the new version. The way out:

1. Type `! claude --version`, and note the version and the message.
2. Go back to the last version that worked (below), but not older than 2.1.295. Before that, a guard that
   hangs may let the call through (`onFailure`). Start a new session there. The guard then works in full, and
   the agent can make the fix as a normal PR.
3. The fix accepts the old and the new name. First `guard.mjs` reads both, the old one first. Then
   `tool-input.mjs` accepts either one, and a call that has both is blocked, because the guard would check only
   one of them. The table holds one name per field today, so its check has to change too. Try that file in a
   scratchpad copy, then replace it in one edit. The other order would let calls pass unchecked again.
4. After the merge, turn automatic updates on again and update Claude Code.

If the old version can't be installed, the user makes the fix in an editor, or uses the last resort under
Repairing a broken guard. There is no switch to turn the check off, because an agent could use it too.

For step 2, the user first stops automatic updates, or the new version comes back. Put `DISABLE_AUTOUPDATER`
into `env` in `~/.claude/settings.json`, and add `env` if it isn't there. Keep everything else in the file. This
stops updates in every project, security fixes too, so take it out again in step 4:

```json
{ "env": { "DISABLE_AUTOUPDATER": "1" } }
```

Then install the version, here 2.1.358, in a normal terminal, and check it with `claude --version`:

```sh
curl -fsSL https://claude.ai/install.sh | bash -s 2.1.358
```

Both come from the Claude Code setup page (https://code.claude.com/docs/en/setup, read on 2026-12-25) and are
for the native installer, which the user has. Neither was tried here.

### The other hooks

Nothing changes. `trim-output.mjs` leaves a command alone when it isn't text, and the guard has blocked
the call by then. `format.mjs` skips a file without a path, which costs only the formatting. The other
hooks don't read tool calls.

### Changing the hooks safely

The load check in `.claude/rules/claude-hooks.md` can't use `{}` any more. It is now the following, which must
exit with 0:

```sh
echo '{"tool_name":"Bash","tool_input":{"command":"echo hello"}}' | node <copy>/guard.mjs
```

The rule file also says that an agent stops at the new message, and in which order a renamed field changes in
both files. `tool-input.mjs` was added first and used from `guard.mjs` in a second edit, after trying both in a
scratchpad copy. A mistake in the table would block the session that makes it.

### How this check is tested

In `hooks.test.mjs`:

- **Blocked, with the new message and the field or tool named:** empty input, only spaces, `null`, `[]`,
  `{}`, no `tool_name`, an unknown tool, and a tool called `constructor`. Bash with `tool_input` missing or
  `null`, and with `command` renamed, a list, empty or only spaces. Read with `file_path` renamed, a number
  or empty. Write without `content`, Edit without `new_string`, and both without `file_path`. MultiEdit with
  `edits` renamed, empty, or with one edit that has no `new_string`.
- **Through the settings line,** empty input, spaces and `null` exit with 2 without "The guard is broken".
- **Allowed:** Bash with `description`, `timeout`, `run_in_background`, `allowed_domains` and an unknown
  field, Read with `offset`, `limit` and `allow_large`, Edit with `replace_all`, an empty `new_string`, an
  Edit without `old_string`, and an empty `content`.
- **No values in the message:** a renamed `command` holding a marker word doesn't show that word.
- **The matcher in the settings names the same tools as the table,** so a new tool can't be forgotten.
- **A harmful example for each tool and field in the table,** blocked by its own rule. A field that is only in
  the table, and not checked in `guard.mjs`, fails here.
- **Deliberate breaks,** in a scratchpad copy. Each must fail a test: take out the call in `guard.mjs`, take
  out each table row and each field, accept any type, accept an empty `command`, refuse an empty
  `new_string`, and refuse extra fields.

The calls the existing tests pass to the guard all have the fields in the table, so none needed a change.
The test with `{nope` stays as it is.

Before the merge, the main session makes one real call of each tool, and one shell command through
Monitor. Then it asks for `node --version` outside the sandbox, which must be blocked.

### Limits of this check

- If `dangerouslyDisableSandbox` were renamed, the guard would take a command outside the sandbox for one
  inside it. The checks for secrets, pushes and hosts still run, but the short list for outside the sandbox
  doesn't. `trim-output.mjs` would then approve the project's check scripts there as well. Asking for
  `node --version` outside the sandbox after an update shows whether this still works.
- It sees names and types, not meaning. If Claude Code kept `command` and put the real command in a new
  field, the guard would check the wrong one.
- If a tool itself were renamed, the matcher wouldn't start the guard at all.
- A WebSocket watch started with the Monitor tool doesn't start the guard either (hooks page, Match Monitor
  commands). A shell command started with Monitor does, and arrives as a Bash call (tried on 2.1.358).
- A call where the agent forgot a field may get the same message. Whether Claude Code refuses it before the
  hooks run wasn't checked. Trying once more is enough then.
- The message shows field and tool names, cut to 40 characters. If a broken call had a secret or a sentence
  where a name belongs, a short piece of it would show.
