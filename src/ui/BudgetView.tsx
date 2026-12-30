// SPDX-License-Identifier: GPL-3.0-or-later
import { useLayoutEffect, useState } from 'preact/hooks';
import { findCategory, sectionOf, type Section } from '../core/categories';
import { formatRange } from '../core/describe';
import { ledger, takeHomeOnly, totals } from '../core/ledger';
import { resolveScope } from '../core/scope';
import { occurrences } from '../core/occurrences';
import { averagePer, ratePer, type Period } from '../core/snapshot';
import { dueWindow, type Window } from '../core/window';
import type { Budget, IsoDate, Item } from '../core/types';
import { MAX_ITEMS } from '../state/schema';
import type { Store } from '../state/store';
import { askToKeepData } from './back-up';
import { Charts } from './Charts';
import { ItemForm, type Adding } from './ItemForm';
import { ItemList } from './ItemList';
import { Modal } from './Modal';
import { Segments } from './Segments';
import { Snapshot, type Mode } from './Snapshot';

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
  const { whole, counted } = resolveScope(budget.scope, today);
  /** Averages have no "all dates". */
  const period: Period = window === 'all' ? 'month' : window;
  const due = counted && dueWindow(window, showing ?? today, whole, counted);
  const datesDue = new Map(
    budget.items.map((i) => [i.id, due ? occurrences(i, due.range) : []] as const),
  );
  const dueFor = (item: Item) => datesDue.get(item.id) ?? [];
  const averages = (item: Item) => ({
    amount: averagePer(period, item, whole, today),
    times: ratePer(period, item, whole, today),
  });
  const measure =
    mode === 'average'
      ? averages
      : (item: Item) => ({
          amount: dueFor(item).reduce((sum, o) => sum + o.amount, 0),
          times: dueFor(item).length,
        });
  const close = () => setEditing(null);
  // Another tab deleted the budget: a form left open would save into the wrong one.
  useLayoutEffect(close, [budget.id]);
  const isNew = typeof editing === 'string';
  const sectionOfItem = (item: Item) => sectionOf(findCategory(item.categoryId, item.kind, custom));
  const section = editing === null || isNew ? editing : sectionOfItem(editing);
  const allLines = ledger(budget.items, custom, measure);
  const lines = fullPay ? allLines : takeHomeOnly(allLines);
  const hasPayDetails = budget.items.some((i) => i.kind === 'income' && i.paycheck);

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
        totals={totals(lines)}
        averageLeft={totals(ledger(budget.items, custom, averages)).left}
        due={due}
        onMove={setShowing}
        fullPay={hasPayDetails ? fullPay : null}
        onFullPay={setFullPay}
      />
      {view === 'charts' && (
        <Charts
          key={budget.id}
          lines={lines}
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
            amount={(item) => measure(item).amount}
            per={mode === 'average' ? period : null}
            due={dueFor}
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
