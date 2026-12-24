// The `test` that every gameplay and touch journey uses. `production.spec.ts` keeps Playwright's own,
// because the production build has no `window.__game` to slow down.
import { test as base } from '@playwright/test';
import { throttleCpuFromEnv } from './helpers';

export { expect } from '@playwright/test';

/**
 * Playwright's `test`, with the page slowed down as `E2E_FRAME_MS` or `E2E_CPU_THROTTLE` asks. It runs
 * before each test's own set-up, so no spec can forget it.
 */
export const test = base.extend<{ slowPage: undefined }>({
  slowPage: [
    async ({ page }, use) => {
      await throttleCpuFromEnv(page);
      await use(undefined);
    },
    { auto: true },
  ],
});
