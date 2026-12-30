// SPDX-License-Identifier: GPL-3.0-or-later
import { addItem, expect, fillBudget, seriousViolations, test } from './fixtures';

test('loads at the GitHub Pages base path without errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.goto('./');
  await expect(page).toHaveTitle(/budgetAF/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('budgetAF');
  expect(errors).toEqual([]);
});

test('serves the third-party license notices', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.getByRole('link', { name: 'Third-party notices' }).getAttribute('href');
  expect(href).toBe('/budgetAF/third-party-licenses.txt');
  const res = await request.get(href ?? '');
  expect(res.ok()).toBe(true);
  expect(await res.text()).toContain('preact');
});

for (const colorScheme of ['light', 'dark'] as const) {
  test(`accessibility (axe): ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.goto('./');
    expect(await seriousViolations(page)).toEqual([]);
    await fillBudget(page);
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Delete Rent' }).click();
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Import and export' }).click();
    await page.getByRole('button', { name: 'Start over…' }).click();
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
    expect(await seriousViolations(page)).toEqual([]);
  });

  // Separate tests, because axe is slow in WebKit.
  test(`accessibility (axe): charts, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await fillBudget(page);
    await page.getByText('Charts', { exact: true }).click();
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: /Show Housing/ }).click();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test(`accessibility (axe): payment plan and deleting, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await fillBudget(page);
    await page.getByRole('button', { name: 'Delete budget' }).click();
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Keep it' }).click();
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByLabel('Category').selectOption('Insurance');
    await page.getByLabel('Fee per installment, if any ($)').fill('5');
    await page.getByLabel('Paid in').selectOption('Amounts I choose');
    expect(await seriousViolations(page)).toEqual([]);
  });

  test(`accessibility (axe): dates, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await fillBudget(page);
    await page.getByText('Actually due', { exact: true }).click();
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Edit budget' }).click();
    await page.getByLabel('Covers').selectOption('Dates I choose');
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Close' }).click();
    await page.getByRole('button', { name: 'Discard' }).click();
    await page.getByRole('button', { name: 'Edit Rent' }).click();
    await page.getByText('Amount changes (optional)').click();
    await page.getByRole('button', { name: 'Add a change' }).click();
    expect(await seriousViolations(page)).toEqual([]);
  });

  test(`accessibility (axe): full paycheck, ${colorScheme} theme`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await fillBudget(page);
    await page.getByRole('button', { name: 'Edit Pay' }).click();
    await page.getByText('Retirement and employer match (optional)').click();
    expect(await seriousViolations(page)).toEqual([]);
    await page.getByRole('button', { name: 'Enter the full paycheck instead' }).click();
    await page.getByRole('button', { name: 'Add an after-tax deduction' }).click();
    expect(await seriousViolations(page)).toEqual([]);
  });
}

test('no horizontal page scrolling at phone width', async ({ page }) => {
  const overflow = () =>
    page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
  await page.setViewportSize({ width: 360, height: 740 });
  await fillBudget(page);
  const spilling = await page
    .getByRole('button')
    .evaluateAll((all) =>
      all.filter((b) => b.scrollWidth > b.clientWidth).map((b) => b.textContent),
    );
  expect(spilling).toEqual([]);
  await addItem(page, 'expense', { name: 'W'.repeat(60), amount: '99,999,999.99' });
  expect(await overflow()).toBeLessThanOrEqual(0);
  const dialog = page.getByRole('dialog');
  await page.getByRole('button', { name: 'Add full paycheck' }).click();
  await page.getByRole('button', { name: 'Add a before-tax deduction' }).click();
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Discard' }).click();
  await page.getByRole('button', { name: 'Edit Rent' }).click();
  await page.getByLabel('How often').selectOption('Twice a month');
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
});
