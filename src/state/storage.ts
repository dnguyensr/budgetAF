// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Saving to the browser. Every access is guarded: storage can be missing, full or blocked, and
 * the app then keeps working in memory. GitHub Pages sites under one account share storage, so
 * every key starts with "budgetaf:".
 */
import { isIsoDate } from '../core/dates';
import type { IsoDate } from '../core/types';
import { CURRENT_VERSION, emptyState, parseSaved, type SavedState } from './schema';

export const STORAGE_KEY = 'budgetaf:state';
export const UNREADABLE_PREFIX = 'budgetaf:unreadable:';

/** The day of the first change that isn't in a backup yet. Missing when there is none. */
const CHANGED_KEY = 'budgetaf:changed-since';

export type KeyValueStore = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

/** localStorage, if it can really be written to. */
export function getBrowserStorage(): KeyValueStore | undefined {
  try {
    const storage = window.localStorage;
    storage.setItem('budgetaf:probe', '1');
    storage.removeItem('budgetaf:probe');
    return storage;
  } catch {
    return undefined;
  }
}

export interface LoadResult {
  state: SavedState;
  /**
   * 'unreadable': something was saved but couldn't be used, so it was set aside.
   * 'newer': a newer version of the app saved it, so it was left alone.
   */
  status: 'ok' | 'newer' | 'unreadable' | 'unavailable';
}

function isNewer(text: string): boolean {
  try {
    const { app, version } = JSON.parse(text) as { app?: unknown; version?: unknown };
    return app === 'budgetaf' && typeof version === 'number' && version > CURRENT_VERSION;
  } catch {
    return false;
  }
}

/** What is saved right now, unchecked. */
export function savedText(storage: KeyValueStore): string | null {
  try {
    return storage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function loadState(storage: KeyValueStore | undefined, now: Date): LoadResult {
  let text: string | null;
  try {
    if (!storage) return { state: emptyState(), status: 'unavailable' };
    text = storage.getItem(STORAGE_KEY);
  } catch {
    return { state: emptyState(), status: 'unavailable' };
  }
  if (text === null) return { state: emptyState(), status: 'ok' };
  const state = parseSaved(text);
  if (state) return { state, status: 'ok' };
  if (isNewer(text)) return { state: emptyState(), status: 'newer' };
  try {
    // Never throw away what someone had: move it aside before new changes overwrite it.
    storage.setItem(`${UNREADABLE_PREFIX}${now.toISOString()}`, text);
    storage.removeItem(STORAGE_KEY);
  } catch {
    // Storage is full; there's nowhere to move it.
  }
  return { state: emptyState(), status: 'unreadable' };
}

/** False if the browser refused, for example because storage is full. */
export function saveState(storage: KeyValueStore, state: SavedState): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** The copies `loadState` set aside, oldest first. */
export function readUnreadable(storage: KeyValueStore): string[] {
  try {
    return Array.from({ length: storage.length }, (_, i) => storage.key(i))
      .filter((key) => key !== null && key.startsWith(UNREADABLE_PREFIX))
      .sort()
      .map((key) => storage.getItem(String(key)))
      .filter((text) => text !== null);
  } catch {
    return [];
  }
}

export function loadChangedSince(storage: KeyValueStore): IsoDate | null {
  try {
    const date = storage.getItem(CHANGED_KEY);
    return date !== null && isIsoDate(date) ? date : null;
  } catch {
    return null;
  }
}

export function saveChangedSince(storage: KeyValueStore, date: IsoDate | null): void {
  try {
    if (date === null) storage.removeItem(CHANGED_KEY);
    else storage.setItem(CHANGED_KEY, date);
  } catch {
    // Only a reminder; a failed save of the budgets is reported on its own.
  }
}

/** Deletes the copies `loadState` set aside. Never touches keys of other apps on this site. */
export function removeUnreadable(storage: KeyValueStore): void {
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) if (key?.startsWith(UNREADABLE_PREFIX)) storage.removeItem(key);
  } catch {
    // Storage is blocked, so there is nothing to delete.
  }
}
