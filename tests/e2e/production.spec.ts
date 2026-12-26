import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// The production build, served with the public/_headers rules Cloudflare applies.

/** The whole policy in `public/_headers`, so that loosening any part of it fails a journey. */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
  'upgrade-insecure-requests',
];

/**
 * The security headers our test server puts on every response, 404s included. Three tests below
 * check them. What is known about Cloudflare and a 404 is in docs/spec/deployment.md, Security headers.
 */
function expectSecurityHeaders(h: Record<string, string>) {
  expect(h['content-security-policy'], 'the Content-Security-Policy header').toBeDefined();
  expect(h['content-security-policy'].split('; ').sort()).toEqual([...CSP].sort());
  expect(h['cross-origin-opener-policy']).toBe('same-origin');
  expect(h['cross-origin-resource-policy']).toBe('same-origin');
  expect(h['x-frame-options']).toBe('DENY');
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBe('no-referrer');
  expect(h['permissions-policy']).toBe(
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  );
  expect(h['strict-transport-security']).toContain('max-age=31536000');
}

test('sends the security headers', async ({ request }) => {
  const res = await request.get('/');

  expect(res.status()).toBe(200);
  expectSecurityHeaders(res.headers());
});

test('sends the security headers on a missing path too', async ({ request }) => {
  const res = await request.get('/no-such-page');

  expect(res.status()).toBe(404);
  expectSecurityHeaders(res.headers());
});

test('caches hashed assets for a day and keeps the security headers', async ({ page, request }) => {
  await page.goto('/');
  const script = await page.locator('script[type="module"]').getAttribute('src');

  const res = await request.get(new URL(script ?? '', page.url()).pathname);

  expect(res.status()).toBe(200);
  expect(res.headers()['cache-control']).toBe('public, max-age=86400');
  expectSecurityHeaders(res.headers());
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

// Diagnostics (ADR 0010). The panel is the only thing the production build reads from the URL.

/** Waits for the game to draw some frames, using the page's own frame clock. */
async function waitForPageFrames(page: Page, frames = 30) {
  await page.evaluate(
    (n) =>
      new Promise<void>((resolve) => {
        let seen = 0;
        const tick = () => {
          seen += 1;
          if (seen >= n) resolve();
          else requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      }),
    frames,
  );
}

test('is quiet without ?diag=1: no panel and no game console output', async ({ page }) => {
  const output: string[] = [];
  page.on('console', (m) => {
    if (['info', 'log', 'debug'].includes(m.type())) output.push(`${m.type()}: ${m.text()}`);
  });

  await page.goto('/');
  await expect(page.locator('canvas')).toBeVisible();
  await waitForPageFrames(page);

  // Matter.js, inside Phaser, prints one console.info banner at boot. It is not from the game.
  const fromGame = output.filter((line) => !/matter/i.test(line));
  expect(fromGame).toEqual([]);
  expect(output.length).toBeLessThanOrEqual(1);
  await expect(page.locator('.diag-panel')).toHaveCount(0);
  expect(await page.evaluate(() => '__log' in window)).toBe(false);
});

test('?diag=1 shows the panel with no network request and no policy violation', async ({
  page,
}) => {
  const violations: string[] = [];
  const output: string[] = [];
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (e) => {
      (window as unknown as { __csp: string[] }).__csp.push(e.violatedDirective);
    });
    (window as unknown as { __csp: string[] }).__csp = [];
  });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') violations.push(m.text());
    if (['info', 'log', 'debug'].includes(m.type())) output.push(`${m.type()}: ${m.text()}`);
  });
  await page.goto('/?diag=1');
  await expect(page.locator('canvas')).toBeVisible();
  const panel = page.locator('.diag-panel');
  await expect(panel).toBeVisible();
  await expect(panel).toContainText('DIAG');
  const requests: string[] = [];
  page.on('request', (r) => requests.push(r.url()));

  // The panel rewrites itself every 500 ms, so a changed "up" time shows the timer is running.
  const first = await panel.textContent();
  await expect.poll(async () => panel.textContent(), { timeout: 5000 }).not.toBe(first);
  await page.mouse.click(480, 270);
  await page.mouse.click(300, 270);
  await expect.poll(async () => panel.textContent(), { timeout: 5000 }).not.toBe(first);
  await waitForPageFrames(page);

  // Matter.js, inside Phaser, prints one console.info banner at boot. It is not from the game.
  expect(output.filter((line) => !/matter/i.test(line))).toEqual([]);
  expect(requests).toEqual([]);
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(violations.filter((v) => /content security policy/i.test(v))).toEqual([]);
  expect(await page.evaluate(() => '__log' in window)).toBe(false);
});

test('?diag=1 keeps the panel to 24 lines of 64 characters and out of the way of touches', async ({
  page,
}) => {
  await page.goto('/?diag=1');
  const panel = page.locator('.diag-panel');
  await expect(panel).toContainText('DIAG');

  const text = (await panel.textContent()) ?? '';
  const pointerEvents = await panel.evaluate((el) => getComputedStyle(el).pointerEvents);

  const lines = text.split('\n');
  expect(lines.length).toBeLessThanOrEqual(24);
  expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(64);
  expect(pointerEvents).toBe('none');
});

for (const [name, query] of [
  ['markup', '?diag=%3Cb%3Ex%3C/b%3E'],
  ['true', '?diag=true'],
  ['0', '?diag=0'],
] as const) {
  test(`?diag=${name} shows no panel and no markup`, async ({ page }) => {
    await page.goto(`/${query}`);
    await expect(page.locator('canvas')).toBeVisible();
    await waitForPageFrames(page);

    await expect(page.locator('.diag-panel')).toHaveCount(0);
    expect(await page.locator('body b').count()).toBe(0);
    expect(await page.evaluate(() => document.body.innerHTML.includes('<b>'))).toBe(false);
  });
}

test('the built bundle holds none of the dev-only handles or URL shortcuts', () => {
  const dir = join(process.cwd(), 'dist', 'assets');
  if (!existsSync(dir)) throw new Error('dist/assets is missing. Run `pnpm build` first.');
  const files = readdirSync(dir).filter((f) => f.endsWith('.js'));
  expect(files.length, 'no .js files in dist/assets').toBeGreaterThan(0);

  // The names of the dev-only code, which Vite removes behind import.meta.env.DEV.
  const forbidden = [
    '__game',
    '__log',
    /get\(\s*["'`]log["'`]\s*\)/,
    /get\(\s*["'`](map|level|char|diff)["'`]\s*\)/,
    '?map=',
  ];
  const found: string[] = [];
  for (const file of files) {
    const text = readFileSync(join(dir, file), 'utf8');
    for (const needle of forbidden) {
      const hit = typeof needle === 'string' ? text.includes(needle) : needle.test(text);
      if (hit) found.push(`${file} contains ${String(needle)}`);
    }
  }

  expect(found, 'dev-only strings in the production bundle').toEqual([]);
});
