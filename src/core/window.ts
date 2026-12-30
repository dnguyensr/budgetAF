// SPDX-License-Identifier: GPL-3.0-or-later
/** The stretch of a budget shown under "Actually due": one week, month or year of it, or all. */
import { addDays, addMonths, dayInMonth, monthNumber } from './dates';
import { periodStart } from './scope';
import type { Period } from './snapshot';
import type { DateRange, IsoDate } from './types';

export type Window = Period | 'all';

export interface DueWindow {
  range: DateRange;
  /** False when the budget starts or ends partway through this week, month or year. */
  complete: boolean;
  /** A date in the window before or after this one, or null at the budget's edge. */
  previous: IsoDate | null;
  next: IsoDate | null;
}

/** Weeks start on Sunday and months on the 1st. Years count from the budget's own first day. */
function around(window: Window, date: IsoDate, whole: DateRange): DateRange {
  switch (window) {
    case 'week': {
      const from = periodStart('week', 'this', date);
      return { from, to: addDays(from, 6) };
    }
    case 'month': {
      const month = monthNumber(date);
      return { from: dayInMonth(month, 1), to: dayInMonth(month, 31) };
    }
    case 'year': {
      let years = Math.floor((monthNumber(date) - monthNumber(whole.from)) / 12);
      if (addMonths(whole.from, years * 12) > date) years--;
      const from = addMonths(whole.from, years * 12);
      return { from, to: addDays(addMonths(whole.from, (years + 1) * 12), -1) };
    }
    case 'all':
      return whole;
  }
}

/** The window holding `date`, or the nearest one that counts. */
export function dueWindow(
  window: Window,
  date: IsoDate,
  whole: DateRange,
  counted: DateRange,
): DueWindow {
  const inside = date < counted.from ? counted.from : date > counted.to ? counted.to : date;
  const full = around(window, inside, whole);
  const from = full.from > counted.from ? full.from : counted.from;
  const to = full.to < counted.to ? full.to : counted.to;
  return {
    range: { from, to },
    complete: from === full.from && to === full.to,
    previous: from > counted.from ? addDays(from, -1) : null,
    next: to < counted.to ? addDays(to, 1) : null,
  };
}
