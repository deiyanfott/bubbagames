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

/**
 * True for a command with a heredoc, a comment, `${...}`, `$'...'` or `$"..."`. The shell may end a
 * string in it earlier or later than `simpleCommands` does.
 */
export function isHardToRead(cmd) {
  return (
    /<<|\$['"{]/.test(cmd) ||
    simpleCommands(cmd)
      .flat()
      .some((word) => word.raw.startsWith('#'))
  );
}

const TEXT_PROGRAMS = ['grep', 'egrep', 'fgrep', 'rg', 'git', 'gh'];

/** The name of a program without its folder, in lower case, because a Mac ignores case in file names. */
export const baseName = (text) => text.slice(text.lastIndexOf('/') + 1).toLowerCase();

const SHELL_KEYWORDS = /^(if|then|elif|else|while|until|do|time|!|\{)$/;

/** The program that a simple command starts, after shell keywords and any `NAME=value`. */
export function programOf(words) {
  const isBefore = (word) => SHELL_KEYWORDS.test(word.raw) || /^\w+=/.test(word.text);
  return baseName(words.find((word) => !isBefore(word))?.text ?? '');
}

/** True when the words after the program are something to search for or a message, not a command. */
export const takesText = (words) => TEXT_PROGRAMS.includes(programOf(words));

/** How deep substitutions inside each other are followed. It stops a crafted command from taking long. */
const MAX_NESTING = 5;

/**
 * The text with each substitution written as `x`, and without redirects that hold `&` or `|`.
 * `simpleCommands` splits there, and the words after it would lose their program:
 * `git -C $(pwd) push -f`, `nikto 2>&1 -h example.com`.
 */
function withOuterCommandsWhole(text) {
  let whole = text.replace(/\d?[<>]&(\d+|-)?|&>>?|>\|/g, ' ');
  for (let i = 0; i < MAX_NESTING; i++) whole = whole.replace(/[$<>]?\([^()]*\)|`[^`]*`/g, 'x');
  return whole;
}

/** True when the word holds a substitution that the shell runs: not in single quotes, and not escaped. */
function runsSubstitution(raw) {
  // Reads quotes from left to right, because in "it's $(date)" the apostrophe opens nothing.
  const live = raw.replace(/\\[^]|'[^']*'|"(?:\\[^]|[^"\\])*"/g, (part) =>
    part.startsWith('"') ? part.replace(/\\[^]/g, '') : '',
  );
  return /\$\(|`/.test(live);
}

/**
 * Returns every simple command in the text, also those inside a quoted word, such as in `bash -c "..."`
 * or `echo "..." | sh`. For a program that takes text, a quoted word counts only when it holds a
 * substitution, which the shell runs. A command can come back twice, read in two ways.
 */
export function allCommands(cmd) {
  const isHard = isHardToRead(cmd);
  // The number of a redirect is no word: without this, `nmap -h 2>&1` reads as `-h` with the value 2.
  const plain = cmd.replace(/(^|\s)\d{1,2}(?=[<>])/g, '$1');
  // An apostrophe in a comment can make the lines after it look quoted, so each line is also read alone.
  const lines = isHard && plain.includes('\n') ? plain.split('\n') : [];
  const texts = [plain, ...lines];
  const queue = [...new Set([...texts, ...texts.map(withOuterCommandsWhole)])];
  const found = [];
  while (queue.length > 0) {
    for (const words of simpleCommands(queue.pop())) {
      found.push(words);
      const isText = takesText(words);
      for (const { raw, text } of words) {
        // In a command that is hard to read the quotes can be misread, so any substitution counts.
        const isRun = !isText || (isHard ? /\$\(|`/.test(raw) : runsSubstitution(raw));
        // The text is always shorter than the quoted word it came from, so this ends.
        if (/\s/.test(text) && isRun) queue.push(text);
      }
    }
  }
  return found;
}

/**
 * Returns the words that a brace list such as `a.{crt,key}` stands for, or null when there are too
 * many to check.
 */
export function expandBraces(pattern) {
  const done = [];
  const queue = [pattern];
  while (queue.length > 0) {
    if (done.length + queue.length > MAX_BRACE_WORDS) return null;
    const next = queue.shift();
    // Looks for the comma in a second step. One pattern for both takes minutes on a crafted word.
    const list = [...next.matchAll(/(?<!\$)\{([^{}]*)\}/g)].find((m) => m[1].includes(','));
    if (!list) {
      done.push(next);
      continue;
    }
    const before = next.slice(0, list.index);
    const after = next.slice(list.index + list[0].length);
    for (const part of list[1].split(',')) queue.push(before + part + after);
  }
  return done;
}

/** True when a shell pattern (`*`, `?` or `[...]`) can stand for one of the names. */
export function patternMatches(pattern, names) {
  const source = pattern
    // `[^x]` and `[!x]` both mean "not x", so that `^` stays as it is.
    .replace(/[.+$(){}|\\]|(?<!\[)\^/g, '\\$&')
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
