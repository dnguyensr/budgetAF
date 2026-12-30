// SPDX-License-Identifier: GPL-3.0-or-later
import { formatDollars } from '../core/money';
import type { Period, Totals } from '../core/snapshot';

const PERIODS: { id: Period; label: string }[] = [
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'year', label: 'Annual' },
];

interface Props {
  period: Period;
  onPeriod: (period: Period) => void;
  totals: Totals;
}

/** The budget's average week, month or year. */
export function Snapshot({ period, onPeriod, totals }: Props) {
  const short = Math.round(totals.left / 100) < 0;
  return (
    <section class="panel" aria-label="Snapshot">
      <fieldset class="segments">
        <legend class="visually-hidden">Show averages</legend>
        {PERIODS.map(({ id, label }) => (
          <label key={id}>
            <input
              type="radio"
              name="period"
              checked={period === id}
              onChange={() => onPeriod(id)}
            />
            <span>{label}</span>
          </label>
        ))}
      </fieldset>
      <dl class="summary-grid" aria-live="polite">
        <div>
          <dt>Income</dt>
          <dd data-testid="total-income">{formatDollars(totals.income)}</dd>
        </div>
        <div>
          <dt>Expenses</dt>
          <dd data-testid="total-expenses">{formatDollars(totals.expenses)}</dd>
        </div>
        <div>
          <dt>{short ? 'Short by' : 'Left over'}</dt>
          <dd data-testid="total-left" class={short ? 'bad' : 'good'}>
            {formatDollars(Math.abs(totals.left))}
          </dd>
        </div>
      </dl>
      <p class="hint">Average per {period}, based on how often each item happens.</p>
    </section>
  );
}
