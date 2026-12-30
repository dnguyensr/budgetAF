// SPDX-License-Identifier: GPL-3.0-or-later
import type { Cents } from './types';

/** $99,999,999.99. Keeps even a decade of weekly totals far inside exact integer range. */
export const MAX_AMOUNT: Cents = 9_999_999_999;

const whole = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const exact = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** Rounds half away from zero, so a cost and a refund of the same size look the same. */
function round(value: number): number {
  // Averages carry tiny errors, so an exact half can arrive as 0.4999999999. Those are dropped first.
  const clean = Number(Math.abs(value).toFixed(6));
  const rounded = Math.sign(value) * Math.round(clean);
  // Normalise -0 so it never shows as "-$0".
  return rounded === 0 ? 0 : rounded;
}

function assertFinite(cents: number): void {
  if (!Number.isFinite(cents)) throw new RangeError(`Expected an amount in cents, got ${cents}`);
}

/** For totals and averages: 125050 -> "$1,251". Accepts fractions of a cent. */
export function formatDollars(cents: number): string {
  assertFinite(cents);
  return whole.format(round(cents / 100));
}

/** For single amounts: 125050 -> "$1,250.50". */
export function formatExact(cents: number): string {
  assertFinite(cents);
  return exact.format(round(cents) / 100);
}

/**
 * Reads what someone typed into an amount field: "150", "$1,250", " 12.95 ". Returns null for
 * anything that isn't a plain, non-negative amount with at most two decimals.
 */
export function parseAmount(text: string): Cents | null {
  const cleaned = text.trim().replace(/^\$\s*/, '');
  const match = /^(\d+|\d{1,3}(?:,\d{3})+)?(?:\.(\d{0,2}))?$/.exec(cleaned);
  if (!match || (!match[1] && !match[2])) return null;
  // Built from digits, not by multiplying a decimal, so 1.15 can't become 114.99999.
  const digits = (match[1] ?? '0').replaceAll(',', '') + (match[2] ?? '').padEnd(2, '0');
  const cents = Number(digits);
  return cents <= MAX_AMOUNT ? cents : null;
}
