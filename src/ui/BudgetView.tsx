// SPDX-License-Identifier: GPL-3.0-or-later
import { useLayoutEffect, useState } from 'preact/hooks';
import { findCategory, sectionOf, type Section } from '../core/categories';
import { formatRange } from '../core/describe';
import { viewOf, type Mode } from '../core/view';
import type { Window } from '../core/window';
import type { Budget, IsoDate, Item } from '../core/types';
import { MAX_ITEMS } from '../state/schema';
import type { Store } from '../state/store';
import { askToKeepData } from './back-up';
import { Charts } from './Charts';
import { ItemForm, type Adding } from './ItemForm';
import { ItemList } from './ItemList';
import { Modal } from './Modal';
import { Segments } from './Segments';
import { Snapshot } from './Snapshot';

const VIEWS = [
  { id: 'items', label: 'Items' },
  { id: 'charts', label: 'Charts' },
] as const;

const TITLES: { id: Adding; one: string }[] = [
  { id: 'income', one: 'income' },
  { id: 'spending', one: 'expense' },
  { id: 'saved', one: 'savings' },
  { id: 'paycheck', one: 'full paycheck' },
];

const SECTIONS: Section[] = ['income', 'spending', 'saved'];

export function BudgetView({ store, budget }: { store: Store; budget: Budget }) {
  const [mode, setMode] = useState<Mode>('average');
  const [window, setWindow] = useState<Window>('month');
  /** A date in the week, month or year shown under "Actually due". Null follows today. */
  const [showing, setShowing] = useState<IsoDate | null>(null);
  const [view, setView] = useState<'items' | 'charts'>('items');
  const [fullPay, setFullPay] = useState(true);
  /** The item being edited, or what is being added. */
  const [editing, setEditing] = useState<Item | Adding | null>(null);
  const custom = store.state.value.categories;
  const today = store.today.value;
  const { whole, counted, period, due, ...shown } = viewOf(budget, custom, today, {
    mode,
    window,
    showing,
    fullPay,
  });
  const close = () => setEditing(null);
  // Another tab deleted the budget: a form left open would save into the wrong one.
  useLayoutEffect(close, [budget.id]);
  const isNew = typeof editing === 'string';
  const sectionOfItem = (item: Item) => sectionOf(findCategory(item.categoryId, item.kind, custom));
  const section = editing === null || isNew ? editing : sectionOfItem(editing);

  return (
    <>
      <h2 class="budget-title">{budget.name}</h2>
      <p class="hint">
        {formatRange(whole)}
        {budget.scope.include !== 'all' &&
          counted &&
          `. Counting ${formatRange(counted)} (${budget.scope.include === 'future' ? 'from today on' : 'before today'})`}
      </p>
      <Segments legend="View" options={VIEWS} value={view} onChange={setView} />
      <Snapshot
        mode={mode}
        onMode={(next) => {
          setMode(next);
          setWindow(period);
        }}
        window={window}
        onWindow={setWindow}
        totals={shown.totals}
        averageLeft={shown.averageLeft}
        due={due}
        onMove={setShowing}
        fullPay={shown.hasPayDetails ? fullPay : null}
        onFullPay={setFullPay}
      />
      {view === 'charts' && (
        <Charts
          key={budget.id}
          lines={shown.lines}
          caption={mode === 'average' ? `Per ${period}` : 'Actually due'}
          empty={
            mode === 'average'
              ? 'Nothing to draw yet. Averages count items that repeat, so add income and expenses under Items first.'
              : 'Nothing is due in these dates.'
          }
          onEdit={(id) => setEditing(budget.items.find((i) => i.id === id) ?? null)}
        />
      )}
      {view === 'items' &&
        SECTIONS.map((id) => (
          <ItemList
            key={id}
            section={id}
            items={budget.items.filter((i) => sectionOfItem(i) === id)}
            customCategories={custom}
            amount={shown.amount}
            per={mode === 'average' ? period : null}
            due={shown.dueFor}
            whole={whole}
            today={today}
            full={budget.items.length >= MAX_ITEMS}
            onAdd={() => setEditing(id)}
            extra={
              id === 'income'
                ? { label: 'Add full paycheck', onClick: () => setEditing('paycheck') }
                : undefined
            }
            onEdit={setEditing}
            onPause={(item) => store.setPaused(budget.id, item.id, !item.paused)}
            onDelete={(item) => store.deleteItem(budget.id, item)}
          />
        ))}
      {budget.items.length > 0 && (
        <p class="hint">Amounts are rounded to the dollar, so rows can differ from totals by $1.</p>
      )}
      <Modal
        open={editing !== null}
        onClose={close}
        title={`${isNew ? 'Add' : 'Edit'} ${TITLES.find((s) => s.id === section)?.one ?? ''}`}
        titleId="item-dialog-title"
      >
        {editing !== null && (
          <ItemForm
            editing={editing}
            today={today > whole.to ? whole.from : today}
            customCategories={custom}
            onSave={(item, newCategory) => {
              store.saveItem(budget.id, item, isNew ? undefined : editing.id, newCategory);
              close();
              void askToKeepData();
            }}
          />
        )}
      </Modal>
    </>
  );
}
