// SPDX-License-Identifier: GPL-3.0-or-later
import { addItem, expect, expectTotals, fillBudget, test } from './fixtures';

test('is installable: manifest and icons are served', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBe('/budgetAF/manifest.webmanifest');
  const manifest = await (await request.get(href ?? '')).json();
  expect(manifest).toMatchObject({ short_name: 'budgetAF', display: 'standalone', scope: './' });
  for (const icon of manifest.icons as { src: string }[]) {
    const res = await request.get(`/budgetAF/${icon.src}`);
    expect(res.ok(), icon.src).toBe(true);
  }
});

test('works offline after the first visit', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'Offline service-worker emulation is reliable in Chromium');
  await page.goto('./');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await fillBudget(page);

  await context.setOffline(true);
  await page.reload();
  await expectTotals(page, '$4,333', '$2,344', '$1,989');
  await addItem(page, 'an expense', { name: 'Phone', amount: '50' });
  await expectTotals(page, '$4,333', '$2,394', '$1,939');
  await context.setOffline(false);
});
