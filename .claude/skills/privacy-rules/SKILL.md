---
name: privacy-rules
description: What the game may store or send (only progress and key bindings in localStorage, nothing over the network). Load for any work on saving, settings, storage, network requests or new dependencies.
user-invocable: false
---

# Privacy rules

Full detail and the storage inventory: docs/spec/privacy.md. If something is not in the
inventory, it is not allowed until the architect adds it and the user approves.

**Stored, in this browser only (localStorage):**

- `bubbagames.biomebound.v2`: hero id, difficulty, cleared worlds (in first-clear order), map
  and level (null while on map select). Map `king` (King Karrot's arena) is valid only at level 6
  with all six worlds cleared. A `bubbagames.biomebound.v1` save is migrated once, then its key is
  removed. Beating King Karrot or Reset Progress erases the save.
- `bubbagames.controls.v1`: key bindings (two key codes per action)

Both are validated on load. Bad or tampered values fall back to defaults and never crash the game.

**Never:** accounts, names, emails, ages, scores tied to a person, device identifiers, location,
or anything typed during puzzles kept after the puzzle closes.

**No network requests from the game.** No analytics, ads, crash reporting, tracking, fonts or
images from other sites. The CSP in `public/_headers` blocks other origins (`connect-src 'self'`).

**Players are often children.** Anything that would need parental consent or a privacy notice
(accounts, chat, leaderboards with names) is a user decision, raised before any design work.
