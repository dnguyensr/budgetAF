// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ledger, totals } from '../../../src/core/ledger';
import { paymentsCsv, summaryCsv } from '../../../src/core/csv';
import { averagePer } from '../../../src/core/snapshot';
import type { Item } from '../../../src/core/types';
import { rent, TODAY } from '../helpers';

const whole = { from: '2026-11-01', to: '2027-10-31' };
const pay = rent({
  id: 'pay',
  name: 'Pay',
  kind: 'income',
  categoryId: 'paycheck',
  schedule: { type: 'every', unit: 'week', interval: 2, start: '2026-11-06', amount: 200000 },
});
const lines = (csv: string) => csv.replace('\uFEFF', '').trimEnd().split('\r\n');
const summary = (...items: Item[]) => summaryCsv(items, [], whole, TODAY);

describe('summaryCsv', () => {
  it('lists each item with signed averages', () => {
    expect(lines(summary(pay, rent({ note: 'Due on the 1st' })))).toEqual([
      'Type,Category,Name,Amount,How often,Average per week,Average per month,Average per year,Not in averages,Note',
      'Income,Paycheck,Pay,2000.00,every 2 weeks,1000.00,4333.33,52000.00,,',
      'Expense,Housing,Rent,-1800.00,every month,-415.38,-1800.00,-21600.00,,Due on the 1st',
    ]);
  });

  it('tells savings from expenses', () => {
    expect(lines(summary(rent({ categoryId: 'savings', name: 'Rainy day' })))[1]).toMatch(
      /^Savings,Savings,Rainy day,-1800.00/,
    );
  });

  it('adds up to what is left', () => {
    const items = [pay, rent(), rent({ id: 'x', paused: true })];
    const sum = lines(summary(...items))
      .slice(1)
      .reduce((total, line) => total + Number(line.split(',')[7]), 0);
    const all = ledger(items, [], (i) => ({
      amount: averagePer('year', i, whole, TODAY),
      times: 0,
    }));
    expect(sum * 100).toBeCloseTo(totals(all).left);
  });

  it('says why something is not in the averages, without writing -0', () => {
    const once = rent({ schedule: { type: 'once', date: '2026-12-01', amount: 5000 } });
    expect(lines(summary(once))[1]).toBe(
      'Expense,Housing,Rent,-50.00,"once, on Dec 1, 2026",0.00,0.00,0.00,One time,',
    );
  });

  it.each(['=1+1', '+1', '-1', '@SUM(A1)', ' =1+1', '\t=1'])(
    'keeps a spreadsheet from running %j',
    (note) => {
      expect(lines(summary(rent({ note })))[1]?.endsWith(`,'${note}`)).toBe(true);
    },
  );

  it('quotes commas, quotes and line breaks, and marks the file as UTF-8', () => {
    const csv = summary(rent({ name: 'Rent, "flat"', note: 'a\nb' }));
    expect(csv).toContain('"Rent, ""flat"""');
    expect(csv).toContain('"a\nb"');
    expect(csv.startsWith('\uFEFF')).toBe(true);
  });
});

describe('paymentsCsv', () => {
  it('lists every payment by date', () => {
    const range = { from: '2026-11-01', to: '2026-12-05' };
    expect(lines(paymentsCsv([rent(), pay], [], range))).toEqual([
      'Date,Type,Category,Name,Amount',
      '2026-11-01,Expense,Housing,Rent,-1800.00',
      '2026-11-06,Income,Paycheck,Pay,2000.00',
      '2026-11-20,Income,Paycheck,Pay,2000.00',
      '2026-12-01,Expense,Housing,Rent,-1800.00',
      '2026-12-04,Income,Paycheck,Pay,2000.00',
    ]);
  });
});
