---
name: review
description: Run all review lenses on the current changes in parallel and produce one consolidated report for the architect. Reviewers only report, and nothing is fixed here.
argument-hint: [base-branch, default main]
disable-model-invocation: true
---

Review the current changes against `$ARGUMENTS` (use `main` if empty).

1. Get the change set: `git diff --stat <base>...HEAD` and `git diff <base>...HEAD`, plus any
   uncommitted changes from `git status`. List the changed files.
2. Ask `output-summariser` to run `pnpm test:coverage` and return the pass/fail counts and the
   coverage table. If scenes, controls or `public/_headers` changed, also ask it to run the full
   journey suite in the container (`.claude/rules/container-journeys.md`) and return the results. Reviewers
   can't run commands, so this is their test data.
3. Launch these subagents **in parallel**, giving each the list of changed files and the diff
   (and the test summaries to `test-quality-reviewer`):
   - `code-reviewer`
   - `security-reviewer`
   - `perf-reviewer`
   - `test-quality-reviewer`
   - `privacy-reviewer`
   - `pen-tester`: only if the user asked for it or this is a release review, and only when a
     local build is running
4. The SubagentStop hook already sends back a report without a verdict and findings table once.
   If a report is still malformed, note it in the consolidated report.
5. Write the consolidated report to `docs/reviews/<YYYY-MM-DD>-<branch>.md`:
   - A summary table: lens | verdict | count of critical/high/medium/low
   - Each lens's report, unchanged
6. Hand the report to the `architect` agent to triage into a fix list.
7. Tell the user the overall verdict (worst of all lenses), the file paths of the report and
   fix list, and any open questions. Do not change any code in this skill.
