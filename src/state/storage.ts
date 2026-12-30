// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Saving to the browser. Every access is guarded: storage can be missing, full or blocked, and
 * the app then keeps working in memory. GitHub Pages sites under one account share storage, so
 * every key starts with "budgetaf:".
 */
import { emptyState, parseSaved, type SavedState } from './schema';

export const STORAGE_KEY = 'budgetaf:state';
export const UNREADABLE_PREFIX = 'budgetaf:unreadable:';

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
  /** 'unreadable': something was saved but couldn't be used, so it was set aside. */
  status: 'ok' | 'unreadable' | 'unavailable';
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

/** Deletes the copies `loadState` set aside. Never touches keys of other apps on this site. */
export function removeUnreadable(storage: KeyValueStore): void {
  try {
    const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
    for (const key of keys) if (key?.startsWith(UNREADABLE_PREFIX)) storage.removeItem(key);
  } catch {
    // Storage is blocked, so there is nothing to delete.
  }
}
