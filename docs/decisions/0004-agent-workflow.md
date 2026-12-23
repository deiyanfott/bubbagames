# 0004 Agent workflow, review lenses and guardrails

Status: accepted (2026-12-14)

## Decision

Adopt the agent setup from the Fuel + EV Finder project, adapted for a browser game:

- 11 project subagents in `.claude/agents`:
  - Planner: architect.
  - Builders: game-dev, test-writer, qa-tester.
  - Report-only checks on Opus: code-reviewer, security-reviewer, perf-reviewer,
    test-quality-reviewer, privacy-reviewer, pen-tester.
  - Helper on Haiku: output-summariser, for verbose output.
- Reviewers never fix. `/review` consolidates their reports, the architect triages them into a
  fix list, and builders fix only what is on the list.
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
   security tools aimed at anything other than localhost or *.test, and em or en dashes in edits
   and commit text.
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
