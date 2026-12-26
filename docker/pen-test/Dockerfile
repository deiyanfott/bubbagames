# Pen-test container: the production build, its local server and Chromium, isolated from the
# host. pen-tester runs every probe inside it (see .claude/agents/pen-tester.md). Agents also run
# the browser journeys in it (ADR 0015).
#
# Build from the repo root:
#   docker build -f docker/pen-test/Dockerfile -t bubbagames-pentest .
#
# The tag must equal the locked @playwright/test version so its Chromium is the one the tests
# expect. pnpm check:docker fails CI when it doesn't. The digest fixes the exact image, because a tag can
# be pointed at another one. With both, only the digest counts, so change them together.
FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199

# pnpm is installed globally at the packageManager version in package.json (checked by pnpm
# check:docker). One pinned install at build time works on whatever Node the base image ships,
# with or without Corepack, and the run needs no network.
RUN npm install --global pnpm@11.29.1

# The image's non-root user. Nothing runs as root after this line.
USER pwuser
WORKDIR /home/pwuser/app

# Install first, so a source change does not refetch dependencies.
COPY --chown=pwuser:pwuser package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile --ignore-scripts

# The source is copied into the image, not mounted, so the container never sees the host's
# files at run time. .dockerignore is an allow list that keeps everything else out.
COPY --chown=pwuser:pwuser . .
# This step runs the branch's own code, so it gets no network.
RUN --network=none pnpm build

# The clean-up command deletes only images that carry this label.
LABEL bubbagames=pentest

# Every run passes its own command.
CMD ["bash"]
