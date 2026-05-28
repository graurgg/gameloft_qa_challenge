import { test, expect } from '@playwright/test';
import { dismissConsent, waitForHydration, gameCards } from '../_support/helpers';

/**
 * Scenario 2 — UI: Clicking a real game card on the homepage opens its
 * detail page and the embedded game actually loads, so the user can play.
 *
 * Why: This is the core conversion flow of the portal — homepage → detail →
 * play. A detail page can render perfectly while the game silently fails to
 * load, so we don't stop at "the iframe element exists". We follow the embed
 * all the way into the cross-origin game document and assert the game's own
 * render surface mounts.
 *
 * The game is served from cdn.ludigames.com/h5/<slug>/. Some games paint a
 * <canvas>; others use a #gameframediv container with a loader. Both wrap
 * their content in #gameframediv, so that's the engine-agnostic signal that
 * the game booted. We assert structure rather than a specific game name
 * because the homepage rotation changes.
 */
test('opening a game from the homepage loads a playable game embed', async ({ page }) => {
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

  // The embed iframe must be present and point at the game CDN, not stay blank.
  const gameIframe = page.locator('iframe#game-frame');
  await expect(gameIframe).toHaveCount(1);
  await expect
    .poll(async () => await gameIframe.getAttribute('src'), {
      timeout: 15_000,
      message: 'game iframe should load the cdn.ludigames.com/h5 embed',
    })
    .toMatch(/cdn\.ludigames\.com\/h5\//);

  // Rung 3: step into the cross-origin game document and confirm its own
  // render surface has mounted — proof the game loaded, not just the page.
  await expect(
    page.frameLocator('iframe#game-frame').locator('#gameframediv')
  ).toBeVisible({ timeout: 20_000 });
});
