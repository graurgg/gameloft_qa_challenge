import { test, expect } from '@playwright/test';
import { dismissConsent, waitForHydration, gameCards } from '../_support/helpers';

/**
 * Scenario 2 — UI: Clicking a real game card on the homepage opens its
 * detail page and the game-embed iframe is wired up so the user can
 * actually play.
 *
 * Why: This is the core conversion flow of the portal — homepage → detail →
 * play. If detail pages 404 or the embed iframe is missing, the portal
 * loses its primary purpose. We assert structure (URL pattern, page title,
 * iframe presence) rather than a specific game name because the homepage
 * rotation changes.
 */
test('opening a game from the homepage shows its detail page with playable iframe', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await waitForHydration(page);

  const card = gameCards(page).first();
  await expect(card).toBeVisible({ timeout: 15_000 });

  const href = await card.getAttribute('href');
  expect(href, 'card must link to a game detail page').toMatch(/\/game\.html\?pID=\d+/);

  await card.click();
  await page.waitForURL(/\/game\.html\?pID=\d+/, { timeout: 15_000 });

  // The SPA sets a distinct title on the detail page.
  await expect(page).toHaveTitle(/Game Page/i);

  // The game embed iframe must be present (id is fixed by the SPA).
  await expect(page.locator('iframe#game-frame')).toHaveCount(1);
});
