// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, expectTotals, fillBudget, FIXED_TIME, startBudget, test } from './fixtures';

test('a budget of each length', async ({ page }) => {
  await startBudget(page);
  const heading = page.locator('.budget-title + p');
  for (const [covers, dates] of [
    ['A week', 'Nov 8, 2026 to Nov 14, 2026'],
    ['A month', 'Nov 1, 2026 to Nov 30, 2026'],
    ['A year', 'Nov 1, 2026 to Oct 31, 2027'],
    ['Several years', 'Nov 1, 2026 to Oct 31, 2028'],
  ] as const) {
    await page.getByRole('button', { name: 'New budget' }).click();
    await page.getByLabel('Budget name').fill(covers);
    await page.getByLabel('Covers').selectOption(covers);
    await page.getByRole('button', { name: 'Create budget' }).click();
    await expect(heading).toHaveText(dates);
  }
  await page.getByRole('button', { name: 'Edit budget' }).click();
  await page.getByLabel('Covers').selectOption('Dates I choose');
  await page.getByLabel('First date').fill('2026-11-10');
  await page.getByLabel('Last date').fill('2027-02-05');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(heading).toHaveText('Nov 10, 2026 to Feb 5, 2027');
  await page.reload();
  await expect(heading).toHaveText('Nov 10, 2026 to Feb 5, 2027');
});

test('what is due, and "only from today on" losing a day overnight', async ({ page }) => {
  // Pay is due from Nov 8 every 2 weeks, groceries from Nov 8 every week, rent on the 8th.
  await fillBudget(page);
  await page.getByText('Actually due', { exact: true }).click();
  await expect(page.getByTestId('due-dates')).toHaveText('Nov 1, 2026 to Nov 30, 2026');
  await expectTotals(page, '$4,000', '$2,302', '$1,698');
  await page.getByRole('button', { name: 'Later' }).click();
  await expect(page.getByTestId('due-dates')).toHaveText('Dec 1, 2026 to Dec 31, 2026');

  await page.getByRole('button', { name: 'Edit budget' }).click();
  await page.getByLabel('Count', { exact: true }).selectOption('Only from today on');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Earlier' }).click();
  await expect(page.getByTestId('due-dates')).toHaveText('Nov 8, 2026 to Nov 30, 2026');
  await expectTotals(page, '$4,000', '$2,302', '$1,698');

  await page.clock.setFixedTime(new Date(FIXED_TIME.getTime() + 86_400_000));
  await page.reload();
  await page.getByText('Actually due', { exact: true }).click();
  await expect(page.getByTestId('due-dates')).toHaveText('Nov 9, 2026 to Nov 30, 2026');
  await expectTotals(page, '$2,000', '$377', '$1,624');
});

test('the dates fit a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await fillBudget(page);
  await page.getByText('Actually due', { exact: true }).click();
  await page.getByText('All dates', { exact: true }).click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Edit Rent' }).click();
  await page.getByText('Amount changes (optional)').click();
  await page.getByRole('button', { name: 'Add a change' }).click();
  const dialog = page.getByRole('dialog');
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
});
