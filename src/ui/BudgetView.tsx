// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import { findCategory, sectionOf, type Section } from '../core/categories';
import { formatDate } from '../core/describe';
import { ledger, totals } from '../core/ledger';
import { resolveScope } from '../core/scope';
import { averagePer, ratePer, type Period } from '../core/snapshot';
import type { Budget, Item } from '../core/types';
import { MAX_ITEMS } from '../state/schema';
import type { Store } from '../state/store';
import { Charts } from './Charts';
import { ItemForm } from './ItemForm';
import { ItemList } from './ItemList';
import { Modal } from './Modal';
import { Segments } from './Segments';
import { Snapshot } from './Snapshot';

const VIEWS = [
  { id: 'items', label: 'Items' },
  { id: 'charts', label: 'Charts' },
] as const;

const SECTIONS: { id: Section; one: string }[] = [
  { id: 'income', one: 'income' },
  { id: 'spending', one: 'an expense' },
  { id: 'saved', one: 'savings' },
];

export function BudgetView({ store, budget }: { store: Store; budget: Budget }) {
  const [period, setPeriod] = useState<Period>('month');
  const [view, setView] = useState<'items' | 'charts'>('items');
  /** The item being edited, or the section of a new one. */
  const [editing, setEditing] = useState<Item | Section | null>(null);
  const custom = store.state.value.categories;
  const today = store.today.value;
  const { whole } = resolveScope(budget.scope, today);
  const average = (item: Item) => averagePer(period, item, whole, today);
  const close = () => setEditing(null);
  const isNew = typeof editing === 'string';
  const sectionOfItem = (item: Item) => sectionOf(findCategory(item.categoryId, item.kind, custom));
  const section = editing === null || isNew ? editing : sectionOfItem(editing);
  const lines = ledger(budget.items, custom, (item) => ({
    amount: average(item),
    times: ratePer(period, item, whole, today),
  }));

  return (
    <>
      <h2 class="budget-title">{budget.name}</h2>
      <p class="hint">
        {formatDate(whole.from)} to {formatDate(whole.to)}
      </p>
      <Segments legend="View" options={VIEWS} value={view} onChange={setView} />
      <Snapshot period={period} onPeriod={setPeriod} totals={totals(lines)} />
      {view === 'charts' && (
        <Charts
          key={budget.id}
          lines={lines}
          period={period}
          onEdit={(id) => setEditing(budget.items.find((i) => i.id === id) ?? null)}
        />
      )}
      {view === 'items' &&
        SECTIONS.map(({ id }) => (
          <ItemList
            key={id}
            section={id}
            items={budget.items.filter((i) => sectionOfItem(i) === id)}
            customCategories={custom}
            average={average}
            period={period}
            whole={whole}
            today={today}
            full={budget.items.length >= MAX_ITEMS}
            onAdd={() => setEditing(id)}
            onEdit={setEditing}
            onPause={(item) => store.setPaused(budget.id, item.id, !item.paused)}
            onDelete={(item) => store.deleteItem(budget.id, item)}
          />
        ))}
      {budget.items.length > 0 && (
        <p class="hint">
          Averages are rounded to the dollar, so rows can differ from totals by $1.
        </p>
      )}
      <Modal
        open={editing !== null}
        onClose={close}
        title={`${isNew ? 'Add' : 'Edit'} ${SECTIONS.find((s) => s.id === section)?.one ?? ''}`}
        titleId="item-dialog-title"
      >
        {editing !== null && (
          <ItemForm
            editing={editing}
            today={today}
            customCategories={custom}
            onSave={(item, newCategory) => {
              store.saveItem(budget.id, item, isNew ? undefined : editing.id, newCategory);
              close();
            }}
          />
        )}
      </Modal>
    </>
  );
}
