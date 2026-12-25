// Tells whether a tool call has the text that guard.mjs checks. Without this, a field that Claude Code
// renames would be read as empty, and the guard would let everything through without a word (ADR 0004,
// calls the guard doesn't know).

const isText = (value) => typeof value === 'string';
const isFilledText = (value) => isText(value) && value.trim() !== '';
const isEditList = (value) =>
  Array.isArray(value) && value.length > 0 && value.every((edit) => isText(edit?.new_string));

const filled = (field) => ({ field, isValid: isFilledText, label: `"${field}"` });
const mayBeEmpty = (field) => ({ field, isValid: isText, label: `"${field}"` });

/**
 * The fields that guard.mjs reads, by tool. When Claude Code renames one, follow the order in
 * .claude/rules/claude-hooks.md. Changing only this file would let calls pass unchecked.
 */
export const CHECKED_FIELDS = new Map([
  ['Bash', [filled('command')]],
  ['Read', [filled('file_path')]],
  ['Edit', [filled('file_path'), mayBeEmpty('new_string')]],
  ['Write', [filled('file_path'), mayBeEmpty('content')]],
  [
    'MultiEdit',
    [
      filled('file_path'),
      { field: 'edits', isValid: isEditList, label: '"new_string" of every edit' },
    ],
  ],
]);

const MAX_NAMES = 10;
const MAX_NAME_CHARS = 40;

/** A name from the input, made safe to print: short, on one line, and plain characters only. */
const printable = (name) => name.slice(0, MAX_NAME_CHARS).replace(/[^\w.:-]/g, '?');

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * What is wrong with a call, or undefined when the guard can check it. The text names fields and never
 * shows their values, because a value can hold a secret.
 */
export function unknownCall(input) {
  if (!isObject(input)) return 'no tool call in the input';
  const tool = input.tool_name;
  if (!isFilledText(tool)) return 'no tool name';
  const checks = CHECKED_FIELDS.get(tool);
  if (!checks) return `unknown tool "${printable(tool)}"`;

  const fields = isObject(input.tool_input) ? input.tool_input : {};
  const missing = checks.find(({ field, isValid }) => !isValid(fields[field]));
  if (!missing) return undefined;
  const received = Object.keys(fields).slice(0, MAX_NAMES).map(printable).join(', ') || 'none';
  return `${tool} has no text in ${missing.label}, fields received: ${received}`;
}
