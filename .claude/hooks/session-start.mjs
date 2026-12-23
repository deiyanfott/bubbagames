#!/usr/bin/env node
// SessionStart: put the current phase, its open steps and a count of the other open items into
// Claude's context. The whole of docs/STATUS.md would be too long, and a cut one hides what matters.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Claude Code shows only a preview of hook output over 10,000 characters, so stay well below. */
export const MAX_CHARS = 4000;
const MAX_STEP_CHARS = 300;
const OPEN_ITEMS = 'Open items';
const NOT_A_PHASE = new Set([OPEN_ITEMS, 'Finished phases']);
const POINTER = 'Read docs/STATUS.md for the items themselves.';
const CUT = '[cut: docs/STATUS.md has the rest]';

/** Splits Markdown at the headings the pattern matches: what comes first, then each section. */
function splitAt(markdown, heading) {
  const sections = [{ title: '', lines: [] }];
  for (const line of markdown.split('\n')) {
    const title = heading.exec(line)?.[1];
    if (title === undefined) sections.at(-1).lines.push(line);
    else sections.push({ title: title.trim(), lines: [] });
  }
  return sections;
}

function shorten(text) {
  if (text.length <= MAX_STEP_CHARS) return text;
  return `${text.slice(0, MAX_STEP_CHARS).replace(/\s+\S*$/, '')} ...`;
}

/** The unticked steps, nested ones too, each on one line with the lines that continue it. */
function openSteps(lines) {
  const steps = [];
  let isInStep = false;
  for (const line of lines) {
    if (/^\s*- /.test(line)) {
      isInStep = /^\s*- \[ \] /.test(line);
      if (isInStep) steps.push(line.trimEnd());
    } else if (!line.trim()) {
      isInStep = false;
    } else if (isInStep) {
      steps.push(`${steps.pop()} ${line.trim()}`);
    }
  }
  return steps.map(shorten);
}

/** Unticked items, or the plain bullets of a group that uses no tick boxes. */
function countOpen(lines) {
  if (lines.some((l) => /^\s*- \[[ x]\] /.test(l)))
    return lines.filter((l) => /^\s*- \[ \] /.test(l)).length;
  return lines.filter((l) => l.startsWith('- ')).length;
}

/** What a new session needs from the text of docs/STATUS.md. */
export function summarise(markdown) {
  const [intro, ...sections] = splitAt(markdown, /^## (.+)$/);
  const introText = intro.lines.filter((l) => !l.startsWith('# ')).join('\n');
  const out = [introText.trim(), ''];

  const phases = sections.filter((s) => !NOT_A_PHASE.has(s.title));
  if (phases.length === 0) out.push('No current phase has a section in docs/STATUS.md.');
  for (const phase of phases) {
    const steps = openSteps(phase.lines);
    out.push(`Open steps of "${phase.title}":`, ...(steps.length > 0 ? steps : ['none']));
  }

  out.push('');
  const open = sections.find((s) => s.title === OPEN_ITEMS);
  if (open) {
    const groups = splitAt(open.lines.join('\n'), /^#{3,4} (.+)$/).slice(1);
    out.push(
      `${OPEN_ITEMS} by group:`,
      ...groups.map((g) => `- ${g.title}: ${countOpen(g.lines)}`),
    );
  } else {
    out.push(`The heading "${OPEN_ITEMS}" was not found in docs/STATUS.md, so nothing is counted.`);
  }

  const body = out.join('\n');
  if (body.length + POINTER.length + 1 <= MAX_CHARS) return `${body}\n${POINTER}`;
  const room = body.slice(0, MAX_CHARS - CUT.length - POINTER.length - 2);
  return `${room.slice(0, room.lastIndexOf('\n'))}\n${CUT}\n${POINTER}`;
}

function main() {
  const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();
  let markdown;
  try {
    markdown = readFileSync(join(projectDir, 'docs/STATUS.md'), 'utf8');
  } catch {
    // A session must start without the file too.
    process.stdout.write('docs/STATUS.md is missing, so the project status is unknown.');
    return;
  }
  process.stdout.write(summarise(markdown));
}

// Run only as a hook, not when imported by tests.
if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
