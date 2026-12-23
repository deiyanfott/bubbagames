#!/usr/bin/env node
// SubagentStop: report-only agents must end with the agreed verdict format, so /review and
// the architect can rely on it. If missing, keep the subagent running once with a reason.
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';

const REPORTERS = new Set([
  'code-reviewer',
  'security-reviewer',
  'perf-reviewer',
  'test-quality-reviewer',
  'privacy-reviewer',
  'pen-tester',
]);

/** Says what is wrong with a report, or returns null for a valid one. */
function problemWith(report) {
  const verdicts = report.match(/^##[ \t]*Verdict:.*$/gm) ?? [];
  if (verdicts.length !== 1) return 'it needs exactly one "## Verdict:" line';
  if (!/^##\s*Verdict:\s*(PASS|CONCERNS|FAIL)\b/.test(verdicts[0]))
    return 'the verdict must be PASS, CONCERNS or FAIL';
  if (/(PASS|CONCERNS|FAIL)\s*[|/]\s*(PASS|CONCERNS|FAIL)/.test(verdicts[0]))
    return 'the verdict line is still the template, so choose one of the three';

  const [, findings] = report.split(/^##[ \t]*Findings.*$/m);
  if (findings === undefined) return 'the "## Findings" section is missing';
  const lines = findings
    .split(/^## /m)[0]
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  // A table's header and its line of dashes say nothing yet.
  const divider = lines.findIndex((l) => /^\|?[\s:|-]*-{3}[\s:|-]*$/.test(l) && l.includes('|'));
  const content = lines.filter((_, i) => divider < 1 || (i !== divider && i !== divider - 1));
  const isBareHeader = divider < 1 && content.length === 1 && content[0].startsWith('|');
  if (content.length === 0 || isBareHeader)
    return 'the "## Findings" section is empty. Write "No findings." if there are none';
  return null;
}

/** Whether a transcript entry is a new message to the agent, not a tool result or a reminder. */
function isNewMessage(entry) {
  if (entry.type === 'attachment')
    return (
      entry.attachment?.type === 'queued_command' &&
      !JSON.stringify(entry.attachment).includes('<task-notification>')
    );
  if (entry.type !== 'user' || entry.isMeta) return false;
  const content = entry.message?.content;
  return (
    typeof content === 'string' ||
    (Array.isArray(content) && content.some((b) => b?.type === 'text'))
  );
}

/**
 * The report the agent delivered with the SubagentHandback tool since the last message to it, ''
 * when there is none, or null when the transcript or the report can't be read. An agent that is used
 * again has its older reports in the same file, so only the newest part counts.
 */
function deliveredReport(path) {
  let text;
  try {
    text = readFileSync(path.replace(/^~(?=\/)/, homedir()), 'utf8');
  } catch {
    return null;
  }
  let report = '';
  let hasKnownShape = false;
  for (const line of text.split('\n')) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      // An empty or half-written line.
      continue;
    }
    if (isNewMessage(entry)) report = '';
    if (entry.type !== 'assistant' || !Array.isArray(entry.message?.content)) continue;
    hasKnownShape = true;
    for (const block of entry.message.content) {
      if (block?.type !== 'tool_use' || block.name !== 'SubagentHandback') continue;
      const message = block.input?.message;
      report = typeof message === 'string' ? message : null;
    }
  }
  return hasKnownShape ? report : null;
}

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
if (!REPORTERS.has(input.agent_type) || input.stop_hook_active) process.exit(0);

// The closing text is the report only for an agent that didn't deliver one with the tool.
const closing = String(input.last_assistant_message ?? '');
const delivered = deliveredReport(String(input.agent_transcript_path ?? ''));
const problem = delivered ? problemWith(delivered) : problemWith(closing);

if (problem && delivered === null) {
  // Not sent back: a false alarm costs a second full report, and /review reads every report anyway.
  process.stdout.write(
    JSON.stringify({
      systemMessage: `reviewer-format: couldn't read the transcript of ${input.agent_type}, so check its report by hand.`,
    }),
  );
} else if (problem) {
  process.stdout.write(
    JSON.stringify({
      decision: 'block',
      reason: `Your report must use the required format: a "## Verdict:" line with PASS, CONCERNS or FAIL, and a "## Findings" table (see your agent instructions). In yours, ${problem}. Send the full report again in that format, with the SubagentHandback tool if you have it. Do not change any files.`,
    }),
  );
}
process.exit(0);
