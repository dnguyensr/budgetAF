// SPDX-License-Identifier: GPL-3.0-or-later
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyState, parseSaved } from '../../../src/state/schema';
import {
  getBrowserStorage,
  loadState,
  saveState,
  STORAGE_KEY,
  UNREADABLE_PREFIX,
} from '../../../src/state/storage';
import { budgetOf, memoryStorage, NOW, rent, savedWith } from '../helpers';

afterEach(() => {
  vi.restoreAllMocks();
});

const load = (text: string) => loadState(memoryStorage({ [STORAGE_KEY]: text }), NOW);

describe('loadState', () => {
  it('starts empty on a first visit or without storage', () => {
    expect(loadState(memoryStorage(), NOW)).toEqual({ state: emptyState(), status: 'ok' });
    expect(loadState(undefined, NOW).status).toBe('unavailable');
    expect(loadState(memoryStorage({}, { reads: true }), NOW).status).toBe('unavailable');
  });

  it('loads what saveState wrote', () => {
    const storage = memoryStorage();
    const state = savedWith(
      budgetOf([
        rent({ end: '2027-01-01', paused: true, note: 'x' }),
        rent({
          id: 'pay',
          schedule: {
            type: 'semiMonthly',
            days: [1, 15],
            start: '2026-01-01',
            amount: 5,
            changes: [{ from: '2026-02-01', amount: 6 }],
          },
        }),
        rent({ id: 'sofa', schedule: { type: 'once', date: '2026-12-01', amount: 5 } }),
      ]),
    );
    expect(saveState(storage, state)).toBe(true);
    expect(loadState(storage, NOW)).toEqual({ state, status: 'ok' });
  });

  it('moves unreadable data aside instead of losing it', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{broken' });
    expect(loadState(storage, NOW)).toEqual({ state: emptyState(), status: 'unreadable' });
    expect(storage.data.get(`${UNREADABLE_PREFIX}${NOW.toISOString()}`)).toBe('{broken');
    expect(storage.data.has(STORAGE_KEY)).toBe(false);
  });

  it('leaves unreadable data in place when it cannot be moved', () => {
    const storage = memoryStorage({ [STORAGE_KEY]: '{broken' }, { writes: true });
    expect(loadState(storage, NOW).status).toBe('unreadable');
    expect(storage.data.get(STORAGE_KEY)).toBe('{broken');
  });

  it('refuses data from another app or a newer version', () => {
    expect(load(JSON.stringify({ ...emptyState(), app: 'effectiveaf' })).status).toBe('unreadable');
    expect(load(JSON.stringify({ ...emptyState(), version: 2 })).status).toBe('unreadable');
    expect(load('null').status).toBe('unreadable');
  });

  it('reports a failed save', () => {
    expect(saveState(memoryStorage({}, { writes: true }), emptyState())).toBe(false);
  });
});

describe('schema', () => {
  const monthly = (change: object) => ({ schedule: { ...rent().schedule, ...change } });
  it.each<[string, object]>([
    ['an impossible date', monthly({ start: '2026-02-30' })],
    ['a negative amount', monthly({ amount: -1 })],
    ['a fraction of a cent', monthly({ amount: 1.5 })],
    ['an interval of zero, which would never end', monthly({ interval: 0 })],
    ['an unknown schedule', monthly({ type: 'daily' })],
    ['an empty name', { name: '' }],
    ['a name with extra spaces', { name: ' Rent' }],
    ['an odd ID', { id: '__proto__' }],
  ])('refuses %s', (_name, change) => {
    const state = savedWith(budgetOf([{ ...rent(), ...change }]));
    expect(parseSaved(JSON.stringify(state))).toBeNull();
  });

  it('refuses duplicate IDs and unusable scopes', () => {
    expect(parseSaved(JSON.stringify(savedWith(budgetOf([rent(), rent()]))))).toBeNull();
    expect(parseSaved(JSON.stringify(savedWith(budgetOf([]), budgetOf([]))))).toBeNull();
    const scope = { length: 'custom', start: '2026-01-02', end: '2026-01-01', include: 'all' };
    const bad = budgetOf([], { scope: scope as never });
    expect(parseSaved(JSON.stringify(savedWith(bad)))).toBeNull();
  });
});

describe('getBrowserStorage', () => {
  it('returns localStorage only when it can be written to', () => {
    expect(getBrowserStorage()).toBe(window.localStorage);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('SecurityError');
    });
    expect(getBrowserStorage()).toBeUndefined();
  });
});
