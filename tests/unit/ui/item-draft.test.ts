// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { parseSaved } from '../../../src/state/schema';
import {
  draftOf,
  emptyDraft,
  switchPayMode,
  takeHome,
  FREQUENCIES,
  readDraft,
  type ItemDraft,
} from '../../../src/ui/item-draft';
import type { Item, Schedule } from '../../../src/core/types';
import { budgetOf, rent, savedWith, TODAY, withoutId } from '../helpers';

const draft = (change: Partial<ItemDraft> = {}): ItemDraft => ({
  ...emptyDraft('expense', TODAY),
  categoryId: 'housing',
  name: 'Rent',
  amount: '1,800',
  ...change,
});
const read = (change: Partial<ItemDraft>, original?: Item) => {
  const result = readDraft(draft(change), [], original);
  if (result.errors) throw new Error(JSON.stringify(result.errors));
  return result;
};

describe('readDraft', () => {
  it.each<[Partial<ItemDraft>, object]>([
    [{ frequency: 'week2' }, { type: 'every', unit: 'week', interval: 2 }],
    [{ frequency: 'month12' }, { type: 'every', unit: 'month', interval: 12 }],
    [
      { frequency: 'custom', interval: '6', unit: 'week' },
      { type: 'every', unit: 'week', interval: 6 },
    ],
    [{ frequency: 'semiMonthly' }, { type: 'semiMonthly', days: [1, 15] }],
    [{ frequency: 'once' }, { type: 'once', date: TODAY, amount: 180000 }],
  ])('%j', (change, schedule) => {
    expect(read(change).item.schedule).toMatchObject(schedule);
  });

  it('leaves out what was left empty', () => {
    expect(read({}).item).not.toHaveProperty('end');
    expect(read({}).item).not.toHaveProperty('note');
    expect(read({ end: '2027-01-01', note: ' hi ' }).item).toMatchObject({
      end: '2027-01-01',
      note: 'hi',
    });
    expect(read({ frequency: 'once', end: '2020-01-01' }).item).not.toHaveProperty('end');
  });

  it('names an item after its category when no name is typed', () => {
    const pets = { id: 'x1', name: 'Pets', kind: 'expense' as const };
    const name = (change: Partial<ItemDraft>) => {
      const result = readDraft(draft({ name: ' ', ...change }), [pets]);
      return result.errors ?? result.item.name;
    };
    expect(name({ categoryId: 'groceries' })).toBe('Groceries');
    expect(name({ categoryId: 'x1' })).toBe('Pets');
    expect(name({ categoryId: 'new', newCategory: ' Garden ' })).toBe('Garden');
  });

  it('passes on a new category name', () => {
    expect(read({ categoryId: 'new', newCategory: ' Pets ' }).newCategory).toEqual({
      name: 'Pets',
    });
    expect(read({ categoryId: 'new-saved', newCategory: 'Boat' }).newCategory).toEqual({
      name: 'Boat',
      saves: true,
    });
  });

  it.each<[Partial<ItemDraft>, (keyof ItemDraft)[]]>([
    [{ categoryId: '', amount: '' }, ['categoryId', 'amount']],
    [{ amount: '0' }, ['amount']],
    [{ amount: '12.345' }, ['amount']],
    [{ date: '' }, ['date']],
    [{ end: '2027' }, ['end']],
    [{ end: '2026-11-07' }, ['end']],
    [{ categoryId: 'new' }, ['newCategory']],
    [{ frequency: 'custom', interval: '0' }, ['interval']],
    [{ frequency: 'custom', interval: '1.5' }, ['interval']],
    [{ frequency: 'custom', interval: '121' }, ['interval']],
    [{ frequency: 'semiMonthly', day1: '0', day2: '32' }, ['day1', 'day2']],
    [{ frequency: 'semiMonthly', day1: '5', day2: ' 5' }, ['day2']],
  ])('explains what is wrong with %j', (change, fields) => {
    const { errors } = readDraft(draft(change), []);
    expect(Object.keys(errors ?? {}).sort()).toEqual([...fields].sort());
  });
});

describe('editing', () => {
  const start = '2026-03-31';
  it.each<Schedule>([
    { type: 'once', date: start, amount: 1 },
    { type: 'semiMonthly', days: [20, 5], start, amount: 123456 },
    { type: 'every', unit: 'month', interval: 6, start, amount: 99 },
    {
      type: 'every',
      unit: 'week',
      interval: 7,
      start,
      amount: 100,
      changes: [{ from: '2027-01-01', amount: 200 }],
    },
    {
      type: 'payPlan',
      termMonths: 6,
      start,
      amount: 60001,
      payments: [
        { months: -1, day: 5, share: 4 },
        { months: 1, share: 3 },
        { months: 6, share: 3 },
      ],
      fee: 500,
      feeOnFirst: true,
      renews: false,
      changes: [{ from: '2027-01-01', amount: 200 }],
    },
    {
      type: 'payPlan',
      termMonths: 24,
      start,
      amount: 300,
      payments: [
        { months: 0, share: 100 },
        { months: 3, share: 200 },
      ],
      fee: 0,
      feeOnFirst: false,
      renews: true,
    },
  ])('changes nothing when saved untouched: %j', (schedule) => {
    const item = rent({ schedule, note: 'n', paused: true });
    const once = schedule.type === 'once';
    const original = once ? item : { ...item, end: '2028-01-01' };
    const result = readDraft(draftOf(original), [], original);
    expect(result.errors).toBeUndefined();
    expect(result).toEqual({ item: withoutId(original) });
  });
});

it('never accepts something that could not be loaded again', () => {
  const text = fc.oneof(fc.string({ maxLength: 80 }), fc.constantFrom('1', '15', '31', '2.50'));
  const date = fc.constantFrom('2026-01-31', '2026-02-30', '2199-12-31', '', '2028-02-29');
  const drafts = fc.record({
    kind: fc.constantFrom('income' as const, 'expense' as const),
    name: text,
    amount: fc.oneof(text, fc.integer({ min: 1 }).map(String)),
    frequency: fc.constantFrom(...FREQUENCIES.map((f) => f.id)),
    interval: text,
    unit: fc.constantFrom('week' as const, 'month' as const),
    day1: text,
    day2: text,
    date,
    end: date,
    categoryId: fc.constantFrom('housing', 'paycheck'),
    newCategory: text,
    note: fc.string({ maxLength: 400 }),
    payMode: fc.constantFrom('quick' as const, 'stub' as const),
    retirement: fc.constantFrom('', '100', 'x'),
    match: fc.constantFrom('', '0', '50'),
    gross: fc.oneof(text, fc.integer({ min: 1 }).map(String)),
    deductions: fc.array(
      fc.record({
        name: text,
        type: fc.constantFrom('tax' as const, 'hsa' as const),
        amount: fc.constantFrom('', '10', '0.01'),
      }),
      { maxLength: 4 },
    ),
    plan: fc.record({
      id: fc.constantFrom('four' as const, 'custom' as const),
      term: fc.constantFrom(6, 12),
      anchor: fc.constant('2026-01-31'),
      payments: fc.array(
        fc.record({
          date,
          share: fc.integer({ min: 1, max: 4 }),
          amount: fc.constantFrom('1', '2.50'),
        }),
        { minLength: 1, maxLength: 4 },
      ),
      fee: fc.constantFrom('', '5', 'x'),
      feeOnFirst: fc.boolean(),
      renews: fc.boolean(),
    }),
    changes: fc.array(fc.record({ from: date, amount: fc.constantFrom('', '10', '2.50') }), {
      maxLength: 3,
    }),
  });
  let accepted = 0;
  fc.assert(
    fc.property(drafts, (d) => {
      const result = readDraft(d, []);
      if (result.errors) return;
      accepted++;
      const state = savedWith(budgetOf([{ ...result.item, id: 'x' }]));
      expect(parseSaved(JSON.stringify(state))).toEqual(state);
    }),
    { numRuns: 2000 },
  );
  // Guards the test itself: it proves nothing if every draft was refused.
  expect(accepted).toBeGreaterThan(50);
});

describe('amount changes', () => {
  const later = (from: string, amount: string) => ({ from, amount });

  it('are saved oldest first, without blank rows', () => {
    const changes = [later('2027-06-01', '2,000'), later('', ' '), later('2027-01-01', '1900')];
    expect(read({ changes }).item.schedule).toMatchObject({
      amount: 180000,
      changes: [
        { from: '2027-01-01', amount: 190000 },
        { from: '2027-06-01', amount: 200000 },
      ],
    });
    expect(read({}).item.schedule).not.toHaveProperty('changes');
    expect(read({ changes, frequency: 'once' }).item.schedule).not.toHaveProperty('changes');
  });

  it('explain what is wrong', () => {
    const changes = [
      later('', '5'),
      later(TODAY, '5'),
      later('2027-01-01', ''),
      later('2027-01-01', '5'),
    ];
    expect(readDraft(draft({ changes }), []).errors).toEqual({
      'changeDate-0': 'Enter a date.',
      'changeDate-1': 'Pick a date after the first date.',
      'changeAmount-2': 'Enter an amount above zero.',
      'changeDate-3': 'Another change has this date.',
    });
  });
});

describe('paycheck details', () => {
  const income = (change: Partial<ItemDraft>) => ({
    ...emptyDraft('income', TODAY),
    amount: '2000',
    ...change,
  });
  const saved = (d: ItemDraft): Item => {
    const result = readDraft(d, []);
    if (result.errors) throw new Error(JSON.stringify(result.errors));
    return { ...result.item, id: 'pay' };
  };
  const stub = income({ payMode: 'stub', gross: '3000', match: '150' });
  stub.deductions = [
    { name: 'Federal', type: 'tax', amount: '500.25' },
    { name: ' ', type: 'hsa', amount: '99.75' },
    { name: 'State', type: 'tax', amount: '' },
  ];

  it('keeps take-home as the amount and saves the two optional boxes', () => {
    expect(saved(income({}))).not.toHaveProperty('paycheck');
    const item = saved(income({ retirement: '300', match: '150' }));
    expect(item.schedule).toMatchObject({ amount: 200000 });
    expect(item.paycheck).toEqual({
      deductions: [{ name: 'Retirement', type: 'retirement-pre', amount: 30000 }],
      match: 15000,
    });
    expect(draftOf(item)).toMatchObject({
      payMode: 'quick',
      retirement: '300.00',
      match: '150.00',
    });
  });

  it('works out take-home from a pay stub, leaving out blank rows', () => {
    expect(takeHome(stub)).toBe(240000);
    const item = saved(stub);
    expect(item.schedule).toMatchObject({ amount: 240000 });
    expect(item.paycheck?.deductions).toEqual([
      { name: 'Federal', type: 'tax', amount: 50025 },
      { name: 'Deduction', type: 'hsa', amount: 9975 },
    ]);
    const reopened = draftOf(item);
    expect(reopened).toMatchObject({ payMode: 'stub', gross: '3,000.00' });
    expect(saved(reopened)).toEqual(item);
  });

  it('reopens an employer match on its own', () => {
    expect(draftOf(saved(income({ match: '50' })))).toMatchObject({
      payMode: 'quick',
      retirement: '',
      match: '50.00',
    });
  });

  it('carries amounts over when switching, without losing the pay stub', () => {
    const quick = income({ retirement: '300' });
    const toStub = { ...quick, ...switchPayMode(quick) };
    expect(toStub).toMatchObject({ payMode: 'stub', gross: '2,300.00' });
    expect(takeHome(toStub)).toBe(200000);
    const back = { ...stub, ...switchPayMode(stub) };
    expect(back).toMatchObject({ payMode: 'quick', amount: '2,400.00' });
    expect(back.deductions).toBe(stub.deductions);
    expect(switchPayMode(back)).toEqual({ payMode: 'stub' });
    expect(switchPayMode(income({ amount: '' }))).toMatchObject({ gross: '' });
    expect(switchPayMode(income({ payMode: 'stub', gross: 'x' }))).toEqual({ payMode: 'quick' });
  });

  it.each<[Partial<ItemDraft>, string[]]>([
    [{ retirement: 'x', match: '-1' }, ['match', 'retirement']],
    [{ payMode: 'stub', gross: '' }, ['gross']],
    [
      { payMode: 'stub', gross: '10', deductions: [{ name: 'a', type: 'tax', amount: '10' }] },
      ['gross'],
    ],
    [
      { payMode: 'stub', gross: '10', deductions: [{ name: 'a', type: 'tax', amount: 'x' }] },
      ['deduction-0'],
    ],
  ])('explains what is wrong with %j', (change, fields) => {
    expect(Object.keys(readDraft(income(change), []).errors ?? {}).sort()).toEqual(fields);
  });
});
