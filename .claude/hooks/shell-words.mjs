// Splits a shell command into simple commands and words for guard.mjs. It knows quotes, backslashes
// and separators, and nothing about variables, so `d=docker; $d info` still gets past it.

/** Stands in for a shell pattern character that was quoted, so it no longer counts as one. */
const QUOTED = '\u0000';
const PATTERN_CHARS = /[*?[\]{},]/g;
const maskPatterns = (text) => text.replace(PATTERN_CHARS, QUOTED);

/** Longest list one brace pattern may grow to. It stops a crafted command from hanging the hook. */
const MAX_BRACE_WORDS = 200;

/**
 * Returns a list of simple commands, each a list of words. In a word, `raw` is the text as typed,
 * `text` has its quotes and backslashes removed, and `pattern` is `text` with only the pattern
 * characters that the shell would expand. Redirects separate words, so `<file` gives `file`.
 */
export function simpleCommands(cmd) {
  const commands = [[]];
  let word = null;
  const add = (raw, text, isQuoted) => {
    word ??= { raw: '', text: '', pattern: '' };
    word.raw += raw;
    word.text += text;
    word.pattern += isQuoted ? maskPatterns(text) : text;
  };
  const endWord = () => {
    if (word) commands.at(-1).push(word);
    word = null;
  };

  for (let i = 0; i < cmd.length; i++) {
    const c = cmd[i];
    if (c === '\\') {
      const next = cmd[++i] ?? '';
      // A backslash before a line break joins the two lines.
      if (next !== '\n') add(c + next, next, true);
    } else if (c === "'") {
      const end = cmd.indexOf("'", i + 1);
      const stop = end === -1 ? cmd.length : end;
      add(cmd.slice(i, stop + 1), cmd.slice(i + 1, stop), true);
      i = stop;
    } else if (c === '"') {
      let stop = i + 1;
      while (stop < cmd.length && cmd[stop] !== '"') stop += cmd[stop] === '\\' ? 2 : 1;
      const text = cmd.slice(i + 1, stop).replace(/\\([$`"\\])/g, '$1');
      add(cmd.slice(i, stop + 1), text.replaceAll('\\\n', ''), true);
      i = stop;
    } else if (/[\s;&|()<>`]/.test(c)) {
      endWord();
      if (/[\n;&|()`]/.test(c)) commands.push([]);
    } else {
      add(c, c, false);
    }
  }
  endWord();
  return commands.filter((words) => words.length > 0);
}

/** Returns the words that a brace list such as `a.{crt,key}` stands for. */
export function expandBraces(pattern) {
  const done = [];
  const queue = [pattern];
  while (queue.length > 0 && done.length + queue.length < MAX_BRACE_WORDS) {
    const next = queue.shift();
    const list = /(?<!\$)\{([^{}]*,[^{}]*)\}/.exec(next);
    if (!list) {
      done.push(next);
      continue;
    }
    const before = next.slice(0, list.index);
    const after = next.slice(list.index + list[0].length);
    queue.push(...list[1].split(',').map((part) => before + part + after));
  }
  return [...done, ...queue];
}

/** True when a shell pattern (`*`, `?` or `[...]`) can stand for one of the names. */
export function patternMatches(pattern, names) {
  const source = pattern
    .replace(/[.+^$(){}|\\]/g, '\\$&')
    .replace(/\*+/g, '.*')
    .replace(/\?/g, '.')
    .replace(/\[!/g, '[^');
  try {
    const re = new RegExp(`^${source}$`, 'i');
    return names.some((name) => re.test(name));
  } catch {
    // Not a pattern the shell would expand either, such as a single `[`.
    return false;
  }
}
