// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { Deduction } from '../../../src/core/types';
import { MAX_DEDUCTIONS } from '../../../src/state/schema';
import { draftOf, readDraft } from '../../../src/ui/item-draft';
import { deductionRows, groupOf, hintFor, sumRows } from '../../../src/ui/paycheck-draft';
import { rent } from '../helpers';

const usual = deductionRows([]);
const tax = (name: string, amount: number): Deduction => ({ name, type: 'tax', amount });
const income = (deductions: Deduction[]) =>
  rent({ kind: 'income', categoryId: 'paycheck', paycheck: { deductions, match: 100 } });

describe('deductionRows', () => {
  it('starts with the usual lines of a pay stub, blank', () => {
    expect(usual.every((r) => r.usual && r.amount === '')).toBe(true);
    expect(usual.filter((r) => groupOf(r.type) === 'tax').map((r) => r.name)).toContain('Medicare');
    expect(hintFor(usual[0] ?? { name: '', type: 'tax', amount: '' })).toBe('401(k), 403(b)');
  });

  it('fills in lines that match, and keeps every other one', () => {
    const rows = deductionRows([
      tax('City', 100),
      tax('Medicare', 200),
      tax('Medicare', 300),
      { name: 'Medicare', type: 'hsa', amount: 400 },
    ]);
    expect(rows.find((r) => r.name === 'Medicare')).toMatchObject({ amount: '2.00', usual: true });
    expect(rows.slice(usual.length)).toEqual([
      { name: 'City', type: 'tax', amount: '1.00' },
      { name: 'Medicare', type: 'tax', amount: '3.00' },
      { name: 'Medicare', type: 'hsa', amount: '4.00' },
    ]);
    expect(rows.slice(usual.length).map(hintFor)).toEqual([undefined, undefined, undefined]);
  });
});

it('recognizes insurance that was saved as an "other" cost', () => {
  const rows = deductionRows([{ name: 'Health insurance', type: 'other-pre', amount: 900 }]);
  expect(rows).toHaveLength(usual.length);
  expect(rows.find((r) => r.name === 'Health insurance')).toMatchObject({
    type: 'insurance-pre',
    amount: '9.00',
  });
});

it('adds up all lines or one group, unless one cannot be read', () => {
  const rows = deductionRows([tax('City', 100), { name: 'Gym', type: 'other-post', amount: 50 }]);
  expect([sumRows(rows), sumRows(rows, 'tax'), sumRows(rows, 'pre')]).toEqual([150, 100, 0]);
  const wrong = [...rows, { name: '', type: 'tax' as const, amount: 'x' }];
  expect([sumRows(wrong), sumRows(wrong, 'tax'), sumRows(wrong, 'post')]).toEqual([null, null, 50]);
});

it('a saved full paycheck reopens and saves with nothing lost', () => {
  const deductions = [
    ...usual.map((r, i) => ({ name: r.name, type: r.type, amount: i + 1 })),
    tax('City', 7),
  ];
  const item = income(deductions);
  expect(readDraft(draftOf(item), [], item)).toMatchObject({ item: { paycheck: item.paycheck } });
});

it('refuses more lines than can be saved', () => {
  const item = income(Array.from({ length: MAX_DEDUCTIONS }, (_, i) => tax(`T${i}`, 1)));
  const draft = draftOf(item);
  expect(readDraft(draft, []).errors).toBeUndefined();
  const deductions = draft.deductions.map((d) => ({ ...d, amount: '1' }));
  expect(readDraft({ ...draft, gross: '9000', deductions }, []).errors?.gross).toMatch(/up to 30/);
});
