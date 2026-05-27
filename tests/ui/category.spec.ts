import { test, expect } from '@playwright/test';
import { dismissConsent, waitForHydration, gameCards } from '../_support/helpers';

/**
 * Scenario 3 — UI: Browsing into the Action category from the homepage
 * navigates to the category page, sets the correct page title, and lists
 * action games.
 *
 * Why: Category browsing is one of the three discovery paths users rely on
 * (alongside curated rails and search). The categories grid is the most
 * deterministic entry point. A broken category page would silently kill
 * a major navigation flow.
 */
test('clicking the Action category from the homepage opens the category page with games', async ({ page }) => {
  await page.goto('/');
  await dismissConsent(page);
  await waitForHydration(page);

  const actionLink = page.getByRole('link', { name: 'Action games', exact: true }).first();
  await expect(actionLink).toBeVisible({ timeout: 15_000 });

  const href = await actionLink.getAttribute('href');
  expect(href, 'Action games link should target the category page').toMatch(/\/category\.html\?catId=\d+/);

  await actionLink.click();
  await page.waitForURL(/\/category\.html\?catId=\d+/, { timeout: 15_000 });

  await expect(page).toHaveTitle(/Action Games \| Category Page/i);

  // Category page must list game cards (the whole point of the page).
  const cards = gameCards(page);
  await expect(cards.first()).toBeVisible({ timeout: 15_000 });
  expect(await cards.count()).toBeGreaterThanOrEqual(3);
});
