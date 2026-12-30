// SPDX-License-Identifier: GPL-3.0-or-later
/** Turns a budget's scope into actual dates. */
import { addDays, addMonths, dateParts, isIsoDate, weekday } from './dates';
import type { DateRange, IsoDate, Scope } from './types';

export const MIN_YEARS = 2;
export const MAX_YEARS = 10;

export interface ResolvedScope {
  /** The full period, whatever `include` says. */
  whole: DateRange;
  /** The part that counts. Null when nothing is left, such as "future only" in a past period. */
  counted: DateRange | null;
}

/** First day of the current or next calendar period. */
export function periodStart(
  length: Exclude<Scope['length'], 'custom'>,
  which: 'this' | 'next',
  today: IsoDate,
  weekStartsOn: 0 | 1 = 0,
): IsoDate {
  const skip = which === 'next' ? 1 : 0;
  if (length === 'week') {
    const sinceStart = (weekday(today) - weekStartsOn + 7) % 7;
    return addDays(today, skip * 7 - sinceStart);
  }
  const { year, day } = dateParts(today);
  if (length === 'month') return addMonths(addDays(today, 1 - day), skip);
  return `${year + skip}-01-01`;
}

/** 12 months from the start of this one, so upcoming bills are always inside it. */
export function defaultScope(today: IsoDate): Scope {
  return { length: 'year', start: periodStart('month', 'this', today), include: 'all' };
}

function lastDay(scope: Scope): IsoDate {
  switch (scope.length) {
    case 'week':
      return addDays(scope.start, 6);
    case 'month':
      return addDays(addMonths(scope.start, 1), -1);
    case 'year':
      return addDays(addMonths(scope.start, 12), -1);
    case 'multiYear': {
      const years = scope.years ?? MIN_YEARS;
      if (!Number.isInteger(years) || years < MIN_YEARS || years > MAX_YEARS) {
        throw new RangeError(`A multi-year budget covers ${MIN_YEARS} to ${MAX_YEARS} years`);
      }
      return addDays(addMonths(scope.start, years * 12), -1);
    }
    case 'custom':
      if (scope.end === undefined || !isIsoDate(scope.end) || scope.end < scope.start) {
        throw new RangeError('A custom budget needs an end date on or after its start');
      }
      return scope.end;
  }
}

/** Today counts as future, so "past only" and "future only" never overlap or leave a gap. */
export function resolveScope(scope: Scope, today: IsoDate): ResolvedScope {
  const whole = { from: scope.start, to: lastDay(scope) };
  let { from, to } = whole;
  if (scope.include === 'future' && today > from) from = today;
  if (scope.include === 'past' && today <= to) to = addDays(today, -1);
  return { whole, counted: from <= to ? { from, to } : null };
}
