// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays } from '../../../src/core/dates';
import { amountOn, occurrences } from '../../../src/core/occurrences';
import type { Item, Schedule } from '../../../src/core/types';

const item = (schedule: Schedule, extra: Partial<Item> = {}): Item => ({
  id: 'x',
  name: 'x',
  kind: 'expense',
  categoryId: 'housing',
  schedule,
  ...extra,
});
const monthly: Schedule = {
  type: 'every',
  unit: 'month',
  interval: 1,
  start: '2026-01-10',
  amount: 100,
};
const year = { from: '2026-01-01', to: '2026-12-31' };

describe('occurrences', () => {
  it('includes both ends of the range', () => {
    const found = occurrences(item(monthly), { from: '2026-02-10', to: '2026-03-10' });
    expect(found.map((o) => o.date)).toEqual(['2026-02-10', '2026-03-10']);
  });

  it('is empty when paused, ended before the range, or not started yet', () => {
    expect(occurrences(item(monthly, { paused: true }), year)).toEqual([]);
    expect(occurrences(item(monthly, { end: '2025-12-31' }), year)).toEqual([]);
    expect(occurrences(item(monthly), { from: '2025-01-01', to: '2025-12-31' })).toEqual([]);
  });

  it('keeps semi-monthly days in order however they were entered', () => {
    const pay = item({ type: 'semiMonthly', days: [20, 5], start: '2026-01-01', amount: 1 });
    const found = occurrences(pay, { from: '2026-01-01', to: '2026-01-31' });
    expect(found.map((o) => o.date)).toEqual(['2026-01-05', '2026-01-20']);
  });

  it.each([0, -1, 1.5, NaN])('refuses an interval of %d instead of looping', (interval) => {
    expect(() => occurrences(item({ ...monthly, interval }), year)).toThrow(RangeError);
  });
});

describe('amountOn', () => {
  it('uses the latest change so far, in whatever order they are stored', () => {
    const schedule: Schedule = {
      ...monthly,
      changes: [
        { from: '2026-09-01', amount: 300 },
        { from: '2026-05-01', amount: 200 },
      ],
    };
    expect(amountOn(schedule, '2026-04-30')).toBe(100);
    expect(amountOn(schedule, '2026-05-01')).toBe(200);
    expect(amountOn(schedule, '2026-12-01')).toBe(300);
  });
});

describe('properties', () => {
  const day = (min: number, max: number) =>
    fc.integer({ min, max }).map((n) => addDays('2026-01-01', n));
  const start = day(-1500, 1500);
  const amount = fc.integer({ min: 0, max: 1_000_000 });
  const changes = fc.array(fc.record({ from: day(-1500, 3000), amount }), { maxLength: 3 });
  const dayOfMonth = fc.integer({ min: 1, max: 31 });
  const schedule: fc.Arbitrary<Schedule> = fc.oneof(
    fc.record({ type: fc.constant('once' as const), date: start, amount }),
    fc.record({
      type: fc.constant('every' as const),
      unit: fc.constantFrom('week' as const, 'month' as const),
      interval: fc.integer({ min: 1, max: 24 }),
      start,
      amount,
      changes,
    }),
    fc.record({
      type: fc.constant('semiMonthly' as const),
      days: fc.tuple(dayOfMonth, dayOfMonth),
      start,
      amount,
      changes,
    }),
  );
  const ranges = fc
    .tuple(fc.integer({ min: -1500, max: 1500 }), fc.nat(1200), fc.nat(1200))
    .map(([from, a, b]) => ({
      from: addDays('2026-01-01', from),
      middle: addDays('2026-01-01', from + a),
      to: addDays('2026-01-01', from + a + b + 1),
    }));

  it('splitting a range in two loses and repeats nothing', () => {
    fc.assert(
      fc.property(schedule, ranges, (s, { from, middle, to }) => {
        const whole = occurrences(item(s), { from, to });
        const parts = [
          ...occurrences(item(s), { from, to: middle }),
          ...occurrences(item(s), { from: addDays(middle, 1), to }),
        ];
        expect(parts).toEqual(whole);
      }),
      { numRuns: 500 },
    );
  });

  it('dates stay inside the range and the item, in order', () => {
    fc.assert(
      fc.property(schedule, ranges, (s, { from, middle, to }) => {
        const dates = occurrences(item(s, { end: middle }), { from, to }).map((o) => o.date);
        const first = s.type === 'once' ? s.date : s.start;
        for (const d of dates) expect(d >= from && d <= middle && d >= first).toBe(true);
        expect(dates).toEqual([...dates].sort());
      }),
      { numRuns: 500 },
    );
  });
});
