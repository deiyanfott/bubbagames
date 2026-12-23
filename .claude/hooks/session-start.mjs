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

const isUnticked = (line) => /^\s*- \[ \] /.test(line);

/** The unticked steps, nested ones too, each on one line with the lines that continue it. */
function openSteps(lines) {
  const steps = [];
  let isInStep = false;
  for (const line of lines) {
    if (/^\s*- /.test(line)) {
      isInStep = isUnticked(line);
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
  if (lines.some((l) => /^\s*- \[[ x]\] /.test(l))) return lines.filter(isUnticked).length;
  return lines.filter((l) => l.startsWith('- ')).length;
}

/** The whole lines that fit in the given number of characters. */
function fitLines(text, max) {
  if (text.length <= max) return text;
  const end = text.lastIndexOf('\n', max);
  return end > 0 ? text.slice(0, end) : '';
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

  const counts = [];
  const open = sections.find((s) => s.title === OPEN_ITEMS);
  if (open) {
    const [loose, ...groups] = splitAt(open.lines.join('\n'), /^#{3,4} (.+)$/);
    const looseCount = loose.lines.filter(isUnticked).length;
    counts.push(
      `${OPEN_ITEMS} by group:`,
      ...(looseCount > 0 ? [`- No group: ${looseCount}`] : []),
      ...groups.map((g) => `- ${g.title}: ${countOpen(g.lines)}`),
    );
  } else {
    counts.push(
      `The heading "${OPEN_ITEMS}" was not found in docs/STATUS.md, so nothing is counted.`,
    );
  }

  const whole = [...out, '', ...counts, POINTER].join('\n');
  if (whole.length <= MAX_CHARS) return whole;
  // A long phase must not push the counts out, so they get their room first. Three line breaks join
  // the four parts.
  const room = MAX_CHARS - CUT.length - POINTER.length - 3;
  const keptCounts = fitLines(counts.join('\n'), room);
  const keptSteps = fitLines(out.join('\n'), room - keptCounts.length);
  return [keptSteps, CUT, keptCounts, POINTER].filter(Boolean).join('\n');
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
