// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { defaultScope, resolveScope } from '../../../src/core/scope';
import type { Scope } from '../../../src/core/types';
import { parseSaved } from '../../../src/state/schema';
import { changeLength, readScope, scopeDraft, type ScopeDraft } from '../../../src/ui/scope-draft';
import { budgetOf, savedWith, TODAY } from '../helpers';

const draft = (change: Partial<ScopeDraft> = {}) => ({
  ...scopeDraft('Home', defaultScope(TODAY), TODAY),
  ...change,
});
const range = (change: Partial<ScopeDraft>) => {
  const result = readScope(draft(change), TODAY);
  if (result.errors) throw new Error(JSON.stringify(result.errors));
  const { from, to } = resolveScope(result.scope, TODAY).whole;
  return `${from} ${to}`;
};

describe('readScope', () => {
  it.each<[Partial<ScopeDraft>, string]>([
    [{}, '2026-11-01 2027-10-31'],
    [{ length: 'week', starts: 'this' }, '2026-11-08 2026-11-14'],
    [{ length: 'week', starts: 'next' }, '2026-11-15 2026-11-21'],
    [{ length: 'month', starts: 'this' }, '2026-11-01 2026-11-30'],
    [{ length: 'month', starts: 'next' }, '2026-12-01 2026-12-31'],
    [{ length: 'month', starts: 'date', start: '2026-01-31' }, '2026-01-31 2026-02-27'],
    [{ starts: 'this' }, '2026-01-01 2026-12-31'],
    [{ starts: 'next' }, '2027-01-01 2027-12-31'],
    [{ length: 'multiYear', years: 3 }, '2026-11-01 2029-10-31'],
    [
      { length: 'custom', starts: 'date', start: '2026-03-01', end: '2026-03-01' },
      '2026-03-01 2026-03-01',
    ],
  ])('%j covers %s', (change, expected) => {
    expect(range(change)).toBe(expected);
  });

  it.each<[Partial<ScopeDraft>, string]>([
    [{ name: ' ' }, 'name'],
    [{ starts: 'date', start: '' }, 'start'],
    [{ starts: 'date', start: '2199-06-01' }, 'start'],
    [{ length: 'custom', starts: 'date', start: '2026-03-02', end: '' }, 'end'],
    [{ length: 'custom', starts: 'date', start: '2026-03-02', end: '2026-03-01' }, 'end'],
    [{ length: 'custom', starts: 'date', start: '2026-03-02', end: '2036-03-02' }, 'end'],
  ])('explains what is wrong with %j', (change, field) => {
    expect(Object.keys(readScope(draft(change), TODAY).errors ?? {})).toEqual([field]);
  });
});

it.each<Scope>([
  { length: 'week', start: '2026-11-08', include: 'future' },
  { length: 'month', start: '2025-02-10', include: 'past' },
  { length: 'multiYear', years: 10, start: '2026-01-01', include: 'all' },
  { length: 'custom', start: '2026-03-01', end: '2036-02-29', include: 'all' },
])('reopens and saves unchanged, and can be loaded again: %j', (scope) => {
  const result = readScope(scopeDraft('Home', scope, TODAY), TODAY);
  expect(result).toEqual({ name: 'Home', scope });
  expect(parseSaved(JSON.stringify(savedWith(budgetOf([], { scope }))))).not.toBeNull();
});

it('changing the length picks a start that fits, but keeps a chosen date', () => {
  expect(changeLength(draft(), 'week')).toEqual({ length: 'week', starts: 'this' });
  expect(changeLength(draft({ length: 'week', starts: 'next' }), 'multiYear')).toEqual({
    length: 'multiYear',
    starts: 'thisMonth',
  });
  expect(changeLength(draft(), 'custom')).toEqual({ length: 'custom', starts: 'date' });
  expect(changeLength(draft({ starts: 'date' }), 'month')).toEqual({ length: 'month' });
  expect(changeLength(draft({ length: 'custom', starts: 'date' }), 'year').starts).toBe(
    'thisMonth',
  );
});
