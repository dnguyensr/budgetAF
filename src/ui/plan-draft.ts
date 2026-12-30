// SPDX-License-Identifier: GPL-3.0-or-later
/** The payment plan part of the item form: common plans, and reading what was entered. */
import { addMonths, dateParts, dayInMonth, isIsoDate, monthNumber } from '../core/dates';
import { formatExact, parseAmount } from '../core/money';
import { paymentDate, splitPrice } from '../core/pay-plan';
import type { Cents, IsoDate, PayPlanSchedule, PlanPayment } from '../core/types';

export type PlanId =
  'full' | 'two' | 'three' | 'four' | 'fourSpread' | 'monthly' | 'halves' | 'estimated' | 'custom';

interface Plan {
  id: PlanId;
  label: string;
  group: 'Insurance' | 'Other bills';
  /** Months after the start each payment is due. */
  months: (term: number) => number[];
  /** Relative sizes; equal if left out. */
  shares?: number[];
  /** Only makes sense for a whole year. */
  yearly?: true;
}

/** The insurance timings follow GEICO's published plans. Dates can always be changed. */
export const PLANS: Plan[] = [
  { id: 'full', label: 'Pay in full', group: 'Insurance', months: () => [0] },
  { id: 'two', label: '2 payments (50/50)', group: 'Insurance', months: () => [0, 2] },
  {
    id: 'three',
    label: '3 payments (40/30/30)',
    group: 'Insurance',
    months: () => [0, 1, 2],
    shares: [4, 3, 3],
  },
  {
    id: 'four',
    label: '4 payments, first 4 months',
    group: 'Insurance',
    months: () => [0, 1, 2, 3],
  },
  {
    id: 'fourSpread',
    label: '4 payments, 3 months apart',
    group: 'Insurance',
    months: () => [0, 3, 6, 9],
    yearly: true,
  },
  {
    id: 'monthly',
    label: 'Monthly',
    group: 'Insurance',
    months: (term) => Array.from({ length: term }, (_, i) => i),
  },
  {
    id: 'halves',
    label: 'Twice a year (property tax)',
    group: 'Other bills',
    months: () => [0, 6],
    yearly: true,
  },
  {
    id: 'estimated',
    label: 'US estimated taxes (Apr, Jun, Sep, Jan)',
    group: 'Other bills',
    months: () => [0, 2, 5, 9],
    yearly: true,
  },
];

export interface PaymentDraft {
  date: string;
  /** Relative size, for the plans above. */
  share: number;
  /** Typed in, for a custom plan. */
  amount: string;
}

export interface PlanDraft {
  id: PlanId;
  term: number;
  /** The last valid start, which the payment dates are relative to. */
  anchor: IsoDate;
  payments: PaymentDraft[];
  fee: string;
  feeOnFirst: boolean;
  renews: boolean;
}

/** The parts of the item form a plan depends on. */
interface Form {
  amount: string;
  date: string;
  plan: PlanDraft;
}

type PlanErrorKey = 'amount' | 'fee' | `${'paymentDate' | 'paymentAmount'}-${number}`;
type PlanErrors = Partial<Record<PlanErrorKey, string>>;

const amountText = (cents: Cents) => formatExact(cents).replace('$', '');

function paymentsFor(plan: Plan, term: number, start: IsoDate): PaymentDraft[] {
  return plan
    .months(term)
    .map((m, i) => ({ date: addMonths(start, m), share: plan.shares?.[i] ?? 1, amount: '' }));
}

const findPlan = (id: PlanId) => PLANS.find((p) => p.id === id);

/** Starts as a 6-month policy in 4 payments. */
export function emptyPlan(start: IsoDate): PlanDraft {
  const plan: PlanDraft = {
    id: 'custom',
    term: 6,
    anchor: start,
    payments: [],
    fee: '',
    feeOnFirst: false,
    renews: true,
  };
  return { ...plan, ...choosePlan({ amount: '', date: start, plan }, 'four').plan };
}

/** What each payment comes to before fees, or null while the price can't be read. */
export function planAmounts({ amount, plan }: Pick<Form, 'amount' | 'plan'>): Cents[] | null {
  const price = parseAmount(amount);
  if (!price || plan.payments.length === 0) return null;
  return splitPrice(
    price,
    plan.payments.map((p) => p.share),
  );
}

export function choosePlan(form: Form, id: PlanId): { date?: IsoDate; plan: PlanDraft } {
  const { plan } = form;
  const chosen = findPlan(id);
  if (!chosen) {
    // Custom starts from what's on screen.
    const amounts = planAmounts(form);
    const payments = plan.payments.map((p, i) => ({
      ...p,
      amount: amounts ? amountText(amounts[i] ?? 0) : p.amount,
    }));
    return { plan: { ...plan, id, payments } };
  }
  const term = chosen.yearly ? 12 : plan.term;
  if (id === 'estimated') {
    // The tax year's first payment is April 15, so start at the latest one.
    const { year } = dateParts(plan.anchor);
    const april = `${year}-04-15`;
    const date = april <= plan.anchor ? april : addMonths(april, -12);
    return {
      date,
      plan: { ...plan, id, term, anchor: date, payments: paymentsFor(chosen, term, date) },
    };
  }
  return { plan: { ...plan, id, term, payments: paymentsFor(chosen, term, plan.anchor) } };
}

export function chooseTerm(form: Form, term: number): { plan: PlanDraft } {
  const plan = { ...form.plan, term };
  if (plan.id === 'custom') return { plan };
  const keep = term === 12 || !findPlan(plan.id)?.yearly;
  return { plan: choosePlan({ ...form, plan }, keep ? plan.id : 'four').plan };
}

/** Where a date sits in a term that starts on `start`. */
function relative(date: IsoDate, start: IsoDate): Omit<PlanPayment, 'share'> {
  const month = monthNumber(date);
  const { day } = dateParts(date);
  // The usual day, or the last one of a shorter month, needs no day of its own.
  const usual = date === dayInMonth(month, dateParts(start).day);
  return { months: month - monthNumber(start), ...(!usual && { day }) };
}

/** Moves the payments along with the start date. */
export function moveStart(plan: PlanDraft, date: string): { date: string; plan: PlanDraft } {
  if (!isIsoDate(date)) return { date, plan };
  const payments = plan.payments.map((p) => {
    if (!isIsoDate(p.date)) return p;
    const { months, day } = relative(p.date, plan.anchor);
    return { ...p, date: dayInMonth(monthNumber(date) + months, day ?? dateParts(date).day) };
  });
  return { date, plan: { ...plan, anchor: date, payments } };
}

/** The named plan a saved one matches: by dates and sizes if possible, else by sizes. */
function planIdOf({ payments, termMonths }: PayPlanSchedule): PlanId {
  const sameShares = PLANS.filter((plan) => {
    const months = plan.months(termMonths);
    return (
      (!plan.yearly || termMonths === 12) &&
      months.length === payments.length &&
      payments.every((p, i) => p.share === (plan.shares?.[i] ?? 1))
    );
  });
  const sameDates = sameShares.find((plan) =>
    plan.months(termMonths).every((m, i) => payments[i]?.months === m),
  );
  return (sameDates ?? sameShares[0])?.id ?? 'custom';
}

export function planDraftOf(schedule: PayPlanSchedule): PlanDraft {
  const amounts = splitPrice(
    schedule.amount,
    schedule.payments.map((p) => p.share),
  );
  return {
    id: planIdOf(schedule),
    term: schedule.termMonths,
    anchor: schedule.start,
    payments: schedule.payments.map((p, i) => ({
      date: paymentDate(schedule, 0, i),
      share: p.share,
      amount: amountText(amounts[i] ?? 0),
    })),
    fee: schedule.fee ? amountText(schedule.fee) : '',
    feeOnFirst: schedule.feeOnFirst,
    renews: schedule.renews,
  };
}

/** Reads the plan, adding to `errors`. The item's amount and first date are checked elsewhere. */
export function readPlan(
  { amount, date, plan }: Form,
  errors: PlanErrors,
): Pick<PayPlanSchedule, 'termMonths' | 'payments' | 'fee' | 'feeOnFirst' | 'renews'> {
  const fee = plan.fee.trim() ? parseAmount(plan.fee) : 0;
  if (fee === null) errors.fee = 'Enter an amount like 5 or 3.50, or leave this empty.';
  const custom = plan.id === 'custom';
  const payments: (PlanPayment & { date: string })[] = [];
  let sum = 0;
  let readable = true;
  plan.payments.forEach((row, i) => {
    const cents = custom ? parseAmount(row.amount) : row.share;
    if (!cents) {
      errors[`paymentAmount-${i}`] = 'Enter an amount above zero.';
      readable = false;
    }
    sum += cents ?? 0;
    const at = isIsoDate(row.date) && isIsoDate(date) ? relative(row.date, date) : null;
    if (!isIsoDate(row.date)) errors[`paymentDate-${i}`] = 'Enter a date.';
    else if (at && (at.months < -1 || at.months > plan.term)) {
      errors[`paymentDate-${i}`] =
        'Pick a date from a month before the start to the end of the term.';
    }
    payments.push({ months: 0, ...at, share: cents ?? 1, date: row.date });
  });
  const price = parseAmount(amount);
  if (custom && readable && price && sum !== price) {
    errors.amount = `The payments add up to ${formatExact(sum)}, not ${formatExact(price)}. Change this or a payment.`;
  }
  payments.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return {
    termMonths: plan.term,
    payments: payments.map(({ months, day, share }) => ({
      months,
      ...(day !== undefined && { day }),
      share,
    })),
    fee: fee ?? 0,
    feeOnFirst: plan.feeOnFirst,
    renews: plan.renews,
  };
}
