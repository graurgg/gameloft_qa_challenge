import { test, expect } from '@playwright/test';

/**
 * Scenario 5 — API: HTTP-level checks against the public surface of
 * play.ludigames.com. These run without a browser, so they're fast and
 * isolate "site is up" signal from "SPA renders correctly".
 *
 * What we cover and why:
 *  - Homepage 200 within a perf budget — the most basic availability gate.
 *  - sitemap.xml well-formed and lists category URLs — search-engine surface.
 *  - robots.txt present and references the sitemap — crawler contract.
 *  - manifest.json is a valid PWA manifest — "Add to Home Screen" still works.
 *  - Favicon and a category page return 200 — common silent regressions.
 */

const PERF_BUDGET_MS = 3_000;

test('homepage returns HTTP 200 within performance budget', async ({ request }) => {
  const started = Date.now();
  const res = await request.get('/');
  const elapsed = Date.now() - started;

  expect(res.status(), 'homepage must respond 200').toBe(200);
  expect(elapsed, `homepage should respond within ${PERF_BUDGET_MS}ms`).toBeLessThan(PERF_BUDGET_MS);

  const body = await res.text();
  expect(body, 'homepage HTML should reference the Ludigames title').toMatch(/Ludigames/i);
});

test('sitemap.xml is valid and contains category URLs', async ({ request }) => {
  const res = await request.get('/sitemap.xml');
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toMatch(/xml/i);

  const body = await res.text();
  expect(body).toMatch(/<urlset/);
  expect(body, 'sitemap should advertise category pages').toMatch(/<loc>https?:\/\/[^<]*\/category\/[^<]+<\/loc>/);
});

test('robots.txt is present and points at the sitemap', async ({ request }) => {
  const res = await request.get('/robots.txt');
  expect(res.status()).toBe(200);

  const body = await res.text();
  expect(body).toMatch(/User-agent:/i);
  expect(body, 'robots.txt should reference a sitemap').toMatch(/Sitemap:\s*https?:\/\/\S+sitemap\.xml/i);
});

test('PWA manifest is valid JSON with required fields', async ({ request }) => {
  const res = await request.get('/manifest.json');
  expect(res.status()).toBe(200);

  const manifest = await res.json();
  expect(manifest.name, 'manifest.name is required').toBeTruthy();
  expect(manifest.icons, 'manifest.icons is required').toBeTruthy();
  expect(Array.isArray(manifest.icons)).toBe(true);
  expect(manifest.icons.length).toBeGreaterThan(0);
  expect(manifest.start_url, 'manifest.start_url is required').toBeTruthy();
});

test('favicon and a category page both return 200', async ({ request }) => {
  const [favicon, category] = await Promise.all([
    request.get('/favicon.ico'),
    request.get('/category/action'),
  ]);

  // Some CDNs redirect favicon.ico — accept any 2xx/3xx and follow.
  expect(favicon.status(), 'favicon should be reachable').toBeLessThan(400);
  expect(category.status(), 'action category page should return 200').toBe(200);
});
