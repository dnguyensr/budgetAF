// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { describeSchedule } from '../../../src/core/describe';
import { MAX_AMOUNT } from '../../../src/core/money';
import { amountOn, occurrences, scheduleStart } from '../../../src/core/occurrences';
import { splitPrice, termFees } from '../../../src/core/pay-plan';
import { averagePer, itemStatus } from '../../../src/core/snapshot';
import type { PayPlanSchedule, PlanPayment } from '../../../src/core/types';
import { rent } from '../helpers';

const at = (...months: number[]): PlanPayment[] => months.map((m) => ({ months: m, share: 1 }));
const plan = (change: Partial<PayPlanSchedule> = {}): PayPlanSchedule => ({
  type: 'payPlan',
  termMonths: 6,
  start: '2027-01-15',
  amount: 60000,
  payments: at(0, 1, 2, 3),
  fee: 0,
  feeOnFirst: false,
  renews: true,
  ...change,
});
const due = (schedule: PayPlanSchedule, from: string, to: string) =>
  occurrences(rent({ schedule }), { from, to }).map((o) => `${o.date} ${o.amount}`);

// Expected dates and amounts below were worked out by hand.
describe('payments', () => {
  it('a 6-month policy in 4 payments: nothing in May and June, then again from July', () => {
    expect(due(plan(), '2027-01-01', '2027-08-31')).toEqual([
      '2027-01-15 15000',
      '2027-02-15 15000',
      '2027-03-15 15000',
      '2027-04-15 15000',
      '2027-07-15 15000',
      '2027-08-15 15000',
    ]);
    expect(due(plan(), '2027-05-01', '2027-06-30')).toEqual([]);
  });

  it('a yearly policy, paid in full', () => {
    const yearly = plan({ termMonths: 12, payments: at(0) });
    expect(due(yearly, '2027-01-01', '2029-01-14')).toEqual([
      '2027-01-15 60000',
      '2028-01-15 60000',
    ]);
  });

  it('monthly over 12 months', () => {
    const monthly = plan({ termMonths: 12, payments: at(...Array(12).keys()) });
    expect(due(monthly, '2030-01-01', '2030-12-31')).toHaveLength(12);
  });

  it('adds fees, except on the first payment unless asked', () => {
    const fees = plan({ amount: 50001, fee: 500 });
    const range = ['2027-01-01', '2027-06-30'] as const;
    expect(due(fees, ...range).map((d) => d.split(' ')[1])).toEqual([
      '12501',
      '13000',
      '13000',
      '13000',
    ]);
    expect(termFees(fees)).toBe(1500);
    expect(due({ ...fees, feeOnFirst: true }, ...range)[0]).toBe('2027-01-15 13001');
    expect(termFees({ ...fees, feeOnFirst: true })).toBe(2000);
  });

  it('a payment due before the term it pays for', () => {
    const early = plan({ payments: [{ months: -1, day: 20, share: 1 }, ...at(1)] });
    expect(scheduleStart(early)).toBe('2026-12-20');
    expect(due(early, '2026-12-01', '2027-08-31')).toEqual([
      '2026-12-20 30000',
      '2027-02-15 30000',
      '2027-06-20 30000',
      '2027-08-15 30000',
    ]);
  });

  it('keeps the order when the last payment falls in the next term', () => {
    const late = plan({ payments: [...at(0), { months: 6, day: 28, share: 1 }] });
    expect(due(late, '2027-07-01', '2027-07-31')).toEqual(['2027-07-15 30000', '2027-07-28 30000']);
  });

  it('a start on the 31st comes back after shorter months', () => {
    expect(due(plan({ start: '2027-08-31' }), '2027-08-01', '2028-02-29')).toEqual([
      '2027-08-31 15000',
      '2027-09-30 15000',
      '2027-10-31 15000',
      '2027-11-30 15000',
      '2028-02-29 15000',
    ]);
  });

  it('stops after one term, or at the last date', () => {
    expect(due(plan({ renews: false }), '2027-01-01', '2030-01-01')).toHaveLength(4);
    const ended = rent({ schedule: plan(), end: '2027-02-28' });
    expect(occurrences(ended, { from: '2027-01-01', to: '2030-01-01' })).toHaveLength(2);
  });

  it('a new price waits for the next term', () => {
    const raised = plan({ changes: [{ from: '2027-03-01', amount: 80000 }] });
    expect(due(raised, '2027-04-01', '2027-07-31')).toEqual([
      '2027-04-15 15000',
      '2027-07-15 20000',
    ]);
    expect([amountOn(raised, '2027-07-14'), amountOn(raised, '2027-07-15')]).toEqual([
      60000, 80000,
    ]);
  });

  it('works up to the last date the app allows', () => {
    expect(due(plan({ start: '2199-10-15' }), '2199-01-01', '2199-12-31')).toHaveLength(3);
  });
});

describe('averages', () => {
  const whole = { from: '2027-01-01', to: '2028-12-31' };
  const average = (schedule: PayPlanSchedule, today = '2027-01-20') =>
    averagePer('month', rent({ schedule }), whole, today);

  it('spread the price and fees over the term', () => {
    expect(average(plan())).toBeCloseTo(10000);
    expect(average(plan({ fee: 500 }))).toBeCloseTo(10250);
    expect(average(plan({ termMonths: 12 }))).toBeCloseTo(5000);
  });

  it('count a plan that does not renew until its term is over', () => {
    const item = rent({ schedule: plan({ renews: false }) });
    expect(itemStatus(item, whole, '2027-07-14')).toBe('active');
    expect(itemStatus(item, whole, '2027-07-15')).toBe('ended');
  });
});

it('describes plans', () => {
  expect(describeSchedule(plan({ payments: at(0) }))).toBe('every 6 months, paid in full');
  expect(describeSchedule(plan({ renews: false, fee: 100 }))).toBe(
    'for 6 months, in 4 payments, plus $3.00 in fees',
  );
});

describe('for any plan', () => {
  const share = fc.integer({ min: 1, max: MAX_AMOUNT });
  const price = fc.integer({ min: 0, max: MAX_AMOUNT });

  it('the parts add up to the price, and none is negative', () => {
    fc.assert(
      fc.property(price, fc.array(share, { minLength: 1, maxLength: 24 }), (amount, shares) => {
        const parts = splitPrice(amount, shares);
        expect(parts.reduce((sum, p) => sum + p, 0)).toBe(amount);
        expect(Math.min(...parts)).toBeGreaterThanOrEqual(0);
        // Amounts typed in by hand come back exactly.
        const typed = shares.reduce((sum, s) => sum + s, 0);
        expect(splitPrice(typed, shares)).toEqual(shares);
      }),
    );
  });

  it('several terms cost the same number of prices and fees', () => {
    const payment = fc.record({
      months: fc.integer({ min: 0, max: 5 }),
      share: fc.integer({ min: 1, max: 9 }),
    });
    fc.assert(
      fc.property(
        price,
        fc.array(payment, { minLength: 1, maxLength: 6 }),
        fc.integer({ min: 1, max: 6 }),
        fc.integer({ min: 1, max: 31 }),
        (amount, payments, terms, day) => {
          const start = `2027-01-${String(day).padStart(2, '0')}`;
          const schedule = plan({ amount, payments, start, fee: 300 });
          const last = `${2027 + Math.floor((terms * 6 - 1) / 12)}-${terms % 2 ? '06-30' : '12-31'}`;
          const found = occurrences(rent({ schedule }), { from: '2027-01-01', to: last });
          expect(found).toHaveLength(payments.length * terms);
          expect(found.reduce((sum, o) => sum + o.amount, 0)).toBe(
            terms * (amount + termFees(schedule)),
          );
        },
      ),
    );
  });
});
