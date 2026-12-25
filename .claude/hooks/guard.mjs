#!/usr/bin/env node
// PreToolUse guard. Exit 2 blocks the tool call, and stderr is shown to Claude as the reason.
// Blocks: secrets access, analytics/ads/tracking SDKs, destructive commands, pushes that overwrite or
// delete branches, em and en dashes, security tools aimed at anything but the local build, network
// calls to hosts outside our allowlist, docker commands that aren't on its list, and commands outside
// the sandbox that aren't in outside-sandbox.mjs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isAllowedOutsideSandbox } from './outside-sandbox.mjs';
import { isScratchFolder } from './scratch-path.mjs';
import { ATTACK_TOOLS, badTargets, LOCAL_HOST } from './security-targets.mjs';
import {
  allCommands,
  baseName,
  expandBraces,
  isHardToRead,
  patternMatches,
  programOf,
  simpleCommands,
  takesText,
} from './shell-words.mjs';
import { unknownCall } from './tool-input.mjs';

const input = JSON.parse(readFileSync(0, 'utf8').trim() || 'null');
const problem = unknownCall(input);
if (problem)
  block(
    `the guard doesn't know this kind of call (${problem}), so it can't check it. The guard itself works, ` +
      "and stashing the hooks won't help. Claude Code has probably changed what it sends. Agent: stop, do " +
      'not work around it, and give the user this message. User: ask the agent to try once more. If it is ' +
      'blocked again, see "When Claude Code changes a call" in docs/decisions/0004-agent-workflow.md.',
  );
const tool = input.tool_name;
const ti = input.tool_input;
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? process.cwd();

function block(reason) {
  process.stderr.write(`Blocked by .claude/hooks/guard.mjs: ${reason}\n`);
  process.exit(2);
}

// A guard that runs into its time limit blocks the call without a reason (`onFailure` in settings.json).
// This limit gives the reason at once. At this length the slowest command found in review still takes
// well under a second.
const MAX_COMMAND_CHARS = 50_000;

/** The text with quotes, backslashes and joined lines removed, so `doc''ker` reads as one name. */
const withoutQuoting = (text) => text.replace(/\\\n|[\\'"]/g, '');

// --- Secrets ---------------------------------------------------------------
const SECRET_PATH =
  /(^|[/\s"'=<@:])(\.env(\.(?!example\b)[\w.-]+)?|[\w.-]+\.(pem|key|p8|p12)|id_rsa|id_ed25519)(?=$|[\s"';|&)<>`])/i;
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
// Stand for any key file in a pattern with no dot, such as `*key` or `*_rsa`.
const SAMPLE_SECRETS = ['x.pem', 'x.key', 'x.p8', 'x.p12', 'id_rsa', 'id_ed25519'];

// True for a pattern such as `server.k*` or `.en*`. A bare star matches every name, so a pattern
// needs a letter or digit of the secret part before it counts, or three in a row when it is compared
// with a sample name. Otherwise `ls vite.config.*` and `ls i*` would be blocked.
function patternHitsSecret(word) {
  const name = word.slice(word.lastIndexOf('/') + 1);
  if (!/[*?[]/.test(name)) return false;
  const extension = name.includes('.') ? name.slice(name.lastIndexOf('.') + 1) : '';
  if (/[a-z0-9]/i.test(extension) && patternMatches(extension, SECRET_EXTENSIONS)) return true;
  if (/[a-z0-9]{3}/i.test(name) && patternMatches(name, SAMPLE_SECRETS)) return true;
  return /^\..*[a-z]|^id_/i.test(name) && patternMatches(name, SECRET_NAMES);
}

// Looks at the words as the shell will see them, and inside `bash -c "..."` and `eval "..."` too.
// Each line of a command that is hard to read is also looked at on its own, because an apostrophe in
// a comment can make the lines after it look quoted.
function wordsTouchSecret(cmd) {
  const lines = isHardToRead(cmd) && cmd.includes('\n') ? cmd.split('\n') : [];
  return [cmd, ...lines].flatMap(simpleCommands).some((words) => {
    const runsText = words.some((w) => /^(.*\/)?(ba|z|da|k)?sh$|^eval$/.test(w.text));
    return words.some((w) => {
      const names = expandBraces(w.pattern);
      // A list too long to check is refused.
      if (!names || names.some((p) => SECRET_PATH.test(p) || patternHitsSecret(p))) return true;
      return runsText && /[\s<]/.test(w.text) && wordsTouchSecret(w.text);
    });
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
const FETCH_TOOLS = /\b(curl|wget|http|https|xh)\b/;
const LIVE_SITE = /bubbagames\.deiyanfott\.workers\.dev/i;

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
  // An IPv6 address stands in brackets, as in `http://[::1]:4173`. It counts only when the address surely
  // ends there. Otherwise the bracket can be a user name with the real host after it, and the host reads as
  // `[`, which is never allowed. A space alone doesn't end it, as in `"http://[::1] @example.com"`.
  for (const m of cmd.matchAll(
    /\b(?:https?|wss?):\/\/(\[[\da-f:.]*\](?=(?::\d+)?(?:[/?#]|['"]?(?:\s|$)(?![^/?#]*@)))|[^/\s:'"?#;&|()<>`]+)/gi,
  ))
    hosts.add(m[1].toLowerCase());
  // The part before `@` is a user name: `http://localhost:1@example.com` goes to example.com.
  for (const m of cmd.matchAll(
    /\b(?:https?|wss?):\/\/[^/\s'"?#;&|()<>`]*@(\[[\da-f:.]*\]|[^/\s:'"?#;&|()<>`]+)/gi,
  ))
    hosts.add(m[1].toLowerCase());
  return [...hosts];
}

// The word checks can lose a word that the shell keeps, for example after `$(...)`. So these two also
// look at the whole text. They block some harmless commands, and ADR 0004 says which and why they stay.
const FORCE_PUSH_TEXT = /\bgit\s+push\b.*\s(--force|-f)\b/;
const SCAN_TARGET_TEXT =
  /\b(?:nmap|masscan)\b.*?\s((?:\d{1,3}\.){3}\d{1,3}(?:\/\d+)?|[a-z0-9-]+(?:\.[a-z0-9-]+)+)\b/i;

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
  return [text, withoutQuoting(text)].some((t) =>
    t
      .split(/[\s;&|()$`'"<>{},=!]+/)
      .some((token) => /^(.*\/)?(docker|podman|nerdctl)$/i.test(token) || /^DOCKER_/.test(token)),
  );
}

// Commit messages, tag notes and PR or issue text are data, so a container tool named inside
// them is not a command.
const MESSAGE_FLAG = /^(-[a-zA-Z]*m|--message|-t|--title|--subject|-b|--body|--notes)$/;
const MESSAGE_FLAG_WITH_TEXT = /^(--message|--title|--subject|--body|--notes)=/;
const GIT_MESSAGE_COMMANDS = ['commit', 'tag', 'merge', 'notes', 'stash'];

const GIT_OPTION_WITH_VALUE = /^(-[cC]|--(git-dir|work-tree|namespace|config-env|attr-source))$/;

/**
 * For each place in the words, where the git command stands if git's options start there. In
 * `git -C folder push` the folder is not the git command. It goes from right to left and uses what it has
 * already found, so that a long chain of `git -C git -C` takes no longer than other words. Where no git
 * command follows, the index is past the last word.
 */
function gitCommandIndexes(words) {
  const indexes = [];
  for (let i = words.length - 1; i >= 0; i--) {
    const { text } = words[i];
    const next = i + (GIT_OPTION_WITH_VALUE.test(text) ? 2 : 1);
    indexes[i] = text.startsWith('-') ? (indexes[next] ?? words.length) : i;
  }
  return indexes;
}

function takesMessage(words) {
  const program = words[0]?.text;
  if (program === 'gh') return true;
  if (program !== 'git') return false;
  return GIT_MESSAGE_COMMANDS.includes(words[gitCommandIndexes(words)[1]]?.text);
}

// `-o` takes a value, so the letters after it are not options: `-ofast`. Git also takes shorter
// spellings of a long option.
const FORCE_PUSH = /^(-[^-o]*f|--forc|\+|--m(i|ir|irr|irro|irror)?$)/;
const DELETE_PUSH = /^(-[^-o]*d|--de|--pru|:.)/;

/** Returns 'force', 'delete' or undefined for one word after `git push`. */
function pushKind(arg) {
  if (FORCE_PUSH.test(arg)) return 'force';
  return DELETE_PUSH.test(arg) ? 'delete' : undefined;
}

/** Returns 'force' or 'delete' for a push that overwrites or deletes branches on the remote. */
function harmfulPush(cmd) {
  const kinds = allCommands(cmd).flatMap((words) => {
    if (takesText(words) && programOf(words) !== 'git') return [];
    const indexes = gitCommandIndexes(words);
    // Not the first `git` alone, because it can be a name, as in `sudo -u git git push`.
    const git = words.findIndex(
      (w, i) => baseName(w.text) === 'git' && words[indexes[i + 1]]?.text === 'push',
    );
    if (git === -1) return [];
    return words
      .slice(indexes[git + 1] + 1)
      .flatMap((w) => expandBraces(w.pattern)?.map(pushKind) ?? 'force'); // Too long to check.
  });
  return ['force', 'delete'].find((kind) => kinds.includes(kind));
}

function withoutMessages(cmd) {
  // A real command can look quoted there, so nothing is left out.
  if (isHardToRead(cmd)) return cmd;
  return simpleCommands(cmd)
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

// The settings approve `git diff` and `git log` with any option. Git also takes a shorter spelling of
// `--output`. For these two `--out` is the shortest, because `--ou` could also be `--ours`.
function writesGitOutput(cmd) {
  return simpleCommands(cmd).some(
    (words) =>
      words.some((w) => w.text === 'git') &&
      words.some((w) => expandBraces(w.pattern)?.some((option) => option.startsWith('--out'))),
  );
}

function writtenText(input) {
  const edits = Array.isArray(input.edits) ? input.edits.map((e) => e?.new_string ?? '') : [];
  return [input.content, input.new_string, ...edits]
    .filter((t) => typeof t === 'string')
    .join('\n');
}

// --- Checks ------------------------------------------------------------------
if (tool === 'Read' || tool === 'Edit' || tool === 'Write' || tool === 'MultiEdit') {
  const p = ti.file_path;
  if (SECRET_PATH.test(p))
    block(
      `access to secret file "${p}" is not allowed. Document variables in .env.example instead.`,
    );

  if (tool !== 'Read' && !DASH_EXEMPT_PATH.test(p) && DASHES.test(writtenText(ti))) {
    block(DASH_MESSAGE);
  }

  if (tool !== 'Read' && /package\.json$/.test(p)) {
    // All fields as JSON, so that one field can't hide another. JSON leaves the names in TRACKING as they are.
    const hit = trackingIn(JSON.stringify([ti.content, ti.new_string, ti.edits]));
    if (hit)
      block(
        `"${hit}" is an analytics/ads/tracking SDK. The game collects no personal data (CLAUDE.md rule 1). Raise it with the architect if you think it is needed.`,
      );
  }
}

if (tool === 'Bash') {
  const cmd = ti.command;

  if (cmd.length > MAX_COMMAND_CHARS)
    block('the command is too long to check. Put its text in a file with the Write tool.');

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
          'A mounted folder must exist in your scratchpad and not be a link. To search for the word, ' +
          'use the Grep tool. Put long text that mentions it in a file.',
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
  const push = harmfulPush(cmd);
  if (push === 'force' || FORCE_PUSH_TEXT.test(cmd)) block('force push is not allowed.');
  if (push === 'delete')
    block('agents may not delete a remote branch. Ask the user to do it on GitHub or with !.');
  if (writesGitOutput(cmd))
    block(
      'git may not write its output to a file with --output, because it can overwrite any file.',
    );
  if (/\b(curl|wget)\b[^|]*\|\s*(sudo\s+)?(sh|bash|zsh)\b/.test(cmd))
    block('piping a download into a shell is not allowed.');

  if (/\b(pnpm|npm|yarn|bun)\b[^;&|]*\s(add|i|install)\b/.test(cmd)) {
    const hit = trackingIn(cmd);
    if (hit)
      block(
        `"${hit}" is an analytics/ads/tracking SDK. The game collects no personal data (CLAUDE.md rule 1).`,
      );
  }

  const spellings = [cmd, withoutQuoting(cmd)];
  const namesAttackTool = spellings.some((text) => ATTACK_TOOLS.test(text));
  // curl needs no `https://`, so the host list below can't see every form.
  const namesNetworkTool = namesAttackTool || spellings.some((text) => FETCH_TOOLS.test(text));
  if (namesNetworkTool && spellings.some((text) => LIVE_SITE.test(text)))
    block('agents never contact the live site, not even to read its headers.');

  const hosts = hostsIn(cmd);
  if (namesAttackTool) {
    const scanned = SCAN_TARGET_TEXT.exec(cmd)?.[1] ?? 'localhost';
    const notLocal = [...hosts, scanned].filter((h) => !LOCAL_HOST.test(h));
    const bad = new Set([...notLocal, ...badTargets(cmd)]);
    if (bad.size)
      block(
        'security tools may only target localhost or *.test hosts. Write a file name as ./name, and ' +
          `give targets on the command line, not in a file or variable. Not allowed: ${[...bad].join(', ')}`,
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
  if (ti.dangerouslyDisableSandbox && !isContainerCommand && !isAllowedOutsideSandbox(cmd))
    block(
      'only the container commands and the git and gh commands in .claude/hooks/outside-sandbox.mjs ' +
        'may run outside the sandbox. Local git commands, such as commits, run inside it. Put long ' +
        'PR text in a scratchpad file and use --body-file. If nothing else works, ask the user to ' +
        'run it themselves by typing ! and the command.',
    );
}

process.exit(0);
