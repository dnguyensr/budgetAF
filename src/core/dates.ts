// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Calendar date arithmetic. Everything runs in UTC, where every day has 24 hours; only
 * `localToday` looks at the user's time zone.
 */
import type { IsoDate } from './types';

const DAY_MS = 86_400_000;

interface Parts {
  year: number;
  /** 1 to 12. */
  month: number;
  day: number;
}

function format(date: Date): IsoDate {
  return date.toISOString().slice(0, 10);
}

/** True for a real date in 1900-2199: "2026-02-30" is not one. */
export function isIsoDate(text: string): boolean {
  if (!/^(19|20|21)\d\d-\d\d-\d\d$/.test(text)) return false;
  const time = Date.parse(`${text}T00:00:00Z`);
  return !Number.isNaN(time) && format(new Date(time)) === text;
}

/** Days since 1970-01-01. */
export function dayNumber(date: IsoDate): number {
  if (!isIsoDate(date)) throw new RangeError(`Not a date: ${date}`);
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

export function dateParts(date: IsoDate): Parts {
  const d = new Date(dayNumber(date) * DAY_MS);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return format(new Date((dayNumber(date) + days) * DAY_MS));
}

/** Months since year 0, so months can be subtracted and stepped as plain numbers. */
export function monthNumber(date: IsoDate): number {
  const { year, month } = dateParts(date);
  return year * 12 + month - 1;
}

/** A day of a month (from `monthNumber`), moved back to the last day in shorter months. */
export function dayInMonth(month: number, day: number): IsoDate {
  const year = Math.floor(month / 12);
  const lastDay = new Date(Date.UTC(year, (month % 12) + 1, 0)).getUTCDate();
  return format(new Date(Date.UTC(year, month % 12, Math.min(day, lastDay))));
}

/** Jan 31 plus one month is Feb 28. Add to the original date, not repeatedly, to get back to 31. */
export function addMonths(date: IsoDate, months: number): IsoDate {
  return dayInMonth(monthNumber(date) + months, dateParts(date).day);
}

/** 0 is Sunday. */
export function weekday(date: IsoDate): number {
  return new Date(dayNumber(date) * DAY_MS).getUTCDay();
}

/** Today where the user is. The UTC date would already be tomorrow on an American evening. */
export function localToday(now: Date = new Date()): IsoDate {
  return format(new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())));
}
