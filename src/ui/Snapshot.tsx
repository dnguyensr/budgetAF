// SPDX-License-Identifier: GPL-3.0-or-later
import { formatShare } from '../core/charts';
import type { Totals } from '../core/ledger';
import { formatDollars } from '../core/money';
import type { Period } from '../core/snapshot';
import { Segments } from './Segments';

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
  const { income, taxes, spending, saved, left, beforePay, match } = totals;
  const short = Math.round(left / 100) < 0;
  return (
    <section class="panel" aria-label="Snapshot">
      <Segments legend="Show averages" options={PERIODS} value={period} onChange={onPeriod} />
      <dl class="summary-grid" aria-live="polite">
        <div>
          <dt>Income</dt>
          <dd data-testid="total-income">{formatDollars(income)}</dd>
        </div>
        {taxes > 0 && (
          <div>
            <dt>Taxes</dt>
            <dd data-testid="total-taxes">{formatDollars(taxes)}</dd>
          </div>
        )}
        <div>
          <dt>Spending</dt>
          <dd data-testid="total-spending">{formatDollars(spending)}</dd>
        </div>
        <div>
          <dt>Saved</dt>
          <dd data-testid="total-saved">{formatDollars(saved)}</dd>
        </div>
        <div>
          <dt>{short ? 'Short by' : 'Left over'}</dt>
          <dd data-testid="total-left" class={short ? 'bad' : 'good'}>
            {formatDollars(Math.abs(left))}
          </dd>
        </div>
      </dl>
      <p class="hint">Average per {period}, based on how often each item happens.</p>
      {beforePay > 0 && (
        <p class="hint">
          Income includes {formatDollars(beforePay)} that never reaches your bank account: money
          taken out before payday{match > 0 && ', and your employer match'}.
        </p>
      )}
      {saved > 0 && income > 0 && (
        <p class="hint">
          You save {formatShare(saved / income)} of your income
          {match > 0 &&
            income > match &&
            ` (${formatShare((saved - match) / (income - match))} without the employer match)`}
          .
        </p>
      )}
    </section>
  );
}
