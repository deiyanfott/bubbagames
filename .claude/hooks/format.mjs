#!/usr/bin/env node
// PostToolUse: format and lint the file just edited, if the tools are installed.
// Never blocks: the edit has already happened. Lint output is fed back to Claude.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const file = String(input.tool_input?.file_path ?? '');
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const bin = (name) => join(projectDir, 'node_modules', '.bin', name);

if (!file || !existsSync(file)) process.exit(0);

if (/\.(ts|tsx|js|jsx|mjs|cjs|json|md|ya?ml)$/.test(file) && existsSync(bin('prettier'))) {
  spawnSync(bin('prettier'), ['--write', '--log-level', 'warn', file], { stdio: 'ignore' });
}

if (/\.(ts|tsx|js|jsx)$/.test(file) && existsSync(bin('eslint'))) {
  const r = spawnSync(bin('eslint'), ['--no-warn-ignored', file], { encoding: 'utf8' });
  if (r.status !== 0 && r.stdout) {
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: 'PostToolUse',
          additionalContext: `ESLint reported problems in ${file}:\n${r.stdout.slice(0, 4000)}`,
        },
      }),
    );
  }
}
process.exit(0);
