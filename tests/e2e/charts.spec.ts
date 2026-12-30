// SPDX-License-Identifier: GPL-3.0-or-later
import { addItem, expect, expectTotals, fillBudget, startBudget, test } from './fixtures';

test('a full paycheck: enter it, reload, and go back to take-home pay', async ({ page }) => {
  await startBudget(page);
  await page.getByRole('button', { name: 'Add full paycheck' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('How often').selectOption('Every month');
  await form.getByLabel('Gross pay ($)').fill('5000');
  await form.getByLabel('Federal income tax').fill('700');
  await form.getByLabel('Retirement 401(k), 403(b)', { exact: true }).fill('500');
  await form.getByLabel(/^Employer match/).fill('250');
  await expect(form.getByTestId('take-home')).toHaveText('$3,800.00');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expectTotals(page, '$5,250', '$0', '$3,800');
  await page.reload();
  await expectTotals(page, '$5,250', '$0', '$3,800');
  await expect(page.getByTestId('total-taxes')).toHaveText('$700');
  await expect(page.getByTestId('total-saved')).toHaveText('$750');

  const include = page.getByLabel('Include paycheck deductions and employer match');
  await include.uncheck();
  await expectTotals(page, '$3,800', '$0', '$3,800');
  await include.check();

  await page.getByRole('button', { name: 'Edit Paycheck' }).click();
  await form.getByRole('button', { name: 'Enter only take-home pay instead' }).click();
  await expect(form.getByLabel('Take-home amount ($)')).toHaveValue('3,800.00');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expectTotals(page, '$4,050', '$0', '$3,800');
});

test('into a category and back, by mouse, and edit an item there', async ({ page }) => {
  await fillBudget(page);
  await addItem(page, 'savings', { name: 'Rainy day', amount: '300' });
  await page.getByText('Charts', { exact: true }).click();
  // Housing is the largest slice, so it covers the right side of the ring.
  const ring = page.locator('.pie-chart svg');
  const box = await ring.boundingBox();
  if (!box) throw new Error('The pie chart is not visible');
  await ring.click({ position: { x: box.width * 0.9, y: box.height * 0.5 } });
  await expect(page.getByRole('heading', { name: 'Housing' })).toBeVisible();
  await page.getByRole('button', { name: /Edit Rent/ }).click();
  await page.getByLabel('Amount ($)').fill('1900');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('button', { name: /Edit Rent/ })).toContainText('$1,900');
  await page.getByRole('button', { name: 'Back to all categories' }).click();
  await page.getByText('Annual', { exact: true }).click();
  await expect(page.getByRole('button', { name: /Show Housing/ })).toContainText('$22,800');
  await page.getByText('Show as a table').click();
  await expect(page.getByRole('row', { name: /Savings Out/ })).toContainText('$3,600');
});

test('into a category and back, by keyboard', async ({ page }) => {
  await fillBudget(page);
  await page.getByText('Charts', { exact: true }).click();
  await page.getByRole('button', { name: /Show Housing/ }).press('Enter');
  const back = page.getByRole('button', { name: 'Back to all categories' });
  await expect(back).toBeFocused();
  await back.press('Enter');
  await expect(page.getByRole('button', { name: /Show Housing/ })).toBeFocused();
});

test('charts fit a small phone, even with long names and big numbers', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await fillBudget(page);
  await addItem(page, 'expense', { name: 'W'.repeat(60), amount: '99,999,999.99' });
  await page.getByText('Charts', { exact: true }).click();
  await page.getByText('Show as a table').click();
  await page.getByText('Annual', { exact: true }).click();
  await page.getByRole('button', { name: /Show Housing/ }).click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test('labels around take-home pay stay apart on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await startBudget(page);
  await page.getByRole('button', { name: 'Add full paycheck' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Gross pay ($)').fill('5000');
  await form.getByLabel('Federal income tax').fill('700');
  await form.getByLabel(/^Employer match/).fill('250');
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await addItem(page, 'expense', { name: 'Bus', amount: '90', category: 'Transportation' });
  await page.getByText('Charts', { exact: true }).click();

  const takeHome = await page.locator('.flow-take-home-label').boundingBox();
  if (!takeHome) throw new Error('Take-home pay has no label');
  const labels = page.locator('.flow-label');
  await expect(labels.filter({ hasText: 'Employer match' })).toBeVisible();
  for (const label of await labels.all()) {
    const box = await label.boundingBox();
    if (!box) throw new Error('A label is not visible');
    const apart =
      box.x + box.width <= takeHome.x ||
      takeHome.x + takeHome.width <= box.x ||
      box.y + box.height <= takeHome.y ||
      takeHome.y + takeHome.height <= box.y;
    expect(apart, await label.innerText()).toBe(true);
  }
  // One line for the name, one for the amount.
  const name = await labels.filter({ hasText: 'Transportation' }).boundingBox();
  expect(name?.height).toBeLessThan(45);
});
