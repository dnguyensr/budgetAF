// SPDX-License-Identifier: GPL-3.0-or-later
/** Bad input, odd names, awkward dates and too much of everything. */
import { readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
  addItem,
  expect,
  expectTotals,
  fillBudget,
  FIXED_TIME,
  startBudget,
  test,
} from './fixtures';

const add = (page: Page) =>
  page.getByRole('dialog').getByRole('button', { name: 'Add', exact: true });

/** Opens the app on a budget made here instead of through the forms. */
async function openWith(page: Page, scope: object, items: object[]) {
  const budget = { id: 'b1', name: 'Test', scope: { include: 'all', ...scope }, items };
  const state = {
    app: 'budgetaf',
    version: 1,
    budgets: [budget],
    activeBudgetId: 'b1',
    categories: [],
  };
  await page.goto('./');
  await page.evaluate(
    (text) => localStorage.setItem('budgetaf:state', text),
    JSON.stringify(state),
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Test' })).toBeVisible();
}

const bill = (id: string, name: string, schedule: object) => ({
  id,
  name,
  kind: 'expense',
  categoryId: 'housing',
  schedule: { type: 'every', unit: 'month', interval: 1, amount: 10000, ...schedule },
});

test.describe('bad input', () => {
  test('amounts that are not amounts are explained, and nothing is added', async ({ page }) => {
    await startBudget(page);
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByLabel('Category').selectOption('Housing');
    const amount = page.getByLabel('Amount ($)');
    for (const bad of ['', '0', '-5', 'abc', '1e5', '12.345', '1,00', '$', '100,000,000', 'NaN']) {
      await amount.fill(bad);
      await add(page).click();
      await expect(amount, bad).toHaveAttribute('aria-invalid', 'true');
      await expect(amount).toBeFocused();
      await expect(
        page.getByText('Enter an amount above zero, like 1,250 or 12.95.'),
      ).toBeVisible();
    }
    await amount.fill(' $99,999,999.99 ');
    await add(page).click();
    await expectTotals(page, '$0', '$100,000,000', '$100,000,000');
    await expect(page.locator('.row')).toHaveCount(1);
  });

  test('dates that make no sense are explained', async ({ page }) => {
    await startBudget(page);
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByLabel('Category').selectOption('Housing');
    await page.getByLabel('Amount ($)').fill('10');
    await page.getByLabel('Last date (optional)').fill('2026-11-07');
    await add(page).click();
    await expect(page.getByText('This is before the first date.')).toBeVisible();
    await page.getByLabel('Last date (optional)').fill('');
    await page.getByLabel('First date').fill('');
    await add(page).click();
    await expect(page.getByLabel('First date')).toHaveAttribute('aria-invalid', 'true');
    await page.getByLabel('First date').fill('2026-11-08');
    await page.getByLabel('How often').selectOption('Twice a month');
    await page.getByLabel('First day of the month').fill('0');
    await page.getByLabel('Second day').fill('32');
    await add(page).click();
    await expect(page.getByText('Enter a day from 1 to 31.')).toHaveCount(2);
  });

  test('deductions larger than the paycheck are explained', async ({ page }) => {
    await startBudget(page);
    await page.getByRole('button', { name: 'Add full paycheck' }).click();
    await page.getByLabel('Gross pay ($)').fill('1000');
    await page.getByLabel('Federal income tax').fill('1000.01');
    await add(page).click();
    await expect(page.getByText(/The deductions leave nothing to take home/)).toBeVisible();
    await page.getByLabel('Federal income tax').fill('999.99');
    await add(page).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('a double click adds one item', async ({ page }) => {
    await startBudget(page);
    await page.getByRole('button', { name: 'Add expense' }).click();
    await page.getByLabel('Category').selectOption('Housing');
    await page.getByLabel('Amount ($)').fill('10');
    await add(page).dblclick();
    await expect(page.locator('.row')).toHaveCount(1);
  });
});

test('names are only ever text', async ({ page, browserName }) => {
  const names = [
    '<img src=x onerror="window.hacked=1">',
    '=1+1',
    '👨‍👩‍👧‍👦 Família',
    'إيجار الشقة',
    '${window.hacked=1}',
  ];
  await startBudget(page);
  for (const name of names) await addItem(page, 'expense', { name, amount: '10' });
  await page.reload();
  await expect(page.locator('.row strong')).toHaveText(names);
  await page.getByText('Charts', { exact: true }).click();
  await page.getByRole('button', { name: /Show Housing/ }).click();
  for (const name of names) await expect(page.getByText(name).first()).toBeVisible();
  expect(await page.evaluate(() => 'hacked' in window)).toBe(false);

  if (browserName === 'webkit') return; // Mobile WebKit does not expose downloads to Playwright.
  await page.getByRole('button', { name: 'Import and export' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Averages (CSV)' }).click();
  const text = readFileSync(await (await download).path(), 'utf8');
  // A spreadsheet must not run it.
  expect(text).toContain(",'=1+1,");
  expect(text).toContain('👨‍👩‍👧‍👦 Família');
});

test('storage fills up partway: it says so, and catches up when there is room', async ({
  page,
}) => {
  await fillBudget(page);
  await page.evaluate(() => {
    const real = Storage.prototype.setItem.bind(localStorage);
    Storage.prototype.setItem = () => {
      throw new DOMException('Full', 'QuotaExceededError');
    };
    Object.assign(window, { makeRoom: () => (Storage.prototype.setItem = real) });
  });
  await addItem(page, 'expense', { name: 'Internet', amount: '50' });
  await expect(page.getByRole('alert')).toContainText("couldn't be saved");
  await expectTotals(page, '$4,333', '$2,394', '$1,940');
  await page.evaluate(() => (window as unknown as { makeRoom: () => void }).makeRoom());
  await page.getByRole('button', { name: 'Pause Rent' }).click();
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.reload();
  await expectTotals(page, '$4,333', '$594', '$3,740');
});

test('a budget deleted in one tab while the other is adding to it', async ({ page, context }) => {
  await fillBudget(page);
  await page.getByRole('button', { name: 'Add expense' }).click();
  await page.getByLabel('Amount ($)').fill('10');
  const other = await context.newPage();
  await other.clock.setFixedTime(FIXED_TIME);
  await other.goto('./');
  await other.getByRole('button', { name: 'Delete budget' }).click();
  await other.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Start a budget' })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Start a budget' })).toBeVisible();
});

test.describe('awkward dates', () => {
  test('the 31st and February 29', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2028-02-15T12:00:00'));
    await openWith(page, { length: 'multiYear', years: 2, start: '2028-01-01' }, [
      bill('i1', 'Monthly', { start: '2028-01-31' }),
      bill('i2', 'Leap', { start: '2028-02-29', interval: 12 }),
    ]);
    await page.getByText('Actually due', { exact: true }).click();
    await expect(page.getByTestId('item-Monthly')).toContainText('Due Feb 29, 2028');
    await expect(page.getByTestId('item-Leap')).toContainText('Due Feb 29, 2028');
    await page.getByRole('button', { name: 'Later' }).click();
    // Not the 29th: a short month doesn't move the ones after it.
    await expect(page.getByTestId('item-Monthly')).toContainText('Due Mar 31, 2028');
    await page.getByText('All dates', { exact: true }).click();
    await expect(page.getByTestId('item-Leap')).toContainText('Due Feb 29, 2028; Feb 28, 2029');
  });

  // One moment, on two dates.
  for (const [timezoneId, today, shown] of [
    ['Pacific/Kiritimati', '2026-12-01', 'Dec 1, 2026 to Nov 30, 2027'],
    ['Pacific/Pago_Pago', '2026-11-29', 'Nov 1, 2026 to Oct 31, 2027'],
  ] as const) {
    test.describe(timezoneId, () => {
      test.use({ timezoneId });
      test('goes by the date where you are', async ({ page }) => {
        await page.clock.setFixedTime(new Date('2026-11-30T10:30:00Z'));
        await startBudget(page);
        await expect(page.getByText(shown)).toBeVisible();
        await page.getByRole('button', { name: 'Add expense' }).click();
        await expect(page.getByLabel('First date')).toHaveValue(today);
      });
    });
  }

  test.describe('daylight saving time', () => {
    test.use({ timezoneId: 'America/New_York' });
    test('does not skip or repeat a day', async ({ page }) => {
      await page.clock.setFixedTime(new Date('2026-11-01T05:30:00Z'));
      await openWith(page, { length: 'month', start: '2026-11-01' }, [
        bill('i1', 'Weekly', { unit: 'week', start: '2026-10-25' }),
      ]);
      await page.getByText('Actually due', { exact: true }).click();
      await expect(page.getByTestId('item-Weekly')).toContainText(
        'Due Nov 1, 2026; Nov 8, 2026; Nov 15, 2026',
      );
      await expect(page.getByTestId('total-spending')).toHaveText('$500');
    });
  });
});

test('the largest budget still works', async ({ page }) => {
  const items = Array.from({ length: 500 }, (_, i) =>
    bill(`i${i}`, `Bill ${i}`, { unit: 'week', start: '2026-11-01' }),
  );
  await openWith(page, { length: 'multiYear', years: 5, start: '2026-11-01' }, items);
  await expect(page.getByRole('button', { name: 'Add expense' })).toBeDisabled();
  await page.getByText('Actually due', { exact: true }).click();
  await page.getByText('All dates', { exact: true }).click();
  // 500 bills of $100, on 261 Sundays.
  await expect(page.getByTestId('total-spending')).toHaveText('$13,050,000');
  await page.getByText('Charts', { exact: true }).click();
  await expect(page.getByRole('button', { name: /Show Housing/ })).toBeVisible();
  await page.getByText('Items', { exact: true }).click();
  await page.getByRole('button', { name: 'Delete Bill 499' }).click();
  await expect(page.getByRole('button', { name: 'Add expense' })).toBeEnabled();
  await page.reload();
  await expect(page.locator('.row')).toHaveCount(499);
});
