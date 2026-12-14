#!/usr/bin/env node
// SubagentStop: report-only agents must end with the agreed verdict format, so /review and
// the architect can rely on it. If missing, keep the subagent running once with a reason.
import { readFileSync } from 'node:fs';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const REPORTERS = new Set([
  'code-reviewer',
  'security-reviewer',
  'perf-reviewer',
  'test-quality-reviewer',
  'privacy-reviewer',
  'pen-tester',
]);

if (!REPORTERS.has(input.agent_type) || input.stop_hook_active) process.exit(0);

const msg = String(input.last_assistant_message ?? '');
const hasVerdict = /^##\s*Verdict:\s*(PASS|CONCERNS|FAIL)\b/m.test(msg);
const hasFindings = /^##\s*Findings/m.test(msg);

if (!hasVerdict || !hasFindings) {
  process.stdout.write(
    JSON.stringify({
      decision: 'block',
      reason:
        'Your report must use the required format: a "## Verdict: PASS | CONCERNS | FAIL" line and a "## Findings" table (see your agent instructions). Resend the full report in that format. Do not change any files.',
    }),
  );
}
process.exit(0);
