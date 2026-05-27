import { test, expect } from '@playwright/test';
import { dismissConsent } from '../_support/helpers';

/**
 * Scenario 4 — UI: The search page loads, the search input is visible, and
 * the user can type into it.
 *
 * Why: Search is one of the primary discovery paths on a portal with
 * hundreds of games. A broken search page directly blocks users from
 * finding what they came for. We assert input visibility and acceptance —
 * not the rendered result set, which depends on merchandising data we
 * don't control.
 */
test('search page renders an input that accepts user text', async ({ page }) => {
  await page.goto('/search.html');
  await dismissConsent(page);

  await expect(page).toHaveTitle(/Search Page/i);

  // The visible search box — placeholder is "Enter game name" in the live UI.
  const searchInput = page.locator('input[placeholder*="game" i], input[type="search"]').first();
  await expect(searchInput).toBeVisible({ timeout: 15_000 });

  await searchInput.fill('puzzle');
  await expect(searchInput).toHaveValue('puzzle');
});
