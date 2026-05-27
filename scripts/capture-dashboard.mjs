// Helper script to capture a screenshot of the wrapper dashboard for the README.
// Not part of the test suite. Run with: node scripts/capture-dashboard.mjs <url>
import { chromium } from '@playwright/test';

const url = process.argv[2] ?? 'http://localhost:3001/';
const out = process.argv[3] ?? 'docs/dashboard.png';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
await page.goto(url, { waitUntil: 'networkidle' });
// Wait for the summary table to populate from /summary.
await page.waitForSelector('#summary-table:not([hidden])', { timeout: 10000 }).catch(() => {});
await page.waitForTimeout(800);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
console.log('saved', out);
