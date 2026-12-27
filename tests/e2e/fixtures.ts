// The `test` that every gameplay and touch journey uses. `production.spec.ts` keeps Playwright's own,
// because the production build has no `window.__game` to slow down.
import { test as base } from '@playwright/test';
import { frameTimesText, throttleCpuFromEnv } from './helpers';

export { expect } from '@playwright/test';

/**
 * Playwright's `test`, with the page slowed down as `E2E_FRAME_MS` or `E2E_CPU_THROTTLE` asks. It runs
 * before each test's own set-up, so no spec can forget it. With `E2E_FRAME_MS`, the report notes how
 * long the frames really took since the test's last page load. The log shows it too, because CI keeps
 * the report of a failed run only.
 */
export const test = base.extend<{ slowPage: undefined }>({
  slowPage: [
    async ({ page }, use, testInfo) => {
      await throttleCpuFromEnv(page);
      await use(undefined);
      const description = await frameTimesText(page);
      if (!description) return;
      testInfo.annotations.push({ type: 'frame time', description });
      process.stdout.write(`frame time: ${description} (${testInfo.title})\n`);
    },
    { auto: true },
  ],
});
