// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Splits items into lines of money coming in and going out. Totals and charts both add up these
 * lines, so they can't disagree. A plain expense is one line; a paycheck with deductions is
 * several: gross pay in, then taxes, retirement and the rest out.
 */
import { findCategory, sectionOf, type Category, type Section } from './categories';
import type { Deduction, DeductionType, Item } from './types';

export type Group = Section | 'taxes';

export interface Line {
  /** 'income' is money in; everything else is money out. */
  group: Group;
  categoryId: string;
  categoryName: string;
  itemId: string;
  label: string;
  /** Cents, possibly with a fraction. Always above zero. */
  amount: number;
  /** Taken out or added before payday, so never part of take-home pay. */
  beforePay: boolean;
}

/** How much an item comes to in some period, and how many times it happens in it. */
export interface Measure {
  amount: number;
  times: number;
}

type Target = Pick<Line, 'group' | 'categoryId' | 'categoryName'>;

// IDs with a colon can't belong to a saved category.
const TAXES: Target = { group: 'taxes', categoryId: 'pay:taxes', categoryName: 'Taxes' };
/** Joins insurance paid from take-home pay. */
const INSURANCE: Target = {
  group: 'spending',
  categoryId: 'insurance',
  categoryName: 'Insurance',
};
const FROM_PAY: Target = {
  group: 'spending',
  categoryId: 'pay:deductions',
  categoryName: 'Other deductions',
};
const MATCH: Target = { group: 'income', categoryId: 'pay:match', categoryName: 'Employer match' };
const INVESTMENTS: Target = {
  group: 'saved',
  categoryId: 'investments',
  categoryName: 'Investments',
};
const SAVINGS: Target = { group: 'saved', categoryId: 'savings', categoryName: 'Savings' };

const DEDUCTION_TARGET: Record<DeductionType, Target> = {
  tax: TAXES,
  'retirement-pre': INVESTMENTS,
  'retirement-post': INVESTMENTS,
  hsa: SAVINGS,
  'insurance-pre': INSURANCE,
  'insurance-post': INSURANCE,
  'other-pre': FROM_PAY,
  'other-post': FROM_PAY,
};

function targetOf({ type, name }: Deduction): Target {
  // Paychecks saved before insurance had its own type.
  if (type.startsWith('other') && /\binsurance$/i.test(name)) return INSURANCE;
  return DEDUCTION_TARGET[type];
}

export function ledger(
  items: readonly Item[],
  custom: readonly Category[],
  measure: (item: Item) => Measure,
): Line[] {
  const lines: Line[] = [];
  for (const item of items) {
    const { amount, times } = measure(item);
    const pay = item.kind === 'income' ? item.paycheck : undefined;
    const { deductions = [], match = 0 } = pay ?? {};
    const add = (target: Target, label: string, cents: number, beforePay = false) => {
      if (cents > 0) lines.push({ ...target, itemId: item.id, label, amount: cents, beforePay });
    };
    const category = findCategory(item.categoryId, item.kind, custom);
    const target = {
      group: sectionOf(category),
      categoryId: category.id,
      categoryName: category.name,
    };
    const deducted = deductions.reduce((sum, d) => sum + d.amount, 0) * times;
    add(target, item.name, amount + deducted);
    for (const d of deductions) add(targetOf(d), d.name, d.amount * times, true);
    add(MATCH, item.name, match * times, true);
    add(INVESTMENTS, 'Employer match', match * times, true);
  }
  return lines;
}

/** The same money seen from the bank account: pay counts as what arrives, and nothing before it. */
export function takeHomeOnly(lines: readonly Line[]): Line[] {
  const taken = new Map<string, number>();
  for (const { itemId, group, amount, beforePay } of lines) {
    if (!beforePay) continue;
    // A match is both added and taken out, so it cancels itself.
    taken.set(itemId, (taken.get(itemId) ?? 0) + (group === 'income' ? -amount : amount));
  }
  return lines
    .filter((l) => !l.beforePay)
    .map((l) =>
      l.group === 'income' ? { ...l, amount: l.amount - (taken.get(l.itemId) ?? 0) } : l,
    );
}

export interface Totals {
  /** Gross where it's known, including any employer match. */
  income: number;
  taxes: number;
  spending: number;
  saved: number;
  /** Income minus everything else; negative when overspent. */
  left: number;
  /** The part of income that never reaches the bank account. */
  beforePay: number;
  match: number;
}

export function totals(lines: readonly Line[]): Totals {
  const sum = (keep: (line: Line) => boolean) =>
    lines.reduce((total, line) => (keep(line) ? total + line.amount : total), 0);
  const group = (name: Group) => sum((l) => l.group === name);
  const income = group('income');
  const taxes = group('taxes');
  const spending = group('spending');
  const saved = group('saved');
  return {
    income,
    taxes,
    spending,
    saved,
    left: income - taxes - spending - saved,
    beforePay: sum((l) => l.beforePay && l.group !== 'income'),
    match: sum((l) => l.categoryId === MATCH.categoryId),
  };
}

export interface Part {
  id: string;
  name: string;
  group: Group;
  amount: number;
}

/** Adds up lines that share a key, largest first. */
function addUp(lines: readonly Line[], part: (line: Line) => Omit<Part, 'amount'>): Part[] {
  const parts = new Map<string, Part>();
  for (const line of lines) {
    const next = part(line);
    parts.set(next.id, { ...next, amount: (parts.get(next.id)?.amount ?? 0) + line.amount });
  }
  return [...parts.values()].sort((a, b) => b.amount - a.amount || (a.name < b.name ? -1 : 1));
}

export function byCategory(lines: readonly Line[]): Part[] {
  return addUp(lines, (l) => ({ id: l.categoryId, name: l.categoryName, group: l.group }));
}

/** The lines inside one category. A part's ID starts with its item's ID and a colon. */
export function byLabel(lines: readonly Line[]): Part[] {
  return addUp(lines, (l) => ({ id: `${l.itemId}:${l.label}`, name: l.label, group: l.group }));
}
