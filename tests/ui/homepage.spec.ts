import { test, expect } from '@playwright/test';
import { dismissConsent, waitForHydration, gameCards } from '../_support/helpers';

/**
 * Scenario 1 — UI: Homepage hydrates, the page title is correct, and a
 * healthy number of real (image-loaded) game cards are present.
 *
 * Why: This is the single most user-visible page. If the SPA fails to
 * hydrate or no game cards render, the entire portal is effectively broken.
 * Doubles as a smoke test for the JS bundles.
 */
test('homepage hydrates and renders many real game cards', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await waitForHydration(page);

  await expect(page).toHaveTitle(/Ludigames/i);

  // Real cards = anchors that have actually mounted an <img> child. The home
  // rail is lazy-loaded, so we scroll to nudge a few more into view before
  // counting.
  await page.mouse.wheel(0, 1500);
  const cards = gameCards(page);
  await expect(cards.first()).toBeVisible({ timeout: 15_000 });

  const count = await cards.count();
  expect(count, 'expected several image-loaded game cards on the homepage').toBeGreaterThanOrEqual(5);

  // Sanity-check the first real card has a populated thumbnail src.
  const firstThumbSrc = await cards.first().locator('img').first().getAttribute('src');
  expect(firstThumbSrc).toBeTruthy();
});
