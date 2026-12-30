// SPDX-License-Identifier: GPL-3.0-or-later
import { formatDollars, formatExact, parseAmount } from '../core/money';
import { feeOn, termFees } from '../core/pay-plan';
import { MAX_PAYMENTS } from '../state/schema';
import { describedBy, Field } from './Field';
import type { DraftErrors, ItemDraft } from './item-draft';
import {
  choosePlan,
  chooseTerm,
  planAmounts,
  PLANS,
  type PaymentDraft,
  type PlanDraft,
  type PlanId,
} from './plan-draft';

interface Props {
  draft: ItemDraft;
  errors: DraftErrors;
  onChange: (change: Partial<ItemDraft>) => void;
}

/** How a price for a whole term is paid: the plan, each payment's date, and fees. */
export function PlanFields({ draft, errors, onChange }: Props) {
  const { plan } = draft;
  const custom = plan.id === 'custom';
  const price = parseAmount(draft.amount);
  const amounts = planAmounts(draft);
  const fees = { fee: parseAmount(plan.fee) ?? 0, feeOnFirst: plan.feeOnFirst };
  const extra = termFees({ ...fees, payments: plan.payments });
  const terms = [...new Set([6, 12, plan.term])].sort((a, b) => a - b);
  const set = (change: Partial<PlanDraft>) => onChange({ plan: { ...plan, ...change } });
  const setRow = (index: number, change: Partial<PaymentDraft>) =>
    set({ payments: plan.payments.map((p, i) => (i === index ? { ...p, ...change } : p)) });

  return (
    <>
      <div class="field-row">
        <Field id="plan-term" label="The price covers">
          <select
            id="plan-term"
            value={String(plan.term)}
            onChange={(e) => onChange(chooseTerm(draft, Number(e.currentTarget.value)))}
          >
            {terms.map((n) => (
              <option key={n} value={String(n)}>
                {n} months
              </option>
            ))}
          </select>
        </Field>
        <Field id="plan-id" label="Paid in">
          <select
            id="plan-id"
            value={plan.id}
            onChange={(e) => onChange(choosePlan(draft, e.currentTarget.value as PlanId))}
          >
            {(['Insurance', 'Other bills'] as const).map((group) => (
              <optgroup key={group} label={group}>
                {PLANS.filter((p) => p.group === group).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
                {group === 'Other bills' && <option value="custom">Amounts I choose</option>}
              </optgroup>
            ))}
          </select>
        </Field>
      </div>
      <fieldset class="payments">
        <legend>Payments in the first term</legend>
        <p class="hint">
          Check these against your bill and change any date.
          {plan.renews && ' Later terms follow the same pattern.'}
        </p>
        {plan.payments.map((row, i) => {
          const dateId = `paymentDate-${i}` as const;
          const amountId = `paymentAmount-${i}` as const;
          const amount = amounts?.[i];
          return (
            <div key={i} class="deduction">
              <input
                {...describedBy(dateId, errors[dateId])}
                type="date"
                aria-label={`Date of payment ${i + 1}`}
                value={row.date}
                onInput={(e) => setRow(i, { date: e.currentTarget.value })}
              />
              {custom ? (
                <input
                  {...describedBy(amountId, errors[amountId])}
                  type="text"
                  inputMode="decimal"
                  aria-label={`Amount of payment ${i + 1} ($)`}
                  autoComplete="off"
                  placeholder="0.00"
                  value={row.amount}
                  onInput={(e) => setRow(i, { amount: e.currentTarget.value })}
                />
              ) : (
                <span class="payment-amount" data-testid={`payment-${i + 1}`}>
                  {amount === undefined ? '…' : formatExact(amount + feeOn(fees, i))}
                </span>
              )}
              {([dateId, amountId] as const).map(
                (id) =>
                  errors[id] && (
                    <p key={id} id={`${id}-error`} class="error">
                      {errors[id]}
                    </p>
                  ),
              )}
              {custom && plan.payments.length > 1 && (
                <button
                  type="button"
                  class="btn btn-small"
                  aria-label={`Remove payment ${i + 1}`}
                  onClick={() => set({ payments: plan.payments.filter((_, j) => j !== i) })}
                >
                  Remove
                </button>
              )}
            </div>
          );
        })}
        {custom && (
          <button
            type="button"
            class="btn btn-small"
            disabled={plan.payments.length >= MAX_PAYMENTS}
            onClick={() =>
              set({ payments: [...plan.payments, { date: '', share: 1, amount: '' }] })
            }
          >
            Add a payment
          </button>
        )}
      </fieldset>
      <Field id="item-fee" label="Fee per installment, if any ($)" error={errors.fee}>
        <input
          {...describedBy('item-fee', errors.fee)}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={plan.fee}
          onInput={(e) => set({ fee: e.currentTarget.value })}
        />
      </Field>
      {fees.fee > 0 && (
        <label class="check">
          <input
            type="checkbox"
            checked={plan.feeOnFirst}
            onChange={(e) => set({ feeOnFirst: e.currentTarget.checked })}
          />
          The first payment has the fee too
        </label>
      )}
      <label class="check">
        <input
          type="checkbox"
          checked={plan.renews}
          onChange={(e) => set({ renews: e.currentTarget.checked })}
        />
        Renews automatically
      </label>
      {price !== null && price > 0 && (
        <p aria-live="polite">
          <strong data-testid="term-total">{formatExact(price + extra)}</strong> every {plan.term}{' '}
          months{extra > 0 && `, including ${formatExact(extra)} in fees`}. That averages{' '}
          {formatDollars((price + extra) / plan.term)} a month.
        </p>
      )}
    </>
  );
}
