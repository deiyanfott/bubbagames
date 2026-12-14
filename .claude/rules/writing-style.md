# Writing style

Applies to everything a person reads: docs, code comments, commit messages, PR descriptions,
UI text, error messages and agent reports. The goal is writing that reads like a careful
developer wrote it.

## Punctuation

- Never use em dashes (U+2014) or en dashes (U+2013). Use a full stop, a comma, a colon or
  brackets instead. For ranges write "to" ("5 to 10 minutes"). A hook blocks both characters.
- Don't join two sentences with a semicolon. Write two sentences. Semicolons in code are fine.
- Plain hyphens are fine in compound words ("read-only") and Markdown list markers. Don't use a
  spaced hyphen (" - ") as a dash either.
- No exclamation marks in docs or code comments.

## Words

- Plain, specific words. Say what the thing does.
- Avoid these: delve, leverage, utilise, robust, seamless, comprehensive, cutting-edge,
  game-changer, streamline, empower, unlock, elevate, holistic, synergy, paradigm, tapestry,
  realm, crucial, pivotal, vital, ensure (when "make sure" or nothing will do), facilitate.
- Avoid stock phrases: "It's worth noting", "It's important to note", "In conclusion",
  "In today's world", "Let's dive in", "Whether you're X or Y", "not only X but also Y",
  "This ensures that", "Here's the thing".
- No hedging stacks ("may potentially", "could possibly"). Say it or don't.
- No marketing tone in technical docs.

## Shape

- Short paragraphs. Lead with the point.
- Use lists only for real lists or steps. Don't turn every paragraph into bullets.
- Bold only for words the reader must not miss, at most a few per page.
- No emojis in code, comments, commits or docs.
- Headings describe content ("Polling limits"), not tease it ("Why this matters").
- Don't end with a summary that repeats the section.

## Spelling

- Prose in Australian English (normalise, colour, licence as a noun).
- Code identifiers follow the API or library they touch (`color` in React Native styles).
