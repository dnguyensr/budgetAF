// SPDX-License-Identifier: GPL-3.0-or-later
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

/** All e2e tests run "on" this date so month-dependent views don't change results over time. */
export const FIXED_TIME = new Date('2026-11-08T12:00:00');

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(FIXED_TIME);
    await use(page);
  },
});

export { expect };

export async function startBudget(page: Page) {
  await page.goto('./');
  await page.getByRole('button', { name: 'Create budget' }).click();
}

/** Adds an item through the form. `often` is the visible choice, such as "Every 2 weeks". */
export async function addItem(
  page: Page,
  kind: 'income' | 'an expense' | 'savings',
  item: { name: string; amount: string; often?: string; category?: string },
) {
  await page.getByRole('button', { name: `Add ${kind}`, exact: true }).click();
  const form = page.getByRole('dialog');
  if (kind !== 'income') {
    const usual = kind === 'savings' ? 'Savings' : 'Housing';
    await form.getByLabel('Category').selectOption(item.category ?? usual);
  }
  await form.getByLabel('Name (optional)').fill(item.name);
  await form.getByLabel(/mount \(\$\)/).fill(item.amount);
  if (item.often) await form.getByLabel('How often').selectOption(item.often);
  await form.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(form).toBeHidden();
}

export async function fillBudget(page: Page) {
  await startBudget(page);
  await addItem(page, 'income', { name: 'Pay', amount: '2000', often: 'Every 2 weeks' });
  await addItem(page, 'an expense', { name: 'Rent', amount: '1,800' });
  await addItem(page, 'an expense', {
    name: 'Groceries',
    amount: '125.50',
    often: 'Every week',
    category: 'Groceries',
  });
}

export async function expectTotals(page: Page, income: string, spending: string, left: string) {
  await expect(page.getByTestId('total-income')).toHaveText(income);
  await expect(page.getByTestId('total-spending')).toHaveText(spending);
  await expect(page.getByTestId('total-left')).toHaveText(left);
}

/**
 * Serious/critical axe violations on the page. Skipped on Firefox: Playwright's Firefox build
 * crashes intermittently while axe runs after a modal <dialog> has been used. axe checks the
 * DOM and ARIA tree, which doesn't differ by engine, so Chromium and WebKit cover it.
 */
export async function seriousViolations(page: Page) {
  if (page.context().browser()?.browserType().name() === 'firefox') {
    test.info().annotations.push({
      type: 'axe-skipped',
      description: 'axe runs on Chromium and WebKit only (Playwright Firefox crash)',
    });
    return [];
  }
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
