// SPDX-License-Identifier: GPL-3.0-or-later
import { expect, it } from 'vitest';
import type { Item } from '../../../src/core/types';
import { viewOf, type Choices } from '../../../src/core/view';
import { budgetOf, rent, TODAY } from '../helpers';

const pay: Item = {
  ...rent({ id: 'pay', name: 'Pay', kind: 'income', categoryId: 'paycheck' }),
  schedule: { type: 'every', unit: 'week', interval: 2, start: '2026-11-06', amount: 200000 },
  paycheck: { deductions: [{ name: 'Tax', type: 'tax', amount: 50000 }] },
};
const budget = budgetOf([pay, rent()]);
const view = (change: Partial<Choices> = {}, of = budget) =>
  viewOf(of, [], TODAY, {
    mode: 'average',
    window: 'month',
    showing: null,
    fullPay: true,
    ...change,
  });

it('averages, or adds up what is really due', () => {
  // 26 paychecks a year, but 2 in November.
  expect(Math.round(view().amount(pay))).toBe(433333);
  const due = view({ mode: 'due' });
  expect([due.amount(pay), due.totals.left]).toEqual([400000, 220000]);
  expect(Math.round(due.averageLeft)).toBe(253333);
});

it('shows the chosen month', () => {
  // January has three paydays: the 1st, 15th and 29th.
  const january = view({ mode: 'due', showing: '2027-01-10' });
  expect(january.dueFor(pay).map((o) => o.date)).toEqual([
    '2027-01-01',
    '2027-01-15',
    '2027-01-29',
  ]);
});

it('take-home only changes the income, not what is left', () => {
  const [full, net] = [view(), view({ fullPay: false })];
  expect(full.totals.taxes).toBeGreaterThan(0);
  expect(net.totals.taxes).toBe(0);
  expect(net.totals.left).toBeCloseTo(full.totals.left, 6);
  expect([full.hasPayDetails, view({}, budgetOf([rent()])).hasPayDetails]).toEqual([true, false]);
});

it('has nothing due when the budget counts no days', () => {
  const past = budgetOf([rent()], {
    scope: { length: 'year', start: '2020-01-01', include: 'future' },
  });
  const empty = view({ mode: 'due', window: 'all' }, past);
  expect([empty.counted, empty.due, empty.totals.left]).toEqual([null, null, 0]);
  expect(empty.period).toBe('month');
});
