// SPDX-License-Identifier: GPL-3.0-or-later
/** Schedules and dates in words. */
import { dayNumber } from './dates';
import { formatExact } from './money';
import { termFees } from './pay-plan';
import type { DateRange, IsoDate, Schedule } from './types';

const longDate = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

/** "Jan 15, 2027" */
export function formatDate(date: IsoDate): string {
  return longDate.format(new Date(dayNumber(date) * 86_400_000));
}

/** "Nov 1, 2026 to Nov 30, 2026", or one date for a single day. */
export function formatRange({ from, to }: DateRange): string {
  return from === to ? formatDate(from) : `${formatDate(from)} to ${formatDate(to)}`;
}

export function ordinal(n: number): string {
  const teen = n % 100 >= 11 && n % 100 <= 13;
  const suffix = teen ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

const NAMED: Record<string, string> = {
  week1: 'every week',
  week2: 'every 2 weeks',
  month1: 'every month',
  month3: 'every 3 months',
  month6: 'every 6 months',
  month12: 'every year',
};

/** Follows an amount: "$50.00 every 2 weeks", "$900.00 once, on Jun 10, 2027". */
export function describeSchedule(schedule: Schedule): string {
  switch (schedule.type) {
    case 'once':
      return `once, on ${formatDate(schedule.date)}`;
    case 'every':
      return (
        NAMED[`${schedule.unit}${schedule.interval}`] ??
        `every ${schedule.interval} ${schedule.unit}s`
      );
    case 'semiMonthly': {
      const [first, second] = [...schedule.days].sort((a, b) => a - b) as [number, number];
      return `twice a month, on the ${ordinal(first)} and ${ordinal(second)}`;
    }
    case 'payPlan': {
      const { termMonths, payments, renews } = schedule;
      const fees = termFees(schedule);
      return [
        `${renews ? 'every' : 'for'} ${termMonths} months`,
        payments.length === 1 ? ', paid in full' : `, in ${payments.length} payments`,
        fees > 0 && `, plus ${formatExact(fees)} in fees`,
      ]
        .filter(Boolean)
        .join('');
    }
  }
}
