// SPDX-License-Identifier: GPL-3.0-or-later
/** Everything one screen of a budget shows, worked out from the budget and what was chosen. */
import type { Category } from './categories';
import { ledger, takeHomeOnly, totals, type Line, type Totals } from './ledger';
import { occurrences, type Occurrence } from './occurrences';
import { resolveScope } from './scope';
import { averagePer, ratePer, type Period } from './snapshot';
import type { Budget, DateRange, IsoDate, Item } from './types';
import { dueWindow, type DueWindow, type Window } from './window';

/** What a week, month or year averages out to, or what really falls in one. */
export type Mode = 'average' | 'due';

export interface Choices {
  mode: Mode;
  window: Window;
  /** A date in the week, month or year shown under "Actually due". Null follows today. */
  showing: IsoDate | null;
  /** Counts what is taken out before payday, and the employer match. */
  fullPay: boolean;
}

export interface View {
  whole: DateRange;
  counted: DateRange | null;
  /** Averages have no "all dates", so they use months instead. */
  period: Period;
  due: DueWindow | null;
  dueFor: (item: Item) => Occurrence[];
  /** An item's amount in the chosen mode, in cents. */
  amount: (item: Item) => number;
  lines: Line[];
  totals: Totals;
  averageLeft: number;
  /** Whether `fullPay` makes a difference. */
  hasPayDetails: boolean;
}

export function viewOf(
  budget: Budget,
  custom: readonly Category[],
  today: IsoDate,
  { mode, window, showing, fullPay }: Choices,
): View {
  const { items } = budget;
  const { whole, counted } = resolveScope(budget.scope, today);
  const period: Period = window === 'all' ? 'month' : window;
  const due = counted && dueWindow(window, showing ?? today, whole, counted);
  const datesDue = new Map(items.map((i) => [i.id, due ? occurrences(i, due.range) : []] as const));
  const dueFor = (item: Item) => datesDue.get(item.id) ?? [];
  const averages = (item: Item) => ({
    amount: averagePer(period, item, whole, today),
    times: ratePer(period, item, whole, today),
  });
  const reallyDue = (item: Item) => ({
    amount: dueFor(item).reduce((sum, o) => sum + o.amount, 0),
    times: dueFor(item).length,
  });
  const measure = mode === 'average' ? averages : reallyDue;
  const all = ledger(items, custom, measure);
  const lines = fullPay ? all : takeHomeOnly(all);
  return {
    whole,
    counted,
    period,
    due,
    dueFor,
    amount: (item) => measure(item).amount,
    lines,
    totals: totals(lines),
    averageLeft: totals(ledger(items, custom, averages)).left,
    hasPayDetails: items.some((i) => i.kind === 'income' && i.paycheck),
  };
}
