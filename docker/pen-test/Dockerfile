# Pen-test container: the production build, its local server and Chromium, isolated from the
# host. pen-tester runs every probe inside it (see .claude/agents/pen-tester.md).
#
# Build from the repo root:
#   docker build -f docker/pen-test/Dockerfile -t bubbagames-pentest .
#
# The Playwright tag must match the locked @playwright/test version so its Chromium is the one
# the tests expect.
FROM mcr.microsoft.com/playwright:v1.66.0-noble

# The pnpm version pinned in package.json. Newer Node releases no longer ship Corepack, so npm
# installs it at build time and the run needs no network.
RUN npm install --global pnpm@10.28.0

# The image's non-root user. Nothing runs as root after this line.
USER pwuser
WORKDIR /home/pwuser/app

# Install first, so a source change does not refetch dependencies.
COPY --chown=pwuser:pwuser package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# The source is copied into the image, not mounted, so the container never sees the host's
# files at run time. .dockerignore keeps secrets, git data and host build output out.
COPY --chown=pwuser:pwuser . .
RUN pnpm build

CMD ["node", "tests/e2e/serve-dist.mjs", "4173"]
