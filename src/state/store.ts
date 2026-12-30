// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The app's state and every action that changes it. Changes are saved right away: they come
 * from submitted forms and buttons, not from typing.
 */
import { computed, signal } from '@preact/signals';
import { categoriesIn, sectionOf, type Category } from '../core/categories';
import { localToday } from '../core/dates';
import { periodStart } from '../core/scope';
import type { Budget, Item } from '../core/types';
import {
  emptyState,
  MAX_BUDGETS,
  MAX_ITEMS,
  MAX_NAME,
  parseSaved,
  type SavedState,
} from './schema';
import { loadState, removeUnreadable, saveState, type KeyValueStore } from './storage';

export interface StoreOptions {
  storage: KeyValueStore | undefined;
  now?: () => Date;
  randomId?: () => string;
}

export type NewItem = Omit<Item, 'id'>;
export type NewCategory = Omit<Category, 'id' | 'kind'>;

/** Trims, collapses spaces and cuts to the longest name we save. */
export function cleanName(text: string): string {
  return text.trim().replace(/\s+/g, ' ').slice(0, MAX_NAME).trim();
}

/** Adds to a name, shortening the name if needed so the result still fits. */
function withSuffix(name: string, suffix: string): string {
  return name.slice(0, MAX_NAME - suffix.length).trim() + suffix;
}

/** A category that already does the same job under the same name. */
function findSame(category: Omit<Category, 'id'>, custom: readonly Category[]) {
  const name = category.name.toLowerCase();
  const candidates = categoriesIn(sectionOf({ ...category, id: '' }), custom);
  return candidates.find((c) => c.name.toLowerCase() === name);
}

export function createStore({
  storage,
  now = () => new Date(),
  randomId = () => crypto.randomUUID(),
}: StoreOptions) {
  const loaded = loadState(storage, now());
  const state = signal<SavedState>(loaded.state);
  const today = signal(localToday(now()));
  const saveFailed = signal(false);
  /** The last deletion or import, until the next change. */
  const undoable = signal<{ message: string; previous: SavedState } | null>(null);

  const budget = computed<Budget | undefined>(
    () =>
      state.value.budgets.find((b) => b.id === state.value.activeBudgetId) ??
      state.value.budgets[0],
  );

  function commit(change: Partial<SavedState>, undoMessage?: string) {
    const previous = state.value;
    const next = { ...previous, ...change };
    // A category of the user's own lasts as long as something uses it.
    const used = new Set(next.budgets.flatMap((b) => b.items.map((i) => i.categoryId)));
    next.categories = next.categories.filter((c) => used.has(c.id));
    state.value = next;
    undoable.value = undoMessage === undefined ? null : { message: undoMessage, previous };
    if (storage) saveFailed.value = !saveState(storage, next);
  }

  function updateBudget(id: string, update: (b: Budget) => Budget, undoMessage?: string) {
    commit({ budgets: state.value.budgets.map((b) => (b.id === id ? update(b) : b)) }, undoMessage);
  }

  function addBudget(budgetToAdd: Omit<Budget, 'id'>) {
    if (state.value.budgets.length >= MAX_BUDGETS) return;
    const id = randomId();
    commit({ budgets: [...state.value.budgets, { ...budgetToAdd, id }], activeBudgetId: id });
  }

  return {
    state,
    today,
    budget,
    saveFailed,
    undoable,
    loadStatus: loaded.status,

    /** Covers 12 months from the start of this one, so upcoming bills are always inside it. */
    createBudget(name: string) {
      const start = periodStart('month', 'this', today.value);
      addBudget({
        name: cleanName(name),
        scope: { length: 'year', start, include: 'all' },
        items: [],
      });
    },

    duplicateBudget(source: Budget) {
      addBudget({
        ...source,
        name: withSuffix(source.name, ' (copy)'),
        items: source.items.map((item) => ({ ...item, id: randomId() })),
      });
    },

    renameBudget(id: string, name: string) {
      updateBudget(id, (b) => ({ ...b, name: cleanName(name) }));
    },

    selectBudget(id: string) {
      commit({ activeBudgetId: id });
    },

    deleteBudget(target: Budget) {
      const budgets = state.value.budgets.filter((b) => b.id !== target.id);
      commit({ budgets, activeBudgetId: budgets[0]?.id ?? null }, `Deleted "${target.name}".`);
    },

    /** Adds an item, or replaces the one with `id`. `newCategory` files it under a new name. */
    saveItem(budgetId: string, item: NewItem, id?: string, newCategory?: NewCategory) {
      let { categories } = state.value;
      let { categoryId } = item;
      if (newCategory !== undefined) {
        const wanted = { ...newCategory, name: cleanName(newCategory.name), kind: item.kind };
        const existing = findSame(wanted, categories);
        categoryId = existing?.id ?? randomId();
        if (!existing) categories = [...categories, { ...wanted, id: categoryId }];
      }
      const saved: Item = { ...item, categoryId, id: id ?? randomId() };
      const budgets = state.value.budgets.map((b) => {
        if (b.id !== budgetId) return b;
        if (b.items.some((i) => i.id === id)) {
          return { ...b, items: b.items.map((i) => (i.id === id ? saved : i)) };
        }
        return b.items.length >= MAX_ITEMS ? b : { ...b, items: [...b.items, saved] };
      });
      commit({ budgets, categories });
    },

    setPaused(budgetId: string, itemId: string, paused: boolean) {
      updateBudget(budgetId, (b) => ({
        ...b,
        items: b.items.map((i) => (i.id === itemId ? { ...i, paused } : i)),
      }));
    },

    deleteItem(budgetId: string, item: Item) {
      updateBudget(
        budgetId,
        (b) => ({ ...b, items: b.items.filter((i) => i.id !== item.id) }),
        `Deleted "${item.name}".`,
      );
    },

    /** Adds a file's budgets next to the current ones. Everything gets a new ID. */
    addImported(imported: SavedState) {
      const { budgets, categories } = state.value;
      if (budgets.length + imported.budgets.length > MAX_BUDGETS) return;
      const merged = [...categories];
      const newIds = new Map<string, string>();
      for (const category of imported.categories) {
        const existing = findSame(category, merged);
        const id = existing?.id ?? randomId();
        if (!existing) merged.push({ ...category, id });
        newIds.set(category.id, id);
      }
      const names = new Set(budgets.map((b) => b.name));
      const added = imported.budgets.map((b) => ({
        ...b,
        id: randomId(),
        name: names.has(b.name) ? withSuffix(b.name, ' (imported)') : b.name,
        items: b.items.map((i) => ({
          ...i,
          id: randomId(),
          categoryId: newIds.get(i.categoryId) ?? i.categoryId,
        })),
      }));
      const what = added.length === 1 ? `"${added[0]?.name}"` : `${added.length} budgets`;
      commit(
        {
          budgets: [...budgets, ...added],
          categories: merged,
          activeBudgetId: added[0]?.id ?? null,
        },
        `Imported ${what}.`,
      );
    },

    replaceAll(imported: SavedState) {
      commit(imported, 'Replaced all your budgets.');
    },

    /** Erases what this app saved, except the theme. */
    startOver() {
      commit(emptyState(), 'Erased all your budgets.');
      if (storage) removeUnreadable(storage);
    },

    undo() {
      if (undoable.value) commit(undoable.value.previous);
    },

    dismissUndo() {
      undoable.value = null;
    },

    /** Another tab saved: show what it saved instead of overwriting it later. */
    adoptSaved(text: string | null) {
      const saved = text === null ? null : parseSaved(text);
      if (!saved) return;
      state.value = saved;
      undoable.value = null;
    },

    /** Call when the page comes back into view: it may have been open past midnight. */
    refreshToday() {
      today.value = localToday(now());
    },
  };
}

export type Store = ReturnType<typeof createStore>;
