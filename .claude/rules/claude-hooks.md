---
paths:
  - '.claude/hooks/**'
---

# Changing the hooks

`guard.mjs` checks every Read, Edit, Write, MultiEdit and Bash call. When it is broken, all of those are
blocked, also the edit that would repair it (ADR 0004, amendment on a broken guard).

- Every single edit must leave `guard.mjs` and the files it imports loadable. Add the new export first,
  then use it, then remove the old one. Never rename in one step across two files.
- Try a larger change in a scratchpad copy of the folder first. `echo '{}' | node <copy>/guard.mjs` must
  exit with 0. That proves it loads, not that it is right.
- If the guard breaks, stop and give the user the error. Only the user repairs it. Don't try other tools.
- Nothing that the guard on `main` blocks may pass after a change, unless ADR 0004 names it.
