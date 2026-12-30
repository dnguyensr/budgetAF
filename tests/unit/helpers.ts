// SPDX-License-Identifier: GPL-3.0-or-later
import type { Budget, Item } from '../../src/core/types';
import type { SavedState } from '../../src/state/schema';
import { emptyState } from '../../src/state/schema';
import type { KeyValueStore } from '../../src/state/storage';

/** Stands in for localStorage. */
export function memoryStorage(
  initial: Record<string, string> = {},
  fail: { reads?: boolean; writes?: boolean } = {},
): KeyValueStore & { data: Map<string, string>; fail: typeof fail } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    fail,
    get length() {
      return data.size;
    },
    key(index) {
      return [...data.keys()][index] ?? null;
    },
    getItem(key) {
      if (fail.reads) throw new Error('SecurityError');
      return data.get(key) ?? null;
    },
    setItem(key, value) {
      if (fail.writes) throw new Error('QuotaExceededError');
      data.set(key, value);
    },
    removeItem(key) {
      data.delete(key);
    },
  };
}

export const NOW = new Date(2026, 10, 8, 12);
export const TODAY = '2026-11-08';

export function rent(extra: Partial<Item> = {}): Item {
  return {
    id: 'rent',
    name: 'Rent',
    kind: 'expense',
    categoryId: 'housing',
    schedule: { type: 'every', unit: 'month', interval: 1, start: '2026-11-01', amount: 180000 },
    ...extra,
  };
}

export function budgetOf(items: Item[], extra: Partial<Budget> = {}): Budget {
  return {
    id: 'home',
    name: 'Home',
    scope: { length: 'year', start: '2026-11-01', include: 'all' },
    items,
    ...extra,
  };
}

export function savedWith(...budgets: Budget[]): SavedState {
  return { ...emptyState(), budgets, activeBudgetId: budgets[0]?.id ?? null };
}

/** The item as a form hands it over, before it has an ID. */
export function withoutId(item: Item): Omit<Item, 'id'> {
  const copy: Partial<Item> = { ...item };
  delete copy.id;
  return copy as Omit<Item, 'id'>;
}
