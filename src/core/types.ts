// SPDX-License-Identifier: GPL-3.0-or-later
/** A whole number of cents, never negative: an item's `kind` says which way the money goes. */
export type Cents = number;

/** A calendar date, 'YYYY-MM-DD'. Dates have no time or time zone, and compare as strings. */
export type IsoDate = string;

/** Inclusive on both ends. */
export interface DateRange {
  from: IsoDate;
  to: IsoDate;
}

/** From this date on, the item costs (or pays) this much instead. */
export interface AmountChange {
  from: IsoDate;
  amount: Cents;
}

export interface OnceSchedule {
  type: 'once';
  date: IsoDate;
  amount: Cents;
}

/** Every N weeks or months from a first date: biweekly is 2 weeks, yearly is 12 months. */
export interface EverySchedule {
  type: 'every';
  unit: 'week' | 'month';
  interval: number;
  start: IsoDate;
  amount: Cents;
  changes?: AmountChange[];
}

/** Two days of every month, such as the 1st and 15th. Not the same as every two weeks. */
export interface SemiMonthlySchedule {
  type: 'semiMonthly';
  days: [number, number];
  start: IsoDate;
  amount: Cents;
  changes?: AmountChange[];
}

export type Schedule = OnceSchedule | EverySchedule | SemiMonthlySchedule;

export type Kind = 'income' | 'expense';

/**
 * Where money taken out of a paycheck goes. "Pre" and "post" (tax) are for the user's own
 * records: a pay stub's tax amounts already reflect the difference, so totals ignore it.
 */
export type DeductionType =
  'tax' | 'retirement-pre' | 'retirement-post' | 'hsa' | 'other-pre' | 'other-post';

export interface Deduction {
  name: string;
  type: DeductionType;
  amount: Cents;
}

/**
 * What happens to a paycheck before it arrives. The item's own amount is always the take-home
 * pay, so gross pay is that plus the deductions.
 */
export interface Paycheck {
  deductions: Deduction[];
  /** Added by the employer on top of gross pay. */
  match?: Cents;
}

export interface Item {
  id: string;
  name: string;
  kind: Kind;
  /** A default category's ID or one of the user's own. Unknown IDs show as "Other". */
  categoryId: string;
  schedule: Schedule;
  /** Last date the item can fall on. */
  end?: IsoDate;
  paused?: boolean;
  note?: string;
  /** Only for income. */
  paycheck?: Paycheck;
}

export interface Scope {
  length: 'week' | 'month' | 'year' | 'multiYear' | 'custom';
  start: IsoDate;
  /** For 'multiYear': 2 to 10. */
  years?: number;
  /** For 'custom': the last date. */
  end?: IsoDate;
  /** 'future' counts from today; 'past' counts up to yesterday. */
  include: 'all' | 'future' | 'past';
}

export interface Budget {
  id: string;
  name: string;
  scope: Scope;
  items: Item[];
}
