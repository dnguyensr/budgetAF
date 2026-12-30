// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The dates an item really falls on. Snapshots, scopes and exports all read from here, so they
 * can't disagree about when money moves.
 */
import { addDays, addMonths, dayInMonth, dayNumber, monthNumber } from './dates';
import { feeOn, paymentDate, splitPrice, termAt, termStart } from './pay-plan';
import type {
  AmountChange,
  Cents,
  DateRange,
  IsoDate,
  Item,
  OnceSchedule,
  PayPlanSchedule,
  Schedule,
} from './types';

export interface Occurrence {
  date: IsoDate;
  amount: Cents;
}

/** The first date money can move. */
export function scheduleStart(schedule: Schedule): IsoDate {
  // A plan's first payment can come before the term it pays for.
  if (schedule.type === 'payPlan') {
    const dates = schedule.payments.map((_, i) => paymentDate(schedule, 0, i));
    return dates.reduce((first, date) => (date < first ? date : first));
  }
  return schedule.type === 'once' ? schedule.date : schedule.start;
}

/**
 * What the item costs on a date, after the latest change up to then. For a payment plan, the
 * price of the term the date is in: a change doesn't touch a term that has already started.
 */
export function amountOn(schedule: Schedule, date: IsoDate): Cents {
  if (schedule.type === 'once') return schedule.amount;
  if (schedule.type === 'payPlan') date = termStart(schedule, termAt(schedule, date));
  return latestAmount(schedule, date);
}

function latestAmount(schedule: Exclude<Schedule, OnceSchedule>, date: IsoDate): Cents {
  let latest: AmountChange | undefined;
  for (const change of schedule.changes ?? []) {
    if (change.from <= date && (!latest || change.from >= latest.from)) latest = change;
  }
  return latest?.amount ?? schedule.amount;
}

function assertInterval(interval: number): void {
  if (!Number.isInteger(interval) || interval < 1) {
    throw new RangeError(`Interval must be a whole number of at least 1, got ${interval}`);
  }
}

/** Dates from a schedule's start through `to`, skipping most before `from`. */
function* scheduleDates(
  schedule: Exclude<Schedule, PayPlanSchedule>,
  { from, to }: DateRange,
): Generator<IsoDate> {
  switch (schedule.type) {
    case 'once':
      yield schedule.date;
      return;
    case 'every': {
      const { unit, interval, start } = schedule;
      assertInterval(interval);
      // Count steps from the start date, so the 31st comes back after a shorter month.
      const elapsed =
        unit === 'week'
          ? (dayNumber(from) - dayNumber(start)) / 7
          : monthNumber(from) - monthNumber(start);
      const step = (k: number) =>
        unit === 'week' ? addDays(start, k * interval * 7) : addMonths(start, k * interval);
      let k = Math.floor(elapsed / interval);
      for (let date = step(k); date <= to; date = step(++k)) yield date;
      return;
    }
    case 'semiMonthly': {
      const days = [...schedule.days].sort((a, b) => a - b);
      const first = Math.max(monthNumber(from), monthNumber(schedule.start));
      for (let month = first; month <= monthNumber(to); month++) {
        for (const day of days) yield dayInMonth(month, day);
      }
    }
  }
}

function* planPayments(plan: PayPlanSchedule, { from, to }: DateRange): Generator<Occurrence> {
  const shares = plan.payments.map((p) => p.share);
  // Payments can fall outside their own term, by up to two months before it or one after it.
  const last = plan.renews ? termAt(plan, to) + 2 : 0;
  for (let term = Math.max(0, termAt(plan, from) - 2); term <= last; term++) {
    const amounts = splitPrice(latestAmount(plan, termStart(plan, term)), shares);
    for (const [i, amount] of amounts.entries()) {
      yield { date: paymentDate(plan, term, i), amount: amount + feeOn(plan, i) };
    }
  }
}

function* scheduled(schedule: Schedule, range: DateRange): Generator<Occurrence> {
  if (schedule.type === 'payPlan') yield* planPayments(schedule, range);
  else {
    for (const date of scheduleDates(schedule, range)) {
      yield { date, amount: amountOn(schedule, date) };
    }
  }
}

/** The item's dated amounts inside the range, oldest first. Empty when paused. */
export function occurrences(item: Item, range: DateRange): Occurrence[] {
  if (item.paused) return [];
  const { schedule } = item;
  const start = scheduleStart(schedule);
  const from = start > range.from ? start : range.from;
  const to = item.end !== undefined && item.end < range.to ? item.end : range.to;
  if (from > to) return [];
  const found: Occurrence[] = [];
  for (const payment of scheduled(schedule, { from, to })) {
    if (payment.date >= from && payment.date <= to) found.push(payment);
  }
  // The end of one term can overlap the start of the next.
  return schedule.type === 'payPlan'
    ? found.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    : found;
}
