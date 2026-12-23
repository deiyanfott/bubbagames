#!/usr/bin/env node
// PreToolUse (Bash): keep only the last lines of test, lint and typecheck output so a long run
// doesn't fill the context window. Based on the test-output example in Claude Code's cost docs.
// The exit code of the original command is kept, so failures still fail.
import { readFileSync } from 'node:fs';

export const TAIL_LINES = 120;

// Only plain pnpm test, lint, typecheck and coverage runs are rewritten. Anything with shell
// operators, quotes or substitutions is left alone, so this hook can't change what a crafted
// command does. test:e2e is left out on purpose: this hook approves what it rewrites, and a browser
// run on the host needs the user's yes (.claude/rules/container-journeys.md).
const TRIMMABLE =
  /^pnpm (test|test:coverage|test:hooks|lint|typecheck|format:check|build)( [\w@/.:=,-]+)*$/;

/**
 * Returns the command wrapped so only its last lines are shown, or null when the command
 * should run unchanged.
 */
export function trimmedCommand(command) {
  const cmd = command.trim();
  if (!TRIMMABLE.test(cmd)) return null;
  return (
    `out=$(mktemp); ${cmd} >"$out" 2>&1; status=$?; ` +
    `lines=$(wc -l <"$out"); tail -n ${TAIL_LINES} "$out"; ` +
    `if [ "$lines" -gt ${TAIL_LINES} ]; then echo "[trimmed: showing last ${TAIL_LINES} of $lines lines]"; fi; ` +
    `rm -f "$out"; (exit $status)`
  );
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const command = input.tool_input?.command;
  const wrapped = typeof command === 'string' ? trimmedCommand(command) : null;
  if (wrapped) {
    // Permission rules are checked against the rewritten command, so the original allow rule
    // no longer matches. The rewrite only ever wraps a project check script, so approve it
    // here. A block from guard.mjs still wins, because deny takes precedence over allow.
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PreToolUse',
          permissionDecision: 'allow',
          permissionDecisionReason: 'Project check script with output trimmed by trim-output.mjs',
          updatedInput: { ...input.tool_input, command: wrapped },
        },
      }),
    );
  }
}

// Run only as a hook, not when imported by tests.
if (import.meta.url === `file://${process.argv[1]}`) main();
