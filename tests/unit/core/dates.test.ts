// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addDays, addMonths, isIsoDate, localToday, weekday } from '../../../src/core/dates';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('isIsoDate', () => {
  it.each([
    ['2026-01-31', true],
    ['2028-02-29', true],
    ['2026-02-29', false],
    ['2026-13-01', false],
    ['2026-1-1', false],
    ['1899-12-31', false],
    ['2200-01-01', false],
    ['2026-01-01T00:00', false],
    ['', false],
  ])('%s: %s', (text, expected) => {
    expect(isIsoDate(text)).toBe(expected);
  });
});

describe('arithmetic', () => {
  it('crosses month, year and leap-day edges', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-03-01', -1)).toBe('2028-02-29');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31');
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
  });

  it('knows weekdays', () => {
    expect(weekday('2026-01-01')).toBe(4);
    expect(weekday('2026-01-04')).toBe(0);
  });

  it('refuses something that is not a date', () => {
    expect(() => addDays('2026-02-30', 1)).toThrow(RangeError);
  });
});

describe('localToday', () => {
  it.each([
    // 11 pm on Nov 8 in Los Angeles is already Nov 9 in UTC.
    ['America/Los_Angeles', '2026-11-09T07:00:00Z', '2026-11-08'],
    // Just after midnight on Nov 9 in Tokyo is still Nov 8 in UTC.
    ['Asia/Tokyo', '2026-11-08T15:01:00Z', '2026-11-09'],
    ['UTC', '2026-11-08T12:00:00Z', '2026-11-08'],
  ])('uses the date in %s', (zone, instant, expected) => {
    vi.stubEnv('TZ', zone);
    // Guards the test itself: it proves nothing if the zone didn't take effect.
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe(zone);
    expect(localToday(new Date(instant))).toBe(expected);
  });

  it('defaults to now', () => {
    expect(isIsoDate(localToday())).toBe(true);
  });
});
