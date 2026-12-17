import { expect, test } from '@playwright/test';

// Temporary: proves a failing shard fails the e2e gate and leaves a merged report (ADR 0011).
// Removed in the next commit.
test('a deliberate failure for the CI gate check', () => {
  expect(1).toBe(2);
});
