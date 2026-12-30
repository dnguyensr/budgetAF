// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, fillBudget, startBudget, test } from './fixtures';

const spending = (page: Page) => page.getByTestId('total-spending');
const later = (page: Page) => page.getByRole('button', { name: 'Later' }).click();

async function addPolicy(page: Page) {
  await page.getByRole('button', { name: 'Add an expense' }).click();
  await page.getByLabel('Category').selectOption('Insurance');
  await page.getByLabel('Name (optional)').fill('Car');
  await page.getByLabel('Price for the whole term ($)').fill('600');
  await page.getByLabel('Term starts').fill('2027-01-15');
}

test('a 4-payment policy: January to April, then nothing until July', async ({ page }) => {
  await startBudget(page);
  await addPolicy(page);
  await expect(page.getByLabel('Date of payment 4')).toHaveValue('2027-04-15');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(spending(page)).toHaveText('$100');
  await page.getByText('Actually due', { exact: true }).click();
  // From November to August.
  for (const due of [0, 0, 150, 150, 150, 150, 0, 0, 150, 150]) {
    await expect(spending(page)).toHaveText(`$${due}`);
    await later(page);
  }

  // Move the February payment to March: the next term's moves too, from August to September.
  await page.getByRole('button', { name: 'Edit Car' }).click();
  await page.getByLabel('Date of payment 2').fill('2027-03-01');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.reload();
  await page.getByText('Actually due', { exact: true }).click();
  for (const due of [0, 0, 150, 0, 300, 150, 0, 0, 150, 0, 300]) {
    await expect(spending(page)).toHaveText(`$${due}`);
    await later(page);
  }
});

test('switch the plan, then export and import it', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Same as the other download tests');
  await startBudget(page);
  await addPolicy(page);
  await page.getByLabel('Paid in').selectOption('3 payments (40/30/30)');
  await expect(page.getByTestId('payment-1')).toHaveText('$240.00');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  const text = '$600.00 every 6 months, in 3 payments';
  await expect(page.getByText(text)).toBeVisible();

  await page.getByRole('button', { name: 'Import and export' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up everything' }).click();
  const file = await (await download).path();
  expect(readFileSync(file, 'utf8')).toContain('payPlan');
  await page.getByLabel('Choose a budget file or backup').setInputFiles({
    name: 'backup.json',
    mimeType: 'application/json',
    buffer: readFileSync(file),
  });
  await page.getByRole('button', { name: 'Add to my budgets' }).click();
  await expect(page.getByRole('heading', { name: 'My budget (imported)' })).toBeVisible();
  await expect(page.getByText(text)).toBeVisible();
});

test('the plan fits a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await startBudget(page);
  await addPolicy(page);
  await page.getByLabel('Paid in').selectOption('Amounts I choose');
  const dialog = page.getByRole('dialog');
  expect(await dialog.evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
});

test('deleting a budget asks first', async ({ page }) => {
  await fillBudget(page);
  await page.getByRole('button', { name: 'Delete budget' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete “My budget”?' });
  await expect(dialog).toContainText('its 3 items');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('item-Rent')).toBeVisible();

  await page.getByRole('button', { name: 'Delete budget' }).click();
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Start a budget' })).toBeVisible();
  const undo = page.getByRole('button', { name: 'Undo' });
  await expect(undo).toBeFocused();
  await undo.click();
  await expect(page.getByTestId('item-Rent')).toBeVisible();
});
