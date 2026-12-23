import { defineConfig, devices } from '@playwright/test';

// End-to-end journeys (.claude/rules/testing.md). Gameplay journeys run against the dev server,
// which exposes window.__game for checks. The production checks run against the real build,
// served with the same public/_headers rules Cloudflare applies. On CI each shard writes a blob
// report that the e2e gate job merges into one HTML report (ADR 0011).
const DEV_PORT = 5173;
const PROD_PORT = 4173;

// Locally you can point at an installed Chrome instead of downloading Playwright's browser.
const executablePath = process.env.E2E_CHROME;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  // On so that CI shards split by test, not by file. The shard weights in ci.yml balance their run
  // times. workers: 1 keeps one test at a time on each runner, so the timing margins hold. Every journey must stand alone, because
  // tests in a file can land on different shards (docs/decisions/0011-parallel-ci-tests.md).
  fullyParallel: true,
  workers: 1,
  // A committed test.only would leave every other journey out of a green run.
  forbidOnly: !!process.env.CI,
  // Keeps commit names, emails and the diff out of the reports that CI uploads.
  captureGitInfo: { commit: false, diff: false },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['blob']] : 'list',
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 960, height: 540 },
    launchOptions: executablePath ? { executablePath } : {},
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'gameplay',
      testIgnore: /(production|diag|touch[\w-]*)\.spec\.ts/,
      use: { baseURL: `http://localhost:${DEV_PORT}` },
    },
    // A phone in touch mode, held upright (the game turns itself sideways) and held sideways.
    {
      name: 'phone-portrait',
      testMatch: /(diag|touch[\w-]*)\.spec\.ts/,
      use: {
        baseURL: `http://localhost:${DEV_PORT}`,
        viewport: { width: 390, height: 844 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'phone-landscape',
      testMatch: /(diag|touch[\w-]*)\.spec\.ts/,
      use: {
        baseURL: `http://localhost:${DEV_PORT}`,
        viewport: { width: 844, height: 390 },
        hasTouch: true,
        isMobile: true,
      },
    },
    {
      name: 'production',
      testMatch: /production\.spec\.ts/,
      use: { baseURL: `http://localhost:${PROD_PORT}` },
    },
  ],
  webServer: [
    {
      command: `pnpm exec vite --port ${DEV_PORT} --strictPort`,
      port: DEV_PORT,
      reuseExistingServer: !process.env.CI,
    },
    {
      command: `pnpm build && node tests/e2e/serve-dist.mjs ${PROD_PORT}`,
      port: PROD_PORT,
      // Never reuse: a leftover server would skip the build and serve a stale dist/. A leftover
      // fails the run with port in use instead.
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
