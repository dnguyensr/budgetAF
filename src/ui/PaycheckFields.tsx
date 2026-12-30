// SPDX-License-Identifier: GPL-3.0-or-later
import { formatExact } from '../core/money';
import type { DeductionType } from '../core/types';
import { MAX_DEDUCTIONS, MAX_NAME } from '../state/schema';
import { describedBy, Field } from './Field';
import {
  DEDUCTION_TYPES,
  switchPayMode,
  takeHome,
  type DeductionDraft,
  type DraftErrors,
  type ItemDraft,
} from './item-draft';

interface Props {
  draft: ItemDraft;
  errors: DraftErrors;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (change: Partial<ItemDraft>) => void;
}

/** Optional: what happens to a paycheck before it reaches the account. */
export function PaycheckFields({ draft, errors, open, onOpen, onChange }: Props) {
  const { deductions } = draft;
  const stub = draft.payMode === 'stub';
  const net = takeHome(draft);
  const setRow = (index: number, change: Partial<DeductionDraft>) =>
    onChange({ deductions: deductions.map((d, i) => (i === index ? { ...d, ...change } : d)) });
  const money = (field: 'retirement' | 'match', label: string) => (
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

  return (
    <details class="paycheck" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
      <summary>Paycheck details (optional)</summary>
      <div class="form">
        <p class="hint">
          Amounts are per paycheck. They show where the rest of your pay goes, and don't change
          what's left over.
        </p>
        {!stub && money('retirement', "Goes to retirement before you're paid ($)")}
        {stub && (
          <>
            <p class="hint">
              Copy the amounts from a pay stub and leave out what you don't have. If something here,
              such as health insurance, is also in your expenses, delete it there so it isn't
              counted twice.
            </p>
            {deductions.map((row, i) => {
              const id = `deduction-${i}` as const;
              const what = row.name || `deduction ${i + 1}`;
              return (
                <fieldset key={i} class="deduction">
                  <legend class="visually-hidden">Deduction {i + 1}</legend>
                  <input
                    type="text"
                    aria-label={`Name of deduction ${i + 1}`}
                    maxLength={MAX_NAME}
                    autoComplete="off"
                    placeholder="Name"
                    value={row.name}
                    onInput={(e) => setRow(i, { name: e.currentTarget.value })}
                  />
                  <input
                    {...describedBy(id, errors[id])}
                    type="text"
                    inputMode="decimal"
                    aria-label={`Amount of ${what} ($)`}
                    autoComplete="off"
                    placeholder="0.00"
                    value={row.amount}
                    onInput={(e) => setRow(i, { amount: e.currentTarget.value })}
                  />
                  <select
                    aria-label={`Type of ${what}`}
                    value={row.type}
                    onChange={(e) => setRow(i, { type: e.currentTarget.value as DeductionType })}
                  >
                    {DEDUCTION_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    class="btn btn-small"
                    aria-label={`Remove ${what}`}
                    onClick={() => onChange({ deductions: deductions.filter((_, j) => j !== i) })}
                  >
                    Remove
                  </button>
                  {errors[id] && (
                    <p id={`${id}-error`} class="error">
                      {errors[id]}
                    </p>
                  )}
                </fieldset>
              );
            })}
            <button
              type="button"
              class="btn btn-small"
              disabled={deductions.length >= MAX_DEDUCTIONS}
              onClick={() =>
                onChange({
                  deductions: [...deductions, { name: '', type: 'other-post', amount: '' }],
                })
              }
            >
              Add a deduction
            </button>
            <p aria-live="polite">
              Take-home pay:{' '}
              <strong data-testid="take-home">{net === null ? '…' : formatExact(net)}</strong>
              <span class="hint"> This should match your deposit.</span>
            </p>
          </>
        )}
        {money('match', 'Employer match ($)')}
        <button type="button" class="link-button" onClick={() => onChange(switchPayMode(draft))}>
          {stub ? 'Enter take-home pay instead' : 'Enter a full pay stub instead'}
        </button>
        {!stub && deductions.some((d) => d.amount.trim()) && (
          <p class="hint">Saving now drops the pay stub's deductions.</p>
        )}
      </div>
    </details>
  );
}
