#!/usr/bin/env node
// PreToolUse (Bash): keep only the last lines of test, lint and typecheck output so a long run
// doesn't fill the context window. Based on the test-output example in Claude Code's cost docs.
// The exit code of the original command is kept, so failures still fail.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TAIL_LINES = 120;

// Only plain pnpm test, lint, typecheck and coverage runs are rewritten. Anything with shell
// operators, quotes or substitutions is left alone, so this hook can't change what a crafted
// command does. test:e2e is left out on purpose: this hook approves what it rewrites, and only the
// user starts a browser on the host (.claude/rules/container-journeys.md). Tests and lint may name
// files. The only option is `lint --fix`, because others can run a config file from anywhere, empty a
// folder or overwrite a file under .claude/. The settings allow these scripts without arguments, so
// this pattern is what approves the file names.
const TRIMMABLE =
  /^pnpm (build|typecheck|format:check|test:hooks|(test|test:coverage|lint|lint --fix)( [\w@/.][\w@/.:-]*)*)$/;

// Prints the last lines, then how many there were. Fixed text: no part of the command goes in here.
const KEEP_TAIL =
  `{ kept[NR % ${TAIL_LINES}] = $0 } ` +
  `END { first = NR > ${TAIL_LINES} ? NR - ${TAIL_LINES} + 1 : 1; ` +
  `for (i = first; i <= NR; i++) print kept[i % ${TAIL_LINES}]; ` +
  `if (NR > ${TAIL_LINES}) print "[trimmed: showing last ${TAIL_LINES} of " NR " lines]" }`;

/**
 * Returns the command wrapped so only its last lines are shown, or null when the command
 * should run unchanged.
 *
 * The Bash tool may use bash or zsh, and the sandbox refuses files outside its own folders. So the
 * wrapper uses no temporary file and no shell variable (`status`, for one, is read-only in zsh).
 * The C locale stops awk from failing on text that isn't valid UTF-8. A command stopped by a time
 * limit shows nothing, because awk prints at the end.
 */
export function trimmedCommand(command) {
  const cmd = command.trim();
  if (!TRIMMABLE.test(cmd)) return null;
  return `(set -o pipefail; ${cmd} 2>&1 | LC_ALL=C awk '${KEEP_TAIL}')`;
}

function main() {
  const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
  const command = input.tool_input?.command;
  const wrapped = typeof command === 'string' ? trimmedCommand(command) : null;
  if (!wrapped) return;
  // The wrapper prints at the end, so a background run would look as if it hangs.
  if (input.tool_input.run_in_background) return;
  // Permission rules are checked against the rewritten command, so the original allow rule no
  // longer matches. TRIMMABLE holds only the scripts that .claude/settings.json allows, with file
  // names at most, so approve them here. A block from guard.mjs still wins, because deny takes
  // precedence over allow. It also blocks these scripts outside the sandbox, so the `ask` below is
  // only a second line of defence.
  const isUnsandboxed = Boolean(input.tool_input.dangerouslyDisableSandbox);
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: 'PreToolUse',
        permissionDecision: isUnsandboxed ? 'ask' : 'allow',
        permissionDecisionReason: isUnsandboxed
          ? 'This project check script asks to run outside the sandbox'
          : 'Project check script with output trimmed by trim-output.mjs',
        updatedInput: { ...input.tool_input, command: wrapped },
      },
    }),
  );
}

// Run only as a hook, not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
