import { defineConfig, devices } from '@playwright/test';

// End-to-end journeys (.claude/rules/testing.md). Gameplay journeys run against the dev server,
// which exposes window.__game for checks. The production checks run against the real build,
// served with the same public/_headers rules Cloudflare applies.
const DEV_PORT = 5173;
const PROD_PORT = 4173;

// Locally you can point at an installed Chrome instead of downloading Playwright's browser.
const executablePath = process.env.E2E_CHROME;

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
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
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
});
