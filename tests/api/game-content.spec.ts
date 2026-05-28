import { test, expect, type Page } from '@playwright/test';
import { dismissConsent, waitForHydration, gameCards } from '../_support/helpers';

/**
 * Scenario 6 — Hybrid (UI-assisted HTTP sweep): a sample of homepage games
 * resolve to live, downloadable game content on the game CDN.
 *
 * Why: `play.ludigames.com/game.html?pID=<anything>` is a SPA shell — it
 * returns the same 200 response for valid and bogus pIDs alike, so an HTTP
 * sweep at that layer proves nothing. The real game payload lives at
 * `cdn.ludigames.com/h5/<slug>/`, and the pID→slug mapping is computed
 * client-side by the SPA bundle (no public data API to query). So we open
 * the homepage once, resolve a sample of pIDs to their CDN embed URLs via
 * the SPA, and then HTTP-check those URLs. The control request below
 * (a deliberately bogus slug → 404) is what makes the 200s mean something.
 *
 * This is the "dead game" canary — it catches games whose CDN bundle was
 * removed or never deployed, which a UI smoke test against one game might
 * miss.
 */

const SAMPLE_SIZE = 3;

async function resolveEmbedUrl(page: Page, detailHref: string): Promise<string> {
  await page.goto(detailHref);
  await dismissConsent(page);
  await expect
    .poll(async () => await page.locator('iframe#game-frame').getAttribute('src'), {
      timeout: 15_000,
      message: `embed src for ${detailHref} should resolve to cdn.ludigames.com/h5`,
    })
    .toMatch(/cdn\.ludigames\.com\/h5\//);
  return (await page.locator('iframe#game-frame').getAttribute('src')) ?? '';
}

test('a sample of homepage games resolve to live game content on the CDN', async ({ page, request }) => {
  await page.goto('/');
  await dismissConsent(page);
  await waitForHydration(page);

  const detailHrefs = await gameCards(page).evaluateAll((els) =>
    els.map((e) => (e as HTMLAnchorElement).href)
  );
  const sample = [...new Set(detailHrefs)].slice(0, SAMPLE_SIZE);
  expect(sample.length, 'expected enough game cards on the homepage to sample').toBeGreaterThanOrEqual(SAMPLE_SIZE);

  // Resolve pID → CDN embed URL via the SPA.
  const embedUrls: string[] = [];
  for (const href of sample) {
    embedUrls.push(await resolveEmbedUrl(page, href));
  }

  // Each resolved game must serve real HTML at the CDN, not 404 or fail.
  for (const url of embedUrls) {
    const res = await request.get(url);
    expect(res.status(), `game embed ${url} should be reachable`).toBe(200);
    expect(res.headers()['content-type'] ?? '').toMatch(/html/i);
  }

  // Control: a non-existent slug must 404. Without this, the 200s above
  // could be a CDN that 200s for everything — and the sweep would be a no-op.
  const bogus = await request.get('https://cdn.ludigames.com/h5/this-game-does-not-exist-xyz/');
  expect(bogus.status(), 'a clearly-bogus game slug should 404 (control)').toBe(404);
});
