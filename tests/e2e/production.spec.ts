import { expect, test } from '@playwright/test';

// The production build, served with the public/_headers rules Cloudflare applies.

test('sends the security headers', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();

  expect(res.status()).toBe(200);
  expect(h['content-security-policy']).toContain("default-src 'self'");
  expect(h['content-security-policy']).toContain("script-src 'self'");
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['permissions-policy']).toContain('camera=()');
  expect(h['strict-transport-security']).toContain('max-age=31536000');
});

test('caches hashed assets for a year', async ({ page, request }) => {
  await page.goto('/');
  const script = await page.locator('script[type="module"]').getAttribute('src');

  const res = await request.get(new URL(script ?? '', page.url()).pathname);

  expect(res.headers()['cache-control']).toBe('public, max-age=31536000, immutable');
});

test('loads the game with no errors or policy violations', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text());
  });

  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await page.waitForTimeout(1500);

  expect(problems).toEqual([]);
});

test('does not expose the dev-only game handle', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();

  expect(await page.evaluate(() => '__game' in window)).toBe(false);
});
