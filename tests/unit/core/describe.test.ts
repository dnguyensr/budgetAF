// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { categoriesFor, DEFAULT_CATEGORIES, findCategory } from '../../../src/core/categories';
import { describeSchedule, formatDate, ordinal } from '../../../src/core/describe';
import type { Schedule } from '../../../src/core/types';

const every = (unit: 'week' | 'month', interval: number): Schedule => ({
  type: 'every',
  unit,
  interval,
  start: '2026-01-01',
  amount: 1,
});

describe('describeSchedule', () => {
  it.each<[Schedule, string]>([
    [every('week', 1), 'every week'],
    [every('week', 2), 'every 2 weeks'],
    [every('week', 4), 'every 4 weeks'],
    [every('month', 1), 'every month'],
    [every('month', 5), 'every 5 months'],
    [every('month', 12), 'every year'],
    [{ type: 'once', date: '2027-06-10', amount: 1 }, 'once, on Jun 10, 2027'],
    [
      { type: 'semiMonthly', days: [31, 15], start: '2026-01-01', amount: 1 },
      'twice a month, on the 15th and 31st',
    ],
  ])('%j', (schedule, text) => {
    expect(describeSchedule(schedule)).toBe(text);
  });

  it('writes dates and ordinals', () => {
    expect(formatDate('2026-01-01')).toBe('Jan 1, 2026');
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 30].map(ordinal)).toEqual(
      '1st 2nd 3rd 4th 11th 12th 13th 21st 22nd 23rd 30th'.split(' '),
    );
  });
});

describe('categories', () => {
  const pets = { id: 'x1', name: 'Pets', kind: 'expense' as const };

  it('offers the defaults for the kind, then custom ones', () => {
    expect(categoriesFor('income', [pets]).map((c) => c.id)).toEqual(['paycheck', 'other-income']);
    expect(categoriesFor('expense', [pets]).at(-1)).toBe(pets);
  });

  it('falls back to Other when the category is gone', () => {
    expect(findCategory('x1', 'expense', [pets])).toBe(pets);
    expect(findCategory('x1', 'expense', []).name).toBe('Other');
    expect(findCategory('x1', 'income', []).name).toBe('Other income');
  });

  it('never repeats an ID', () => {
    expect(new Set(DEFAULT_CATEGORIES.map((c) => c.id)).size).toBe(DEFAULT_CATEGORIES.length);
  });
});
