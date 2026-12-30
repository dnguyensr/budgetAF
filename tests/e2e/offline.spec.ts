// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, test } from './fixtures';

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
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('budgetAF');
  await page.getByRole('button', { name: /^Theme: System/ }).click();
  await expect(page.getByRole('button', { name: /^Theme: Light/ })).toBeVisible();
  await context.setOffline(false);
});
