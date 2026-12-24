# Fix list: the guard gaps branch (2026-12-24)

Triage of docs/reviews/2026-12-24-fix-guard-gaps.md (`fix/guard-gaps` at 4b77802). **Approved
by the user on 2026-12-24: yes to all three questions, so W1 to W6 with the short list and the
WebFetch rule.**

Of 40 findings (5 high, 18 medium, 17 low), 34 are FIX NOW, 1 is FIX LATER, 4 are WON'T FIX and 1 is
THE USER DECIDES. All 5 high ones are FIX NOW. With duplicates merged, the work is six steps, W1 to W6.

Each claim was checked by reading the hooks, their tests, the settings and the ADRs. Nothing was run.
"Passes today" below is therefore a reading too, and each step starts by seeing it happen.

The guard blocks commands outside the sandbox and doesn't ask (user, 2026-12-24). That is settled.

## Questions for the user

1. **Which git and gh commands may leave the sandbox (sec #4)?** Recommended: only the short list in W1.
   It leaves out `gh api`, `gh auth`, `gh repo`, `gh release`, `gh issue`, `gh pr merge` and all local
   git work, such as commits, which runs inside the sandbox. You would run the rest with `!`. This is
   narrower than the "everyday git and gh" you agreed to, so it needs your yes. The alternative is to
   add single commands you miss, each with its known options.
2. **Should WebFetch be denied for the live site too (part of sec #13)?** Recommended: yes, one deny rule
   in `.claude/settings.json`. You decided this for `curl` and `wget`, and WebFetch is the way left.
3. **Are W1 to W6 approved?** Recommended: yes, all six before the merge. W1 is the one that the
   security FAIL depends on.

## Decisions

| Finding                   | Decision         | Reason                                                                                                       |
| ------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------ |
| sec #1, tests #1          | FIX NOW          | True. The parser and the shell disagree on where a string ends, so a second command runs unseen (W1)         |
| sec #2, code #1, tests #2 | FIX NOW          | True. A filter needs no git or gh before it, and takes any argument (W1)                                     |
| sec #3, code #4, tests #6 | FIX NOW          | True. A list of bad options can't keep up with short forms. A list of known ones can (W1)                    |
| sec #4                    | THE USER DECIDES | True. W1 is written for the recommended answer to question 1                                                 |
| sec #9                    | FIX NOW          | True. The new grammar takes a redirect only as a whole word (W1)                                             |
| code #2                   | FIX NOW          | True for quoted `<`, `>` and backticks. `"$(...)"` stays blocked, and the message names `--body-file` (W1)   |
| code #3                   | WON'T FIX        | See below                                                                                                    |
| tests #7                  | FIX NOW          | True. A case for the new grammar (W1)                                                                        |
| sec #5                    | FIX NOW          | True, and a regression on this branch. One more form in the "hard to read" check (W2)                        |
| tests #3                  | FIX NOW          | True. An apostrophe in a comment is an everyday accident, not only evasion (W2)                              |
| sec #6, code #7, tests #8 | FIX NOW          | True. `[^x]`, `*_rsa` and `*key` are closed. The rarer forms become a stated limit (W2, W6)                  |
| sec #7                    | FIX NOW          | True. One flag, and it covers Read and Edit too (W2)                                                         |
| sec #11                   | FIX NOW          | True. A check that gives up must block, and the slow search has a simple fast form (W2)                      |
| sec #12, tests #9         | FIX NOW          | True for `HEAD:server.key` and `bash -c 'cat<server.k*'`. `.env.s*` is WON'T: no `.env.staging` exists (W2)  |
| tests #12                 | FIX NOW          | True. Goes with the changes to the same functions (W2)                                                       |
| sec #8                    | FIX NOW          | True. The settings approve `git diff *`, so nothing else asks before a file is overwritten (W3)              |
| sec #13, tests #5         | FIX NOW          | True. The user wanted no agent on the live site, and curl needs no `https://` (W3). WebFetch is question 2   |
| code #6                   | FIX NOW          | True. `--subject` is added and the message says what to do. `--grep` stays blocked, see tests #13 (W3)       |
| tests #13                 | FIX NOW          | True. The answers are recorded as cases (W1, W3)                                                             |
| tests #4                  | FIX NOW          | True. The test proves nothing about `isInRoot` (W4)                                                          |
| tests #10                 | FIX NOW          | True. `Bash(node *)` would pass the test today (W4)                                                          |
| tests #15                 | FIX NOW          | The comment only. The empty folder does no harm: Claude Code uses it locally, and CI throws the machine away |
| tests #14                 | FIX LATER        | See below                                                                                                    |
| code #5                   | FIX NOW          | True. ADR 0015 contradicts the guard (W5)                                                                    |
| code #8, #9, #10          | FIX NOW          | True. Wrong or untidy comments and docs (W5, W6)                                                             |
| code #11                  | FIX NOW          | True. The rule is already under the names further down, so the sentence goes (W5)                            |
| sec #10, tests #11        | WON'T FIX        | See below                                                                                                    |
| sec #14                   | WON'T FIX        | Plain `pnpm lint --fix` already covers these files, and it can only make ESLint's own fixes                  |

**Code #3, `git -C` and more subcommands.** Inside the sandbox they all work as before. Outside it, `-C`
is worse than it looks: a folder with its own `.git/config` can name a program that `git fetch` starts.
It isn't needed either, because worktrees share their branches, so a push works from the main checkout.

**Sec #10 and tests #11, docker named with a pattern.** Nobody types `docke?` by accident. Outside the
sandbox it is blocked, because it isn't git or gh. Inside, the blocked socket stops it, and
`docker-compose` too. W6 states the limit.

**Tests #14, the reason for each block.** It touches more than 100 cases, closes no hole, and wouldn't
have caught tests #4. It goes to docs/STATUS.md for the next change to the guard.

**How far to chase evasion.** Outside the sandbox the guard is the only control, so W1 is strict and
refuses what it can't read. Inside, the sandbox is the backstop. There W2 and W3 close what someone could
type by accident or what one line fixes, and W6 stops the ADR from claiming the rest.

## Steps

Owner of all steps: the main session, because the files are under `.claude/` or belong to the same
change. All tests go in `.claude/hooks/hooks.test.mjs`. No `package.json` change and no new dependency.
Add the tests of a step first and see each "fails today" case fail. For the others, make the break named
beside them, see the test fail, and revert it. One commit for each step.

### W1. One small grammar for commands outside the sandbox

Findings: sec #1, #2, #3, #4, #9, code #1, #2, #4, tests #1, #2, #6, #7, part of #13.

Files: a new `.claude/hooks/outside-sandbox.mjs`, `guard.mjs`, `hooks.test.mjs`.

It replaces `isGitOrGhOnly`, `GIT_COMMANDS`, `GH_COMMANDS`, `OUTPUT_FILTERS` and `GIT_RISKY_OPTION`. It
does its own reading and doesn't use `simpleCommands`, which is made for finding things and not for
approving them. Whatever doesn't fit is blocked.

1. **Words.** After trimming, the command is one line. A word is made of these parts:
   - Unquoted: letters, digits and `_ . / : @ = , + -`. No `=` at the start, because zsh reads `=name`
     as a program's path.
   - Single quotes: anything except a line break.
   - Double quotes: anything except `$`, a backtick, a backslash and a line break.

   So comments, braces, globs, `$` forms, backslashes, heredocs and line breaks all fail by default.

2. **Shape.** Commands joined by `;`, `&&` or `||`. Each starts with the plain word `git` or `gh`, and
   may be followed by `|` and filters. A single `&` and `|&` fail. The only redirects are `2>&1`,
   `2>/dev/null` and `>/dev/null`, each a whole word (a space after `>` is fine).
3. **Commands and options.** A word that starts with `-` must be in the row, spelled in full, as
   `--name value` or `--name=value`. Nothing may stand between `git` or `gh` and its subcommand.

   | Command                      | Options                                                           | Other words                    |
   | ---------------------------- | ----------------------------------------------------------------- | ------------------------------ |
   | `git fetch`                  | `--prune`, `--quiet`                                              | `origin`, then branch names    |
   | `git push`                   | `-u`, `--set-upstream`                                            | `origin`, then one branch name |
   | `git worktree add`           | `-b`                                                              | a path, then a branch name     |
   | `git worktree list`, `prune` | none                                                              | none                           |
   | `git worktree remove`        | none                                                              | a path                         |
   | `gh pr create`               | `--title`, `--body`, `--body-file`, `--base`, `--head`, `--draft` | none                           |
   | `gh pr edit`                 | `--title`, `--body`, `--body-file`                                | a number or branch name        |
   | `gh pr view`                 | `--comments`, `--json`, `--jq`                                    | a number or branch name        |
   | `gh pr list`                 | `--state`, `--head`, `--limit`, `--json`, `--jq`                  | none                           |
   | `gh pr checks`               | `--watch`, `--required`, `--json`, `--jq`                         | a number or branch name        |
   | `gh run list`                | `--branch`, `--workflow`, `--limit`, `--json`, `--jq`             | none                           |
   | `gh run view`                | `--log`, `--log-failed`, `--job`, `--json`, `--jq`                | a number                       |
   | `gh run watch`               | `--exit-status`, `--interval`                                     | a number                       |

   A branch name has no `:` and no leading `+`. `git push origin +main` is a force push that today's
   check doesn't see. No `--repo` and no web address, so nothing goes to another repository.

4. **`--body-file`** takes only an absolute path to a real file under the user's scratch root, with the
   same check of links as the docker mount. gh reads it outside the sandbox and publishes it.
5. **Filters.** `head` and `tail` with `-n <number>` or `-<number>`. `grep` with the options
   `i`, `v`, `n`, `E`, `F`, `c` and `o`, also joined, `-A`, `-B` or `-C` with a number, and exactly one
   pattern. No file names. `wc`, `sort`, `uniq` and `cut` go.
6. **Message.** Say that local git commands run inside the sandbox, that long PR text goes in a
   scratchpad file with `--body-file`, and only then that the user can run it with `!`.

These run through `runOutsideSandbox`. They use `git fetch`, which stays allowed. With `git log` they
would pass only because `log` is no longer in the list.

| Blocked outside the sandbox                                                                                                                         | Before the fix                                                               |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `git fetch # '`, line break, `node x.mjs #'`. `git fetch $'\''; node x.mjs #'`. `git fetch "${x#'"'}"; node x.mjs #'`                               | Fails today                                                                  |
| `git fetch {--upload-pack=./x,origin}`, `git fetch $'--upload-pack=./x' origin`, `git fetch ${X:---upload-pack=./x} origin`                         | Fails today                                                                  |
| `git fetch --upload-pa=./x origin`, `git rebase --exe ./x main`, `git rebase -ix ./x main`                                                          | Fails today                                                                  |
| `git push origin +main`, `git push origin main:other`                                                                                               | Fails today                                                                  |
| `sort -o x y`, `head notes.txt`, `git fetch; tail notes.txt`                                                                                        | Fails today                                                                  |
| <code>git fetch \| sort -o x</code>, <code>git fetch \| uniq - x</code>, <code>git fetch \| grep -r x docs</code>, <code>git fetch \| tail x</code> | Fails today                                                                  |
| `git fetch >&1/../notes.txt`                                                                                                                        | Fails today                                                                  |
| `gh auth token`, `gh api user`, `gh repo delete x`, `gh pr view 1 --repo o/r`, `git diff --no-index a b`                                            | Fails today                                                                  |
| `gh pr create --title x --body-file` with a file outside the scratchpad, and with a link to one                                                     | Fails today                                                                  |
| `git log --ext-diff`. `git fetch "$(node x.mjs)"`, and the same with backticks                                                                      | Break: add a `git log` row that takes any option, then allow each in `"..."` |
| `git -C . fetch`, `git commit -m x`                                                                                                                 | The first: skip `-C`. The second fails today                                 |

| Allowed outside the sandbox                                                                                        | Before the fix                 |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| `gh pr create --title "fix: a > b" --body 'uses <x> and` a backtick `'`                                            | Fails today                    |
| <code>gh pr list --json number --jq '.[] \| select(.number > 1)'</code>                                            | Fails today                    |
| `git fetch origin --prune 2>&1 \| tail -5`, `gh pr checks 4 2>/dev/null`                                           | Break: drop each redirect      |
| `git push -u origin fix/guard-gaps`, `git worktree add ../x -b fix/x`, `git worktree list`                         | Break: drop each row           |
| `gh pr create --title "fix: x" --body-file <scratch file>`, and the same for `gh pr edit 4`                        | Break: refuse every body file  |
| `gh run view 1 --log-failed \| grep -n Error \| head -20`, `gh run list --limit 3`, `gh run watch 1 --exit-status` | Break: drop each row or filter |

The existing test that chains `git fetch` with `git log` changes to `git fetch` alone, and `notes.md`
becomes a real scratchpad file. The existing blocked cases stay.

### W2. Secrets and the parser

Findings: sec #5, #6, #7, #11, #12, code #7, tests #3, #8, #9, #12.

Files: `guard.mjs`, `shell-words.mjs`, `hooks.test.mjs`.

1. One shared "hard to read" check: a heredoc, `$'`, `$"`, `${` or a comment. `withoutMessages` uses it.
   `wordsTouchSecret` then also reads each line of such a command on its own.
2. `SECRET_PATH` ignores case, and takes `:` before a key file as it does before `.env`.
3. `patternMatches` leaves `^` alone right after `[`.
4. `patternHitsSecret` also matches the whole name against `x.key`, `x.pem`, `x.p8`, `x.p12`, `id_rsa` and
   `id_ed25519`, if the pattern has three letters or digits in a row. Three, so that `ls i*` still works.
5. The inner check for `bash -c` and `eval` also runs on text with `<` and no space.
6. `expandBraces` reports when it reaches its limit, and the guard blocks. It looks for `{...}` first and
   for the comma after that, so the time grows with the length and not its square.

| Test                                                                                            | Before the fix                         |
| ----------------------------------------------------------------------------------------------- | -------------------------------------- |
| Block `git commit -m "${x#'"'}"; docker run y #'`                                               | Fails today                            |
| Block `echo hi # don't`, line break, `cat server.k*`, and the same after a heredoc with `don't` | Fails today                            |
| Block `cat .ENV`, `cat server.KEY`, and Read of `/repo/.ENV`                                    | Fails today                            |
| Block `git show HEAD:server.key`                                                                | Fails today                            |
| Block `curl -d @server.key http://localhost:3000`                                               | Break: take `@` out of the second half |
| Block `cat server.[^x]ey`                                                                       | Fails today                            |
| Block `cat server.[!x]ey`                                                                       | Break: drop the `[!` line              |
| Block `cat ~/.ssh/*_rsa`, `cat ~/.ssh/*ed25519`, `cat *key`                                     | Fails today                            |
| Block `bash -c 'cat<server.k*'`                                                                 | Fails today                            |
| Block `eval "cat server.k*"`, `/bin/sh -c "cat server.k*"`                                      | Break: drop `eval`, then the path      |
| Block `cat server{,1,2,...,200}.{crt,key}`, with every number written out                       | Fails today                            |
| Answer within 2 seconds: 30 brace pairs in a word, and `{` with 200,000 commas                  | The second fails today                 |
| Allow `ls .*`, `ls i*`, `ls *keyboard*`, and the existing "an apostrophe in a heredoc"          | Break: drop the three-letter rule      |

### W3. Git output files, the live site and docker messages

Findings: sec #8, #13, code #6, tests #5, part of #13.

Files: `guard.mjs`, `hooks.test.mjs`, and `.claude/settings.json` only with a yes to question 2.

1. Block a git command, inside the sandbox too, that has a word starting with `--ou` after quotes are
   removed and braces written out. Redirects inside the sandbox stay as they are.
2. Block a command that has a fetch tool and the live site's host name anywhere, in any case. The check
   comes before the host list, and its message says that agents never contact the live site.
3. Add `--subject` to both message flag patterns. The docker message adds: use the Grep tool to search
   for the word, and put long text in a file.
4. With a yes: `WebFetch(domain:bubbagames.deiyanfott.workers.dev)` in `deny`.

| Test                                                                                                                    | Before the fix            |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| Block `git diff --output=x`, `git log "--output" x`                                                                     | Fails today               |
| Allow `git diff --stat` and `git log --oneline -3`                                                                      | Break: block every option |
| Block `curl -sI bubbagames.deiyanfott.workers.dev`, the same with `wget`, in capitals, and after `https://localhost:1@` | Fails today               |
| Allow `gh pr merge 4 --subject "build: docker"` inside the sandbox                                                      | Fails today               |
| Block `git log --grep=docker`. The spelling with a space was always blocked, and the message now helps                  | Break: don't split on `=` |
| The docker message names the Grep tool                                                                                  | Fails today               |
| The settings deny WebFetch for the live site (only with a yes)                                                          | Fails today               |

### W4. Tests that prove nothing

Findings: tests #4, #10, #15. File: `hooks.test.mjs`.

| Test                                                                                                                                                                          | Break                           |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| A real `pt` folder under `/tmp/claude-<own number plus 1>/` is blocked as a mount, and removed afterwards. Skip if the sandbox refuses the folder, but never when `CI` is set | Remove `isInRoot`               |
| The whole `allow` list in the settings equals an expected list                                                                                                                | Add `Bash(node *)`, then `Bash` |

Remove only folders that the test made. Add a comment that "the probe run from /tmp" differs from the
case before it on a Mac only.

### W5. Docs and comments

Findings: code #5, #9, #10, #11. No tests, because no behaviour changes.

1. ADR 0015, section 7: agents never run a browser on the host. For the three reasons listed, they ask
   the user to run it with `!`. Link the guard amendment of ADR 0004. In the "Partial" outcome near
   line 269, "on the host with a yes for each run" becomes "on the host, run by the user".
2. ADR 0015, line 114, and `trim-output.mjs`, line 51: rewrap.
3. `trim-output.mjs`, lines 12 to 13, and the comment above `pnpm test:e2e` in `hooks.test.mjs`: only
   the user starts a browser on the host.
4. `docs/spec/game-design.md`, lines 679 to 680: remove the sentence on "candy". The rule stays under the
   names at line 882.

### W6. ADR 0004 and STATUS, after W1 to W3

Findings: code #8, #10, and the claims named in sec #2, #3, #6, #10 and #12.

1. Status line: name both amendments. Guardrail 2 and the header of `guard.mjs`: add the docker limit
   and the block outside the sandbox. Remove the blank line before "Leaving the sandbox".
2. "Patterns": say what is matched, and that these get past it: `server?key`, `[[:alpha:]]`, `{a..z}`,
   zsh groups such as `(key|crt)`, and docker named with a pattern. Inside the sandbox the guard catches
   mistakes and plain attempts. It is not the boundary there.
3. "Leaving the sandbox": replace "everyday" with the list in W1, and record the two options, a list of
   bad forms and a small grammar, with the reason for the choice.
4. Known limits outside the sandbox: git still runs what its own config and hooks name, and a `cd` to
   another repository in an earlier call changes which config that is. `git worktree add` can write to
   any new folder.
5. Try-out for that limit: inside the sandbox, run `git config --local guard.test 1`. If it is refused,
   write that down. If it works, undo it with `git config --local --unset guard.test` and tell the user.
   The fix would then be a write block on `.git/config` and `.git/hooks` in their own sandbox settings.
6. docs/STATUS.md: add the results to this phase, and tests #14 under Claude setup and hooks.

Then use the real commands once: a fetch, a push of this branch, `gh pr view` and `gh run list`, outside
the sandbox. A needed option that is missing is added to the table in W1 with a test.

Acceptance for all steps: `pnpm test:hooks`, `pnpm lint` and `pnpm format:check` pass, CI is green, and
`security-reviewer` looks at W1 to W3 again, because its verdict was FAIL.

## Fix later

- tests #14: match the reason for each block, by group (secret, docker, host), in the blocked table.

## Second security review (at 8f732b4)

Verdict FAIL, with 1 high, 2 medium and 4 low findings. The forms from the first review were closed. The
user approved these answers on 2026-12-24.

| #   | Severity | Finding                                                                        | Answer                                                                                   |
| --- | -------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 1   | high     | The shell reads `5>/dev/null` as one redirect, so later options shifted by one | Fixed. A redirect right after a word is refused                                          |
| 2   | medium   | A `commondir` file could point git at other config and hooks                   | No fix needed. The sandbox refuses the file, and ADR 0004 now says so                    |
| 3   | medium   | The PR text file could be swapped while an earlier command on the line runs    | Fixed. `--body-file` works only in the first command. ADR 0004 states the short gap left |
| 4   | low      | `git checkout --ours` was blocked as `--output`                                | Fixed                                                                                    |
| 5   | low      | `$'...'` and `${...}` can hide `git --output` or a secret file in the sandbox  | Stated in ADR 0004                                                                       |
| 6   | low      | Quotes in the live site's address got past the guard                           | Fixed                                                                                    |
| 7   | low      | A very long command could slow the guard down                                  | Fixed. Over 50,000 characters is blocked                                                 |

## Third security check (at b86ed3f)

Verdict FAIL, with 1 high and 3 low findings. The seven above were closed. The user approved these
answers on 2026-12-24, and the push without another review round if the new test finds no difference.

| #   | Severity | Finding                                                                                                          | Answer                                                    |
| --- | -------- | ---------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 1   | high     | `trim()` removed a carriage return that the shell keeps, so another file than the checked one could be published | Fixed. Only spaces, tabs and line breaks are removed      |
| 2   | low      | Removing quotes could join `curl` to the letters before it                                                       | Fixed. The text is checked with and without quotes        |
| 3   | low      | ADR 0004 called the gap for swapping the PR text file short                                                      | Corrected. It lasts until a permission prompt is answered |
| 4   | low      | The comment on the shortest spelling of the output option was too broad                                          | Corrected                                                 |

A new test compares how the check, bash and zsh read thousands of odd lines. It finds the holes of the
second and third checks when they are put back. It also found a new one: zsh reads `''=ls` as the path of
a program. That is fixed too (user, 2026-12-24).
