// SPDX-License-Identifier: GPL-3.0-or-later
import type { Kind } from './types';

export interface Category {
  id: string;
  name: string;
  kind: Kind;
  /** An expense category for money the user keeps, not spends. */
  saves?: true;
}

/** The three lists a budget is shown in. */
export type Section = 'income' | 'spending' | 'saved';

export function sectionOf(category: Category): Section {
  if (category.kind === 'income') return 'income';
  return category.saves ? 'saved' : 'spending';
}

/** Saved budgets refer to these by ID: rename freely, but never reuse or change an ID. */
export const DEFAULT_CATEGORIES: readonly Category[] = [
  { id: 'paycheck', name: 'Paycheck', kind: 'income' },
  { id: 'other-income', name: 'Other income', kind: 'income' },
  { id: 'housing', name: 'Housing', kind: 'expense' },
  { id: 'utilities', name: 'Utilities', kind: 'expense' },
  { id: 'groceries', name: 'Groceries', kind: 'expense' },
  { id: 'dining', name: 'Dining out', kind: 'expense' },
  { id: 'transportation', name: 'Transportation', kind: 'expense' },
  { id: 'insurance', name: 'Insurance', kind: 'expense' },
  { id: 'health', name: 'Health', kind: 'expense' },
  { id: 'subscriptions', name: 'Subscriptions', kind: 'expense' },
  { id: 'debt', name: 'Debt payments', kind: 'expense' },
  { id: 'savings', name: 'Savings', kind: 'expense', saves: true },
  { id: 'investments', name: 'Investments', kind: 'expense', saves: true },
  { id: 'fun', name: 'Fun and travel', kind: 'expense' },
  { id: 'other-expense', name: 'Other', kind: 'expense' },
];

/** The defaults for a kind, then the user's own. */
export function categoriesFor(kind: Kind, custom: readonly Category[]): Category[] {
  return [...DEFAULT_CATEGORIES, ...custom].filter((c) => c.kind === kind);
}

export function categoriesIn(section: Section, custom: readonly Category[]): Category[] {
  return [...DEFAULT_CATEGORIES, ...custom].filter((c) => sectionOf(c) === section);
}

/** An item's category, or the "Other" of its kind if that category no longer exists. */
export function findCategory(id: string, kind: Kind, custom: readonly Category[]): Category {
  const options = categoriesFor(kind, custom);
  const fallback = kind === 'income' ? 'other-income' : 'other-expense';
  return (options.find((c) => c.id === id) ?? options.find((c) => c.id === fallback)) as Category;
}
