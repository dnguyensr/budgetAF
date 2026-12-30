// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { PayPlanSchedule } from '../../../src/core/types';
import {
  choosePlan,
  chooseTerm,
  emptyPlan,
  moveStart,
  planAmounts,
  planDraftOf,
  PLANS,
  readPlan,
  type PlanDraft,
} from '../../../src/ui/plan-draft';

const start = '2027-01-31';
const form = (change: Partial<PlanDraft> = {}, amount = '600') => ({
  amount,
  date: start,
  plan: { ...emptyPlan(start), ...change },
});
const dates = (plan: PlanDraft) => plan.payments.map((p) => p.date);
const errors = (f: ReturnType<typeof form>) => {
  const found = {};
  readPlan(f, found);
  return found;
};

it('starts as 4 payments in the first 4 months of 6', () => {
  const { plan } = form();
  expect(plan).toMatchObject({ id: 'four', term: 6, renews: true });
  expect(dates(plan)).toEqual(['2027-01-31', '2027-02-28', '2027-03-31', '2027-04-30']);
});

describe('choosing a plan', () => {
  it.each(PLANS.map((p) => p.id))('%s adds up, and is recognized when reopened', (id) => {
    for (const term of [6, 12]) {
      const base = chooseTerm(form(), term);
      const next = choosePlan({ ...form(), ...base }, id);
      const f = { ...form(), ...next };
      expect(planAmounts(f)?.reduce((sum, a) => sum + a, 0)).toBe(60000);
      expect(errors(f)).toEqual({});
      const schedule: PayPlanSchedule = {
        type: 'payPlan',
        start: f.date,
        amount: 60000,
        ...readPlan(f, {}),
      };
      expect(planDraftOf(schedule).id).toBe(id);
      expect(dates(planDraftOf(schedule))).toEqual(dates(f.plan));
    }
  });

  it('moves estimated taxes to their usual dates', () => {
    const taxes = choosePlan(form(), 'estimated');
    expect(taxes.date).toBe('2026-04-15');
    expect(dates(taxes.plan)).toEqual(['2026-04-15', '2026-06-15', '2026-09-15', '2027-01-15']);
    const { plan } = moveStart(emptyPlan(start), '2027-05-01');
    expect(choosePlan({ ...form(), plan }, 'estimated').date).toBe('2027-04-15');
  });

  it('a yearly plan goes back to 4 payments for 6 months, and custom stays', () => {
    const { plan } = choosePlan(form(), 'halves');
    expect(plan.term).toBe(12);
    expect(chooseTerm({ ...form(), plan }, 6).plan.id).toBe('four');
    expect(chooseTerm(form({ id: 'custom' }), 12).plan).toMatchObject({ id: 'custom', term: 12 });
  });

  it('custom keeps what was on screen', () => {
    expect(choosePlan(form({}, '500.01'), 'custom').plan.payments.map((p) => p.amount)).toEqual([
      '125.01',
      '125.00',
      '125.00',
      '125.00',
    ]);
    expect(choosePlan(form({}, ''), 'custom').plan.payments[0]?.amount).toBe('');
  });
});

describe('moving the start', () => {
  it('takes the payments along, keeping changed days', () => {
    const { plan } = form();
    const changed = { ...plan, payments: plan.payments.map((p) => ({ ...p })) };
    const [, second, third] = changed.payments;
    if (!second || !third) throw new Error('Expected 4 payments');
    second.date = '2027-02-10';
    third.date = '';
    expect(dates(moveStart(changed, '2027-06-15').plan)).toEqual([
      '2027-06-15',
      '2027-07-10',
      '',
      '2027-09-15',
    ]);
  });

  it('waits for a real date', () => {
    const { plan } = form();
    expect(moveStart(plan, '')).toEqual({ date: '', plan });
  });
});

it('explains mistakes', () => {
  const row = (date: string, amount: string) => ({ date, amount, share: 1 });
  const custom = (...payments: PlanDraft['payments']) => form({ id: 'custom', payments, fee: 'x' });
  expect(
    errors(custom(row('', '1'), row('2027-09-01', '0'), row('2026-11-30', '5'), row(start, '5'))),
  ).toEqual({
    fee: expect.any(String) as string,
    'paymentDate-0': 'Enter a date.',
    'paymentDate-1': expect.stringContaining('month before') as string,
    'paymentAmount-1': 'Enter an amount above zero.',
    'paymentDate-2': expect.stringContaining('month before') as string,
  });
});
