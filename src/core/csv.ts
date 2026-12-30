// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Spreadsheet files. Income is positive and expenses are negative, so adding up a column gives
 * what's left. Amounts are plain numbers, without "$", so spreadsheets can calculate with them.
 */
import { findCategory, sectionOf, type Category, type Section } from './categories';
import { describeSchedule } from './describe';
import { amountOn, occurrences, scheduleStart } from './occurrences';
import { averagePer, itemStatus, type ItemStatus } from './snapshot';
import type { DateRange, IsoDate, Item } from './types';

type Cell = string | number;

/**
 * Quotes where needed (RFC 4180). Text that a spreadsheet would run as a formula gets a leading
 * apostrophe: a budget file from someone else could hold an item named "=HYPERLINK(...)".
 */
function cell(value: Cell): string {
  if (typeof value === 'number') return value.toFixed(2);
  const safe = /^[\s]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** The byte-order mark makes Excel read accents and symbols correctly. */
function toCsv(rows: Cell[][]): string {
  return `\uFEFF${rows.map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`;
}

/** Cents to signed dollars. Adding 0 turns -0 into 0. */
function dollars(item: Item, cents: number): number {
  return ((item.kind === 'income' ? 1 : -1) * Math.round(cents)) / 100 + 0;
}

const TYPE: Record<Section, string> = { income: 'Income', spending: 'Expense', saved: 'Savings' };
const STATUS: Record<ItemStatus, string> = {
  active: '',
  paused: 'Paused',
  once: 'One time',
  ended: 'Ended',
  later: 'Starts later',
};

/** One row per item, with its averages. */
export function summaryCsv(
  items: readonly Item[],
  custom: readonly Category[],
  whole: DateRange,
  today: IsoDate,
): string {
  const rows = items.map((item): Cell[] => {
    const start = scheduleStart(item.schedule);
    const category = findCategory(item.categoryId, item.kind, custom);
    return [
      TYPE[sectionOf(category)],
      category.name,
      item.name,
      dollars(item, amountOn(item.schedule, today > start ? today : start)),
      describeSchedule(item.schedule),
      dollars(item, averagePer('week', item, whole, today)),
      dollars(item, averagePer('month', item, whole, today)),
      dollars(item, averagePer('year', item, whole, today)),
      STATUS[itemStatus(item, whole, today)],
      item.note ?? '',
    ];
  });
  const header =
    'Type,Category,Name,Amount,How often,Average per week,Average per month,Average per year,Not in averages,Note';
  return toCsv([header.split(','), ...rows]);
}

/** One row per dated payment in the range, oldest first. */
export function paymentsCsv(
  items: readonly Item[],
  custom: readonly Category[],
  range: DateRange,
): string {
  const rows = items
    .flatMap((item) => occurrences(item, range).map((o) => ({ item, ...o })))
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
    .map(({ item, date, amount }): Cell[] => {
      const category = findCategory(item.categoryId, item.kind, custom);
      return [date, TYPE[sectionOf(category)], category.name, item.name, dollars(item, amount)];
    });
  return toCsv([['Date', 'Type', 'Category', 'Name', 'Amount'], ...rows]);
}
