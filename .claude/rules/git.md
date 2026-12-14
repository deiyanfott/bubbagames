# Git and pull requests

## Commit messages: Conventional Commits 1.0.0

```
<type>(<scope>): <description>

<body: why the change was made, wrapped at 72 characters>

<footers>
```

- Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `style`, `revert`.
- Scopes: `game` (scenes, rules of play), `levels` (maps, level generation, bosses), `art`, `audio`,
  `ui` (menus, HUD), `controls` (keyboard and touch), `save`, `deploy` (Cloudflare, headers),
  `claude` (agents, skills, hooks, rules), `deps`, `docs`.
- Description: imperative, lower case, no full stop, 72 characters or fewer
  (`feat(levels): add Coral Reef map`).
- Body explains why, not what. The diff shows what.
- Breaking changes: `!` after the type or scope, or a `BREAKING CHANGE:` footer.
- Writing-style rules apply: no dashes, no semicolon-joined sentences.
- No AI attribution in commits or PRs: no `Co-Authored-By` or `Claude-Session` trailers and no
  "Generated with Claude Code" line. `.claude/settings.json` turns them off (`attribution`).

## Branches and PRs

- Branch names: `<type>/<short-description>`, e.g. `feat/coral-reef`.
- One logical change per PR. Run `/review` before asking for a merge.
- PRs are squash merged. The PR title becomes the commit on `main`, so it follows the same
  Conventional Commits format (CI checks it). Dependabot's generated titles are exempt.
- PR description: what changed, why, how it was tested, and anything the reviewer should check.
- Never force-push to `main`. Never rewrite history someone else has pulled.
