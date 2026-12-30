// SPDX-License-Identifier: GPL-3.0-or-later
import { MAX_CHANGES } from '../state/schema';
import { describedBy } from './Field';
import type { ChangeDraft, DraftErrors, ItemDraft } from './item-draft';

interface Props {
  draft: ItemDraft;
  errors: DraftErrors;
  open: boolean;
  onOpen: (open: boolean) => void;
  onChange: (change: Partial<ItemDraft>) => void;
}

/** Optional: amounts that take over from a later date, such as a raise or a rent increase. */
export function ChangeFields({ draft, errors, open, onOpen, onChange }: Props) {
  const { changes } = draft;
  const setRow = (index: number, change: Partial<ChangeDraft>) =>
    onChange({ changes: changes.map((c, i) => (i === index ? { ...c, ...change } : c)) });
  return (
    <details class="extra" open={open} onToggle={(e) => onOpen(e.currentTarget.open)}>
      <summary>Amount changes (optional)</summary>
      <div class="form">
        <p class="hint">
          For a raise, a rent increase or a new price.
          {draft.frequency === 'payPlan' && ' It applies from the next term that starts.'}
          {draft.kind === 'income' && ' Enter take-home pay; paycheck details stay the same.'}
        </p>
        {changes.map((row, i) => {
          const dateId = `changeDate-${i}` as const;
          const amountId = `changeAmount-${i}` as const;
          return (
            <fieldset key={i} class="deduction">
              <legend class="visually-hidden">Change {i + 1}</legend>
              <input
                {...describedBy(dateId, errors[dateId])}
                type="date"
                aria-label={`Date of change ${i + 1}`}
                value={row.from}
                onInput={(e) => setRow(i, { from: e.currentTarget.value })}
              />
              <input
                {...describedBy(amountId, errors[amountId])}
                type="text"
                inputMode="decimal"
                aria-label={`Amount after change ${i + 1} ($)`}
                autoComplete="off"
                placeholder="0.00"
                value={row.amount}
                onInput={(e) => setRow(i, { amount: e.currentTarget.value })}
              />
              {([dateId, amountId] as const).map(
                (id) =>
                  errors[id] && (
                    <p key={id} id={`${id}-error`} class="error">
                      {errors[id]}
                    </p>
                  ),
              )}
              <button
                type="button"
                class="btn btn-small"
                aria-label={`Remove change ${i + 1}`}
                onClick={() => onChange({ changes: changes.filter((_, j) => j !== i) })}
              >
                Remove
              </button>
            </fieldset>
          );
        })}
        <button
          type="button"
          class="btn btn-small"
          disabled={changes.length >= MAX_CHANGES}
          onClick={() => onChange({ changes: [...changes, { from: '', amount: '' }] })}
        >
          Add a change
        </button>
      </div>
    </details>
  );
}
