# Fix list: the hooks branch (2026-12-23)

Triage of docs/reviews/2026-12-23-fix-claude-hooks.md (draft PR #50, `fix/claude-hooks` at 79fcade).
Plan: docs/reviews/2026-12-23-claude-hooks-plan.md. **Approved by the user on 2026-12-24.** The main
session built V1 to V6 the same day, and each break was caught.

Of 28 findings (9 medium, 19 low), 21 are FIX NOW, 2 are FIX LATER and 5 are WON'T FIX. All 9 medium
ones are FIX NOW. Merging the duplicates (code #6 with sec #1 and #4, and tests #7 with #8) leaves 18
things to do now.

Each claim was checked by reading the hooks and their tests. Nothing was run. For code #4 the
transcripts of this session's agents were searched too.

## Decisions

| Finding         | Decision  | Reason                                                                                                |
| --------------- | --------- | ----------------------------------------------------------------------------------------------------- |
| code #1         | FIX NOW   | True. A changed format gives `''`, not `null`, so every reviewer would be sent back (V3)              |
| code #2         | FIX NOW   | True, and the code is right: the caller gets the delivered report. The plan is corrected              |
| code #3         | WON'T FIX | See below                                                                                             |
| code #4         | WON'T FIX | See below                                                                                             |
| code #5         | WON'T FIX | See below                                                                                             |
| code #6, sec #1 | FIX NOW   | True. The hook approves more than the settings do, and the wrapper now works, so it takes effect (V1) |
| sec #4          | FIX NOW   | True. The plan's risk note is corrected                                                               |
| code #7         | FIX NOW   | True. A background check looks as if it hangs. One line (V1)                                          |
| code #8         | FIX NOW   | True. An item that is never counted is what this hook was rebuilt to stop. Two lines (V2)             |
| code #9         | FIX NOW   | True. The user chose this wait, and nobody has seen it work. A try-out, no code (V6)                  |
| sec #2          | FIX LATER | The settings allow the same commands with `*`, so only `settings.json` can fix it. On hold            |
| sec #3          | FIX LATER | Needs the separate hook that is already listed in STATUS. On hold                                     |
| perf #1         | WON'T FIX | The reviewer calls it acceptable. A second test file would also need a `package.json` change          |
| perf #2         | WON'T FIX | The reviewer asks for no change. Storing a failure would hide one that a new package or setting cures |
| tests #1        | FIX NOW   | True. Every other case has a new `src/a.ts`, so the `.ts` rule itself is untested (V4)                |
| tests #2        | FIX NOW   | True, and the worst gap: the hook could approve every command unseen (V1)                             |
| tests #3        | FIX NOW   | True. `runFormat` keeps the tools' names only (V5)                                                    |
| tests #4        | FIX NOW   | True. `scripts/ci-changes.test.mjs` already shields its git calls this way (V4)                       |
| tests #5        | FIX NOW   | True, and the hook has a fault behind it: a long phase pushes the counts out (V2)                     |
| tests #6        | FIX NOW   | True. The reason is all the agent gets (V3)                                                           |
| tests #7, #8    | FIX NOW   | True. A message as a list, a missing path and `~/` are code without a test (V3)                       |
| tests #9        | FIX NOW   | True. One loop (V3)                                                                                   |
| tests #10       | FIX NOW   | The test is right: "PASS (was FAIL)" is a clear verdict. The plan is corrected                        |
| tests #11       | FIX NOW   | True, both parts (V4)                                                                                 |
| tests #12       | FIX NOW   | True. Goes with the change to `build` (V1)                                                            |
| tests #13       | FIX NOW   | True (V5)                                                                                             |

**Code #3, a report only in the closing text.** The hook can't tell whether an agent has the hand-over
tool, and an agent without it does return its closing text. A lost report is easy to see: `/review`
waits for one from each reviewer. A guess in the hook would add a new false alarm.

**Code #4, a text block beside a tool result.** The search found no `user` entry of that shape. Such
mixed content exists only in `api-request-blob` entries, which the hook passes over. There, the text
beside a hand-over's result is a real new message. So if Claude Code ever writes `user` entries that
way, the suggested rule would accept an old report as the new one. Today's rule would only ask for a
report once more.

**Code #5, the format quoted in a code block.** These five reports were the likeliest ever to quote it,
and none was sent back. Dropping code blocks would send back a report that is put wholly in one, which
passes today.

## Steps

Owner: the main session, with the Edit tool. The plan's rules still hold: all tests in
`.claude/hooks/hooks.test.mjs`, no `package.json` change, no new dependency, one commit for each hook,
each break seen to fail and then reverted.

### V1. `trim-output.mjs`

Findings: code #6, #7, sec #1, tests #2, #12.

1. `build` matches only without arguments. The other scripts keep theirs. `pnpm build --outDir x` then
   goes to the permission rules, which ask.
2. With `run_in_background` set, the hook says nothing. The command runs unwrapped, and the settings
   already allow these scripts.
3. Correct the comment on the approval: the hook approves nothing that `settings.json` wouldn't.

| Test                                                                                               | Break                             |
| -------------------------------------------------------------------------------------------------- | --------------------------------- |
| `pnpm build` is wrapped. `pnpm build --outDir x` and `pnpm build --config x.mjs` are not           | Let `build` take arguments again  |
| `pnpm test:hooks`, `pnpm format:check` and `pnpm lint --fix` are wrapped                           | Take each name out of the pattern |
| Run as a hook, `git status`, `pnpm test:e2e` and `pnpm build --outDir x` give no output and exit 0 | Remove `if (!wrapped) return`     |
| Run as a hook, `pnpm test` with `run_in_background` gives no output and exit 0                     | Remove the new line               |

### V2. `session-start.mjs`

Findings: code #8, tests #5.

1. Unticked items between `## Open items` and the first group are counted as "No group". The line
   shows only when there are any. Plain text there is not counted.
2. When the summary is too long, cut the intro and the steps, not the counts. The order is then: what
   fits of the intro and steps, the cut line, the counts, the pointer. If the counts alone were too
   long, they are cut at a line too. The limit stays 4,000 characters.

| Test                                                                                      | Break                                 |
| ----------------------------------------------------------------------------------------- | ------------------------------------- |
| An unticked item before the first group shows as "No group: 1". Without one, no such line | Go back to `.slice(1)` alone          |
| 200 steps: under the limit, whole lines, the cut line, then every count and the pointer   | Cut the whole text at its end, as now |
| 200 groups: under the limit, whole lines, and the pointer is last                         | Leave the counts uncut                |

The test on the real STATUS.md stays as it is. With this change a long phase can't fail it any more.
A renamed "Open items" heading still does, on purpose.

### V3. `reviewer-format.mjs`

Findings: code #1, tests #6, #7, #8, #9.

`deliveredReport` returns `null`, so the hook warns and lets the agent stop, in two more cases:

- No entry in the transcript has the known shape: `type: 'assistant'` with a list of content blocks.
- The newest `SubagentHandback` call has no text in `input.message`.

A new name for the tool can't be told apart from a report that was never delivered. The agent is then
sent back once. The plan's risk note says so now.

| Test                                                                                                  | Break                                           |
| ----------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Valid JSON lines of an unknown shape: warn                                                            | Count any parsed line as an entry               |
| A hand-over with `input: { text: ... }`: warn. The same before a new message: block                   | Turn a missing message into `''`                |
| Known entries and no hand-over: still block                                                           | Warn whenever there is no report                |
| Each block case names its own problem in the reason, and one names `SubagentHandback`                 | Leave out the problem, then the tool's name     |
| An older report, then a message whose content is a list with a text block: block                      | Accept a string only                            |
| No `agent_transcript_path`: warn. A `~/` path with `HOME` set to the test folder: the report is found | Skip the hook without a path. Drop the `~` step |
| A bad report from each of the six agents: block                                                       | Remove each name                                |

The existing cases that expect "block" use a transcript with only the task in it. Give them one
ordinary `assistant` entry, or the first new rule turns them into warnings.

### V4. `stop-checks.mjs`, tests only

Findings: tests #1, #4, #11.

| Test                                                                       | Break                                 |
| -------------------------------------------------------------------------- | ------------------------------------- |
| No `.ts` file changed, but `README.md` and `config.mjs` are: no check runs | Match any changed file                |
| A committed `.ts` file that is then edited: all checks run                 | Look at new files only (`^\?\?`)      |
| A failure says to leave a file alone that another agent is editing         | Remove the sentence                   |
| `background_tasks` as a string, and as `[null]`: all checks run            | Remove `Array.isArray`, then the `?.` |

The throwaway repo gets no `GIT_*` variables from outside, in its set-up and in the hook it runs. It
sets `GIT_CONFIG_GLOBAL=/dev/null` and `GIT_CONFIG_NOSYSTEM=1`. Check: `pnpm test:hooks` also passes
with `GIT_DIR` set to a folder that doesn't exist. It must fail there before the change.

### V5. `format.mjs` and the frontmatter check, tests only

Findings: tests #3, #13.

| Test                                                                 | Break                                          |
| -------------------------------------------------------------------- | ---------------------------------------------- |
| Prettier is called with `--write` and the file, ESLint with the file | Remove `--write`, then the file from each call |
| `description: ''` and `description: ""` are "no description"         | Accept any character after the space           |

### V6. Try-outs, before U8 is ticked

1. **The wait (code #9).** With one uncommitted change in a `.ts` file, start a background agent that
   takes a while, and end the turn. Expect "stop-checks: skipped while a background agent is working"
   and no check. When the agent has ended, the next stop runs the checks. Then undo the change.
   - If it doesn't skip, look at the keys of the real Stop input, as in U1, and never at message text.
   - If the input has no list of running agents, the checks run as before. Tell the user, because then
     the choice they made can't be kept.
2. **After V1:** `pnpm lint` in the background shows its output while it runs, and `pnpm typecheck` in
   the foreground is still trimmed.
3. **After V2:** a new session shows the counts.

**Results (2026-12-24):**

- The wait works. The real Stop input named the running agent: the hook skipped in 0.09 seconds, showed
  its message and stored no pass. At the next stop, with only a background shell at work, all checks
  ran and the pass was stored.
- A background `pnpm lint` ran unwrapped, and `pnpm typecheck` in the foreground was trimmed.
- The resumed session showed the counts, and the new version prints them for the real STATUS.md.

Acceptance for all steps: `pnpm test:hooks`, `pnpm lint` and `pnpm format:check` pass, and CI is green.

## Fix later

Both are in docs/STATUS.md, Claude setup and hooks, and stay on hold with `settings.json`:

- sec #2: flags such as `--config` and `--output-file` on scripts that the settings allow with `*`.
- sec #3: commands that ask to leave the sandbox and that `trim-output` doesn't recognise, such as
  `pnpm lint "src"`. This joins the hook already listed there.

The privacy reviewer also noted, without a finding, that `.gitignore` doesn't list `*.pem`, `*.key` and
`*.p8`. The stop hook would read such a file for its hash, but never store or show it. It is in STATUS
too, as a guard against committing one by accident.
