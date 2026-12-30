// SPDX-License-Identifier: GPL-3.0-or-later
import {
  addItem,
  expect,
  expectTotals,
  fillBudget,
  FIXED_TIME,
  startBudget,
  test,
} from './fixtures';

test('from a first visit to all three snapshots', async ({ page }) => {
  await fillBudget(page);
  await expectTotals(page, '$4,333', '$2,344', '$1,989');
  await page.getByText('Weekly', { exact: true }).click();
  await expectTotals(page, '$1,000', '$541', '$459');
  await page.getByText('Annual', { exact: true }).click();
  await expectTotals(page, '$52,000', '$28,126', '$23,874');
});

test('edit, delete, undo, and everything survives a reload', async ({ page }) => {
  await fillBudget(page);
  await page.getByRole('button', { name: 'Edit Rent' }).click();
  await page.getByLabel('Amount ($)').fill('1900');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await page.getByRole('button', { name: 'Delete Groceries' }).click();
  await expectTotals(page, '$4,333', '$1,900', '$2,433');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expectTotals(page, '$4,333', '$2,444', '$1,889');
  await page.reload();
  await expectTotals(page, '$4,333', '$2,444', '$1,889');
});

test('two open tabs stay in step', async ({ page, context }) => {
  await startBudget(page);
  const other = await context.newPage();
  await other.clock.setFixedTime(FIXED_TIME);
  await other.goto('./');
  await addItem(page, 'an expense', { name: 'Rent', amount: '1800' });
  await expectTotals(other, '$0', '$1,800', '$1,800');
  await addItem(other, 'income', { name: 'Pay', amount: '3000', often: 'Every month' });
  await expectTotals(page, '$3,000', '$1,800', '$1,200');
});

test('several budgets', async ({ page }) => {
  await fillBudget(page);
  await page.getByRole('button', { name: 'Duplicate' }).click();
  await page.getByRole('button', { name: 'Delete Rent' }).click();
  await expectTotals(page, '$4,333', '$544', '$3,790');
  await page.getByLabel('Budget', { exact: true }).selectOption('My budget');
  await expectTotals(page, '$4,333', '$2,344', '$1,989');
});

test('keyboard only: add an expense and delete it', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit skips buttons on Tab unless the OS setting is on');
  await startBudget(page);
  const tabTo = async (name: string) => {
    const target = page.getByRole('button', { name, exact: true });
    for (let i = 0; i < 30; i++) {
      if (await target.evaluate((el) => el === document.activeElement)) return;
      await page.keyboard.press('Tab');
    }
    throw new Error(`Never reached "${name}" with Tab`);
  };
  await tabTo('Add an expense');
  await page.keyboard.press('Enter');
  // Focus starts on Close, the dialog's first button.
  await page.keyboard.press('Tab');
  await page.keyboard.type('Housing');
  await expect(page.getByLabel('Category')).toHaveValue('housing');
  await page.keyboard.press('Tab');
  // No name: it takes the category's.
  await page.keyboard.press('Tab');
  await page.keyboard.type('1800');
  await page.keyboard.press('Enter');
  await expectTotals(page, '$0', '$1,800', '$1,800');
  await tabTo('Delete Housing');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('item-Housing')).toBeVisible();
});

test('works when the browser blocks storage', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get: () => {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });
  await startBudget(page);
  await expect(page.getByText(/isn't letting budgetAF save/)).toBeVisible();
  await addItem(page, 'an expense', { name: 'Rent', amount: '1800' });
  await expectTotals(page, '$0', '$1,800', '$1,800');
});

test('on a small phone, submitting with mistakes scrolls back to the first one', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await startBudget(page);
  await page.getByRole('button', { name: 'Add an expense' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true }).click();
  const category = page.getByLabel('Category');
  await expect(category).toBeFocused();
  await expect(category).toBeInViewport();
});
