# Fix list: bare hosts and harmful pushes (2026-12-25)

Triage of docs/reviews/2026-12-25-fix-guard-hosts-and-force-push.md (`fix/guard-hosts-and-force-push`,
PR #60, at ba5f22e). **The user approved S1 to S5 on 2026-12-25.** The later looks are at the end.

There are 46 findings (3 high, 16 medium, 27 low): 44 FIX NOW, 1 FIX LATER and 1 REJECT. Many are duplicates or single test rows. The fixes are five steps, S1 to S5. The claims were checked by
reading the code and the measured list in the report. The architect ran nothing.

**A correction to the report.** Its list has 21 commands that `main` blocks and this branch lets pass, not 20:
7 pushes, 13 for `nmap` and one for `curl` (`curl http://[::1]@example.com`).

## Approach

The rule: nothing that `main` blocks may pass after this PR, except false alarms named here.

| Option                                                      | For                                                                       | Against                                                                                                           |
| ----------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| A. Keep `main`'s two patterns as a second look at the text  | Restores 20 of the 21 for certain, with two lines of proven code          | Old false alarms stay. Does nothing for `nikto 2>&1 -h example.com` or the `curl` one                             |
| B. Teach `simpleCommands` about substitutions and redirects | One way to read a command, and fewer false alarms                         | The secret file and container checks use it too. Each of the 21 needs its own fix, and an unknown 22nd stays open |
| C. A, plus small fixes to the word checks (chosen)          | The safety of A, and the new checks no longer share the most common holes | The old false alarms stay                                                                                         |

C it is. `simpleCommands` doesn't change, so neither do the secret file and container checks. Only
`allCommands` does, which nothing but the two new rules uses. It gets an **extra** reading of the command, so
that change can add a block and never remove one.

### What goes back to blocked

Four rows that this PR allows are blocked again, as on `main`:

| Command                                              | Write instead                                        |
| ---------------------------------------------------- | ---------------------------------------------------- |
| `nmap -oN scan.txt localhost`                        | `nmap -oN ./scan.txt localhost`                      |
| `git commit -m "docs: say how nmap reads README.md"` | A message file and `git commit -F`                   |
| `git push origin x && rm -f y`                       | Two commands, or two lines                           |
| `git commit -m "docs: ban git push --force"`         | "forced push", or a message file and `git commit -F` |

**No exception for file endings in the `nmap` pattern.** The word check can't see past a substitution, so
`nmap $(echo -sV) -iL hosts.txt` is stopped only because `hosts.txt` looks like a host to the old pattern.
Skipping `.txt` would let it pass, and `main` blocks it. `./scan.txt` already works, and the message says so.
The other 11 tools aren't in that pattern, so `nikto -h localhost -o scan.txt` stays allowed.

### What `main` blocks and this PR allows on purpose

- `curl http://[::1]:4173` and `nikto -h http://[::1]:4173`. `::1` is this computer.
- `git --work-tree . commit -m "build: docker"`, and the same after `--git-dir`, `--namespace`,
  `--config-env` and `--attr-source`. The word is only in the message.

## Decisions

"Raw look" means the two old patterns of S1.

| Finding          | Severity    | Decision  | Reason                                                                                                                                                          |
| ---------------- | ----------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| code #1, sec #1  | high        | FIX NOW   | Measured. The raw look restores what `main` had (S1), and the extra reading covers `-uf`, `+main` and the other tools (S2)                                      |
| code #4          | medium      | FIX NOW   | The same cause as code #1 (S1, S2)                                                                                                                              |
| code #2, sec #5  | medium, low | FIX NOW   | Measured. Try every `git` word (S1, S3)                                                                                                                         |
| sec #3           | medium      | FIX NOW   | The same change covers pushes that git starts, and the raw look covers `nmap`. `git bisect run nikto` passes on `main` too and stays in the Limits (S1, S3, S5) |
| sec #2           | high        | FIX NOW   | Measured. Raw look for `nmap` and `masscan`, two wider shapes for the rest (S1, S4)                                                                             |
| code #3          | medium      | FIX NOW   | Measured. Only the first tool word is skipped (S4)                                                                                                              |
| code #5          | medium      | FIX NOW   | True and new for `nikto` and for deletes. A quoted `git push --force` stays blocked, as on `main` (S2)                                                          |
| code #6          | low         | FIX NOW   | Measured, and new. Skip shell keywords. `xargs grep` goes on the list of false alarms (S2, S5)                                                                  |
| code #7          | low         | FIX NOW   | Any scheme counts. `sqlmap -uintranet` goes in the Limits, because it is a bare name like `nmap intranet` (S4, S5)                                              |
| sec #4           | medium      | FIX NOW   | Add the options. An option that turns out not to exist costs nothing here (S4)                                                                                  |
| sec #6           | low         | FIX NOW   | The raw look restores `nmap`. For the others it goes in the Limits, as it is contrived and older (S1, S5)                                                       |
| sec #7           | low         | FIX NOW   | Accept `@version`. A tool name in a `for` list is a variable: raw look for `nmap`, Limits for the rest (S1, S4, S5)                                             |
| sec #8           | low         | FIX NOW   | The raw look restores it. A shape for all tools would also match numbers such as `7.94`, so the rest goes in the Limits (S1, S5)                                |
| sec #9           | low         | FIX NOW   | Measured. One form is a step back from `main`. Also read the host after the last `@` (S1)                                                                       |
| sec #10          | low         | FIX NOW   | Text only. Name both in the Limits. The short list already refuses them outside the sandbox (S5)                                                                |
| sec #11          | low         | FIX LATER | True and older, with no known crash. It needs its own PR, see below                                                                                             |
| code #8, sec #12 | low         | FIX NOW   | True. Correct STATUS and the ADR (S5)                                                                                                                           |
| code #9, #10     | low         | FIX NOW   | True. Wording of the ADR (S5)                                                                                                                                   |
| code #11         | low         | FIX NOW   | Clearer name and a comment only. Splitting the loop in the same PR would hide the real changes (S4)                                                             |
| code #12         | low         | FIX NOW   | True, and S3 changes these lines anyway (S3)                                                                                                                    |
| code #13         | low         | REJECT    | After S2 the two are no longer the same, and sharing one would tie the secret file check to the new rules                                                       |
| code #14         | low         | FIX NOW   | True (S4)                                                                                                                                                       |
| tests #1 to #9   | medium      | FIX NOW   | One row each. Some need another tool than proposed, because the raw look answers first for `nmap` (S1 to S4)                                                    |
| tests #10        | medium      | FIX NOW   | Measured at up to 444 ms against a limit of 2000 ms. Keep it as a test (S4)                                                                                     |
| tests #11 to #18 | low         | FIX NOW   | One row each, and the rows were checked against the raw look (S2 to S4)                                                                                         |
| tests #19        | low         | FIX NOW   | Only for the rows where two checks could answer (S4)                                                                                                            |
| tests #20        | low         | FIX NOW   | True. Own loop and name, and the two empty rows go (S4)                                                                                                         |

**Found during triage, and new in this PR.** `nmap -h 2>&1 | head -5` is blocked, by reading the code: the `2`
is taken for the value of `-h`. `main` allows it. S2 fixes it.

**`--attr-source`:** add it. The report confirms that git takes it with a space.

**sec #11 in its own PR.** Exit 2 on every error is a few lines, but it changes what a broken hook does. The
guard also checks Edit and Write, so a typing error in it would then block the edits that repair it. That
needs a design and its own tests. Recommended as the next guard PR.

## Questions for the user

The user said yes to all three on 2026-12-25.

1. **Are steps S1 to S5 approved?** Recommended: yes.
2. **May the four old false alarms stay?** Recommended: yes. Each has an easy other way to write it, and
   removing them is how the 20 commands got through.
3. **May the crash fix (sec #11) be its own PR, straight after this one?** Recommended: yes.

## Steps

Line numbers are those at ba5f22e. The main session makes every change under `.claude/hooks`, with Edit or
Write. After each edit `guard.mjs` must still load, because a hook that fails to load blocks nothing.

### S1. Put back what `main` blocked

File: `.claude/hooks/guard.mjs`. Covers the 21 commands.

1. The raw look, beside `FORCE_PUSH` and in the network part:

   ```js
   // The word checks can lose a word that the shell keeps, for example after `$(...)`. So these two also look
   // at the whole text. They block some harmless commands, and ADR 0004 says which and why they stay.
   const FORCE_PUSH_TEXT = /\bgit\s+push\b.*\s(--force|-f)\b/;
   const SCAN_TARGET_TEXT =
     /\b(?:nmap|masscan)\b.*?\s((?:\d{1,3}\.){3}\d{1,3}(?:\/\d+)?|[a-z0-9-]+(?:\.[a-z0-9-]+)+)\b/i;
   ```

   Both are copied from `main` without a change. Line 315 becomes
   `if (push === 'force' || FORCE_PUSH_TEXT.test(cmd))`. In the `namesAttackTool` branch, `SCAN_TARGET_TEXT`
   runs on `cmd`, and its match is added to `bad` if it isn't a `LOCAL_HOST`. Show each bad word once
   (`new Set(bad)`).

2. `hostsIn` keeps its loop, and gets a second one for the host after the last `@`:

   ```js
   // The part before `@` is a user name: `http://localhost:1@example.com` goes to example.com.
   for (const m of cmd.matchAll(
     /\b(?:https?|wss?):\/\/[^/\s'"?#;&|()<>`]*@(\[[\da-f:.]*\]|[^/\s:'"?#;&|()<>`]+)/gi,
   ))
     hosts.add(m[1].toLowerCase());
   ```

   It adds to the first loop and doesn't replace it, so no address that is found today is lost.

Tests in `.claude/hooks/hooks.test.mjs`:

- **A table `blockedBefore`** with the 21 commands and the reason for each (`forcePush`, `attackTarget`, or
  `host` for `curl`). Its comment says: "Blocked before the guard read words. Each one got past the first version
  that did. Never remove a row to make a change pass." Its test name starts with "guard still blocks".
- `curl http://localhost:1@example.com` expects `host`.
- Allowed: `curl http://[::1]:4173`. Blocked with `host`: `curl http://[2001:db8::1]/`.
- Move the four rows of "What goes back to blocked" to a table `knownFalseAlarms`, each with its reason. Add
  the other ways to write them to the allowed rows: `nmap -oN ./scan.txt localhost`,
  `nikto -h localhost -o scan.txt`, and `git push origin x\nrm -f y` with a real line break.
- In the speed test, change `${fill('nmap ', 'a.')}-` to start with `nikto `. The raw look blocks the `nmap`
  form, and the row is there to try every shape of the word check.

### S2. Read the outer command too

File: `.claude/hooks/shell-words.mjs`. Don't touch `simpleCommands`, `isHardToRead` or `expandBraces`.

1. An extra reading, used only by `allCommands`:

   ```js
   /** How deep substitutions inside each other are followed. It stops a crafted command from taking long. */
   const MAX_NESTING = 5;

   /**
    * The text with each substitution written as `x`, and without redirects that hold `&` or `|`.
    * `simpleCommands` splits there, and the words after it would lose their program:
    * `git -C $(pwd) push -f`, `nikto 2>&1 -h example.com`.
    */
   function withOuterCommandsWhole(text) {
     let whole = text.replace(/\d?[<>]&(\d+|-)?|&>>?|>\|/g, ' ');
     for (let i = 0; i < MAX_NESTING; i++) whole = whole.replace(/[$<>]?\([^()]*\)|`[^`]*`/g, 'x');
     return whole;
   }
   ```

2. In `allCommands`, first drop the number of a redirect, so that the 2 in `nmap -h 2>&1` is no word:
   `const plain = cmd.replace(/(^|\s)\d{1,2}(?=[<>])/g, '$1');`. Take the lines from `plain`. Start the queue with
   `plain`, the lines, and `withOuterCommandsWhole` of each, without duplicates (`new Set`).

3. A substitution counts only where the shell runs it:

   ```js
   /** True when the word holds a substitution that the shell runs: not in single quotes, and not escaped. */
   function runsSubstitution(raw) {
     // Reads quotes from left to right, because in "it's $(date)" the apostrophe opens nothing.
     const live = raw.replace(/\\[^]|'[^']*'|"(?:\\[^]|[^"\\])*"/g, (part) =>
       part.startsWith('"') ? part.replace(/\\[^]/g, '') : '',
     );
     return /\$\(|`/.test(live);
   }
   ```

   If `isHardToRead(cmd)` is true, `allCommands` keeps the old test on `raw`, because the quotes may be
   misread. The container check in `guard.mjs` keeps its own test, unchanged.

4. `programOf` also skips a word whose `raw` is `if`, `then`, `elif`, `else`, `while`, `until`, `do`, `!`, `{` or
   `time`.

Tests:

- Blocked, `attackTarget`: `nikto 2>&1 -h example.com`, `nikto &>out.txt -h example.com`,
  `nikto $(echo -Tuning 1) -h example.com`, `nikto $(echo $(id)) -h example.com`,
  ``git commit -m "`nikto -h example.com`"``, `git commit -m "it's $(nikto -h example.com) isn't"`.
- Blocked, `forcePush`: `git -C $(git rev-parse --show-toplevel) push -f`,
  `git push origin $(git branch --show-current) -uf`, `git push origin main 2>&1 +x`.
- Blocked, `deletePush`: ``git push origin `git branch --show-current` --delete``.
- Allowed: `if grep -q nikto README.md; then echo x; fi`, `! grep nikto README.md`,
  `for f in a; do grep nikto README.md; done`, `nmap -h 2>&1 | head -5`, `egrep nikto README.md`,
  `fgrep nikto README.md`, `LC_ALL=C grep nikto README.md`, `gh pr create --title x --body "never nikto -h example.com"`,
  ``git commit -m 'docs: say why `nikto -h example.com` is blocked'``,
  ``gh pr create --title x --body 'Blocks `git push origin :x`'``, and the first of these two again in double
  quotes with a backslash before each backtick.

### S3. Every `git` word

File: `.claude/hooks/guard.mjs`, lines 165 and 182 to 200.

1. Add `attr-source` to `GIT_OPTION_WITH_VALUE`.
2. In `harmfulPush`, take the first `git` word **whose git command is `push`**, and stop there. Checking the
   words after each `git` again would be slow on a long line of them.
3. Move the choice for one word to `pushKind(arg)`, which returns `'force'`, `'delete'` or `undefined`. Add
   the comment "A brace list too long to check counts as a force push" at the stand-in.

Tests:

- Blocked, `forcePush`: `sudo -u git git -C . push -f`, `git submodule foreach git push origin +x`,
  `git --attr-source HEAD push -f`, `git --work-tree . push -f`, `git --namespace x push -f`,
  `git --config-env a.b=C push -f`, `git push --m origin`, and `echo "git push origin <list>" | sh` where
  `<list>` is `{a,b}` repeated 8 times.
- Blocked, `deletePush`: `git push --de origin x`, `git push --pru origin`.
- Allowed: `git push -oadd origin x`, `git push origin :`, `grep -e git push +x`,
  `git --work-tree . commit -m "build: docker"`.
- Blocked, `docker`: `git --git-dir commit bisect run env -m 'docker' run`.

### S4. Targets of the other tools

File: `.claude/hooks/security-targets.mjs`.

1. `TOOL_WORD` ends in `(\\.(pl|py|sh))?(@.*)?$`, for `nuclei@latest`.
2. Only the first tool word is skipped. A later one is still noted as a tool, and is then checked like any
   other word: `if (tool) tools.add(tool);` and `if (i === start) continue;`.
3. `readTarget` also returns `hasScheme`, true for a scheme with letters and a host that isn't empty.
   `looksLikeTarget` is then true for it.
4. Shapes. The IPv4 and the name shape may end in `(:.*)?`, so a port can be `$PORT`. A new shape covers an
   address that is partly written: `/^[^\s.:=]*\.[^\s:=${]*[${]/`, for `192.0.2.$i` and `192.0.2.{1..9}`. Both must
   stay as written, because looser forms take very long on a crafted word. `isLocal` still accepts digits
   only as a port, because `localhost:$PORT` could hold `1@example.com`.
5. `HIDDEN_TARGETS`: `nmap: /^-i[LR]|^--?resume/`, `hydra: /^-[VvdfFuSIO46]*[MR]/`, and new entries
   `wfuzz: /^--recipe/`, `zaproxy: /^-autorun/` and `dirb: /^-resume/`. These come from the reviewer's memory. The main
   session checks each against the tool's own pages, and leaves out of the ADR what it can't confirm.
6. Rename `joined` to `valueAfterEquals`, and say in a comment that `[^]` also matches a line break. Give
   `LOCAL_HOST` a doc comment, take the date out of the `FILE_NAME` comment, and write "at anything other than".

Tests. **The raw look answers first for `nmap` and `masscan` with a dotted word**, so a row that tests the word
check needs another tool or a value without a dot:

- Change existing rows. Use `dirb` in place of `nmap` for `example.com.`, `192.0.2.1-50`, `192.0.1-2,5.1`,
  `localhost example.com`, `127.0.0.1/8` and `README.md`. Write `hosts` or `scan` in place of `hosts.txt` and
  `scan.conf` for `nmap` and `masscan`. Use `nikto -h` in the `n=nmap` row.
- Hidden targets (tests #1): `nmap --resume scan`, `nmap -resume scan`, `masscan -iL hosts`, `masscan --conf scan`,
  `masscan --resume scan`, `nuclei -l hosts.txt`, `nuclei -list=hosts.txt`, `nuclei -uc shodan`,
  `nuclei -resume resume.cfg`, `sqlmap -l log.txt`, `sqlmap -r req.txt`, `sqlmap -c scan.conf`,
  `sqlmap --openapi api.json`, `ffuf -config ffuf.conf`, `hydra -l a -P words.txt -vM hosts.txt ssh`, `hydra -R`,
  `wfuzz --recipe recipe.txt`, `zaproxy -cmd -autorun plan.yaml`, `dirb -resume`.
- Target options (tests #2): `nikto -host=intranet`, `wpscan --url intranet`, `nuclei -target intranet`,
  `zaproxy -cmd -quickurl intranet`.
- Ways to write a target (tests #3, #4, #11, #12): `hydra -l a -P words.txt root@192.0.2.1 ssh`,
  `nmap me@intranet:8080`, `masscan --range=192.0.2.1`, `sqlmap -u192.0.2.1`,
  `nuclei -u http://localhost:4173/,example.com`, `dirb 192.0.2.*`, `dirb fe80::1%en0`, `dirb пример.рф`,
  `dirb example.xn--p1ai`. Allowed: `nikto -h me@localhost:4173`, `nikto -h http://localhost/0`.
- New behaviour: `hydra ssh://example.com/nikto`, `dirb nikto.pl`, `hydra -l a -P words.txt ssh://intranet`,
  `hydra -l a -P words.txt example.com:$PORT ssh`, `hydra -l a -P words.txt 192.0.2.$i ssh`, `dirb 192.0.2.{1..9}`,
  `npx nikto@1 -h example.com`, `go run example.com/x/nuclei@latest -u example.com`.
- Ways to start a tool (tests #5, #7, #9, #14): `python3 sqlmap.py -u example.com`, `./nikto.sh -h example.com`,
  `git -c alias.x='!nikto -h https://example.com' x`, `n=/usr/bin/nikto; $n -h example.com`,
  `n="nikto -Tuning 1"; $n -h example.com`, `n=Nikto; $n -h example.com`, and `echo "nmap <list>" | sh` with the
  list from S3.
- File endings (tests #13): one loop over the 18 endings, `nikto -h localhost -o scan.<ending>`, all allowed.
  Blocked: `dirb run.sh`, `dirb x.py`.
- Message (tests #19): for `nikto -h hosts.txt`, `nmap -iL hosts`, `hydra ssh://example.com/nikto` and
  `echo "nmap <list>" | sh`, also check the text after `Not allowed:`.
- Speed (tests #10): two inputs near 49,000 characters, `nmap ` and `git push `, each with many words of
  `{a,b}` repeated 7 times. Add one of `nikto $(a) 2>&1 ` repeated. Both answers count, as in the other rows, and
  the last one is allowed. Measure all of them. If one takes more than 1000 ms, stop and ask the architect.
- Tidy (tests #20): the rows about reading go in their own loop, "guard allows reading about a security tool".
  Drop `cat .claude/hooks/hooks.test.mjs` and `pnpm test:hooks`.

### S5. ADR and STATUS

Owner: `architect` for `docs/decisions/0004-agent-workflow.md`, main session for `docs/STATUS.md`.

**ADR, amendment of 2026-12-25:**

- **What stays.** Replace "The `nmap` and `masscan` pattern goes" and "This replaces the old pattern". Both old
  patterns stay as a second look at the whole text. Say why: without them 20 commands got past that they
  stop, and a 21st came from the new way of reading `[::1]`. Record the options A, B and C and the choice.
- **Rule for later.** A change to the guard may not let pass what the guard on `main` blocks, unless the ADR
  names it. Before a pattern is replaced, give the same commands to the old and the new guard. The rows in
  `blockedBefore` never go away. Name the two groups that this PR allows on purpose.
- **Reading the command.** Add the extra reading, shell keywords, and single quotes. "The first `git`" becomes
  "the first `git` whose command is `push`". Add `--attr-source`.
- **False alarms.** Take out "It also ends two false alarms". Add the four commands with what to write
  instead, `xargs grep nikto README.md`, a local address with its port in a variable
  (`dirb http://localhost:$PORT`), and any quoted `git push --force`. The new options go in the table.
- **Limits, added:**
  - `nmap` and `masscan` have a second look. The other 11 tools have only the word check, so for them these
    pass: a tool name in a `for` list, `>grep nikto -h example.com`, hex or short addresses with no option before
    them, and `$(which nikto) -h example.com`.
  - `sqlmap -uintranet`, substitutions nested deeper than five, and a target or a harmful option that a
    substitution itself prints.
  - `gh pr merge --delete-branch` and `gh repo sync --force` inside the sandbox. The short list refuses both
    outside it.
  - A crash of the guard lets the command run, until the next guard PR.
- **Wording (code #9, #10).** Present tense for finished work. "Starts with `--forc`". "`--m`, `--mi` and so on up
  to `--mirror`". "Name with a dot, whose last part starts with a letter". Guardrails item 2 also names
  pushes that overwrite or delete branches.
- **Tests.** Correct the number of deliberate breaks after S4.

**STATUS:** the push line becomes "The usual spellings of a force push are blocked, and deleting a remote branch
too. The ADR lists what still gets past". Record the review with its counts and the user's decisions. Under
Claude setup and hooks:

```markdown
- [ ] Next guard PR: a crash in `guard.mjs`, or a failed import, ends with exit code 1, and the command
      then runs. Make it block. Design first how to repair a broken guard, because it also checks Edit
      and Write (PR #60 review, sec #11).
```

## Deliberate breaks

After S4, make one change at a time in a copy of `.claude/hooks`, see the named rows fail, and throw the copy
away. Repeat the 18 breaks of the ADR too, because the raw look could now hide some of them.

| Change                                                        | Must fail                                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Remove `FORCE_PUSH_TEXT`                                      | The two force push rows in `knownFalseAlarms` (S2 and S3 also catch the seven pushes) |
| Remove `SCAN_TARGET_TEXT`                                     | `nmap 192.0.513` in `blockedBefore`                                                   |
| Skip `.txt` in `SCAN_TARGET_TEXT`                             | `nmap -oN scan.txt localhost` in `knownFalseAlarms`                                   |
| Remove the second loop in `hostsIn`                           | Both `curl` rows with `@example.com`                                                  |
| Remove the redirect line from `withOuterCommandsWhole`        | `nikto 2>&1 -h example.com`                                                           |
| Remove its loop, then set `MAX_NESTING` to 1                  | `nikto $(echo -Tuning 1)`, then `$(echo $(id))`                                       |
| Keep the redirect number in `allCommands`                     | `nmap -h 2>&1`                                                                        |
| Test `raw` alone for a substitution                           | The allowed messages with backticks                                                   |
| In `runsSubstitution`, only remove `'...'`                    | `it's $(nikto -h example.com) isn't`                                                  |
| Stop skipping keywords in `programOf`                         | The `if`, `!` and `do` rows                                                           |
| Look only at the first `git` word                             | `sudo -u git git -C . push -f`                                                        |
| Remove each git option in turn                                | Its own row in S3                                                                     |
| Skip every tool word, not only the first                      | `dirb nikto.pl`                                                                       |
| Remove `hasScheme`, then `(:.*)?`, then the new shape         | The `intranet`, `$PORT` and `$i` rows                                                 |
| Remove each new or untested entry of `HIDDEN_TARGETS` in turn | Its own row in S4                                                                     |

If a break makes nothing fail, another check answers first. Change the row, not the break.

## Acceptance

`pnpm test:hooks`, `pnpm lint` and `pnpm format:check` pass, after `pnpm format` on the changed files (this file
and the report too). Then give the 29 commands of the report to the old and the new guard again, as text only:

- All 25 under "should be blocked" answer 2, except `sqlmap -uintranet` (Limits).
- Of the four under "should be allowed", `if grep -q nikto` and `! grep nikto` answer 0. The two that quote a
  force push answer 2, as on `main`.
- Every blocked row of the test file on `main` still answers 2.

CI is green on the last commit. Then one short round with `security-reviewer` on the changes since ba5f22e,
because two of its findings were high.

## After the second look

The user approved all four on 2026-12-25.

| Finding | Severity | Decision | What changed                                                                                                          |
| ------- | -------- | -------- | --------------------------------------------------------------------------------------------------------------------- |
| #1      | low      | FIX NOW  | A bracket counts as the host only when the address surely ends there. Both commands are in `blockedBefore`            |
| #2      | low      | FIX NOW  | The place of the git command is worked out once, from right to left. The chain takes 0.1 s and has its own speed test |
| #3      | low      | FIX NOW  | A partly written port counts after a name without a dot and after a bracket                                           |
| #4      | low      | FIX NOW  | The ADR says what is true now. The older `localhost` form of #1 is in its Limits                                      |

The code and test reviewers then looked at 7191ffb. The user approved these on 2026-12-25. The guard's
behaviour doesn't change.

| Finding         | Severity | Decision | What changed                                                            |
| --------------- | -------- | -------- | ----------------------------------------------------------------------- |
| Code #1         | low      | FIX NOW  | Listed in the ADR as a false alarm that remains                         |
| Code #2         | low      | FIX NOW  | Listed in the ADR's Limits                                              |
| Code #3         | low      | FIX NOW  | STATUS shows the second look as done                                    |
| Code #4         | low      | FIX NOW  | The comment says what comes back when there is no git command           |
| Code #5         | low      | REJECT   | Only tidying, and it would change the guard again after its reviews     |
| Tests #1 to #6  | medium   | FIX NOW  | New rows. Each was tried with its break in a copy                       |
| Tests #7 to #12 | low      | FIX NOW  | New rows. Each was tried with its break in a copy                       |
| Tests #13       | low      | FIX NOW  | The ADR says what was tried, what was missed and what wasn't repeated   |
| Tests #14       | low      | FIX NOW  | A slow input is named with its time, and the comment has the right time |

## After the third look

The three reviewers looked at 2d2d3f9. The user approved these on 2026-12-25, without a fourth look.

| Finding           | Severity | Decision | What changed                                                                                              |
| ----------------- | -------- | -------- | --------------------------------------------------------------------------------------------------------- |
| Sec #1            | low      | FIX NOW  | A bracket followed by a space and a later `@` no longer counts as the host. Three rows in `blockedBefore` |
| Sec #2, code #1   | low      | FIX NOW  | Listed in the ADR as false alarms that remain                                                             |
| Code #2, #5       | low      | FIX NOW  | The row for `localhost.example.com` stands with the other hosts                                           |
| Code #3, tests #5 | low      | FIX NOW  | The ADR says "at least a dozen", and that the reviews named more                                          |
| Code #4           | low      | FIX NOW  | This file says what the user approved                                                                     |
| Code #6           | low      | FIX NOW  | The ADR names every text program                                                                          |
| Tests #1, #2      | medium   | FIX NOW  | Three new rows, each tried with its break in a copy                                                       |
| Tests #3          | low      | FIX NOW  | The row has no backslash before `${x`                                                                     |
| Tests #4          | low      | FIX NOW  | New rows, each tried with its break in a copy                                                             |
