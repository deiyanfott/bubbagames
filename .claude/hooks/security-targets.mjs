// Finds what a security tool in a command is aimed at, for guard.mjs. Only our own local build is
// allowed (CLAUDE.md rule 8). When a word could be a file or a host, it counts as a host: a wrong block
// costs a `./`, and a wrong pass could probe someone else's machine. ADR 0004 has the rules and limits.
import { allCommands, baseName, expandBraces, takesText } from './shell-words.mjs';

const TOOL_NAMES =
  'nmap|nikto|sqlmap|ffuf|gobuster|dirb|wfuzz|hydra|zap-cli|zaproxy|nuclei|masscan|wpscan';

/** Finds a tool's name anywhere in a text. */
export const ATTACK_TOOLS = new RegExp(`\\b(${TOOL_NAMES})\\b`, 'i');

export const LOCAL_HOST =
  /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|0\.0\.0\.0|[\w-]+\.localhost|[\w.-]+\.test)$/i;

const TOOL_WORD = new RegExp(`^(${TOOL_NAMES})(\\.(pl|py|sh))?$`);
const TOOL_IN_VARIABLE = new RegExp(`^\\w+=(\\S*/)?(${TOOL_NAMES})(\\.(pl|py|sh))?(\\s|$)`, 'i');

// The value of one of these is a target, whatever it looks like.
const TARGET_OPTION = /^--?(h|host|u|url|target|quickurl)(=|$)/;

// Options that read targets from a file, a settings file or a search engine, so the guard can't see
// them. One table for each tool, because `-l` is a list for nuclei and a login name for hydra.
const HIDDEN_TARGETS = {
  nmap: /^-i[LR]|^--resume/,
  masscan: /^-(iL|c)|^--(includefile|conf|resume)/,
  nuclei: /^--?(l|list|uc|uncover|config|resume)(=|$)/,
  sqlmap: /^-[lmrcg]|^--openapi/,
  // Hydra lets options without a value stand before it, as in `-vM hosts.txt`.
  hydra: /^-[VvdfFuSIO46]*M/,
  ffuf: /^--?(request|config)(=|$)/,
};

// Usual word lists and results. None of these endings is a top-level domain (IANA, 2026-12-24).
const FILE_NAME =
  /^[\w.-]+\.(txt|lst|csv|json|xml|html|yaml|yml|conf|cfg|log|out|js|mjs|ts|nse|nmap|gnmap)$/i;

const HOST_SHAPES = [
  /^localhost$/i,
  // IPv4, also with ranges, lists and stars.
  /^[\d*,-]+(\.[\d*,-]+){3}$/,
  // IPv6, which has at least two colons.
  /^[\da-f.]*:[\da-f.]*:[\da-f:.]*(%\w+)?$/i,
  // A name with a dot. The last part starts with a letter.
  /^[^\s.:=]+(\.[^\s.:=]+)*\.\p{L}[\p{L}\d-]*\.?$/u,
];

/** Splits a word such as `ssh://me@example.com:22/x` into the parts that matter here. */
function readTarget(text) {
  const [scheme] = /^([a-z][\w+.-]*:)?\/\//i.exec(text) ?? [''];
  const [address] = /^[^/?#]*/.exec(text.slice(scheme.length));
  const path = text.slice(scheme.length + address.length);
  const afterUser = address.slice(address.lastIndexOf('@') + 1);
  const bracket = /^\[([^\]]*)\](:\d+)?$/.exec(afterUser);
  const named = /^([^:]*):\d+$/.exec(afterUser);
  const host = bracket?.[1] ?? named?.[1] ?? afterUser;
  // `localhost/0` means every address there is.
  const isNetwork = !scheme && /^\/\d{1,3}$/.test(path);
  return { host, isNetwork, path, hasPort: Boolean(named) };
}

function isLocal(text) {
  const { host, isNetwork } = readTarget(text);
  return LOCAL_HOST.test(host) && !isNetwork;
}

function looksLikeTarget(text) {
  if (FILE_NAME.test(text)) return false;
  const { host, hasPort } = readTarget(text);
  // One letter and a port is a port list, such as `T:80`.
  return (hasPort && /^[a-z][\w-]+$/i.test(host)) || HOST_SHAPES.some((shape) => shape.test(host));
}

const isBadWord = (text) =>
  [text, ...text.split(/[\s,]+/)].some((part) => looksLikeTarget(part) && !isLocal(part));

function isBadTarget(value) {
  const [first, ...others] = value.split(',');
  // After a path, a comma belongs to the address, as in `http://localhost/?ids=1,2`.
  const isList = readTarget(first).path === '';
  return !isLocal(first) || others.some((part) => (isList ? !isLocal(part) : isBadWord(part)));
}

/** Writes out brace lists. A word with too many to check comes back as null. */
function writtenOut(words) {
  return words.flatMap(({ text, pattern }) => {
    const list = expandBraces(pattern);
    return list?.length === 1 ? [text] : (list ?? [null]);
  });
}

function badTargetsOf(words) {
  if (takesText(words)) return [];
  const texts = writtenOut(words);
  const bad = texts.filter((text) => text !== null && TOOL_IN_VARIABLE.test(text));
  const start = texts.findIndex((text) => text !== null && TOOL_WORD.test(baseName(text)));
  if (start === -1) return bad;

  const tools = new Set();
  for (let i = start; i < texts.length; i++) {
    const text = texts[i];
    if (text === null) {
      bad.push('a brace list that is too long to check');
      continue;
    }
    const tool = TOOL_WORD.exec(baseName(text))?.[1];
    if (tool) {
      tools.add(tool);
      continue;
    }
    if ([...tools].some((name) => HIDDEN_TARGETS[name]?.test(text))) bad.push(text);
    const joined = /^-{0,2}[\w-]+=([^]*)$/.exec(text)?.[1];
    if (TARGET_OPTION.test(text)) {
      const value = joined ?? texts[i + 1];
      // `nmap -h` shows help. A lone `-` reads targets from another command.
      if (value && (value === '-' || !value.startsWith('-')) && isBadTarget(value)) bad.push(value);
      if (joined === undefined && value && !value.startsWith('-')) i++;
      continue;
    }
    // The rest of `-uexample.com` can be a target too.
    const value = joined ?? text.replace(/^-\w/, '');
    if (isBadWord(value)) bad.push(value);
  }
  return bad;
}

/** Returns each word that aims a security tool at something else than the local build. */
export function badTargets(cmd) {
  return allCommands(cmd).flatMap(badTargetsOf);
}
