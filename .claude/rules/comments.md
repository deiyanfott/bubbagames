---
paths:
  - '**/*.ts'
  - '**/*.tsx'
  - '**/*.mjs'
---

# Code comments

Write comments for a developer who is new to the codebase and reading it six months from now.
Follow the writing-style rules (no dashes, no semicolon-joined sentences).

## Comment the why, not the what

The code says what it does. Comments explain what the code can't:

- **Rationale**: why this approach and not the obvious one.
  `// Respawn points are never saved inside wind zones, or a gust blows the hero back into the gap.`
- **Complex logic**: a short plain-language outline before a tricky block, such as level
  feature placement or a boss's move queue.
- **Non-obvious constraints**: Phaser quirks, browser limits, privacy rules.
  Link the source: `// See docs/spec/privacy.md` or an ADR.
- **Workarounds**: what is being worked around, a link to the issue, and when it can go.

Don't comment what is already clear from good names:
`// increment counter` above `count += 1` adds nothing.

## Doc comments

- Every exported function, type and constant outside `src/scenes` gets a TSDoc comment
  (`/** ... */`): one sentence on what it is for, then anything a caller must know (units, error
  cases, side effects).
- Internal helpers only need a doc comment when their behaviour isn't obvious from the name
  and types.

## Style

- Full sentences, starting with a capital letter.
- Keep comments next to the code they describe and update them when the code changes. A wrong
  comment is worse than none.
- `TODO(owner): what and why (#issue)`. No bare TODOs.
- No commented-out code, no change logs in comments, no author names or dates.
