// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, expectTotals, fillBudget, startBudget, test } from './fixtures';

const FIXTURE = join(import.meta.dirname, '../fixtures/file-v1.json');
const openFiles = (page: Page) => page.getByRole('button', { name: 'Import and export' }).click();
const pick = (page: Page, file: string | { name: string; mimeType: string; buffer: Buffer }) =>
  page.getByLabel('Choose a budget file or backup').setInputFiles(file);

test('a budget moves to another browser unchanged', async ({ page, browser, browserName }) => {
  test.skip(browserName === 'webkit', 'Mobile WebKit does not expose downloads to Playwright');
  await fillBudget(page);
  await openFiles(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Back up everything' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('budgetaf-backup-2026-11-08.json');

  const elsewhere = await browser.newContext();
  const other = await elsewhere.newPage();
  await other.goto(page.url());
  await other.getByRole('button', { name: /Import it$/ }).click();
  await pick(
    other,
    await file.path().then((path) => ({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: readFileSync(path),
    })),
  );
  await other.getByRole('button', { name: 'Add to my budgets' }).click();
  await expectTotals(other, '$4,333', '$2,344', '$1,990');
  await elsewhere.close();
});

test('exports payments a spreadsheet can read', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Mobile WebKit does not expose downloads to Playwright');
  await fillBudget(page);
  await openFiles(page);
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Payments (CSV)' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('budgetaf-my-budget-payments-2026-11-08.csv');
  const text = readFileSync(await file.path(), 'utf8');
  expect(text).toContain('2026-12-08,Expense,Housing,Rent,-1800.00');
});

test('import adds or replaces, survives a reload, and can be undone', async ({ page }) => {
  await startBudget(page);
  await openFiles(page);
  await pick(page, FIXTURE);
  await expect(page.getByText('Home (5 items)')).toBeVisible();
  await page.getByRole('button', { name: 'Add to my budgets' }).click();
  await expect(page.getByLabel('Budget', { exact: true }).getByRole('option')).toHaveText([
    'My budget',
    'Home',
    'Trip',
  ]);
  await expectTotals(page, '$4,834', '$1,800', '$3,034');
  await page.reload();
  await expectTotals(page, '$4,834', '$1,800', '$3,034');

  await openFiles(page);
  await pick(page, FIXTURE);
  await page.getByRole('button', { name: 'Replace all my budgets' }).click();
  await expect(page.getByRole('option')).toHaveText(['Home', 'Trip']);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('option')).toHaveCount(3);
});

test('a bad file changes nothing', async ({ page }) => {
  await fillBudget(page);
  await openFiles(page);
  await pick(page, {
    name: 'cards.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"app":"effectiveAF","schemaVersion":2}'),
  });
  await expect(page.getByText(/effectiveAF card backup/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add to my budgets' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expectTotals(page, '$4,333', '$2,344', '$1,990');
});

test("starting over leaves effectiveAF's data alone", async ({ page }) => {
  await fillBudget(page);
  await page.evaluate(() => localStorage.setItem('effectiveaf:state', 'cards'));
  await openFiles(page);
  await page.getByRole('button', { name: 'Start over…' }).click();
  await page.getByRole('button', { name: 'Erase everything' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Start a budget' })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('effectiveaf:state'))).toBe('cards');
});
