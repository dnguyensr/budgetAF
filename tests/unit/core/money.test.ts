// SPDX-License-Identifier: GPL-3.0-or-later
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { formatDollars, formatExact, MAX_AMOUNT, parseAmount } from '../../../src/core/money';

describe('parseAmount', () => {
  it.each([
    ['150', 15000],
    ['$1,250', 125000],
    [' 12.95 ', 1295],
    ['$ 5', 500],
    ['1.15', 115],
    ['.5', 50],
    ['7.', 700],
    ['0', 0],
    ['1,234,567.89', 123456789],
    ['99999999.99', MAX_AMOUNT],
  ])('reads %j as %d cents', (text, cents) => {
    expect(parseAmount(text)).toBe(cents);
  });

  it.each(['', '$', '.', '-5', '1.234', '1,25', '12,34.50', '1e5', 'abc', '5 5', '100000000'])(
    'rejects %j',
    (text) => {
      expect(parseAmount(text)).toBeNull();
    },
  );

  it('reads back anything formatExact writes', () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: MAX_AMOUNT }), (cents) => {
        expect(parseAmount(formatExact(cents))).toBe(cents);
      }),
    );
  });
});

describe('formatting', () => {
  it.each([
    [125050, '$1,251', '$1,250.50'],
    [-125050, '-$1,251', '-$1,250.50'],
    [49, '$0', '$0.49'],
    [-49, '$0', '-$0.49'],
    [0, '$0', '$0.00'],
    [10000 / 3, '$33', '$33.33'],
  ])('%d cents', (cents, dollars, exact) => {
    expect(formatDollars(cents)).toBe(dollars);
    expect(formatExact(cents)).toBe(exact);
  });

  it.each([NaN, Infinity])('refuses %d', (value) => {
    expect(() => formatDollars(value)).toThrow(RangeError);
    expect(() => formatExact(value)).toThrow(RangeError);
  });
});

it('rounds an exact half the same way, however it was added up', () => {
  const pay = (200000 * 26) / 12;
  const groceries = (12550 * 52) / 12;
  // Exactly $1,989.50.
  expect(formatDollars(pay - 180000 - groceries)).toBe('$1,990');
  expect(formatDollars(pay - (180000 + groceries))).toBe('$1,990');
  expect(formatDollars(198949.99999999997)).toBe('$1,990');
  expect(formatDollars(198949)).toBe('$1,989');
});
