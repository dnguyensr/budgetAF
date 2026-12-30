// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The dates an item really falls on. Snapshots, scopes and exports all read from here, so they
 * can't disagree about when money moves.
 */
import { addDays, addMonths, dayInMonth, dayNumber, monthNumber } from './dates';
import type { AmountChange, Cents, DateRange, IsoDate, Item, Schedule } from './types';

export interface Occurrence {
  date: IsoDate;
  amount: Cents;
}

export function scheduleStart(schedule: Schedule): IsoDate {
  return schedule.type === 'once' ? schedule.date : schedule.start;
}

/** What the item costs on a date, after the latest change up to then. */
export function amountOn(schedule: Schedule, date: IsoDate): Cents {
  if (schedule.type === 'once') return schedule.amount;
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

/** Every date the schedule produces from its start through `to`, skipping most before `from`. */
function* scheduleDates(schedule: Schedule, { from, to }: DateRange): Generator<IsoDate> {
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

/** The item's dated amounts inside the range, oldest first. Empty when paused. */
export function occurrences(item: Item, range: DateRange): Occurrence[] {
  if (item.paused) return [];
  const { schedule } = item;
  const start = scheduleStart(schedule);
  const from = start > range.from ? start : range.from;
  const to = item.end !== undefined && item.end < range.to ? item.end : range.to;
  if (from > to) return [];
  const found: Occurrence[] = [];
  for (const date of scheduleDates(schedule, { from, to })) {
    if (date >= from && date <= to) found.push({ date, amount: amountOn(schedule, date) });
  }
  return found;
}
