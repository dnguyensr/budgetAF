// SPDX-License-Identifier: GPL-3.0-or-later
import { formatShare } from '../core/charts';
import { formatExact, parseAmount } from '../core/money';
import type { Cents, DeductionType } from '../core/types';
import { MAX_DEDUCTIONS, MAX_NAME } from '../state/schema';
import { describedBy, Field } from './Field';
import { switchPayMode, takeHome, type DraftErrors, type ItemDraft } from './item-draft';
import { groupOf, hintFor, PAY_GROUPS, sumRows, type DeductionDraft } from './paycheck-draft';

interface Props {
  draft: ItemDraft;
  errors: DraftErrors;
  onChange: (change: Partial<ItemDraft>) => void;
}

type MoneyField = 'retirement' | 'match';

function Money({ field, label, ...props }: Props & { field: MoneyField; label: string }) {
  const { draft, errors, onChange } = props;
  return (
    <Field id={`item-${field}`} label={label} error={errors[field]}>
      <input
        {...describedBy(`item-${field}`, errors[field])}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        placeholder="0.00"
        value={draft[field]}
        onInput={(e) => onChange({ [field]: e.currentTarget.value })}
      />
    </Field>
  );
}

/** For take-home pay: two optional amounts, and the way to the full paycheck. */
export function PaycheckExtras({
  open,
  onOpen,
  ...props
}: Props & { open: boolean; onOpen: (open: boolean) => void }) {
  const { draft, onChange } = props;
  return (
    <details class="extra" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
      <summary>Retirement and employer match (optional)</summary>
      <div class="form">
        <p class="hint">
          Amounts are per paycheck. They show where the rest of your pay goes, and don't change
          what's left over.
        </p>
        <Money {...props} field="retirement" label="Goes to retirement before you're paid ($)" />
        <Money {...props} field="match" label="Employer match ($)" />
        <button type="button" class="link-button" onClick={() => onChange(switchPayMode(draft))}>
          Enter the full paycheck instead
        </button>
        {draft.deductions.some((d) => d.amount.trim()) && (
          <p class="hint">Saving now drops the full paycheck's deductions.</p>
        )}
      </div>
    </details>
  );
}

/** Everything between gross and take-home pay, laid out like a pay stub. */
export function FullPaycheck(props: Props) {
  const { draft, errors, onChange } = props;
  const { deductions } = draft;
  const gross = parseAmount(draft.gross);
  const net = takeHome(draft);
  const setRow = (index: number, change: Partial<DeductionDraft>) =>
    onChange({ deductions: deductions.map((d, i) => (i === index ? { ...d, ...change } : d)) });
  const show = (cents: Cents | null) => (cents === null ? '…' : formatExact(cents));

  return (
    <>
      <p class="hint">
        Copy the amounts for one paycheck from your pay stub, and leave blank what you don't have.
        If something here, such as health insurance, is also in your expenses, delete it there so it
        isn't counted twice.
      </p>
      {PAY_GROUPS.map((group) => (
        <fieldset key={group.id} class="pay-group">
          <legend>{group.title}</legend>
          {deductions.map((row, i) => {
            if (groupOf(row.type) !== group.id) return null;
            const id = `deduction-${i}` as const;
            const amount = (label?: string) => (
              <input
                {...describedBy(id, errors[id])}
                type="text"
                inputMode="decimal"
                {...(label && { 'aria-label': label })}
                autoComplete="off"
                placeholder="0.00"
                value={row.amount}
                onInput={(e) => setRow(i, { amount: e.currentTarget.value })}
              />
            );
            const error = errors[id] && (
              <p id={`${id}-error`} class="error">
                {errors[id]}
              </p>
            );
            if (row.usual) {
              const hint = hintFor(row);
              return (
                <div key={i} class="pay-line">
                  <label for={id}>
                    {row.name}
                    {hint && <span class="hint"> {hint}</span>}
                  </label>
                  {amount()}
                  {error}
                </div>
              );
            }
            const what = row.name || `line ${i + 1}`;
            return (
              <div key={i} class="pay-line">
                <input
                  type="text"
                  aria-label={`Name of line ${i + 1}`}
                  maxLength={MAX_NAME}
                  autoComplete="off"
                  placeholder="Name"
                  value={row.name}
                  onInput={(e) => setRow(i, { name: e.currentTarget.value })}
                />
                {amount(`Amount of ${what} ($)`)}
                {error}
                {group.types.length > 1 && (
                  <select
                    aria-label={`Type of ${what}`}
                    value={row.type}
                    onChange={(e) => setRow(i, { type: e.currentTarget.value as DeductionType })}
                  >
                    {group.types.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  class="btn btn-small"
                  aria-label={`Remove ${what}`}
                  onClick={() => onChange({ deductions: deductions.filter((_, j) => j !== i) })}
                >
                  Remove
                </button>
              </div>
            );
          })}
          <button
            type="button"
            class="link-button"
            disabled={deductions.length >= MAX_DEDUCTIONS}
            onClick={() => {
              const [type] = group.types;
              if (type) {
                onChange({ deductions: [...deductions, { name: '', type: type.id, amount: '' }] });
              }
            }}
          >
            {group.add}
          </button>
        </fieldset>
      ))}
      <Money {...props} field="match" label="Employer match, on top of your pay ($)" />
      <dl class="pay-summary" aria-live="polite">
        <div>
          <dt>Gross pay</dt>
          <dd>{show(gross)}</dd>
        </div>
        {PAY_GROUPS.map((group) => {
          const sum = sumRows(deductions, group.id);
          return (
            <div key={group.id}>
              <dt>{group.title}</dt>
              <dd data-testid={`pay-${group.id}`}>
                {sum ? `−${formatExact(sum)}` : show(sum)}
                {sum !== null && gross !== null && gross > 0 && (
                  <span class="hint"> {formatShare(sum / gross)}</span>
                )}
              </dd>
            </div>
          );
        })}
        <div class="pay-net">
          <dt>Take-home pay</dt>
          <dd data-testid="take-home">{show(net)}</dd>
        </div>
      </dl>
      <p class="hint">Take-home pay should match your deposit. If not, a line may be missing.</p>
      <button type="button" class="link-button" onClick={() => onChange(switchPayMode(draft))}>
        Enter only take-home pay instead
      </button>
    </>
  );
}
