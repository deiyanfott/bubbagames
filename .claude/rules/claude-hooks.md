---
paths:
  - '.claude/hooks/**'
---

# Changing the hooks

`guard.mjs` checks every Read, Edit, Write, MultiEdit and Bash call. When it is broken, all of those are
blocked, also the edit that would repair it (ADR 0004, amendment on a broken guard).

- Every single edit must leave `guard.mjs` and the files it imports loadable. Add the new export first,
  then use it, then remove the old one. Never rename in one step across two files.
- Try a larger change in a scratchpad copy of the folder first. This must exit with 0. It proves that the
  guard loads, not that it is right:
  `echo '{"tool_name":"Bash","tool_input":{"command":"echo hello"}}' | node <copy>/guard.mjs`
- If the guard breaks, or says it doesn't know this kind of call, stop and give the user the message. Only
  the user gets it working again. Don't try other tools.
- When Claude Code renames a field, change it in `tool-input.mjs` and where `guard.mjs` reads it. Changing
  only the first lets calls pass unchecked (ADR 0004, amendment on calls the guard doesn't know).
- Nothing that the guard on `main` blocks may pass after a change, unless ADR 0004 names it.
