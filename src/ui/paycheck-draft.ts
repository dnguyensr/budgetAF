// SPDX-License-Identifier: GPL-3.0-or-later
/** The full paycheck's lines: the usual ones on a US pay stub, in the order stubs list them. */
import { formatExact, parseAmount } from '../core/money';
import type { Cents, Deduction, DeductionType } from '../core/types';

export interface DeductionDraft {
  name: string;
  type: DeductionType;
  amount: string;
  /** One of the usual lines below: always shown, with a fixed name and type. */
  usual?: true;
}

export type PayGroup = 'pre' | 'tax' | 'post';

/** What a "quick" retirement amount is saved as. */
export const RETIREMENT = { name: 'Retirement', type: 'retirement-pre' } as const;

/** Saved paychecks are matched to these by name, so renaming one turns it into an added line. */
const USUAL: { name: string; type: DeductionType; hint?: string }[] = [
  { ...RETIREMENT, hint: '401(k), 403(b)' },
  { name: 'Health insurance', type: 'insurance-pre' },
  { name: 'Dental insurance', type: 'insurance-pre' },
  { name: 'Vision insurance', type: 'insurance-pre' },
  { name: 'Health savings', type: 'hsa', hint: 'HSA' },
  { name: 'Flexible spending', type: 'other-pre', hint: 'FSA' },
  { name: 'Federal income tax', type: 'tax' },
  { name: 'Social Security', type: 'tax', hint: 'OASDI' },
  { name: 'Medicare', type: 'tax' },
  { name: 'State income tax', type: 'tax' },
  { name: 'Local income tax', type: 'tax' },
  { name: 'State disability or paid leave', type: 'tax' },
  { name: 'Roth retirement', type: 'retirement-post', hint: 'Roth 401(k), 403(b)' },
  { name: 'Life or disability insurance', type: 'insurance-post' },
  { name: 'Union dues', type: 'other-post' },
];

export const PAY_GROUPS: {
  id: PayGroup;
  title: string;
  add: string;
  /** The first is what an added line starts as. */
  types: { id: DeductionType; label: string }[];
}[] = [
  {
    id: 'pre',
    title: 'Before-tax deductions',
    add: 'Add a before-tax deduction',
    types: [
      { id: 'other-pre', label: 'Other cost' },
      { id: 'insurance-pre', label: 'Insurance' },
      { id: 'retirement-pre', label: 'Retirement' },
      { id: 'hsa', label: 'Health savings (HSA)' },
    ],
  },
  {
    id: 'tax',
    title: 'Taxes withheld',
    add: 'Add a tax',
    types: [{ id: 'tax', label: 'Tax' }],
  },
  {
    id: 'post',
    title: 'After-tax deductions',
    add: 'Add an after-tax deduction',
    types: [
      { id: 'other-post', label: 'Other cost' },
      { id: 'insurance-post', label: 'Insurance' },
      { id: 'retirement-post', label: 'Retirement (Roth)' },
    ],
  },
];

export function groupOf(type: DeductionType): PayGroup {
  return PAY_GROUPS.find((g) => g.types.some((t) => t.id === type))?.id ?? 'post';
}

export function hintFor(row: DeductionDraft): string | undefined {
  return row.usual && USUAL.find((u) => u.name === row.name)?.hint;
}

export const amountText = (cents: Cents) => formatExact(cents).replace('$', '');

/** An optional amount: blank is zero, null is a mistake. */
export const optionalAmount = (text: string) => (text.trim() ? parseAmount(text) : 0);

/** Insurance used to be saved as an "other" cost. */
function sameType(saved: DeductionType, usual: DeductionType): boolean {
  return saved === usual || saved === usual.replace('insurance', 'other');
}

/** The usual lines, filled in where a deduction matches, then any others. */
export function deductionRows(deductions: readonly Deduction[]): DeductionDraft[] {
  const others = [...deductions];
  const usual = USUAL.map(({ name, type }): DeductionDraft => {
    const at = others.findIndex((d) => d.name === name && sameType(d.type, type));
    const [found] = at < 0 ? [] : others.splice(at, 1);
    return { name, type, amount: found ? amountText(found.amount) : '', usual: true };
  });
  return [...usual, ...others.map((d) => ({ ...d, amount: amountText(d.amount) }))];
}

/** Adds up lines, all or one group's. Null if any of them can't be read. */
export function sumRows(rows: readonly DeductionDraft[], group?: PayGroup): Cents | null {
  let sum = 0;
  for (const row of rows) {
    if (group && groupOf(row.type) !== group) continue;
    const amount = optionalAmount(row.amount);
    if (amount === null) return null;
    sum += amount;
  }
  return sum;
}
