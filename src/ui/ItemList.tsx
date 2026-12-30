// SPDX-License-Identifier: GPL-3.0-or-later
import { findCategory, type Category, type Section } from '../core/categories';
import { describeSchedule, formatDate } from '../core/describe';
import { formatDollars, formatExact } from '../core/money';
import { amountOn, scheduleStart } from '../core/occurrences';
import { itemStatus, type ItemStatus, type Period } from '../core/snapshot';
import type { DateRange, IsoDate, Item, Paycheck } from '../core/types';

interface Props {
  section: Section;
  items: Item[];
  customCategories: readonly Category[];
  average: (item: Item) => number;
  period: Period;
  whole: DateRange;
  today: IsoDate;
  /** No room for more items. */
  full: boolean;
  onAdd: () => void;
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

const TEXT: Record<Section, { title: string; add: string; empty: string }> = {
  income: {
    title: 'Income',
    add: 'Add income',
    empty: 'Add your take-home pay: what reaches your account after taxes.',
  },
  spending: {
    title: 'Spending',
    add: 'Add an expense',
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

/** One section of the budget, grouped by category, with each group's average. */
export function ItemList(props: Props) {
  const { section, items, customCategories, average, period, full, onAdd } = props;
  const { title, add, empty } = TEXT[section];

  const groups = new Map<string, { category: Category; items: Item[] }>();
  for (const item of items) {
    const category = findCategory(item.categoryId, item.kind, customCategories);
    const group = groups.get(category.id) ?? { category, items: [] };
    group.items.push(item);
    groups.set(category.id, group);
  }
  const sorted = [...groups.values()]
    .map((g) => ({ ...g, total: g.items.reduce((sum, i) => sum + average(i), 0) }))
    .sort((a, b) => b.total - a.total || a.category.name.localeCompare(b.category.name));

  return (
    <section class="panel" aria-label={title}>
      <div class="panel-head">
        <h3>{title}</h3>
        <button type="button" class="btn btn-small btn-primary" disabled={full} onClick={onAdd}>
          {add}
        </button>
      </div>
      {items.length === 0 && <p class="hint">{empty}</p>}
      {sorted.map(({ category, items: rows, total }) => (
        <div key={category.id} class="group">
          <h4>
            <span>{category.name}</span>
            <span>
              {formatDollars(total)}
              <span class="visually-hidden"> per {period}</span>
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

function Row({
  item,
  average,
  period,
  whole,
  today,
  onEdit,
  onPause,
  onDelete,
}: Props & { item: Item }) {
  const status = itemStatus(item, whole, today);
  const start = scheduleStart(item.schedule);
  const amount = formatExact(amountOn(item.schedule, today > start ? today : start));
  return (
    <li class="row" data-testid={`item-${item.name}`}>
      <div class="row-main">
        <strong>{item.name}</strong>
        <span class="hint">
          {amount} {describeSchedule(item.schedule)}
          {item.end && `, until ${formatDate(item.end)}`}
        </span>
        {item.paycheck && <span class="hint">{describePaycheck(item.paycheck)}</span>}
        {item.note && <span class="hint">{item.note}</span>}
      </div>
      {status === 'active' ? (
        <span class="row-average">
          {formatDollars(average(item))}
          <span class="hint">/{period}</span>
        </span>
      ) : (
        <span class="tag">{NOT_COUNTED[status]}</span>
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
