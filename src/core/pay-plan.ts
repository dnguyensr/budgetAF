// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Bills with a price for a whole term that can be paid in parts, such as car insurance: what each
 * payment comes to, and when it is due.
 */
import { addMonths, dateParts, dayInMonth, monthNumber } from './dates';
import type { Cents, IsoDate, PayPlanSchedule } from './types';

/**
 * Splits a price by relative shares: 1, 1 is half each. The parts always add up to the price;
 * leftover cents go on the first one.
 */
export function splitPrice(price: Cents, shares: readonly number[]): Cents[] {
  // Whole-number math: price times share can be too large for an ordinary number.
  const whole = BigInt(shares.reduce((sum, s) => sum + s, 0));
  const parts = shares.map((s) => Number((BigInt(price) * BigInt(s)) / whole));
  const leftover = price - parts.reduce((sum, p) => sum + p, 0);
  return parts.map((p, i) => (i === 0 ? p + leftover : p));
}

type Fees = Pick<PayPlanSchedule, 'fee' | 'feeOnFirst'>;

/** The installment fee on one payment. */
export function feeOn({ fee, feeOnFirst }: Fees, index: number): Cents {
  return index > 0 || feeOnFirst ? fee : 0;
}

/** All of a term's fees: what paying in parts costs on top of the price. */
export function termFees(plan: Fees & { payments: readonly unknown[] }): Cents {
  return plan.payments.reduce<number>((sum, _, i) => sum + feeOn(plan, i), 0);
}

/** First day of a term; term 0 is the first. Counted from the first start, so a 31st comes back. */
export function termStart({ start, termMonths }: PayPlanSchedule, term: number): IsoDate {
  return addMonths(start, term * termMonths);
}

/** The term a date falls in. Dates before the plan count as its first term. */
export function termAt(plan: PayPlanSchedule, date: IsoDate): number {
  const months = monthNumber(date) - monthNumber(plan.start);
  let term = Math.floor(months / plan.termMonths);
  if (termStart(plan, term) > date) term--;
  return plan.renews ? Math.max(0, term) : 0;
}

export function paymentDate(plan: PayPlanSchedule, term: number, index: number): IsoDate {
  const payment = plan.payments[index];
  if (!payment) throw new RangeError(`No payment ${index}`);
  const month = monthNumber(plan.start) + term * plan.termMonths + payment.months;
  return dayInMonth(month, payment.day ?? dateParts(plan.start).day);
}
