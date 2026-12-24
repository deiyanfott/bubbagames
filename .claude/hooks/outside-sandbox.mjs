// Decides which git and gh commands may run outside the sandbox, where guard.mjs is the only control.
// It approves commands, so it accepts one small grammar and refuses everything it can't read. That is
// why it doesn't use shell-words.mjs, which is made for finding things in any command.
import { isScratchFile } from './scratch-path.mjs';

// Each pattern is tried in this order, at the start of the text that is left. No comment, brace, glob,
// `$`, backslash, line break or other redirect fits any of them.
const TOKENS = [
  ['space', /^[ \t]+/],
  // Only as a whole word: `>&1/x` writes to a file.
  ['redirect', /^(2>&1|2?> ?\/dev\/null)(?=[ \t;|]|$)/],
  ['join', /^(&&|\|\||;)/],
  ['pipe', /^\|/],
  // zsh reads a leading `=name` as the path of a program, after empty quotes too.
  ['word', /^(?!(''|"")*=)([\w./:@=,+-]|'[^'\n]*'|"[^"$`\\\n]*")+/],
];

/**
 * Removes spaces, tabs and line breaks from both ends. `trim()` removes more, such as a carriage
 * return, which the shell keeps as part of the last word.
 */
function trimBlanks(command) {
  const isBlank = (i) => ' \t\n'.includes(command[i]);
  let start = 0;
  let end = command.length;
  while (start < end && isBlank(start)) start++;
  while (end > start && isBlank(end - 1)) end--;
  return command.slice(start, end);
}

function tokenise(command) {
  const tokens = [];
  let rest = trimBlanks(command);
  while (rest) {
    const found = TOKENS.map(([kind, re]) => ({ kind, raw: re.exec(rest)?.[0] })).find(
      (t) => t.raw,
    );
    if (!found) return null;
    // The shell reads `5>` as one redirect. As a word, the 5 would shift the meaning of what follows.
    if (found.kind === 'redirect' && tokens.at(-1)?.kind === 'word') return null;
    tokens.push(found);
    rest = rest.slice(found.raw.length);
  }
  return tokens;
}

const withoutQuotes = (raw) => raw.replace(/'([^']*)'|"([^"]*)"/g, (_, a, b) => a ?? b);

/** Splits a list of tokens at every token of one kind. */
function splitAt(tokens, kind) {
  const parts = [[]];
  for (const token of tokens) {
    if (token.kind === kind) parts.push([]);
    else parts.at(-1).push(token);
  }
  return parts;
}

const matches = (re) => (value) => re.test(value);
const anyText = () => true;
const number = matches(/^\d+$/);
// No `:` and no leading `+`: `git push origin +main` is a force push.
const branch = matches(/^\w[\w./@-]*$/);
const path = matches(/^[\w./]/);
const origin = matches(/^origin$/);

/** Marks an option that takes no value. */
const FLAG = null;
const TEXT_OPTIONS = { '--title': anyText, '--body': anyText, '--body-file': isScratchFile };
const JSON_OPTIONS = { '--json': anyText, '--jq': anyText };

// `options` holds the check for each option's value. `words` holds the check for each other word, in
// order. `needed` is how many of them must be there, and `more` checks any number of further ones.
// No row has --repo, so nothing reaches another repository.
const COMMANDS = {
  'git fetch': { options: { '--prune': FLAG, '--quiet': FLAG }, words: [origin], more: branch },
  'git push': {
    options: { '-u': FLAG, '--set-upstream': FLAG },
    words: [origin, branch],
    needed: 2,
  },
  'git worktree add': { options: { '-b': branch }, words: [path, branch], needed: 1 },
  'git worktree list': {},
  'git worktree prune': {},
  'git worktree remove': { words: [path], needed: 1 },
  'gh pr create': {
    options: { ...TEXT_OPTIONS, '--base': branch, '--head': branch, '--draft': FLAG },
  },
  'gh pr edit': { options: TEXT_OPTIONS, words: [branch] },
  'gh pr view': { options: { ...JSON_OPTIONS, '--comments': FLAG }, words: [branch] },
  'gh pr list': {
    options: { ...JSON_OPTIONS, '--state': branch, '--head': branch, '--limit': number },
  },
  'gh pr checks': {
    options: { ...JSON_OPTIONS, '--watch': FLAG, '--required': FLAG },
    words: [branch],
  },
  'gh run list': {
    options: { ...JSON_OPTIONS, '--branch': branch, '--workflow': branch, '--limit': number },
  },
  'gh run view': {
    options: { ...JSON_OPTIONS, '--log': FLAG, '--log-failed': FLAG, '--job': number },
    words: [number],
  },
  'gh run watch': { options: { '--exit-status': FLAG, '--interval': number }, words: [number] },
};

/** Sorts arguments into plain words. Returns null at the first option that isn't known. */
function plainWords(args, options) {
  const words = [];
  for (let i = 0; i < args.length; i++) {
    if (!args[i].startsWith('-')) {
      words.push(args[i]);
      continue;
    }
    const [, name, joined] = /^([^=]*)(?:=([^]*))?$/.exec(args[i]);
    if (!Object.hasOwn(options, name)) return null;
    const isValueOk = options[name];
    if (isValueOk === FLAG) {
      if (joined !== undefined) return null;
      continue;
    }
    const value = joined ?? args[++i];
    // A value that looks like an option must be written as `--name=value`, so that it can't be both.
    if (joined === undefined && value?.startsWith('-')) return null;
    if (value === undefined || !isValueOk(value)) return null;
  }
  return words;
}

function isKnownCommand(args) {
  const name = [3, 2]
    .map((n) => args.slice(0, n).join(' '))
    .find((n) => Object.hasOwn(COMMANDS, n));
  if (!name) return false;
  const { options = {}, words: checks = [], needed = 0, more } = COMMANDS[name];
  const words = plainWords(args.slice(name.split(' ').length), options);
  if (!words || words.length < needed) return false;
  return words.every((word, i) => (checks[i] ?? more)?.(word) ?? false);
}

/** `head`, `tail` and `grep` that read only the pipe. They take no file name. */
function isKnownFilter([program, ...args]) {
  if (program === 'head' || program === 'tail') return /^(-n \d+|-\d+|)$/.test(args.join(' '));
  if (program !== 'grep') return false;
  const words = plainWords(
    args.filter((arg) => !/^-[ivnEFco]+$/.test(arg)),
    { '-A': number, '-B': number, '-C': number },
  );
  return words?.length === 1;
}

/**
 * Splits a line into pipelines, or returns null when it can't read it. `join` is the `;`, `&&` or `||`
 * before a pipeline, and `commands` holds the words of each of its commands. The tests compare this
 * with what bash and zsh make of the same line.
 */
export function readPipelines(command) {
  const tokens = tokenise(command);
  if (!tokens) return null;
  const joins = tokens.filter((token) => token.kind === 'join').map((token) => token.raw);
  return splitAt(tokens, 'join').map((pipeline, i) => ({
    join: joins[i - 1],
    commands: splitAt(pipeline, 'pipe').map((part) =>
      part.filter((token) => token.kind === 'word').map((token) => withoutQuotes(token.raw)),
    ),
  }));
}

/** True for git and gh commands from the short list, piped into nothing but filters. */
export function isAllowedOutsideSandbox(command) {
  const pipelines = readPipelines(command);
  if (!pipelines) return false;
  return pipelines.every(({ commands: [first, ...filters] }, i) => {
    // The file is checked before the line starts. After a slow first command it could be another one.
    if (i > 0 && first.some((arg) => arg.startsWith('--body-file'))) return false;
    return isKnownCommand(first) && filters.every(isKnownFilter);
  });
}
