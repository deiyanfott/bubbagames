#!/usr/bin/env node
// SessionStart: put the current phase and open TODOs into Claude's context.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
const status = join(projectDir, 'docs/STATUS.md');
if (existsSync(status)) {
  process.stdout.write(
    `Project status (docs/STATUS.md):\n${readFileSync(status, 'utf8').slice(0, 3000)}`,
  );
}
process.exit(0);
