// SPDX-License-Identifier: GPL-3.0-or-later
import { formatShare } from '../core/charts';
import { formatRange } from '../core/describe';
import type { Totals } from '../core/ledger';
import { formatDollars } from '../core/money';
import type { IsoDate } from '../core/types';
import type { Mode } from '../core/view';
import type { DueWindow, Window } from '../core/window';
import { Segments } from './Segments';

const MODES: { id: Mode; label: string }[] = [
  { id: 'average', label: 'Average' },
  { id: 'due', label: 'Actually due' },
];

const AVERAGES: { id: Window; label: string }[] = [
  { id: 'week', label: 'Weekly' },
  { id: 'month', label: 'Monthly' },
  { id: 'year', label: 'Annual' },
];

const WINDOWS: { id: Window; label: string }[] = [
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'all', label: 'All dates' },
];

interface Props {
  mode: Mode;
  onMode: (mode: Mode) => void;
  window: Window;
  onWindow: (window: Window) => void;
  totals: Totals;
  /** What an average week, month or year leaves over, to compare with. */
  averageLeft: number;
  /** The dates shown under "Actually due". Null when the budget has none that count. */
  due: DueWindow | null;
  onMove: (date: IsoDate) => void;
  /**
   * Whether pay counts in full, with what never reaches the bank account, or as take-home pay
   * only. Null when the budget has no paycheck details, so there is nothing to choose.
   */
  fullPay: boolean | null;
  onFullPay: (full: boolean) => void;
}

const isShort = (left: number) => Math.round(left / 100) < 0;

/** The budget's average week, month or year, or what is really due in one. */
export function Snapshot(props: Props) {
  const { mode, onMode, window, onWindow, totals, averageLeft, due, onMove, fullPay } = props;
  const average = mode === 'average';
  return (
    <section class="panel" aria-label="Snapshot">
      <Segments legend="How to count" options={MODES} value={mode} onChange={onMode} />
      <Segments
        legend={average ? 'Show averages' : "Show what's due"}
        options={average ? AVERAGES : WINDOWS}
        value={window}
        onChange={onWindow}
      />
      {!average && due && <Dates due={due} onMove={onMove} />}
      {average || due ? (
        <Numbers totals={totals} takeHome={fullPay === false} />
      ) : (
        <p>
          Nothing counts right now: this budget's dates and its “Count” choice leave no days. Change
          either one under Edit budget.
        </p>
      )}
      {fullPay !== null && (
        <label class="check">
          <input
            type="checkbox"
            checked={fullPay}
            onChange={(e) => props.onFullPay(e.currentTarget.checked)}
          />
          Include paycheck deductions and employer match
        </label>
      )}
      {average && <p class="hint">Average per {window}, based on how often each item happens.</p>}
      {!average &&
        due?.complete &&
        window !== 'all' &&
        formatDollars(averageLeft) !== formatDollars(totals.left) && (
          <p class="hint">
            An average {window} {isShort(averageLeft) ? 'is short by' : 'leaves'}{' '}
            {formatDollars(Math.abs(averageLeft))}. This one differs because of when things are due.
          </p>
        )}
    </section>
  );
}

function Dates({ due, onMove }: { due: DueWindow; onMove: (date: IsoDate) => void }) {
  const { previous, next, range } = due;
  const step = (to: IsoDate | null, label: string, arrow: string) => (
    <button
      type="button"
      class="btn btn-small"
      aria-label={label}
      disabled={to === null}
      onClick={() => to !== null && onMove(to)}
    >
      {arrow}
    </button>
  );
  return (
    <div class="panel-head">
      {step(previous, 'Earlier', '←')}
      <strong data-testid="due-dates" aria-live="polite">
        {formatRange(range)}
      </strong>
      {step(next, 'Later', '→')}
    </div>
  );
}

function Numbers({ totals, takeHome }: { totals: Totals; takeHome: boolean }) {
  const { income, taxes, spending, saved, left, beforePay, match } = totals;
  const short = isShort(left);
  return (
    <>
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
          <dt>Expenses</dt>
          <dd data-testid="total-spending">{formatDollars(spending)}</dd>
        </div>
        <div>
          <dt>Savings</dt>
          <dd data-testid="total-saved">{formatDollars(saved)}</dd>
        </div>
        <div>
          <dt>{short ? 'Short by' : 'Left over'}</dt>
          <dd data-testid="total-left" class={short ? 'bad' : 'good'}>
            {formatDollars(Math.abs(left))}
          </dd>
        </div>
      </dl>
      {beforePay > 0 && (
        <p class="hint">
          Income includes {formatDollars(beforePay)} that never reaches your bank account: money
          taken out before payday{match > 0 && ', and your employer match'}.
        </p>
      )}
      {saved > 0 && income > 0 && (
        <p class="hint">
          You save {formatShare(saved / income)} of your {takeHome ? 'take-home pay' : 'income'}
          {match > 0 &&
            income > match &&
            ` (${formatShare((saved - match) / (income - match))} without the employer match)`}
          .
        </p>
      )}
    </>
  );
}
