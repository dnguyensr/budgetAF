// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { addDays } from '../../../src/core/dates';
import { periodStart, resolveScope } from '../../../src/core/scope';
import type { Scope } from '../../../src/core/types';

const today = '2026-11-11'; // a Wednesday

describe('periodStart', () => {
  it.each([
    ['week', 'this', '2026-11-08'],
    ['week', 'next', '2026-11-15'],
    ['month', 'this', '2026-11-01'],
    ['month', 'next', '2026-12-01'],
    ['year', 'this', '2026-01-01'],
    ['year', 'next', '2027-01-01'],
    ['multiYear', 'this', '2026-01-01'],
  ] as const)('%s, %s', (length, which, expected) => {
    expect(periodStart(length, which, today)).toBe(expected);
  });

  it('can start weeks on Monday, including on a Sunday', () => {
    expect(periodStart('week', 'this', today, 1)).toBe('2026-11-09');
    expect(periodStart('week', 'this', '2026-11-08', 1)).toBe('2026-11-02');
    expect(periodStart('week', 'this', '2026-11-08')).toBe('2026-11-08');
  });
});

describe('resolveScope: lengths', () => {
  it.each<[string, Omit<Scope, 'include'>, string]>([
    ['week', { length: 'week', start: '2026-11-08' }, '2026-11-14'],
    ['month', { length: 'month', start: '2026-02-01' }, '2026-02-28'],
    ['month from mid-month', { length: 'month', start: '2026-01-15' }, '2026-02-14'],
    ['year', { length: 'year', start: '2026-01-01' }, '2026-12-31'],
    ['two years by default', { length: 'multiYear', start: '2026-01-01' }, '2027-12-31'],
    ['ten years', { length: 'multiYear', start: '2026-01-01', years: 10 }, '2035-12-31'],
    ['custom', { length: 'custom', start: '2026-03-03', end: '2026-03-03' }, '2026-03-03'],
  ])('%s', (_name, scope, to) => {
    const range = { from: scope.start, to };
    expect(resolveScope({ ...scope, include: 'all' }, today)).toEqual({
      whole: range,
      counted: range,
    });
  });

  it.each<Omit<Scope, 'include'>>([
    { length: 'multiYear', start: '2026-01-01', years: 1 },
    { length: 'multiYear', start: '2026-01-01', years: 11 },
    { length: 'multiYear', start: '2026-01-01', years: 2.5 },
    { length: 'custom', start: '2026-01-01' },
    { length: 'custom', start: '2026-01-01', end: 'soon' },
    { length: 'custom', start: '2026-01-02', end: '2026-01-01' },
  ])('refuses %j', (scope) => {
    expect(() => resolveScope({ ...scope, include: 'all' }, today)).toThrow(RangeError);
  });
});

describe('resolveScope: include', () => {
  const november = { length: 'month', start: '2026-11-01' } as const;
  const counted = (include: Scope['include'], on: string) =>
    resolveScope({ ...november, include }, on).counted;
  const whole = { from: '2026-11-01', to: '2026-11-30' };

  it.each([
    ['during the period', '2026-11-11', ['2026-11-01', '2026-11-10'], ['2026-11-11', '2026-11-30']],
    ['on the first day', '2026-11-01', null, ['2026-11-01', '2026-11-30']],
    ['on the last day', '2026-11-30', ['2026-11-01', '2026-11-29'], ['2026-11-30', '2026-11-30']],
    ['before it', '2026-10-31', null, ['2026-11-01', '2026-11-30']],
    ['after it', '2026-12-01', ['2026-11-01', '2026-11-30'], null],
  ])('%s', (_name, on, past, future) => {
    const range = (pair: string[] | null) => pair && { from: pair[0], to: pair[1] };
    expect(counted('past', on)).toEqual(range(past));
    expect(counted('future', on)).toEqual(range(future));
    expect(counted('all', on)).toEqual(whole);
  });

  it('past and future meet without a gap on every day of the period', () => {
    for (let on = '2026-11-02'; on <= '2026-11-30'; on = addDays(on, 1)) {
      expect(addDays(counted('past', on)?.to ?? '', 1)).toBe(counted('future', on)?.from);
    }
  });
});
