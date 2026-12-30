// SPDX-License-Identifier: GPL-3.0-or-later
import { findCategory, type Category, type Section } from '../core/categories';
import { describeSchedule, formatDate } from '../core/describe';
import { formatDollars, formatExact } from '../core/money';
import { amountOn, scheduleStart, type Occurrence } from '../core/occurrences';
import { itemStatus, type ItemStatus } from '../core/snapshot';
import type { Period } from '../core/snapshot';
import type { AmountChange, DateRange, IsoDate, Item, Paycheck } from '../core/types';

interface Props {
  section: Section;
  items: Item[];
  customCategories: readonly Category[];
  /** An item's cost, in cents: its average, or what is due. */
  amount: (item: Item) => number;
  /** "month" for averages, or null when showing what is due. */
  per: Period | null;
  /** The dates behind the amount, when showing what is due. */
  due: (item: Item) => Occurrence[];
  whole: DateRange;
  today: IsoDate;
  /** No room for more items. */
  full: boolean;
  onAdd: () => void;
  /** Another way to add to this list. */
  extra?: { label: string; onClick: () => void } | undefined;
  onEdit: (item: Item) => void;
  onPause: (item: Item) => void;
  onDelete: (item: Item) => void;
}

/** Why a row isn't counted in the averages. */
const NOT_COUNTED: Record<Exclude<ItemStatus, 'active'>, string> = {
  paused: 'Paused',
  once: 'One time, not in averages',
  ended: 'Ended',
  later: "Starts after this budget's dates",
};

const MAX_DATES = 3;

const TEXT: Record<Section, { title: string; add: string; empty: string }> = {
  income: {
    title: 'Income',
    add: 'Add income',
    empty:
      'Add your take-home pay: what reaches your account after taxes. Or add a full paycheck to also see taxes, deductions and retirement.',
  },
  spending: {
    title: 'Expenses',
    add: 'Add expense',
    empty: 'Add rent, groceries, subscriptions, or anything else you pay for.',
  },
  saved: {
    title: 'Savings and investments',
    add: 'Add savings',
    empty: 'Add what you set aside from your take-home pay. It counts as money kept, not spent.',
  },
};

function describePaycheck({ deductions, match }: Paycheck): string {
  const taken = deductions.reduce((sum, d) => sum + d.amount, 0);
  const parts = [
    taken > 0 && `${formatExact(taken)} taken out before payday`,
    match && `${formatExact(match)} employer match`,
  ];
  return `Plus ${parts.filter(Boolean).join(' and ')}`;
}

/** One section of the budget, grouped by category, with each group's total. */
export function ItemList(props: Props) {
  const { section, items, customCategories, amount, per, full, onAdd, extra } = props;
  const { title, add, empty } = TEXT[section];

  const groups = new Map<string, { category: Category; items: Item[] }>();
  for (const item of items) {
    const category = findCategory(item.categoryId, item.kind, customCategories);
    const group = groups.get(category.id) ?? { category, items: [] };
    group.items.push(item);
    groups.set(category.id, group);
  }
  const sorted = [...groups.values()]
    .map((g) => ({ ...g, total: g.items.reduce((sum, i) => sum + amount(i), 0) }))
    .sort((a, b) => b.total - a.total || a.category.name.localeCompare(b.category.name));

  return (
    <section class="panel" aria-label={title}>
      <div class="panel-head">
        <h3>{title}</h3>
        <div class="button-row">
          {extra && (
            <button type="button" class="btn btn-small" disabled={full} onClick={extra.onClick}>
              {extra.label}
            </button>
          )}
          <button type="button" class="btn btn-small btn-primary" disabled={full} onClick={onAdd}>
            {add}
          </button>
        </div>
      </div>
      {items.length === 0 && <p class="hint">{empty}</p>}
      {sorted.map(({ category, items: rows, total }) => (
        <div key={category.id} class="group">
          <h4>
            <span>{category.name}</span>
            <span>
              {formatDollars(total)}
              {per && <span class="visually-hidden"> per {per}</span>}
            </span>
          </h4>
          <ul>
            {rows.map((item) => (
              <Row key={item.id} item={item} {...props} />
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

function nextChange({ schedule }: Item, after: IsoDate): AmountChange | undefined {
  if (schedule.type === 'once') return undefined;
  return schedule.changes
    ?.filter((c) => c.from > after)
    .sort((a, b) => (a.from < b.from ? -1 : 1))[0];
}

function notDue(item: Item, dates: IsoDate[]): string | false {
  if (item.paused) return NOT_COUNTED.paused;
  return dates.length === 0 && 'Nothing due';
}

/** The first few dates; a year of weekly ones would bury the rest. */
function listDates(dates: IsoDate[]): string {
  const more = dates.length - MAX_DATES;
  const shown = dates.slice(0, MAX_DATES).map(formatDate).join('; ');
  return more > 0 ? `${shown}; and ${more} more` : shown;
}

function Row({
  item,
  amount,
  per,
  due,
  whole,
  today,
  onEdit,
  onPause,
  onDelete,
}: Props & { item: Item }) {
  const status = itemStatus(item, whole, today);
  const start = scheduleStart(item.schedule);
  const asOf = today > start ? today : start;
  const next = nextChange(item, asOf);
  const dates = per ? [] : due(item).map((o) => o.date);
  /** Every item with a date counts toward what's due; averages leave some out. */
  const notCounted = per ? status !== 'active' && NOT_COUNTED[status] : notDue(item, dates);
  return (
    <li class="row" data-testid={`item-${item.name}`}>
      <div class="row-main">
        <strong>{item.name}</strong>
        <span class="hint">
          {formatExact(amountOn(item.schedule, asOf))} {describeSchedule(item.schedule)}
          {item.end && `, until ${formatDate(item.end)}`}
        </span>
        {next && (
          <span class="hint">
            {formatExact(next.amount)} from {formatDate(next.from)}
          </span>
        )}
        {dates.length > 0 && <span class="hint">Due {listDates(dates)}</span>}
        {item.paycheck && <span class="hint">{describePaycheck(item.paycheck)}</span>}
        {item.note && <span class="hint">{item.note}</span>}
      </div>
      {notCounted ? (
        <span class="tag">{notCounted}</span>
      ) : (
        <span class="row-average">
          {formatDollars(amount(item))}
          {per && <span class="hint">/{per}</span>}
        </span>
      )}
      <div class="button-row">
        <button
          type="button"
          class="btn btn-small"
          aria-label={`Edit ${item.name}`}
          onClick={() => onEdit(item)}
        >
          Edit
        </button>
        <button
          type="button"
          class="btn btn-small"
          aria-label={`${item.paused ? 'Resume' : 'Pause'} ${item.name}`}
          onClick={() => onPause(item)}
        >
          {item.paused ? 'Resume' : 'Pause'}
        </button>
        <button
          type="button"
          class="btn btn-small btn-danger"
          aria-label={`Delete ${item.name}`}
          onClick={() => onDelete(item)}
        >
          Delete
        </button>
      </div>
    </li>
  );
}
