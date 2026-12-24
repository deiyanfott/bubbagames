#!/usr/bin/env node
// PreToolUse guard. Exit 2 blocks the tool call, and stderr is shown to Claude as the reason.
// Blocks: secrets access, analytics/ads/tracking SDKs, destructive commands, em and en dashes,
// and security tools or network calls aimed at hosts outside our allowlist.
import { lstatSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { expandBraces, patternMatches, simpleCommands } from './shell-words.mjs';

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
  /((^|[/\s"'=<@:])\.env(\.(?!example\b)[\w.-]+)?|(^|[/\s"'=<@])([\w.-]+\.(pem|key|p8|p12)|id_rsa|id_ed25519))(?=$|[\s"';|&)<>`])/;
const SECRET_EXTENSIONS = ['pem', 'key', 'p8', 'p12'];
const SECRET_NAMES = [
  '.env',
  '.env.local',
  '.env.development',
  '.env.production',
  '.env.test',
  'id_rsa',
  'id_ed25519',
];

// True for a pattern such as `server.k*` or `.en*`. A bare star matches every name, so a pattern
// needs a letter or digit of the secret part before it counts. Otherwise `ls vite.config.*` would
// be blocked.
function patternHitsSecret(word) {
  const name = word.slice(word.lastIndexOf('/') + 1);
  if (!/[*?[]/.test(name)) return false;
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
  if (/[a-z0-9]/i.test(extension) && patternMatches(extension, SECRET_EXTENSIONS)) return true;
  return /^(\.|id).*[a-z]/i.test(name) && patternMatches(name, SECRET_NAMES);
}

// Looks at the words as the shell will see them, and inside `bash -c "..."` and `eval "..."` too.
function wordsTouchSecret(cmd) {
  return simpleCommands(cmd).some((words) => {
    const runsText = words.some((w) => /^(.*\/)?(ba|z|da|k)?sh$|^eval$/.test(w.text));
    return words.some(
      (w) =>
        expandBraces(w.pattern).some((p) => SECRET_PATH.test(p) || patternHitsSecret(p)) ||
        (runsText && /\s/.test(w.text) && wordsTouchSecret(w.text)),
    );
  });
}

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

// Docker runs outside the sandbox, which blocks its socket, so only the commands in
// .claude/agents/pen-tester.md and .claude/rules/container-journeys.md may run. A token counts if it is
// docker, podman or nerdctl, ends in /docker, or starts with DOCKER_. That catches
// `bash -c "docker ..."` and `DOCKER_HOST=x docker info` but not `cat .dockerignore` or
// `pnpm check:docker`. The second look, without quotes and backslashes, catches `doc''ker`. Case
// doesn't count, because `Docker` runs the same file on a Mac.
function mentionsContainerTool(text) {
  return [text, text.replace(/\\\n|[\\'"]/g, '')].some((t) =>
    t
      .split(/[\s;&|()$`'"<>{},=!]+/)
      .some((token) => /^(.*\/)?(docker|podman|nerdctl)$/i.test(token) || /^DOCKER_/.test(token)),
  );
}

// Commit messages, tag notes and PR or issue text are data, so a container tool named inside
// them is not a command.
const MESSAGE_FLAG = /^(-[a-zA-Z]*m|--message|-t|--title|-b|--body|--notes)$/;
const MESSAGE_FLAG_WITH_TEXT = /^(--message|--title|--body|--notes)=/;
const GIT_MESSAGE_COMMANDS = ['commit', 'tag', 'merge', 'notes', 'stash'];

function takesMessage(words) {
  const [program, ...rest] = words.map((w) => w.text);
  if (program === 'gh') return true;
  if (program !== 'git') return false;
  // In `git -C folder commit` the option's value is not the git command.
  while (rest[0]?.startsWith('-')) rest.splice(0, /^-[cC]$/.test(rest[0]) ? 2 : 1);
  return GIT_MESSAGE_COMMANDS.includes(rest[0]);
}

function withoutMessages(cmd) {
  const commands = simpleCommands(cmd);
  // Heredocs, $'...' strings and comments can make a real command look quoted, so nothing is left
  // out of a command that has one.
  const isHardToRead = /<<|\$'/.test(cmd) || commands.flat().some((w) => w.raw.startsWith('#'));
  if (isHardToRead) return cmd;
  return commands
    .map((words) => {
      const hasMessage = takesMessage(words);
      return words
        .filter((word, i) => {
          const isMessage =
            hasMessage &&
            (MESSAGE_FLAG.test(words[i - 1]?.text ?? '') || MESSAGE_FLAG_WITH_TEXT.test(word.text));
          // A substitution inside a message still runs, so that message is checked.
          return !isMessage || /\$\(|`/.test(word.raw);
        })
        .map((word) => word.raw)
        .join(' ');
    })
    .join('\n');
}

const DOCKER_PROBE_RUN =
  /^docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --shm-size 1g --memory 3g --pids-limit 512 -v (\/(?:private\/)?tmp\/claude-[0-9]+\/[A-Za-z0-9._/-]+\/pt):\/work bubbagames-pentest bash \/work\/[A-Za-z0-9_-]+\.sh$/;

// Full matches only, so chaining, pipes, redirects and substitutions never pass.
const DOCKER_ALLOWED = [
  /^docker (version|info|ps)$/,
  /^docker image (ls|rm) bubbagames-pentest$/,
  // Only unused images with our own label, so other projects' images are safe.
  /^docker image prune -f --filter label=bubbagames=pentest$/,
  /^docker build -f docker\/pen-test\/Dockerfile -t bubbagames-pentest \.$/,
  DOCKER_PROBE_RUN,
  /^docker run --rm --cap-drop ALL --security-opt no-new-privileges --memory 3g --pids-limit 512 bubbagames-pentest pnpm audit( --audit-level=(low|moderate|high|critical))?$/,
];

// The path text alone proves nothing: `pt` can be a link to the repo or the home folder. Claude Code
// keeps the scratchpads of all sessions under one folder per user.
function isScratchFolder(mount) {
  try {
    // On a Mac /tmp is itself a link to /private/tmp, so both spellings are fine.
    const temp = realpathSync('/tmp');
    const real = realpathSync(mount);
    const isLinked = real !== temp + mount.replace(/^(\/private)?\/tmp/, '');
    const isInRoot = real.startsWith(`${temp}/claude-${process.getuid()}/`);
    return !isLinked && isInRoot && lstatSync(real).isDirectory();
  } catch {
    // The folder is missing or can't be read. Docker would create a missing one.
    return false;
  }
}

// Git and gh need the network and the user's sign-in, which the sandbox blocks. The filters only
// shorten what they print.
const GIT_COMMANDS =
  /^(add|blame|branch|cat-file|checkout|commit|diff|fetch|log|ls-files|ls-remote|merge|merge-base|pull|push|rebase|restore|rev-list|rev-parse|show|stash|status|switch|tag|worktree)$/;
const GH_COMMANDS = /^(api|auth|issue|label|pr|release|repo|ruleset|run|search|status|workflow)$/;
const OUTPUT_FILTERS = /^(head|tail|grep|wc|sort|uniq|cut)$/;
// Options that make git run a program or write a file of the caller's choice.
const GIT_RISKY_OPTION = /^(-x|--exec|--upload-pack|--receive-pack|--output|--ext-diff|--config)/;

function isGitOrGhOnly(cmd) {
  const withoutHarmlessRedirects = cmd.replace(/\d?>&\d|\d?>\s*\/dev\/null/g, '');
  if (/[<>`]|\$\(/.test(withoutHarmlessRedirects)) return false;
  return simpleCommands(withoutHarmlessRedirects).every(([program, ...args]) => {
    if (program.text === 'git')
      return GIT_COMMANDS.test(args[0]?.text) && !args.some((a) => GIT_RISKY_OPTION.test(a.text));
    if (program.text === 'gh') return GH_COMMANDS.test(args[0]?.text);
    return OUTPUT_FILTERS.test(program.text);
  });
}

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

  // Phaser's `scene.key` looks like a key file here. It has no exemption, because the shell can turn
  // any allowed name into a real file.
  if (SECRET_PATH.test(cmd) || wordsTouchSecret(cmd))
    block(
      'commands that touch .env files, keys or credentials are not allowed. ' +
        'A script that reads a Phaser `key` property belongs in a file.',
    );

  const isContainerCommand = mentionsContainerTool(withoutMessages(cmd));
  if (isContainerCommand) {
    const flat = cmd.trim().replace(/ +/g, ' ');
    const mount = flat.match(DOCKER_PROBE_RUN)?.[1];
    const ok = DOCKER_ALLOWED.some((re) => re.test(flat)) && (!mount || isScratchFolder(mount));
    if (!ok)
      block(
        'docker is limited to the commands in .claude/agents/pen-tester.md and .claude/rules/container-journeys.md. ' +
          'A mounted folder must exist in your scratchpad and not be a link.',
      );
  }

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

  // A container command that got this far is an allowed one. This blocks and doesn't ask, because auto
  // mode ran such a command without showing the prompt (ADR 0004, how the guard reads a command).
  if (ti.dangerouslyDisableSandbox && !isContainerCommand && !isGitOrGhOnly(cmd))
    block(
      'only the container commands and plain git and gh commands may run outside the sandbox. ' +
        'If nothing else works, ask the user to run it themselves by typing ! and the command.',
    );
}

process.exit(0);
