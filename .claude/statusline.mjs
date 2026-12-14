#!/usr/bin/env node
// Status line: model, context used, plan usage (5-hour window) and git branch.
// Field names come from Claude Code's status line docs. Missing fields are skipped.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const data = JSON.parse(readFileSync(0, 'utf8') || '{}');
const parts = [];

if (data.model?.display_name) parts.push(data.model.display_name);

const contextPct = data.context_window?.used_percentage;
if (typeof contextPct === 'number') {
  // Above about 70% is a good time to finish the task or /clear before auto-compaction.
  const flag = contextPct >= 70 ? ' (consider /clear)' : '';
  parts.push(`ctx ${Math.round(contextPct)}%${flag}`);
}

const fiveHourPct = data.rate_limits?.five_hour?.used_percentage;
if (typeof fiveHourPct === 'number') parts.push(`5h ${Math.round(fiveHourPct)}%`);

try {
  const branch = execFileSync('git', ['branch', '--show-current'], {
    cwd: data.workspace?.current_dir ?? process.cwd(),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
  if (branch) parts.push(branch);
} catch {
  // Not a git repo or git missing: leave the branch out.
}

process.stdout.write(parts.join(' | '));
