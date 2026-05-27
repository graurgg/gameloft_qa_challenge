import type { Page, Locator } from '@playwright/test';

/**
 * Ludigames uses Didomi for consent. The banner overlays the page on first
 * load and can intercept clicks during UI tests. Dismiss it if present;
 * absence is fine (e.g. when the cookie is already set in a re-run).
 */
export async function dismissConsent(page: Page): Promise<void> {
  const acceptButton = page.locator(
    '#didomi-notice-agree-button, button:has-text("Agree and close"), button:has-text("Accept")'
  );
  try {
    await acceptButton.first().click({ timeout: 5_000 });
  } catch {
    // Banner not present — fine.
  }
}

/**
 * Wait for the SPA to hydrate. The HTML shell is mostly empty; content
 * appears after the JS bundles execute. We use "at least one game card
 * anchor attached" as the hydration signal.
 */
export async function waitForHydration(page: Page): Promise<void> {
  await page.locator('a[href*="/game.html?pID="]').first().waitFor({
    state: 'attached',
    timeout: 20_000,
  });
}

/**
 * Game-card anchors that have actually rendered an `<img>` child.
 *
 * The portal lazy-loads carousel thumbnails, so most `/game.html?pID=N`
 * anchors on the homepage are placeholders without an image yet. There's
 * also a hidden `<a class="play-btn-b">Play</a>` template element that
 * matches the href pattern but isn't a real card. Filtering on `has: img`
 * cleanly excludes both.
 */
export function gameCards(page: Page): Locator {
  return page
    .locator('a[href*="/game.html?pID="]')
    .filter({ has: page.locator('img') });
}
