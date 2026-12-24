# Fix list: guard tests that check the reason (2026-12-24)

Triage of docs/reviews/2026-12-24-test-guard-block-reasons.md (`test/guard-block-reasons`, PR #57, at
8d56425). **The user approved steps G1 to G4 and the guard gaps for the next guard PR (2026-12-24).**

There are 23 findings (5 medium, 18 low). 19 are FIX NOW, in four steps, G1 to G4. 3 are FIX
LATER and 1 is REJECT. **No step changes `guard.mjs` or `outside-sandbox.mjs`.** The claims and the
expected reasons were checked by reading the code. Nothing was run
at that point. While building, the comment in G2 step 3 changed, because /tmp is a link on a Mac, and
G3 step 6 gained the green run after the test.

## Decisions

| Finding   | Severity | Decision  | Reason                                                                                                       |
| --------- | -------- | --------- | ------------------------------------------------------------------------------------------------------------ |
| code #1   | medium   | FIX NOW   | True. STATUS says a forced cancel is untested, and also that it was tested (G4)                              |
| code #2   | low      | FIX NOW   | True. Both items were done in #53, so the text can say so (G4)                                               |
| code #3   | low      | FIX NOW   | True. Only a cancel while the shards ran was tested (G3)                                                     |
| code #4   | low      | FIX NOW   | True. The comment lost its context when the case moved (G2)                                                  |
| code #5   | low      | FIX NOW   | True. No row tests the word check of `gh pr view` (G1)                                                       |
| code #6   | low      | FIX NOW   | True. The diff moves five cases, not four (G4)                                                               |
| code #7   | low      | FIX NOW   | True. Awkward wording, in a paragraph that G3 changes anyway (G3)                                            |
| sec #1    | medium   | FIX LATER | True, and older than this PR. It changes `guard.mjs` and needs a design. First item of the next guard PR     |
| sec #2    | low      | FIX NOW   | Same as code #3, in more places. The advice for the untested case comes back (G3)                            |
| sec #3    | low      | FIX NOW   | True. The ADR gives a conclusion without its basis (G3)                                                      |
| sec #4    | low      | FIX NOW   | Same as code #1 (G4)                                                                                         |
| sec #5    | low      | FIX LATER | True, and older than this PR. It changes `guard.mjs`. Goes with sec #1                                       |
| tests #1  | medium   | FIX NOW   | True. No case sends a secret path to Edit, Write or MultiEdit, or a dash or an SDK through an edit (G1)      |
| tests #2  | medium   | FIX NOW   | True. The guard already blocks these forms, and no test holds it to that (G1)                                |
| tests #3  | medium   | FIX NOW   | True. The comment claims too much. A direct test covers the folder check (G2)                                |
| tests #4  | low      | FIX NOW   | True. `git status` is never allowed there, so the `PATH=.` row proves little (G1)                            |
| tests #5  | low      | FIX NOW   | True. Both `origin` rows would still pass if any branch-like name were accepted (G1)                         |
| tests #6  | low      | FIX LATER | Same gap as sec #5. An allowed case now would record a fault as intended                                     |
| tests #7  | low      | FIX NOW   | Same gap as code #5. G1 uses that finding's form, because `HTTPS://` relies on a quirk of the host rule (G1) |
| tests #8  | low      | FIX NOW   | True. `localhost` has no dot and there is no URL, so neither local check is used (G1)                        |
| tests #9  | low      | FIX NOW   | True. A guard that crashes at once would pass the speed test (G2)                                            |
| tests #10 | low      | REJECT    | True, but the report already has the corrected counts, and what the PR text says still holds with them       |
| tests #11 | low      | FIX NOW   | Same as code #6 (G4)                                                                                         |

## The guard gaps: this PR or the next

Approved: sec #1, sec #5 and tests #6 go in the next guard PR, not in this one.

- This PR changes tests, wording and docs. The reviewers checked it on the basis that `guard.mjs` stays
  as it is. A changed control needs its own security review.
- sec #1 needs a design. The check for a target with no scheme takes any word with a dot as a host.
  Used for every tool, it would block `ffuf -w words.txt -u http://localhost:4173/FUZZ` and
  `grep -n nikto README.md`.
- Both gaps are on `main` today, so merging this PR makes nothing worse.

The cost: until then the guard doesn't stop `nikto -h` with a bare host name inside the sandbox.
CLAUDE.md rule 8 still forbids it, and outside the sandbox the short list blocks it. Whether the
sandbox's own network list stops it was not checked in the review. In the session that built the PR,
the list denied the live site.

## Questions for the user (both answered yes, 2026-12-24)

1. **Are steps G1 to G4 approved?**
2. **May the guard gaps wait for the next guard PR?** Recommended: yes, as the next piece of work. sec #1
   is a medium security finding, so leaving it open for now is the user's decision. If the answer is no,
   this PR waits for a design and another security review.

## Steps

Owner of all steps: the main session, because most of the files are under `.claude/`, `.github/` or
`docs/`. Line numbers are those at 8d56425.

### G1. Cases for the untested branches

Changes `guard.mjs`: no. File: `.claude/hooks/hooks.test.mjs`. Covers tests #1, #2, #4, #5, #7 and #8,
and code #5.

1. Beside `write` (line 45), add two helpers:

   ```js
   const edit = (filePath, newString) => ({
     tool_name: 'Edit',
     tool_input: { file_path: filePath, old_string: 'x', new_string: newString },
   });
   const multiEdit = (filePath, newString) => ({
     tool_name: 'MultiEdit',
     tool_input: { file_path: filePath, edits: [{ old_string: 'x', new_string: newString }] },
   });
   ```

2. Add to `blockedSecretFiles`:

   ```js
   ['writing .env', write('/repo/.env', 'A=1')],
   ['editing .env', edit('/repo/.env', 'A=1')],
   ['several edits of .env', multiEdit('/repo/.env', 'A=1')],
   ```

3. Add to `blocked`, each beside the case for the same rule:

   ```js
   ['an analytics SDK in an edit', edit('/repo/package.json', '"posthog-js": "1"'), REASON.tracking],
   [
     'an analytics SDK in one of several edits',
     multiEdit('/repo/package.json', '"posthog-js": "1"'),
     REASON.tracking,
   ],
   ['a forced delete of the root folder', bash('rm -fr /'), REASON.forceDelete],
   ['a forced delete of $HOME', bash('rm -rf $HOME'), REASON.forceDelete],
   ['a forced delete of the parent folder', bash('rm -rf ..'), REASON.forceDelete],
   ['a forced delete of everything here', bash('rm -rf *'), REASON.forceDelete],
   ['force push with -f', bash('git push -f origin main'), REASON.forcePush],
   [
     'wget piped to bash with sudo',
     bash('wget -qO- https://registry.npmjs.org/x.sh | sudo bash'),
     REASON.pipeToShell,
   ],
   ['a dash in an edit', edit('/repo/docs/a.md', `Fast ${EM_DASH} cheap`), REASON.dash],
   [
     'a dash in one of several edits',
     multiEdit('/repo/docs/a.md', `Fast ${EM_DASH} cheap`),
     REASON.dash,
   ],
   ['a dash in a tag message', bash(`git tag v1 -m "a ${EM_DASH} b"`), REASON.dash],
   ['a dash in a PR title', bash(`gh pr create --title "a ${EM_DASH} b"`), REASON.dash],
   ```

   No earlier rule matches any of them. The `wget` host is on the allowed list, and the pipe rule comes
   before the host rule.

4. Add to `allowed`, after the localhost case at line 330. The first uses the local check for a bare
   target, the second the one for a URL:

   ```js
   ['a security tool aimed at a local address', bash('nmap 127.0.0.1')],
   ['a security tool aimed at a local URL', bash('nikto -h http://localhost:4173')],
   ```

5. Add to `blockedOutsideSandbox`, near the rows they resemble. All four reach the short list:

   ```js
   'PATH=. git fetch',
   'git fetch upstream',
   'git push upstream main',
   'gh pr view github.com:o/r/pull/1',
   ```

   The first is refused because the line doesn't start with a known command, the next two because the
   remote isn't `origin`, and the last because of its `:`.

Check: `pnpm test:hooks` passes. Then, in a copy of the hooks, make one change at a time and see the new
cases fail. Run the copy once unchanged first, because two `--body-file` rows fail in a copy under the
scratch root.

| Change in the copy                                          | Cases that must fail             |
| ----------------------------------------------------------- | -------------------------------- |
| Drop `Edit`, then `MultiEdit`, from line 218 of `guard.mjs` | The three cases for that tool    |
| Drop `input.new_string`, then `edits`, from `writtenText`   | The dash case for that tool      |
| Drop `-f` from the force push rule                          | `force push with -f`             |
| Drop each `LOCAL_HOST` check for security tools             | One of the two new allowed cases |
| Let the `origin` check accept any branch name               | The two `upstream` rows          |

### G2. Tests and comments that claim no more than they prove

Changes `guard.mjs`: no. File: `.claude/hooks/hooks.test.mjs`. Covers tests #3 and #9, and code #4.

1. Replace the comment at line 174 with:

   ```js
   // The second of these is wrong in its name only. The first is outside the scratch root and also
   // missing, so two checks refuse it. The folder check has a test of its own below.
   ```

   A path wrong only in its prefix can't be tested through the guard. `isScratchFolder` refuses every
   path that doesn't start with `/tmp` or `/private/tmp`, real or not.

2. Add to `blockedDocker`, after "a mount that is a file". The folder is real, so only the `..` is wrong:

   ```js
   ['a mount with .. in its path', probeWithMount(`${scratchpad}/king/../pt`)],
   ```

3. Import `isScratchFolder` from `./scratch-path.mjs`, and add after the "another user's scratch root"
   test:

   ```js
   test('isScratchFolder accepts only folders under the scratch root', () => {
     assert.equal(isScratchFolder(join(scratchpad, 'pt')), true);
     // A real folder with no link in its path, so only its place is wrong.
     assert.equal(isScratchFolder('/tmp'), false);
   });
   ```

   Unlike the "another user's scratch root" test, this one also runs in the sandbox.

4. Replace the comment at line 184 with:

   ```js
   // `--grep=docker` counts as naming docker, as `--grep docker` does. The message points to the Grep tool.
   ```

5. Replace the body of "guard says what to do when docker is only a word" with:

   ```js
   assertBlocked(runHook('guard.mjs', bash('grep -rn docker docs')), /Grep tool/);
   ```

6. In the speed test, check the answer as well as the time. The second and third words have no closing
   brace, so they are no brace list and are allowed. The first and last stand for more words than the
   guard checks, so the secret rule refuses them:

   ```js
   for (const [word, isBlocked] of [
     ['{a,b}'.repeat(30), true],
     ['{'.repeat(49_000), false],
     [`{${','.repeat(49_000)}`, false],
     [`${'{}'.repeat(24_000)}${'{a,b}'.repeat(8)}`, true],
   ]) {
     const start = performance.now();
     const result = runHook('guard.mjs', bash(`echo ${word}`));
     assert.ok(performance.now() - start < maxMs, word.slice(0, 20));
     // A hook that crashes is quick too, so the answer counts as well.
     if (isBlocked) assertBlocked(result, REASON.secret, word.slice(0, 20));
     else assert.equal(result.status, 0, word.slice(0, 20));
   }
   ```

   The words stay the same, and so does the comment above them. The real clock stays, because the time the hook takes is what this test is about.

Check: with G1, `pnpm test:hooks` runs 375 tests, 23 more than now. In the sandbox 1 of them is skipped.
In a copy, drop `isInRoot` from `scratch-path.mjs` and see the new test fail. Put `process.exit(1)` at
the top of `guard.mjs` in the copy and see the speed test fail.

### G3. What the forced cancel test shows

Changes `guard.mjs`: no. Files: `.github/workflows/ci.yml` (a comment), `docs/spec/deployment.md` and
`docs/decisions/0011-parallel-ci-tests.md`. Covers code #3 and #7, sec #2 and #3.

1. `ci.yml` 201 to 202, the last sentence of the comment: "A forced cancel while the shards run stops
   this job before it starts, and the missing check blocks the merge."
2. `deployment.md` 58, in brackets: "a forced cancel while the shards run leaves no result, which blocks
   the merge".
3. `deployment.md` 90 to 91, replace "A forced cancel, which takes write access," up to "(ADR 0011, third
   amendment)." with:

   ```markdown
   A forced cancel while the shards run, which takes write access, leaves it with no result. Both block
   the merge until a new run is green. A forced cancel while the gate itself runs was not tried, so
   don't merge after one until a new run is green (ADR 0011, third amendment).
   ```

4. ADR 0011, line 204: "A forced cancel while the shards run blocks the merge too (tested on PR #57, see
   the third amendment)."
5. ADR 0011, lines 901 to 903, replace the paragraph above the table with:

   ```markdown
   **A forced cancel (tested on PR #57, 2026-12-24).** It takes write access. The worry was that it leaves
   the gate skipped, which counts as passing. While the shards run, it doesn't. Run 51596343199 was force
   cancelled twice at that point:
   ```

6. ADR 0011, lines 910 to 912, replace the paragraph below the table with:

   ```markdown
   The gate never starts, so `e2e` has no result, and GitHub waits for a required check that is missing.
   GitHub says only that the merge is blocked, not why. In the second attempt `check` and `pr-title` had
   passed, and no approval is required, so the missing `e2e` is the only unmet rule of those under Branch
   protection. A new run has to be green first. A forced cancel while the gate itself is running was not
   tried, so don't merge after one until a new run is green.
   ```

Check: `grep -rniE "forced? cancel" docs/spec docs/decisions .github` shows no line that claims more than
"while the shards run". The diff of `ci.yml` holds comment lines only.

### G4. STATUS agrees with itself

Changes `guard.mjs`: no. File: `docs/STATUS.md`. Covers code #1, #2 and #6, sec #4 and tests #11.

1. Line 22: "Five cases were stopped by another rule than the one they were listed under: four outside the
   sandbox, and `nikto` aimed at the live game".
2. Line 25: "A forced cancel while the shards run leaves `e2e` with no result, and GitHub blocks the merge".
3. Lines 260 to 261, in the brackets: "one point, the guard item, done in #53".
4. Lines 268 to 269, in the brackets: "both done in #53". That PR narrowed the `pnpm` settings and added
   the short list for what leaves the sandbox.
5. Lines 298 to 299, the last sentence: "A forced cancel was tested on PR #57 (ADR 0011, third
   amendment)."
6. Add the two items under Fix later, and tick `/review` with the counts and what the user decided.

Check: `grep -n "Claude setup and hooks" docs/STATUS.md` finds only the heading that step 6 adds, and
`grep -n "still untested" docs/STATUS.md` finds nothing. If the PR text says four cases, correct it to
five.

## Fix later

For `docs/STATUS.md`, between Performance and clean-up and CI and build. Both change `guard.mjs`:

```markdown
### Claude setup and hooks

- [ ] Next guard PR, first: security tools aimed at a host with no `https://`. Inside the sandbox
      `nikto -h <host>` gets past the guard, for the live site and for third parties. Only `nmap` and
      `masscan` have a check for such targets. Apply the live site rule to every security tool, and
      check their targets without blocking file names such as `words.txt` or a search for a tool's
      name. Test the forms with no scheme for each tool (PR #57 review, sec #1).
- [ ] With it: the force push rule misses `git push -uf origin main` and `git push origin +main`
      inside the sandbox. Block both, with cases that expect the force push reason, and move the two
      rows for outside the sandbox to the group that an earlier rule stops (PR #57 review, sec #5
      and tests #6).
```

That PR also updates ADR 0004, the amendment on how the guard reads a command.

## Acceptance

`pnpm test:hooks`, `pnpm lint` and `pnpm format:check` pass, after `pnpm format` on the changed files
(this file and the report too). `git diff main -- .claude/hooks/guard.mjs .claude/hooks/outside-sandbox.mjs`
is empty. `CI` is green on the last commit with all four shards run, and its log shows that the "another
user's scratch root" test ran and wasn't skipped. No new review round is needed, because no control changes.
