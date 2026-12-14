#!/usr/bin/env node
// PreToolUse guard. Exit 2 blocks the tool call, and stderr is shown to Claude as the reason.
// Blocks: secrets access, analytics/ads/tracking SDKs, destructive commands, em and en dashes,
// and security tools or network calls aimed at hosts outside our allowlist.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const tool = input.tool_name ?? '';
const ti = input.tool_input ?? {};
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

function block(reason) {
  process.stderr.write(`Blocked by .claude/hooks/guard.mjs: ${reason}\n`);
  process.exit(2);
}

// --- Secrets ---------------------------------------------------------------
const SECRET_PATH =
  /(^|[/\s"'=])(\.env(\.(?!example\b)[\w.-]+)?|[\w.-]+\.(pem|key|p8|p12)|id_rsa|id_ed25519)(?=$|[\s"';|&)])/;

// --- Tracking / ads / analytics SDKs ------------------------------------------
const TRACKING = [
  '@google-analytics/',
  'react-ga',
  'ga-4-react',
  'gtag',
  '@vercel/analytics',
  'plausible-tracker',
  'posthog',
  'mixpanel',
  '@segment/',
  '@amplitude/',
  'amplitude-js',
  '@sentry/',
  '@datadog/browser-',
  'logrocket',
  '@fullstory/',
  'hotjar',
  '@hotjar/',
  'firebase/analytics',
  'google-ads',
  '@adsense/',
  'unity-ads',
  'gameanalytics',
];
function trackingIn(text) {
  return TRACKING.find((p) => text.includes(p));
}

// --- Network scope -----------------------------------------------------------
const ATTACK_TOOLS =
  /\b(nmap|nikto|sqlmap|ffuf|gobuster|dirb|wfuzz|hydra|zap-cli|zaproxy|nuclei|masscan|wpscan)\b/;
const FETCH_TOOLS = /\b(curl|wget|http|https|xh)\b/;
const LOCAL_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|0\.0\.0\.0|[\w-]+\.localhost|[\w.-]+\.test)$/i;

function loadAllowedHosts() {
  try {
    return (
      JSON.parse(readFileSync(join(projectDir, '.claude/hooks/allowed-hosts.json'), 'utf8'))
        .hosts ?? []
    );
  } catch {
    return [];
  }
}
function hostsIn(cmd) {
  const hosts = new Set();
  for (const m of cmd.matchAll(/\b(?:https?|wss?):\/\/([^/\s:'"?#;&|()<>`]+)/gi))
    hosts.add(m[1].toLowerCase());
  return [...hosts];
}

// --- Writing style -------------------------------------------------------------
// En dash (U+2013) and em dash (U+2014) are banned in prose (.claude/rules/writing-style.md).
// Written as escapes so this file never contains the characters it blocks.
const DASHES = /[\u2013\u2014]/;
// Fixtures keep outside data exactly as received, which can include dashes.
const DASH_EXEMPT_PATH = /(^|\/)__fixtures__\//;
const DASH_MESSAGE =
  'text contains an em or en dash. Rewrite with a full stop, comma, colon or brackets, ' +
  'and use "to" for ranges (.claude/rules/writing-style.md).';

function writtenText(input) {
  const edits = Array.isArray(input.edits) ? input.edits.map((e) => e?.new_string ?? '') : [];
  return [input.content, input.new_string, ...edits]
    .filter((t) => typeof t === 'string')
    .join('\n');
}

// --- Checks ------------------------------------------------------------------
if (tool === 'Read' || tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit') {
  const p = String(ti.file_path ?? '');
  if (SECRET_PATH.test(p))
    block(
      `access to secret file "${p}" is not allowed. Document variables in .env.example instead.`,
    );

  if (tool !== 'Read' && !DASH_EXEMPT_PATH.test(p) && DASHES.test(writtenText(ti))) {
    block(DASH_MESSAGE);
  }

  if (tool !== 'Read' && /package\.json$/.test(p)) {
    const text = String(ti.content ?? ti.new_string ?? '') + JSON.stringify(ti.edits ?? '');
    const hit = trackingIn(text);
    if (hit)
      block(
        `"${hit}" is an analytics/ads/tracking SDK. The game collects no personal data (CLAUDE.md rule 1). Raise it with the architect if you think it is needed.`,
      );
  }
}

if (tool === 'Bash') {
  const cmd = String(ti.command ?? '');

  if (SECRET_PATH.test(cmd))
    block('commands that touch .env files, keys or credentials are not allowed.');

  // Commit messages, tags, PR and issue text follow the writing-style rules too.
  if (/\b(git\s+(commit|tag)|gh\s+(pr|issue|api|release))\b/.test(cmd) && DASHES.test(cmd)) {
    block(DASH_MESSAGE);
  }

  if (
    /\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)\b[^;&|]*(\s\/(\s|$)|\s~|\s\$HOME|\s\.\.(\/|\s|$)|\s\*(\s|$))/.test(
      cmd,
    )
  ) {
    block('recursive force delete of /, ~, $HOME, .. or * is not allowed.');
  }
  if (/\bgit\s+push\b.*\s(--force|-f)\b/.test(cmd)) block('force push is not allowed.');
  if (/\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(sh|bash|zsh)\b/.test(cmd))
    block('piping a download into a shell is not allowed.');

  if (/\b(pnpm|npm|yarn|bun)\b[^;&|]*\s(add|i|install)\b/.test(cmd)) {
    const hit = trackingIn(cmd);
    if (hit)
      block(
        `"${hit}" is an analytics/ads/tracking SDK. The game collects no personal data (CLAUDE.md rule 1).`,
      );
  }

  const hosts = hostsIn(cmd);
  if (ATTACK_TOOLS.test(cmd)) {
    const bad = hosts.filter((h) => !LOCAL_HOST.test(h));
    const bareTarget = cmd.match(
      /\b(?:nmap|masscan)\b.*?\s((?:\d{1,3}\.){3}\d{1,3}(?:\/\d+)?|[a-z0-9-]+(?:\.[a-z0-9-]+)+)\b/i,
    );
    if (bareTarget && !LOCAL_HOST.test(bareTarget[1])) bad.push(bareTarget[1]);
    if (bad.length)
      block(
        `security tools may only target localhost or *.test hosts. Not allowed: ${bad.join(', ')}`,
      );
  } else if (FETCH_TOOLS.test(cmd) && hosts.length) {
    const allowed = loadAllowedHosts();
    const bad = hosts.filter(
      (h) => !LOCAL_HOST.test(h) && !allowed.some((a) => h === a || h.endsWith('.' + a)),
    );
    if (bad.length)
      block(
        `network call to a host that is not in .claude/hooks/allowed-hosts.json: ${bad.join(', ')}. Ask the user to add it if we are allowed to use it.`,
      );
  }
}

process.exit(0);
