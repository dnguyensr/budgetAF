// SPDX-License-Identifier: GPL-3.0-or-later
/** The item form's text fields, and turning them into an item (or a list of what's wrong). */
import { findCategory, type Category } from '../core/categories';
import { isIsoDate } from '../core/dates';
import { formatExact, parseAmount } from '../core/money';
import { scheduleStart } from '../core/occurrences';
import type { IsoDate, Item, Kind, Schedule } from '../core/types';
import { MAX_INTERVAL, MAX_NOTE } from '../state/schema';
import { cleanName, type NewItem } from '../state/store';

export const NEW_CATEGORY = 'new';

/** Frequencies offered by name; anything else is "custom". */
export const FREQUENCIES = [
  { id: 'week1', label: 'Every week' },
  { id: 'week2', label: 'Every 2 weeks' },
  { id: 'semiMonthly', label: 'Twice a month' },
  { id: 'month1', label: 'Every month' },
  { id: 'month3', label: 'Every 3 months' },
  { id: 'month6', label: 'Every 6 months' },
  { id: 'month12', label: 'Every year' },
  { id: 'custom', label: 'Custom…' },
  { id: 'once', label: 'One time' },
] as const;

export type Frequency = (typeof FREQUENCIES)[number]['id'];

/** Categories that usually don't happen monthly. */
const USUAL_FREQUENCY: Partial<Record<string, Frequency>> = {
  paycheck: 'week2',
  groceries: 'week1',
  dining: 'week1',
};

/** A starting guess for how often something in this category happens. */
export function usualFrequency(categoryId: string): Frequency {
  return USUAL_FREQUENCY[categoryId] ?? 'month1';
}

export interface ItemDraft {
  kind: Kind;
  /** Empty until one is chosen, or NEW_CATEGORY. */
  categoryId: string;
  newCategory: string;
  /** May be left empty: the item is then named after its category. */
  name: string;
  amount: string;
  frequency: Frequency;
  /** For "custom". */
  interval: string;
  unit: 'week' | 'month';
  /** For "twice a month". */
  day1: string;
  day2: string;
  date: string;
  end: string;
  note: string;
}

export type DraftErrors = Partial<Record<keyof ItemDraft, string>>;

export type DraftResult =
  { item: NewItem; newCategory?: string; errors?: undefined } | { errors: DraftErrors };

export function emptyDraft(kind: Kind, today: IsoDate): ItemDraft {
  // Expenses start without a category, so none gets filed under the wrong one unnoticed.
  const categoryId = kind === 'income' ? 'paycheck' : '';
  return {
    kind,
    categoryId,
    newCategory: '',
    name: '',
    amount: '',
    frequency: usualFrequency(categoryId),
    interval: '2',
    unit: 'month',
    day1: '1',
    day2: '15',
    date: today,
    end: '',
    note: '',
  };
}

function frequencyOf(schedule: Schedule): Frequency {
  if (schedule.type !== 'every') return schedule.type;
  const id = `${schedule.unit}${schedule.interval}`;
  return FREQUENCIES.find((f) => f.id === id)?.id ?? 'custom';
}

export function draftOf(item: Item): ItemDraft {
  const { schedule } = item;
  return {
    ...emptyDraft(item.kind, scheduleStart(schedule)),
    name: item.name,
    amount: formatExact(schedule.amount).replace('$', ''),
    frequency: frequencyOf(schedule),
    ...(schedule.type === 'every' && { interval: String(schedule.interval), unit: schedule.unit }),
    ...(schedule.type === 'semiMonthly' && {
      day1: String(schedule.days[0]),
      day2: String(schedule.days[1]),
    }),
    end: item.end ?? '',
    categoryId: item.categoryId,
    note: item.note ?? '',
  };
}

function wholeNumber(text: string, max: number): number | null {
  const n = /^\s*\d{1,4}\s*$/.test(text) ? Number(text) : 0;
  return n >= 1 && n <= max ? n : null;
}

/** `original` is the item being edited; anything the form doesn't show is kept from it. */
export function readDraft(
  draft: ItemDraft,
  customCategories: readonly Category[],
  original?: Item,
): DraftResult {
  const errors: DraftErrors = {};
  if (!draft.categoryId) errors.categoryId = 'Choose a category.';
  const newCategory = draft.categoryId === NEW_CATEGORY ? cleanName(draft.newCategory) : undefined;
  if (newCategory === '') errors.newCategory = 'Name the new category.';
  const name =
    cleanName(draft.name) ||
    (newCategory ?? findCategory(draft.categoryId, draft.kind, customCategories).name);

  const amount = parseAmount(draft.amount);
  if (!amount) errors.amount = 'Enter an amount above zero, like 1,250 or 12.95.';

  if (!isIsoDate(draft.date)) errors.date = 'Enter a date.';
  const once = draft.frequency === 'once';
  const end = once ? '' : draft.end;
  if (end && !isIsoDate(end)) errors.end = 'Enter a full date, or leave this empty.';
  else if (end && end < draft.date) errors.end = 'This is before the first date.';

  const start = draft.date;
  const changes =
    original && original.schedule.type !== 'once' ? original.schedule.changes : undefined;
  const base = { start, amount: amount ?? 0, ...(changes && { changes }) };
  let schedule: Schedule;
  if (draft.frequency === 'once') {
    schedule = { type: 'once', date: start, amount: base.amount };
  } else if (draft.frequency === 'semiMonthly') {
    const day1 = wholeNumber(draft.day1, 31);
    const day2 = wholeNumber(draft.day2, 31);
    if (day1 === null) errors.day1 = 'Enter a day from 1 to 31.';
    if (day2 === null) errors.day2 = 'Enter a day from 1 to 31.';
    else if (day1 === day2) errors.day2 = 'Pick two different days.';
    schedule = { type: 'semiMonthly', days: [day1 ?? 1, day2 ?? 1], ...base };
  } else {
    const custom = draft.frequency === 'custom';
    const interval = custom
      ? wholeNumber(draft.interval, MAX_INTERVAL)
      : Number(/\d+$/.exec(draft.frequency)?.[0]);
    if (interval === null) errors.interval = `Enter a whole number from 1 to ${MAX_INTERVAL}.`;
    const unit = custom ? draft.unit : draft.frequency.startsWith('week') ? 'week' : 'month';
    schedule = { type: 'every', unit, interval: interval ?? 1, ...base };
  }

  if (Object.keys(errors).length > 0) return { errors };
  const note = draft.note.trim().slice(0, MAX_NOTE);
  return {
    item: {
      name,
      kind: draft.kind,
      categoryId: draft.categoryId,
      schedule,
      ...(end && { end }),
      ...(original?.paused && { paused: true }),
      ...(note && { note }),
    },
    ...(newCategory !== undefined && { newCategory }),
  };
}
