// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * The app's state and every action that changes it. Changes are saved right away: they come
 * from submitted forms and buttons, not from typing.
 */
import { computed, signal } from '@preact/signals';
import { categoriesIn, sectionOf, type Category } from '../core/categories';
import { dayNumber, localToday } from '../core/dates';
import { defaultScope } from '../core/scope';
import type { Budget, IsoDate, Item, Scope } from '../core/types';
import {
  emptyState,
  MAX_BUDGETS,
  MAX_ITEMS,
  MAX_NAME,
  parseSaved,
  type SavedState,
} from './schema';
import {
  loadChangedSince,
  loadState,
  readUnreadable,
  removeUnreadable,
  savedText,
  saveChangedSince,
  saveState,
  type KeyValueStore,
} from './storage';

/** How long changes can go without a backup before the app suggests one. */
export const BACKUP_DAYS = 30;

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
  /** What this tab last read or wrote, to notice when another tab saved. */
  let lastSaved = storage ? savedText(storage) : null;
  /** Something this version can't read was saved. Saving again would destroy it. */
  const outdated = signal(loaded.status === 'newer');
  const unreadable = signal<string[]>([
    ...(storage ? readUnreadable(storage) : []),
    // It couldn't be moved aside, so this may be the last chance to keep it.
    ...(loaded.status === 'unreadable' && lastSaved !== null ? [lastSaved] : []),
  ]);
  const changedSince = signal(storage ? loadChangedSince(storage) : null);
  const backupDue = computed(
    () =>
      changedSince.value !== null &&
      dayNumber(today.value) - dayNumber(changedSince.value) >= BACKUP_DAYS &&
      state.value.budgets.some((b) => b.items.length > 0),
  );
  /** The last deletion or import, until the next change. */
  const undoable = signal<{ message: string; previous: SavedState } | null>(null);

  const budget = computed<Budget | undefined>(
    () =>
      state.value.budgets.find((b) => b.id === state.value.activeBudgetId) ??
      state.value.budgets[0],
  );

  function setChangedSince(date: IsoDate | null) {
    changedSince.value = date;
    if (storage) saveChangedSince(storage, date);
  }

  function save(next: SavedState) {
    if (!storage || outdated.value) return;
    saveFailed.value = !saveState(storage, next);
    if (!saveFailed.value) lastSaved = savedText(storage);
  }

  function commit(change: Partial<SavedState>, undoMessage?: string) {
    const previous = state.value;
    const next = { ...previous, ...change };
    // A category of the user's own lasts as long as something uses it.
    const used = new Set(next.budgets.flatMap((b) => b.items.map((i) => i.categoryId)));
    next.categories = next.categories.filter((c) => used.has(c.id));
    state.value = next;
    undoable.value = undoMessage === undefined ? null : { message: undoMessage, previous };
    save(next);
    if (change.budgets && storage && !outdated.value && changedSince.value === null) {
      setChangedSince(today.value);
    }
  }

  function updateBudget(id: string, update: (b: Budget) => Budget, undoMessage?: string) {
    commit({ budgets: state.value.budgets.map((b) => (b.id === id ? update(b) : b)) }, undoMessage);
  }

  function addBudget(budgetToAdd: Omit<Budget, 'id'>) {
    if (state.value.budgets.length >= MAX_BUDGETS) return;
    const id = randomId();
    commit({ budgets: [...state.value.budgets, { ...budgetToAdd, id }], activeBudgetId: id });
  }

  function adoptSaved(text: string | null) {
    if (text === null || text === lastSaved) return;
    const saved = parseSaved(text);
    outdated.value = !saved;
    if (!saved) return;
    lastSaved = text;
    // Each tab keeps showing its own budget, unless that one is gone.
    const shown = budget.value?.id;
    const keep = saved.budgets.some((b) => b.id === shown);
    state.value = keep && shown !== undefined ? { ...saved, activeBudgetId: shown } : saved;
    undoable.value = null;
  }

  return {
    state,
    today,
    budget,
    saveFailed,
    outdated,
    unreadable,
    backupDue,
    undoable,
    loadStatus: loaded.status,

    createBudget(name: string, scope: Scope = defaultScope(today.value)) {
      addBudget({ name: cleanName(name), scope, items: [] });
    },

    duplicateBudget(source: Budget) {
      addBudget({
        ...source,
        name: withSuffix(source.name, ' (copy)'),
        items: source.items.map((item) => ({ ...item, id: randomId() })),
      });
    },

    editBudget(id: string, name: string, scope: Scope) {
      updateBudget(id, (b) => ({ ...b, name: cleanName(name), scope }));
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
      unreadable.value = [];
      setChangedSince(null);
    },

    undo() {
      if (undoable.value) commit(undoable.value.previous);
    },

    dismissUndo() {
      undoable.value = null;
    },

    /** Another tab saved: show what it saved instead of overwriting it later. */
    adoptSaved,

    markBackedUp() {
      setChangedSince(null);
    },

    /** Asks again after another BACKUP_DAYS. */
    postponeBackup() {
      setChangedSince(today.value);
    },

    /**
     * Call when the page comes back into view: it may have been open past midnight, and phones
     * don't tell sleeping tabs what other tabs saved.
     */
    refresh() {
      today.value = localToday(now());
      if (!storage) return;
      adoptSaved(savedText(storage));
      changedSince.value = loadChangedSince(storage);
    },
  };
}

export type Store = ReturnType<typeof createStore>;
