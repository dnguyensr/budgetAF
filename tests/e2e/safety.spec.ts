// SPDX-License-Identifier: GPL-3.0-or-later
/** The ways a budget could get lost, and what stops each one. */
import type { Page } from '@playwright/test';
import {
  addItem,
  expect,
  expectTotals,
  fillBudget,
  FIXED_TIME,
  seriousViolations,
  startBudget,
  test,
} from './fixtures';

const KEY = 'budgetaf:state';
const saved = (page: Page) => page.evaluate((key) => localStorage.getItem(key), KEY);

async function secondTab(page: Page) {
  const other = await page.context().newPage();
  await other.clock.setFixedTime(FIXED_TIME);
  await other.goto('./');
  return other;
}

test('a half-filled form is not thrown away by Escape', async ({ page }) => {
  await startBudget(page);
  await page.getByRole('button', { name: 'Add full paycheck' }).click();
  const form = page.getByRole('dialog', { name: 'Add full paycheck' });
  const question = page.getByRole('dialog', { name: 'Discard your changes?' });
  await form.getByLabel('Gross pay ($)').fill('5000');
  // Browsers may ignore a page that blocks Escape twice in a row.
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape');
    await expect(question).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(question).toBeHidden();
    await expect(form.getByLabel('Gross pay ($)')).toHaveValue('5000');
  }
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(question).toBeVisible();
  expect(await seriousViolations(page)).toEqual([]);
  await question.getByRole('button', { name: 'Discard' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button', { name: 'Add full paycheck' }).click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a tab left open on an old version does not overwrite newer data', async ({ page }) => {
  await fillBudget(page);
  const other = await secondTab(page);
  const newer = await other.evaluate((key) => {
    const state = JSON.parse(localStorage.getItem(key) ?? '') as object;
    const text = JSON.stringify({ ...state, version: 99 });
    localStorage.setItem(key, text);
    return text;
  }, KEY);
  await expect(page.getByRole('alert')).toContainText('stopped saving');
  await page.getByRole('button', { name: 'Delete Rent' }).click();
  expect(await saved(page)).toBe(newer);
  await Promise.all([
    page.waitForEvent('load'),
    page.getByRole('button', { name: 'Reload' }).click(),
  ]);
  await expect(page.getByRole('alert')).toContainText('stopped saving');
  expect(await saved(page)).toBe(newer);
});

test('two tabs on different budgets do not mix them up', async ({ page }) => {
  await fillBudget(page);
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await expect(page.getByRole('heading', { name: 'My budget (copy)' })).toBeVisible();
  await page.getByRole('button', { name: 'Add expense' }).click();
  const form = page.getByRole('dialog');
  await form.getByLabel('Category').selectOption('Housing');
  await form.getByLabel('Amount ($)').fill('100');

  const other = await secondTab(page);
  await other.getByLabel('Budget', { exact: true }).selectOption('My budget');
  await addItem(other, 'expense', { name: 'Internet', amount: '50' });
  await expectTotals(other, '$4,333', '$2,394', '$1,940');

  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'My budget (copy)' })).toBeVisible();
  await expectTotals(page, '$4,333', '$2,444', '$1,890');
  await expectTotals(other, '$4,333', '$2,394', '$1,940');
});

test('damaged data can still be downloaded', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'Mobile WebKit does not expose downloads to Playwright');
  await page.goto('./');
  await page.evaluate((key) => localStorage.setItem(key, '{damaged'), KEY);
  await page.reload();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download the old data' }).click();
  expect((await download).suggestedFilename()).toBe('budgetaf-unreadable-2026-11-08.json');
});

test('a reminder to back up after a month, on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await fillBudget(page);
  await page.clock.setFixedTime(new Date('2026-12-08T12:00:00'));
  await page.reload();
  const reminder = page.getByText(/since your last backup/);
  await expect(reminder).toBeVisible();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Remind me later' }).click();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'My budget' })).toBeVisible();
  await expect(reminder).toBeHidden();
});
