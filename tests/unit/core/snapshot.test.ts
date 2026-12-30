// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { averagePer, dueIn, totals } from '../../../src/core/snapshot';
import type { Item, Schedule } from '../../../src/core/types';

const whole = { from: '2026-01-01', to: '2026-12-31' };
const today = '2026-06-15';
const start = '2026-01-01';
const item = (schedule: Schedule, extra: Partial<Item> = {}): Item => ({
  id: 'x',
  name: 'x',
  kind: 'expense',
  categoryId: 'housing',
  schedule,
  ...extra,
});
const every = (
  unit: 'week' | 'month',
  interval: number,
  amount: number,
  from = start,
): Schedule => ({
  type: 'every',
  unit,
  interval,
  start: from,
  amount,
});

describe('averagePer', () => {
  it.each<[string, Schedule, number]>([
    ['weekly', every('week', 1, 1000), 52000],
    ['biweekly', every('week', 2, 1000), 26000],
    ['semi-monthly', { type: 'semiMonthly', days: [1, 15], start, amount: 1000 }, 24000],
    ['monthly', every('month', 1, 1000), 12000],
    ['quarterly', every('month', 3, 1000), 4000],
    ['every six months', every('month', 6, 1000), 2000],
    ['yearly', every('month', 12, 1000), 1000],
    ['once', { type: 'once', date: today, amount: 1000 }, 0],
  ])('%s: per year', (_name, schedule, yearly) => {
    expect(averagePer('year', item(schedule), whole, today)).toBe(yearly);
  });

  it('biweekly pay is more than twice a month', () => {
    expect(averagePer('month', item(every('week', 2, 200000)), whole, today)).toBeCloseTo(
      433333.33,
    );
  });

  it('converts between periods and back within a cent', () => {
    fc.assert(
      fc.property(
        fc.constantFrom('week' as const, 'month' as const),
        fc.integer({ min: 1, max: 24 }),
        fc.integer({ min: 0, max: 9_999_999_999 }),
        (unit, interval, amount) => {
          const it = item(every(unit, interval, amount));
          const yearly = averagePer('year', it, whole, today);
          expect(Math.abs(averagePer('month', it, whole, today) * 12 - yearly)).toBeLessThan(1);
          expect(Math.abs(averagePer('week', it, whole, today) * 52 - yearly)).toBeLessThan(1);
        },
      ),
    );
  });

  it('counts items that start later in the period, but not after it', () => {
    const upcoming = item(every('month', 1, 1000, '2026-09-01'));
    expect(averagePer('month', upcoming, whole, today)).toBe(1000);
    const nextYear = item(every('month', 1, 1000, '2027-01-01'));
    expect(averagePer('month', nextYear, whole, today)).toBe(0);
  });

  it('leaves out paused and finished items', () => {
    const schedule = every('month', 1, 1000);
    expect(averagePer('month', item(schedule, { paused: true }), whole, today)).toBe(0);
    expect(averagePer('month', item(schedule, { end: '2026-06-14' }), whole, today)).toBe(0);
    expect(averagePer('month', item(schedule, { end: today }), whole, today)).toBe(1000);
  });

  it('uses the amount in effect today, or nearest to it inside the period', () => {
    const rent = item({
      type: 'every',
      unit: 'month',
      interval: 1,
      start,
      amount: 1000,
      changes: [{ from: '2026-07-01', amount: 1100 }],
    });
    expect(averagePer('month', rent, whole, '2025-12-31')).toBe(1000);
    expect(averagePer('month', rent, whole, '2026-06-30')).toBe(1000);
    expect(averagePer('month', rent, whole, '2026-07-01')).toBe(1100);
    expect(averagePer('month', rent, whole, '2027-03-01')).toBe(1100);
  });
});

describe('dueIn', () => {
  it('counts real dates, so it can differ from the average', () => {
    const pay = item(every('week', 2, 200000, '2026-01-02'));
    expect(dueIn(pay, { from: '2026-01-01', to: '2026-01-31' })).toBe(600000);
    expect(dueIn(pay, { from: '2026-02-01', to: '2026-02-28' })).toBe(400000);
  });

  it('is zero when the scope leaves nothing', () => {
    expect(dueIn(item(every('month', 1, 1000)), null)).toBe(0);
  });
});

describe('totals', () => {
  it('adds income and expenses separately, without rounding rows first', () => {
    const items = [
      item(every('month', 1, 10000), { kind: 'income' }),
      item(every('month', 3, 100)),
      item(every('month', 3, 100)),
      item(every('month', 3, 100)),
    ];
    const result = totals(items, (i) => averagePer('month', i, whole, today));
    expect(result.income).toBe(10000);
    expect(result.expenses).toBeCloseTo(100);
    expect(result.left).toBeCloseTo(9900);
  });
});
