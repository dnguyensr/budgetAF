// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { addDays } from '../../../src/core/dates';
import { occurrences } from '../../../src/core/occurrences';
import { resolveScope } from '../../../src/core/scope';
import type { DateRange, Item, Scope } from '../../../src/core/types';
import { dueWindow, type Window } from '../../../src/core/window';
import { rent } from '../helpers';

const whole = { from: '2026-11-01', to: '2028-10-31' };

describe('dueWindow', () => {
  it.each<[Window, string, DateRange]>([
    ['week', '2026-11-11', { from: '2026-11-08', to: '2026-11-14' }],
    ['month', '2027-02-10', { from: '2027-02-01', to: '2027-02-28' }],
    ['year', '2027-10-31', { from: '2026-11-01', to: '2027-10-31' }],
    ['year', '2027-11-01', { from: '2027-11-01', to: '2028-10-31' }],
    ['all', '2027-02-10', whole],
  ])('%s around %s', (window, date, range) => {
    expect(dueWindow(window, date, whole, whole)).toMatchObject({ range, complete: true });
  });

  it('counts years from a budget that starts mid-month', () => {
    const odd = { from: '2026-01-15', to: '2028-01-14' };
    expect(dueWindow('year', '2027-01-10', odd, odd).range.to).toBe('2027-01-14');
  });

  it('is cut off where the budget or the counted part ends', () => {
    const counted = { from: '2026-11-11', to: whole.to };
    expect(dueWindow('month', '2026-11-20', whole, counted)).toEqual({
      range: { from: '2026-11-11', to: '2026-11-30' },
      complete: false,
      previous: null,
      next: '2026-12-01',
    });
  });

  it('goes to the nearest date that counts', () => {
    expect(dueWindow('month', '2020-01-01', whole, whole).range.from).toBe('2026-11-01');
    expect(dueWindow('month', '2030-01-01', whole, whole)).toMatchObject({
      range: { to: '2028-10-31' },
      next: null,
    });
  });
});

it('going from window to window covers every counted day exactly once', () => {
  const scope = fc.record({
    length: fc.constantFrom<Scope['length']>('month', 'year', 'multiYear'),
    start: fc.integer({ min: 0, max: 800 }).map((n) => addDays('2026-01-01', n)),
    include: fc.constantFrom<Scope['include']>('all', 'future', 'past'),
  });
  const today = fc.integer({ min: 0, max: 1500 }).map((n) => addDays('2026-01-01', n));
  const every = (unit: 'week' | 'month', interval: number): Item =>
    rent({ schedule: { type: 'every', unit, interval, start: '2025-01-31', amount: 1 } });
  fc.assert(
    fc.property(scope, today, fc.constantFrom<Window>('week', 'month', 'year'), (s, on, window) => {
      const { whole, counted } = resolveScope(s, on);
      if (!counted) return;
      const items = [every('week', 2), every('month', 1)];
      const due = (range: DateRange) => items.flatMap((i) => occurrences(i, range)).length;
      let at: string | null = counted.from;
      let expected = counted.from;
      let sum = 0;
      while (at !== null) {
        const w = dueWindow(window, at, whole, counted);
        expect(w.range.from).toBe(expected);
        // Going back from here returns to the window before.
        if (w.previous) expect(dueWindow(window, w.previous, whole, counted).next).toBe(at);
        sum += due(w.range);
        expected = addDays(w.range.to, 1);
        at = w.next;
      }
      expect(expected).toBe(addDays(counted.to, 1));
      expect(sum).toBe(due(counted));
    }),
  );
});
