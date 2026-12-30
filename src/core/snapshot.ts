// SPDX-License-Identifier: GPL-3.0-or-later
/** The two readings of a budget: what it averages out to, and what is actually due. */
import { amountOn, occurrences, scheduleStart } from './occurrences';
import type { DateRange, IsoDate, Item, Schedule } from './types';

export type Period = 'week' | 'month' | 'year';

/** Averages all go through a yearly figure. A year is 52 weeks or 12 months. */
const PER_YEAR: Record<Period, number> = { week: 52, month: 12, year: 1 };

export interface Totals {
  income: number;
  expenses: number;
  /** Income minus expenses; negative when overspent. */
  left: number;
}

function timesPerYear(schedule: Schedule): number {
  switch (schedule.type) {
    case 'once':
      return 0;
    case 'every':
      return PER_YEAR[schedule.unit] / schedule.interval;
    case 'semiMonthly':
      return 24;
  }
}

/** Why an item does or doesn't count toward the averages. */
export type ItemStatus = 'active' | 'paused' | 'once' | 'ended' | 'later';

/** Today, or the nearest date inside the budget's period. */
function nearestDate(whole: DateRange, today: IsoDate): IsoDate {
  if (today < whole.from) return whole.from;
  return today > whole.to ? whole.to : today;
}

export function itemStatus(item: Item, whole: DateRange, today: IsoDate): ItemStatus {
  if (item.paused) return 'paused';
  if (item.schedule.type === 'once') return 'once';
  if (item.end !== undefined && item.end < nearestDate(whole, today)) return 'ended';
  return scheduleStart(item.schedule) > whole.to ? 'later' : 'active';
}

/**
 * An item's average cost per week, month or year, in cents. Not rounded: round only to show it.
 *
 * Uses the amount in effect today, or on the nearest date inside the budget's period when today
 * is outside it. Items that start later in the period count, at their first amount; one-time,
 * paused and finished items don't.
 */
export function averagePer(period: Period, item: Item, whole: DateRange, today: IsoDate): number {
  if (itemStatus(item, whole, today) !== 'active') return 0;
  const start = scheduleStart(item.schedule);
  const nearest = nearestDate(whole, today);
  const asOf = start > nearest ? start : nearest;
  return (amountOn(item.schedule, asOf) * timesPerYear(item.schedule)) / PER_YEAR[period];
}

/** What an item comes to on its real dates in the range, in cents. */
export function dueIn(item: Item, range: DateRange | null): number {
  if (!range) return 0;
  return occurrences(item, range).reduce((sum, o) => sum + o.amount, 0);
}

/** Adds up items by whichever reading `amount` gives. */
export function totals(items: readonly Item[], amount: (item: Item) => number): Totals {
  let income = 0;
  let expenses = 0;
  for (const item of items) {
    if (item.kind === 'income') income += amount(item);
    else expenses += amount(item);
  }
  return { income, expenses, left: income - expenses };
}
