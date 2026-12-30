// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { Budget, Item } from '../../../src/core/types';
import { defaultScope } from '../../../src/core/scope';
import { MAX_BUDGETS, MAX_ITEMS, MAX_NAME, parseSaved } from '../../../src/state/schema';
import { STORAGE_KEY, UNREADABLE_PREFIX } from '../../../src/state/storage';
import { createStore } from '../../../src/state/store';
import { budgetOf, memoryStorage, NOW, rent, savedWith, withoutId, TODAY } from '../helpers';

function setup(...budgets: Budget[]) {
  const storage = memoryStorage(
    budgets.length ? { [STORAGE_KEY]: JSON.stringify(savedWith(...budgets)) } : {},
  );
  let n = 0;
  const clock = { now: NOW };
  const store = createStore({ storage, now: () => clock.now, randomId: () => `id${++n}` });
  const saved = () => parseSaved(storage.data.get(STORAGE_KEY) ?? '');
  return { store, storage, saved, clock };
}
const items = (store: ReturnType<typeof setup>['store']) => store.budget.value?.items ?? [];

describe('budgets', () => {
  it('creates one covering 12 months from this month, selects and saves it', () => {
    const { store, saved } = setup();
    expect(store.budget.value).toBeUndefined();
    store.createBudget('  My   budget ');
    expect(store.budget.value).toEqual({
      id: 'id1',
      name: 'My budget',
      scope: { length: 'year', start: '2026-11-01', include: 'all' },
      items: [],
    });
    expect(saved()).toEqual(store.state.value);
  });

  it('duplicates with fresh IDs, leaving the original alone', () => {
    const { store, saved } = setup(budgetOf([rent()], { name: 'N'.repeat(MAX_NAME) }));
    store.duplicateBudget(store.budget.value as Budget);
    expect(store.budget.value?.name).toBe(`${'N'.repeat(MAX_NAME - 7)} (copy)`);
    expect(items(store)[0]?.id).not.toBe('rent');
    store.deleteItem(store.budget.value?.id ?? '', items(store)[0] as Item);
    expect(store.state.value.budgets[0]?.items).toHaveLength(1);
    expect(saved()).not.toBeNull();
  });

  it('renames, selects, deletes and undoes', () => {
    const { store } = setup(budgetOf([]), budgetOf([], { id: 'trip', name: 'Trip' }));
    store.selectBudget('trip');
    store.editBudget('trip', 'Japan', defaultScope(TODAY));
    expect(store.budget.value?.name).toBe('Japan');
    store.deleteBudget(store.budget.value as Budget);
    expect(store.budget.value?.name).toBe('Home');
    expect(store.undoable.value?.message).toBe('Deleted "Japan".');
    store.undo();
    expect(store.budget.value?.name).toBe('Japan');
    expect(store.undoable.value).toBeNull();
    store.undo();
    expect(store.state.value.budgets).toHaveLength(2);
  });

  it('has no budget after deleting the last one', () => {
    const { store } = setup(budgetOf([]));
    store.deleteBudget(store.budget.value as Budget);
    expect(store.budget.value).toBeUndefined();
  });

  it('stops at limits it could not load again', () => {
    const { store, saved } = setup(
      ...Array.from({ length: MAX_BUDGETS }, (_, i) => budgetOf([], { id: `b${i}` })),
    );
    store.createBudget('One more');
    expect(store.state.value.budgets).toHaveLength(MAX_BUDGETS);
    const many = Array.from({ length: MAX_ITEMS }, (_, i) => rent({ id: `r${i}` }));
    const full = setup(budgetOf(many));
    full.store.saveItem('home', withoutId(rent()));
    expect(items(full.store)).toHaveLength(MAX_ITEMS);
    expect(full.saved()).not.toBeNull();
    expect(saved()).not.toBeNull();
  });
});

describe('items', () => {
  it('adds, edits, pauses, deletes and restores', () => {
    const { store, saved } = setup(budgetOf([]), budgetOf([rent()], { id: 'other' }));
    store.saveItem('home', withoutId(rent()));
    expect(items(store)).toEqual([rent({ id: 'id1' })]);
    store.saveItem('home', withoutId(rent({ name: 'Flat' })), 'id1');
    expect(items(store)).toEqual([rent({ id: 'id1', name: 'Flat' })]);
    store.setPaused('home', 'id1', true);
    expect(items(store)[0]?.paused).toBe(true);
    store.deleteItem('home', items(store)[0] as Item);
    expect(items(store)).toEqual([]);
    store.undo();
    expect(items(store)).toHaveLength(1);
    expect(store.state.value.budgets[1]?.items).toEqual([rent()]);
    expect(saved()).toEqual(store.state.value);
  });

  it('forgets the undo once something else changes, or when dismissed', () => {
    const { store } = setup(budgetOf([rent(), rent({ id: 'r2' })]));
    store.deleteItem('home', rent());
    store.setPaused('home', 'r2', true);
    expect(store.undoable.value).toBeNull();
    store.deleteItem('home', rent({ id: 'r2' }));
    store.dismissUndo();
    expect(store.undoable.value).toBeNull();
  });

  it('keeps an item whose original was deleted while it was being edited', () => {
    const { store } = setup(budgetOf([]));
    store.saveItem('home', withoutId(rent()), 'gone');
    expect(items(store)).toEqual([rent({ id: 'gone' })]);
  });
});

describe("the user's own categories", () => {
  it('are created with an item, reused by name, and go with the last item', () => {
    const { store } = setup(budgetOf([]));
    store.saveItem('home', withoutId(rent({ name: 'Vet' })), undefined, { name: ' Pets ' });
    store.saveItem('home', withoutId(rent({ name: 'Food' })), undefined, { name: 'pets' });
    expect(store.state.value.categories).toEqual([{ id: 'id1', name: 'Pets', kind: 'expense' }]);
    expect(items(store).map((i) => i.categoryId)).toEqual(['id1', 'id1']);
    for (const item of items(store)) store.deleteItem('home', item);
    expect(store.state.value.categories).toEqual([]);
    store.undo();
    expect(store.state.value.categories).toHaveLength(1);
  });

  it('keep spending and savings of the same name apart', () => {
    const { store } = setup(budgetOf([]));
    store.saveItem('home', withoutId(rent()), undefined, { name: 'Car' });
    store.saveItem('home', withoutId(rent()), undefined, { name: 'car', saves: true });
    expect(store.state.value.categories).toMatchObject([
      { name: 'Car' },
      { name: 'car', saves: true },
    ]);
    expect(store.state.value.categories[0]).not.toHaveProperty('saves');
  });

  it('use a default of the same name', () => {
    const { store } = setup(budgetOf([]));
    store.saveItem('home', withoutId(rent()), undefined, { name: 'groceries' });
    expect(items(store)[0]?.categoryId).toBe('groceries');
    expect(store.state.value.categories).toEqual([]);
  });
});

describe('importing', () => {
  const pets = { id: 'theirs', name: 'pets', kind: 'expense' as const };
  const file = {
    ...savedWith(budgetOf([rent({ name: 'Vet', categoryId: 'theirs' }), rent({ id: 'r2' })])),
    categories: [pets],
  };

  it('adds budgets next to the current ones, with new IDs and shared categories', () => {
    const { store, saved } = setup(budgetOf([]));
    store.saveItem('home', withoutId(rent()), undefined, { name: 'Pets' });
    const before = store.state.value;
    const mine = before.categories[0]?.id;
    store.addImported(file);
    store.addImported(file);
    const { budgets, categories } = store.state.value;
    expect(budgets.map((b) => b.name)).toEqual(['Home', 'Home (imported)', 'Home (imported)']);
    expect(store.budget.value).toBe(budgets[2]);
    expect(categories).toHaveLength(1);
    expect(budgets[1]?.items.map((i) => i.categoryId)).toEqual([mine, 'housing']);
    const ids = budgets.flatMap((b) => [b.id, ...b.items.map((i) => i.id)]);
    expect(new Set(ids).size).toBe(ids.length);
    expect(saved()).toEqual(store.state.value);
    store.undo();
    expect(store.state.value.budgets).toHaveLength(2);
  });

  it('brings along categories you do not have, and keeps a name that is free', () => {
    const { store } = setup();
    store.addImported({ ...file, budgets: [...file.budgets, budgetOf([], { id: 'b2' })] });
    expect(store.state.value.categories).toEqual([{ ...pets, id: expect.any(String) }]);
    expect(store.budget.value?.name).toBe('Home');
    expect(store.undoable.value?.message).toBe('Imported 2 budgets.');
  });

  it('refuses to go over the limit', () => {
    const { store } = setup(
      ...Array.from({ length: MAX_BUDGETS }, (_, i) => budgetOf([], { id: `b${i}` })),
    );
    store.addImported(file);
    expect(store.state.value.budgets).toHaveLength(MAX_BUDGETS);
  });

  it('replaces everything, with undo', () => {
    const { store } = setup(budgetOf([], { name: 'Mine' }));
    store.replaceAll(file);
    expect(store.state.value).toEqual(file);
    store.undo();
    expect(store.budget.value?.name).toBe('Mine');
  });
});

describe('starting over', () => {
  it("erases this app's data only, with undo", () => {
    const { store, storage, saved } = setup(budgetOf([rent()]));
    storage.data.set(`${UNREADABLE_PREFIX}2026`, 'old');
    storage.data.set('effectiveaf:state', 'cards');
    storage.data.set('budgetaf:theme', 'dark');
    store.startOver();
    expect(store.budget.value).toBeUndefined();
    expect(saved()?.budgets).toEqual([]);
    expect([...storage.data.keys()].sort()).toEqual([
      'budgetaf:state',
      'budgetaf:theme',
      'effectiveaf:state',
    ]);
    store.undo();
    expect(store.budget.value?.items).toEqual([rent()]);
  });

  it('works when storage is missing or blocked', () => {
    const store = createStore({ storage: undefined });
    store.startOver();
    const { store: blocked, storage } = setup(budgetOf([]));
    storage.key = () => {
      throw new Error('SecurityError');
    };
    blocked.startOver();
    expect(blocked.budget.value).toBeUndefined();
  });
});

describe('saving and other tabs', () => {
  it('says when a save fails, and when it works again', () => {
    const { store, storage } = setup();
    storage.fail.writes = true;
    store.createBudget('A');
    expect(store.saveFailed.value).toBe(true);
    storage.fail.writes = false;
    store.editBudget('id1', 'B', defaultScope(TODAY));
    expect(store.saveFailed.value).toBe(false);
  });

  it('works withoutId storage', () => {
    const store = createStore({ storage: undefined });
    store.createBudget('A');
    expect(store.budget.value?.name).toBe('A');
    expect(store.saveFailed.value).toBe(false);
    expect(store.loadStatus).toBe('unavailable');
  });

  it('takes over what another tab saved, ignoring anything unreadable', () => {
    const { store } = setup(budgetOf([rent()]));
    store.deleteItem('home', rent());
    store.adoptSaved(JSON.stringify(savedWith(budgetOf([], { name: 'Elsewhere' }))));
    expect(store.budget.value?.name).toBe('Elsewhere');
    expect(store.undoable.value).toBeNull();
    store.adoptSaved(null);
    store.adoptSaved('{broken');
    expect(store.budget.value?.name).toBe('Elsewhere');
  });

  it('keeps showing its own budget when another tab switches, unless that one is gone', () => {
    const trip = budgetOf([], { id: 'trip', name: 'Trip' });
    const { store } = setup(budgetOf([]), trip);
    const other = { ...savedWith(budgetOf([rent()]), trip), activeBudgetId: 'trip' };
    store.adoptSaved(JSON.stringify(other));
    expect(store.budget.value?.id).toBe('home');
    expect(items(store)).toHaveLength(1);
    store.adoptSaved(JSON.stringify(savedWith(trip)));
    expect(store.budget.value?.id).toBe('trip');
  });

  it('never overwrites what a newer version saved, in another tab or before', () => {
    const newer = JSON.stringify({ ...savedWith(budgetOf([])), version: 2 });
    const { store, storage } = setup(budgetOf([rent()]));
    storage.data.set(STORAGE_KEY, newer);
    store.adoptSaved(newer);
    expect(store.outdated.value).toBe(true);
    store.deleteItem('home', rent());
    expect(storage.data.get(STORAGE_KEY)).toBe(newer);

    const later = createStore({ storage, now: () => NOW });
    expect([later.loadStatus, later.outdated.value]).toEqual(['newer', true]);
    later.createBudget('New');
    expect(storage.data.get(STORAGE_KEY)).toBe(newer);
  });

  it('catches up on changes it slept through, but keeps its own that failed to save', () => {
    const { store, storage } = setup(budgetOf([rent()]));
    storage.data.set(STORAGE_KEY, JSON.stringify(savedWith(budgetOf([], { name: 'Elsewhere' }))));
    store.refresh();
    expect(store.budget.value?.name).toBe('Elsewhere');
    storage.fail.writes = true;
    store.editBudget('home', 'Mine', budgetOf([]).scope);
    store.refresh();
    expect(store.budget.value?.name).toBe('Mine');
  });

  it('hands over data it could not read, until starting over', () => {
    const old = `${UNREADABLE_PREFIX}2026-01-01`;
    const storage = memoryStorage({ [STORAGE_KEY]: '{second', [old]: '{first' });
    const store = createStore({ storage, now: () => NOW });
    expect(store.unreadable.value).toEqual(['{first', '{second']);
    store.startOver();
    expect(store.unreadable.value).toEqual([]);

    const full = memoryStorage({ [STORAGE_KEY]: '{stuck' }, { writes: true });
    expect(createStore({ storage: full, now: () => NOW }).unreadable.value).toEqual(['{stuck']);
  });

  it('goes on when storage stops working', () => {
    const { store, storage } = setup(budgetOf([rent()]));
    storage.data.set(`${UNREADABLE_PREFIX}1`, '{old');
    storage.fail.reads = true;
    storage.fail.writes = true;
    store.refresh();
    store.deleteItem('home', rent());
    expect(items(store)).toEqual([]);
    expect(createStore({ storage, now: () => NOW }).unreadable.value).toEqual([]);
    const none = createStore({ storage: undefined, now: () => NOW });
    none.refresh();
    none.createBudget('Kept in memory');
    expect(none.budget.value?.name).toBe('Kept in memory');
  });

  it('suggests a backup 30 days after the first change that is not in one', () => {
    const { store, storage, clock } = setup(budgetOf([]));
    const onDay = (day: number) => {
      clock.now = new Date(2026, 10, 8 + day, 12);
      store.refresh();
      return store.backupDue.value;
    };
    store.selectBudget('home');
    expect(onDay(40)).toBe(false);
    clock.now = NOW;
    store.refresh();
    store.saveItem('home', withoutId(rent()));
    expect([onDay(29), onDay(30)]).toEqual([false, true]);
    expect(createStore({ storage, now: () => clock.now }).backupDue.value).toBe(true);
    store.postponeBackup();
    expect([onDay(59), onDay(60)]).toEqual([false, true]);
    store.markBackedUp();
    expect(onDay(200)).toBe(false);
    store.setPaused('home', 'id1', true);
    expect([onDay(229), onDay(230)]).toEqual([false, true]);
    store.deleteItem('home', { ...rent(), id: 'id1' });
    expect(onDay(231)).toBe(false);
  });

  it('moves to the new day when asked', () => {
    const { store, clock } = setup();
    clock.now = new Date(2026, 10, 9, 0, 1);
    expect(store.today.value).toBe('2026-11-08');
    store.refresh();
    expect(store.today.value).toBe('2026-11-09');
  });
});
