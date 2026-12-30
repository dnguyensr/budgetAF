// SPDX-License-Identifier: GPL-3.0-or-later
/** The item form's text fields, and turning them into an item (or a list of what's wrong). */
import { findCategory, type Category } from '../core/categories';
import { isIsoDate } from '../core/dates';
import { formatExact, parseAmount } from '../core/money';
import type {
  AmountChange,
  Cents,
  DeductionType,
  IsoDate,
  Item,
  Kind,
  Paycheck,
  Schedule,
} from '../core/types';
import { MAX_INTERVAL, MAX_NOTE } from '../state/schema';
import { emptyPlan, planDraftOf, readPlan, type PlanDraft } from './plan-draft';
import { cleanName, type NewCategory, type NewItem } from '../state/store';

export const NEW_CATEGORY = 'new';
/** A new category for money that's kept. */
export const NEW_SAVED_CATEGORY = 'new-saved';

export function isNewCategory(categoryId: string): boolean {
  return categoryId === NEW_CATEGORY || categoryId === NEW_SAVED_CATEGORY;
}

export const DEDUCTION_TYPES: { id: DeductionType; label: string }[] = [
  { id: 'tax', label: 'Tax' },
  { id: 'retirement-pre', label: 'Retirement, pre-tax (401(k), 403(b))' },
  { id: 'retirement-post', label: 'Retirement, post-tax (Roth)' },
  { id: 'hsa', label: 'Health savings (HSA)' },
  { id: 'other-pre', label: 'Insurance or other, pre-tax' },
  { id: 'other-post', label: 'Insurance or other, post-tax' },
];

/** Frequencies offered by name; anything else is "custom". */
export const FREQUENCIES = [
  { id: 'week1', label: 'Every week' },
  { id: 'week2', label: 'Every 2 weeks' },
  { id: 'semiMonthly', label: 'Twice a month' },
  { id: 'month1', label: 'Every month' },
  { id: 'month3', label: 'Every 3 months' },
  { id: 'month6', label: 'Every 6 months' },
  { id: 'month12', label: 'Every year' },
  { id: 'payPlan', label: 'Payment plan…' },
  { id: 'custom', label: 'Custom…' },
  { id: 'once', label: 'One time' },
] as const;

export type Frequency = (typeof FREQUENCIES)[number]['id'];

/** Categories that usually don't happen monthly. */
const USUAL_FREQUENCY: Partial<Record<string, Frequency>> = {
  paycheck: 'week2',
  groceries: 'week1',
  dining: 'week1',
  insurance: 'payPlan',
};

/** A starting guess for how often something in this category happens. */
export function usualFrequency(categoryId: string): Frequency {
  return USUAL_FREQUENCY[categoryId] ?? 'month1';
}

export interface DeductionDraft {
  name: string;
  type: DeductionType;
  amount: string;
}

export interface ChangeDraft {
  from: string;
  amount: string;
}

/** What a "quick" retirement amount is saved as. */
const RETIREMENT = { name: 'Retirement', type: 'retirement-pre' } as const;

/** The rows a pay stub starts with. Rows left blank aren't saved. */
const STUB_ROWS: DeductionDraft[] = [
  { name: 'Federal income tax', type: 'tax', amount: '' },
  { name: 'Social Security', type: 'tax', amount: '' },
  { name: 'Medicare', type: 'tax', amount: '' },
  { name: 'State income tax', type: 'tax', amount: '' },
  { ...RETIREMENT, amount: '' },
  { name: 'Health insurance', type: 'other-pre', amount: '' },
];

export interface ItemDraft {
  kind: Kind;
  /** Empty until one is chosen, or one of the "new" ones above. */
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
  /** "quick" takes the take-home amount; "stub" works it out from gross pay and deductions. */
  payMode: 'quick' | 'stub';
  /** Quick mode only: the one deduction it has room for. */
  retirement: string;
  match: string;
  /** Stub mode only. */
  gross: string;
  deductions: DeductionDraft[];
  changes: ChangeDraft[];
  /** For "payment plan"; `amount` is then the price of a term. */
  plan: PlanDraft;
}

export type TextField = Exclude<keyof ItemDraft, 'deductions' | 'changes' | 'plan'>;
export type DraftErrors = Partial<
  Record<
    | TextField
    | `${'deduction' | 'changeDate' | 'changeAmount' | 'paymentDate' | 'paymentAmount'}-${number}`
    | 'fee',
    string
  >
>;

export type DraftResult =
  { item: NewItem; newCategory?: NewCategory; errors?: undefined } | { errors: DraftErrors };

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
    payMode: 'quick',
    retirement: '',
    match: '',
    gross: '',
    deductions: [],
    changes: [],
    plan: emptyPlan(today),
  };
}

const amountText = (cents: Cents) => formatExact(cents).replace('$', '');

/** An optional amount: blank is zero, null is a mistake. */
const optionalAmount = (text: string) => (text.trim() ? parseAmount(text) : 0);

/** Gross pay minus the deductions, or null if any of them can't be read. */
export function takeHome(draft: ItemDraft): Cents | null {
  let left = parseAmount(draft.gross);
  for (const row of draft.deductions) {
    const amount = optionalAmount(row.amount);
    if (left === null || amount === null) return null;
    left -= amount;
  }
  return left;
}

/** Moves between the two ways of describing a paycheck, carrying over what both can hold. */
export function switchPayMode(draft: ItemDraft): Partial<ItemDraft> {
  if (draft.payMode === 'stub') {
    const net = takeHome(draft);
    return { payMode: 'quick', ...(net !== null && net > 0 && { amount: amountText(net) }) };
  }
  // Coming back to a pay stub that was already filled in.
  if (draft.deductions.some((d) => d.amount.trim())) return { payMode: 'stub' };
  const amount = parseAmount(draft.amount);
  const retirement = optionalAmount(draft.retirement);
  const gross = amount !== null && retirement !== null ? amountText(amount + retirement) : '';
  const deductions = STUB_ROWS.map((row) =>
    row.type === RETIREMENT.type ? { ...row, amount: draft.retirement } : row,
  );
  return { payMode: 'stub', gross, deductions };
}

function paycheckDraft({ paycheck, schedule }: Item): Partial<ItemDraft> {
  if (!paycheck) return {};
  const { deductions, match } = paycheck;
  const matchText = match ? { match: amountText(match) } : {};
  const [first, ...others] = deductions;
  if (!first) return matchText;
  if (!others.length && first.name === RETIREMENT.name && first.type === RETIREMENT.type) {
    return { ...matchText, retirement: amountText(first.amount) };
  }
  const gross = deductions.reduce((sum, d) => sum + d.amount, schedule.amount);
  return {
    ...matchText,
    payMode: 'stub',
    gross: amountText(gross),
    deductions: deductions.map((d) => ({ ...d, amount: amountText(d.amount) })),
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
    ...emptyDraft(item.kind, schedule.type === 'once' ? schedule.date : schedule.start),
    name: item.name,
    amount: amountText(schedule.amount),
    frequency: frequencyOf(schedule),
    ...(schedule.type === 'payPlan' && { plan: planDraftOf(schedule) }),
    ...(schedule.type === 'every' && { interval: String(schedule.interval), unit: schedule.unit }),
    ...(schedule.type === 'semiMonthly' && {
      day1: String(schedule.days[0]),
      day2: String(schedule.days[1]),
    }),
    end: item.end ?? '',
    categoryId: item.categoryId,
    note: item.note ?? '',
    ...(schedule.type !== 'once' && {
      changes: (schedule.changes ?? []).map((c) => ({ ...c, amount: amountText(c.amount) })),
    }),
    ...paycheckDraft(item),
  };
}

function wholeNumber(text: string, max: number): number | null {
  const n = /^\s*\d{1,4}\s*$/.test(text) ? Number(text) : 0;
  return n >= 1 && n <= max ? n : null;
}

/** Reads the paycheck details, adding to `errors`. Returns nothing if there are none. */
function readPaycheck(draft: ItemDraft, errors: DraftErrors): Paycheck | undefined {
  const wrong = 'Enter an amount like 250 or 250.75, or leave this empty.';
  const match = optionalAmount(draft.match);
  if (match === null) errors.match = wrong;
  const rows =
    draft.payMode === 'stub' ? draft.deductions : [{ ...RETIREMENT, amount: draft.retirement }];
  const deductions = rows.flatMap((row, i) => {
    const amount = optionalAmount(row.amount);
    if (amount === null) {
      errors[draft.payMode === 'stub' ? (`deduction-${i}` as const) : 'retirement'] = wrong;
    }
    return amount ? [{ name: cleanName(row.name) || 'Deduction', type: row.type, amount }] : [];
  });
  if (!deductions.length && !match) return undefined;
  return { deductions, ...(match && { match }) };
}

/** Reads the later amounts, oldest first, adding to `errors`. Rows left blank are ignored. */
function readChanges(draft: ItemDraft, errors: DraftErrors): AmountChange[] {
  const changes: AmountChange[] = [];
  draft.changes.forEach((row, i) => {
    if (!row.from && !row.amount.trim()) return;
    const amount = parseAmount(row.amount);
    if (!isIsoDate(row.from)) errors[`changeDate-${i}`] = 'Enter a date.';
    else if (row.from <= draft.date) {
      errors[`changeDate-${i}`] = 'Pick a date after the first date.';
    } else if (changes.some((c) => c.from === row.from)) {
      errors[`changeDate-${i}`] = 'Another change has this date.';
    }
    if (!amount) errors[`changeAmount-${i}`] = 'Enter an amount above zero.';
    changes.push({ from: row.from, amount: amount ?? 0 });
  });
  return changes.sort((a, b) => (a.from < b.from ? -1 : 1));
}

/** `original` is the item being edited; anything the form doesn't show is kept from it. */
export function readDraft(
  draft: ItemDraft,
  customCategories: readonly Category[],
  original?: Item,
): DraftResult {
  const errors: DraftErrors = {};
  if (!draft.categoryId) errors.categoryId = 'Choose a category.';
  const newName = isNewCategory(draft.categoryId) ? cleanName(draft.newCategory) : undefined;
  if (newName === '') errors.newCategory = 'Name the new category.';
  const name =
    cleanName(draft.name) ||
    (newName ?? findCategory(draft.categoryId, draft.kind, customCategories).name);

  const stub = draft.kind === 'income' && draft.payMode === 'stub';
  const amount = stub ? takeHome(draft) : parseAmount(draft.amount);
  const wrong = 'Enter an amount above zero, like 1,250 or 12.95.';
  if (!stub && !amount) errors.amount = wrong;
  if (stub && !parseAmount(draft.gross)) errors.gross = wrong;
  else if (stub && amount !== null && amount <= 0) {
    errors.gross = 'The deductions leave nothing to take home. Check the amounts.';
  }
  const paycheck = draft.kind === 'income' ? readPaycheck(draft, errors) : undefined;

  if (!isIsoDate(draft.date)) errors.date = 'Enter a date.';
  const once = draft.frequency === 'once';
  const end = once ? '' : draft.end;
  if (end && !isIsoDate(end)) errors.end = 'Enter a full date, or leave this empty.';
  else if (end && end < draft.date) errors.end = 'This is before the first date.';

  const start = draft.date;
  const changes = once ? [] : readChanges(draft, errors);
  const base = { start, amount: amount ?? 0, ...(changes.length > 0 && { changes }) };
  let schedule: Schedule;
  if (draft.frequency === 'once') {
    schedule = { type: 'once', date: start, amount: base.amount };
  } else if (draft.frequency === 'payPlan') {
    schedule = { type: 'payPlan', ...base, ...readPlan(draft, errors) };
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
      ...(paycheck && { paycheck }),
    },
    ...(newName !== undefined && {
      newCategory: {
        name: newName,
        ...(draft.categoryId === NEW_SAVED_CATEGORY && { saves: true as const }),
      },
    }),
  };
}
