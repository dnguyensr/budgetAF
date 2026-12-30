// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { flow, formatShare, ringPath, slices, COLORS } from '../../../src/core/charts';
import {
  byCategory,
  byLabel,
  ledger,
  takeHomeOnly,
  totals,
  type Part,
} from '../../../src/core/ledger';
import type { DeductionType, Item, Paycheck } from '../../../src/core/types';
import { rent } from '../helpers';

const once = (item: Item) => ({ amount: item.schedule.amount, times: 1 });
const lines = (...items: Item[]) => ledger(items, [], once);
const cost = (id: string, categoryId: string, amount: number) =>
  rent({
    id,
    name: id,
    categoryId,
    schedule: { type: 'every', unit: 'month', interval: 1, start: '2026-11-01', amount },
  });
const pay = (amount: number, paycheck?: Paycheck) => ({
  ...cost('pay', 'paycheck', amount),
  kind: 'income' as const,
  ...(paycheck && { paycheck }),
});

describe('ledger and totals', () => {
  it('adds income, spending and savings separately', () => {
    const all = lines(pay(10000), cost('a', 'housing', 3000), cost('b', 'savings', 1000));
    expect(totals(all)).toEqual({
      income: 10000,
      taxes: 0,
      spending: 3000,
      saved: 1000,
      left: 6000,
      beforePay: 0,
      match: 0,
    });
  });

  it.each<[DeductionType, 'taxes' | 'saved' | 'spending', string]>([
    ['tax', 'taxes', 'Taxes'],
    ['retirement-pre', 'saved', 'Investments'],
    ['retirement-post', 'saved', 'Investments'],
    ['hsa', 'saved', 'Savings'],
    ['insurance-pre', 'spending', 'Insurance'],
    ['insurance-post', 'spending', 'Insurance'],
    ['other-pre', 'spending', 'Other deductions'],
    ['other-post', 'spending', 'Other deductions'],
  ])('counts a %s deduction as %s', (type, group, category) => {
    const all = lines(pay(10000, { deductions: [{ name: 'x', type, amount: 500 }] }));
    expect(totals(all)).toMatchObject({ income: 10500, [group]: 500, left: 10000, beforePay: 500 });
    expect(byCategory(all).at(-1)?.name).toBe(category);
  });

  it('puts insurance from a paycheck with the rest, even if saved as "other"', () => {
    const deductions = [
      { name: 'Vision insurance', type: 'other-pre' as const, amount: 5 },
      { name: 'Dental', type: 'insurance-pre' as const, amount: 10 },
    ];
    const all = lines(pay(100, { deductions }), cost('car', 'insurance', 50));
    expect(byCategory(all).find((p) => p.id === 'insurance')?.amount).toBe(65);
  });

  it('take-home only: nothing from before payday, and the same left over', () => {
    const deductions = [{ name: 'x', type: 'tax' as const, amount: 300 }];
    const all = lines(pay(1000, { deductions, match: 50 }), cost('a', 'housing', 400));
    expect(totals(takeHomeOnly(all))).toEqual({
      income: 1000,
      taxes: 0,
      spending: 400,
      saved: 0,
      left: 600,
      beforePay: 0,
      match: 0,
    });
  });

  it('take-home only leaves income without paycheck details as it is', () => {
    const all = lines(pay(1000));
    expect(takeHomeOnly(all)).toEqual(all);
  });

  it('counts an employer match as income and as investments', () => {
    const all = lines(pay(10000, { deductions: [], match: 700 }));
    expect(totals(all)).toMatchObject({ income: 10700, saved: 700, left: 10000, match: 700 });
  });

  it('deducts once per paycheck', () => {
    const item = pay(1000, { deductions: [{ name: 'x', type: 'tax', amount: 100 }] });
    const all = ledger([item], [], () => ({ amount: 26000, times: 26 }));
    expect(totals(all)).toMatchObject({ income: 28600, taxes: 2600, left: 26000 });
  });

  it('ignores paycheck details on an expense', () => {
    const item = { ...cost('a', 'housing', 100), paycheck: { deductions: [], match: 50 } };
    expect(totals(lines(item))).toMatchObject({ income: 0, spending: 100, saved: 0 });
  });

  it('lists what is in a category, largest first, then by name', () => {
    const all = lines(cost('b', 'fun', 5), cost('a', 'fun', 5), cost('c', 'fun', 9));
    expect(byLabel(all).map((p) => p.id)).toEqual(['c:c', 'a:a', 'b:b']);
  });
});

const part = (amount: number, i: number): Part => ({
  id: `p${i}`,
  name: `P${i}`,
  group: 'spending',
  amount,
});

describe('slices', () => {
  it('gives the largest parts colors and groups the rest', () => {
    const result = slices([90, 80, 70, 60, 50, 40, 30, 20].map(part));
    expect(result.map((s) => s.color)).toEqual([0, 1, 2, 3, 4, 5, null]);
    expect(result.at(-1)).toMatchObject({ id: '', name: '2 smaller ones', amount: 50 });
  });

  it('groups slivers, but names one on its own', () => {
    expect(slices([1000, 5, 5].map(part)).at(-1)?.name).toBe('2 smaller ones');
    expect(slices([1000, 5].map(part)).at(-1)).toMatchObject({ id: 'p1', color: null });
    expect(slices([1000].map(part))).toMatchObject([{ share: 1, color: 0 }]);
    expect(slices([])).toEqual([]);
  });
});

describe('ringPath', () => {
  it('draws a slice, a slice over half, and a whole ring', () => {
    expect(ringPath(0, 0.25, 10, 5)).toBe(
      'M0.000 -10.000A10 10 0 0 1 10.000 -0.000L5.000 -0.000A5 5 0 0 0 0.000 -5.000Z',
    );
    expect(ringPath(0, 0.75, 10, 5)).toContain('A10 10 0 1 1');
    expect(ringPath(0, 1, 10, 5).match(/M/g)).toHaveLength(2);
  });
});

describe('flow', () => {
  it('has nothing to draw without items', () => {
    expect(flow([])).toBeNull();
  });

  it('orders taxes, spending, savings and what is left', () => {
    const item = pay(10000, { deductions: [{ name: 'x', type: 'tax', amount: 100 }] });
    const chart = flow(lines(cost('s', 'savings', 900), cost('h', 'housing', 200), item));
    expect(chart?.targets.map((t) => t.name)).toEqual(['Taxes', 'Housing', 'Savings', 'Left over']);
  });

  it('draws many small spending categories as one band', () => {
    const custom = Array.from({ length: 12 }, (_, i) => ({
      id: `c${i}`,
      name: `C${i}`,
      kind: 'expense' as const,
    }));
    const items = custom.map((c, i) => cost(c.id, c.id, 100 - i));
    const chart = flow(ledger(items, custom, once));
    expect(chart?.targets).toHaveLength(9);
    expect(chart?.targets.at(-1)).toMatchObject({
      name: '4 smaller ones',
      amount: 92 + 91 + 90 + 89,
    });
  });

  it('shows take-home pay between what is taken out and what it pays for', () => {
    const item = pay(1000, {
      deductions: [
        { name: 'Tax', type: 'tax', amount: 300 },
        { name: 'Health', type: 'insurance-pre', amount: 100 },
      ],
      match: 50,
    });
    const chart = flow(lines(item, cost('h', 'housing', 600), cost('c', 'insurance', 80)));
    expect(chart?.targets.map((t) => t.name)).toEqual([
      'Taxes',
      'Insurance',
      'Investments',
      'Housing',
      'Left over',
    ]);
    expect(chart?.takeHome?.amount).toBe(1000);
    const from = (stage: string) =>
      chart?.bands.filter((b) => b.stage === stage).map((b) => [b.node?.name, b.amount]);
    expect(from('out')).toEqual([
      ['Taxes', 300],
      ['Insurance', 100],
      ['Investments', 50],
    ]);
    expect(from('after')).toEqual([
      ['Insurance', 80],
      ['Housing', 600],
      ['Left over', 320],
    ]);
    expect(flow(lines(pay(1000)))?.takeHome).toBeNull();
  });

  it('draws a paycheck that is all taken out before payday', () => {
    const item = pay(0, { deductions: [{ name: 'Tax', type: 'tax', amount: 300 }] });
    const chart = flow(lines(item));
    expect(chart?.targets.map((t) => t.name)).toEqual(['Taxes']);
    expect(chart?.takeHome?.amount).toBe(0);
    expect(chart?.bands.every((b) => Number.isFinite(b.from + b.to + b.size))).toBe(true);
  });

  it('adds a source for a shortfall, and ignores rounding errors', () => {
    const short = flow(lines(pay(100), cost('h', 'housing', 300)));
    expect(short?.sources.map((s) => [s.name, s.amount])).toEqual([
      ['Paycheck', 100],
      ['Short by', 200],
    ]);
    const even = flow(lines(pay(100), cost('h', 'housing', 100.0001)));
    expect([even?.sources.length, even?.targets.length]).toEqual([1, 1]);
  });
});

it('formats shares', () => {
  expect([0, 0.004, 0.126, 1].map(formatShare)).toEqual(['0%', '<1%', '13%', '100%']);
});

it('money in equals money out, in every chart, for any budget', () => {
  const amount = fc.integer({ min: 0, max: 9_999_999_999 });
  const custom = Array.from({ length: 12 }, (_, i) => ({
    id: `c${i}`,
    name: `C${i}`,
    kind: 'expense' as const,
  }));
  const item = fc
    .record({
      income: fc.boolean(),
      amount,
      categoryId: fc.constantFrom('savings', 'housing', 'gone', ...custom.map((c) => c.id)),
      match: amount,
      deductions: fc.array(
        fc.record({
          name: fc.constantFrom('a', 'b'),
          type: fc.constantFrom<DeductionType>('tax', 'retirement-pre', 'hsa', 'other-post'),
          amount,
        }),
        { maxLength: 4 },
      ),
    })
    .map(({ income, amount, categoryId, match, deductions }) =>
      income ? pay(amount, { deductions, match }) : cost('x', categoryId, amount),
    );
  const sum = (nodes: { amount: number }[]) => nodes.reduce((total, n) => total + n.amount, 0);
  fc.assert(
    fc.property(fc.array(item, { maxLength: 30 }), (list) => {
      const items = list.map((i, n) => ({ ...i, id: `i${n}` }));
      const all = ledger(items, custom, once);
      const t = totals(all);
      const takeHome = sum(items.filter((i) => i.kind === 'income').map(once));
      const spent = sum(items.filter((i) => i.kind === 'expense').map(once));
      expect(t.left).toBe(takeHome - spent);

      const net = totals(takeHomeOnly(all));
      expect(net.left).toBe(t.left);
      expect(net.income).toBe(takeHome);

      const out = byCategory(all.filter((l) => l.group !== 'income'));
      const pie = slices(out);
      expect(sum(pie)).toBe(t.taxes + t.spending + t.saved);
      expect(pie.length).toBeLessThanOrEqual(COLORS + 1);

      const chart = flow(all);
      if (!chart) return;
      expect(sum(chart.sources)).toBe(sum(chart.targets));
      // Every bar passes on exactly what it gets, and no band leaves the drawing.
      const at = (...stages: string[]) => sum(chart.bands.filter((b) => stages.includes(b.stage)));
      expect(at('in')).toBeCloseTo(at('out', 'net'), -1);
      expect(at('net')).toBeCloseTo(at('after'), -1);
      for (const b of chart.bands) {
        for (const y of [b.from, b.to]) {
          expect(y - b.size / 2).toBeGreaterThan(-0.01);
          expect(y + b.size / 2).toBeLessThan(chart.height + 0.01);
        }
      }
      expect(sum(chart.sources)).toBe(t.income + Math.max(0, -t.left));
      for (const nodes of [chart.sources, chart.targets]) {
        // Labels never overlap or leave the drawing.
        nodes.forEach((n, i) => expect(n.y - (nodes[i - 1]?.y ?? -27)).toBeGreaterThan(53));
        expect(nodes.at(-1)?.y).toBeLessThanOrEqual(chart.height - 27);
      }
    }),
  );
});
