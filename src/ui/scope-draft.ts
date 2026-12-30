// SPDX-License-Identifier: GPL-3.0-or-later
/** The budget form's fields, and turning them into a scope (or a list of what's wrong). */
import { addMonths, isIsoDate } from '../core/dates';
import { MAX_YEARS, MIN_YEARS, periodStart, resolveScope } from '../core/scope';
import type { IsoDate, Scope } from '../core/types';
import { cleanName } from '../state/store';

export type Starts = 'thisMonth' | 'this' | 'next' | 'date';

export interface ScopeDraft {
  name: string;
  length: Scope['length'];
  starts: Starts;
  /** Used when `starts` is "date", and for custom dates. */
  start: string;
  /** For custom dates. */
  end: string;
  years: number;
  include: Scope['include'];
}

export type ScopeErrors = Partial<Record<'name' | 'start' | 'end', string>>;

/** The choices for when a budget of this length starts, besides a date of one's own. */
export function startChoices(
  length: Scope['length'],
  today: IsoDate,
): { id: Starts; label: string; start: IsoDate }[] {
  if (length === 'custom') return [];
  const start = (which: 'this' | 'next') => periodStart(length, which, today);
  if (length === 'week' || length === 'month') {
    return [
      { id: 'this', label: `This ${length}`, start: start('this') },
      { id: 'next', label: `Next ${length}`, start: start('next') },
    ];
  }
  return [
    { id: 'thisMonth', label: 'This month', start: periodStart('month', 'this', today) },
    { id: 'this', label: 'This January', start: start('this') },
    { id: 'next', label: 'Next January', start: start('next') },
  ];
}

export function scopeDraft(name: string, scope: Scope, today: IsoDate): ScopeDraft {
  return {
    name,
    length: scope.length,
    starts: startChoices(scope.length, today).find((c) => c.start === scope.start)?.id ?? 'date',
    start: scope.start,
    end: scope.end ?? resolveScope(scope, today).whole.to,
    years: scope.years ?? MIN_YEARS,
    include: scope.include,
  };
}

/** Changing the length keeps a chosen date, and otherwise picks the usual start. */
export function changeLength(draft: ScopeDraft, length: Scope['length']): Partial<ScopeDraft> {
  if (draft.starts === 'date' && draft.length !== 'custom') return { length };
  if (length === 'custom') return { length, starts: 'date' };
  return { length, starts: length === 'week' || length === 'month' ? 'this' : 'thisMonth' };
}

export type ScopeResult =
  { name: string; scope: Scope; errors?: undefined } | { errors: ScopeErrors };

export function readScope(draft: ScopeDraft, today: IsoDate): ScopeResult {
  const errors: ScopeErrors = {};
  const name = cleanName(draft.name);
  if (!name) errors.name = 'Enter a name.';

  const { length, include } = draft;
  const chosen = startChoices(length, today).find((c) => c.id === draft.starts);
  const start = chosen?.start ?? draft.start;
  const scope: Scope = {
    length,
    start,
    ...(length === 'multiYear' && { years: draft.years }),
    ...(length === 'custom' && { end: draft.end }),
    include,
  };
  if (!isIsoDate(start)) errors.start = 'Enter a date.';
  else if (length === 'custom') {
    if (!isIsoDate(draft.end)) errors.end = 'Enter a date.';
    else if (draft.end < start) errors.end = 'This is before the first date.';
    else if (draft.end >= addMonths(start, MAX_YEARS * 12)) {
      errors.end = `A budget can cover up to ${MAX_YEARS} years.`;
    }
  } else {
    try {
      resolveScope(scope, today);
    } catch {
      errors.start = 'This date is too far away.';
    }
  }
  return Object.keys(errors).length > 0 ? { errors } : { name, scope };
}
