// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import { formatDate } from '../core/describe';
import { resolveScope } from '../core/scope';
import { averagePer, totals, type Period } from '../core/snapshot';
import type { Budget, Item, Kind } from '../core/types';
import { MAX_ITEMS } from '../state/schema';
import type { Store } from '../state/store';
import { ItemForm } from './ItemForm';
import { ItemList } from './ItemList';
import { Modal } from './Modal';
import { Snapshot } from './Snapshot';

export function BudgetView({ store, budget }: { store: Store; budget: Budget }) {
  const [period, setPeriod] = useState<Period>('month');
  /** The item being edited, or the kind of a new one. */
  const [editing, setEditing] = useState<Item | Kind | null>(null);
  const today = store.today.value;
  const { whole } = resolveScope(budget.scope, today);
  const average = (item: Item) => averagePer(period, item, whole, today);
  const close = () => setEditing(null);
  const isNew = typeof editing === 'string';
  const kind = isNew ? editing : editing?.kind;

  return (
    <>
      <h2 class="budget-title">{budget.name}</h2>
      <p class="hint">
        {formatDate(whole.from)} to {formatDate(whole.to)}
      </p>
      <Snapshot period={period} onPeriod={setPeriod} totals={totals(budget.items, average)} />
      {(['income', 'expense'] as const).map((k) => (
        <ItemList
          key={k}
          kind={k}
          items={budget.items.filter((i) => i.kind === k)}
          customCategories={store.state.value.categories}
          average={average}
          period={period}
          whole={whole}
          today={today}
          full={budget.items.length >= MAX_ITEMS}
          onAdd={() => setEditing(k)}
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
        title={`${isNew ? 'Add' : 'Edit'} ${kind === 'income' ? 'income' : 'an expense'}`}
        titleId="item-dialog-title"
      >
        {editing !== null && (
          <ItemForm
            editing={editing}
            today={today}
            customCategories={store.state.value.categories}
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
