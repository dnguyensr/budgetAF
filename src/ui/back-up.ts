// SPDX-License-Identifier: GPL-3.0-or-later
import { backupText, fileName } from '../state/files';
import type { Store } from '../state/store';
import { downloadText } from './download';

/** Saves every budget to a file. */
export function backUp(store: Store): void {
  downloadText(fileName('backup', store.today.value, 'json'), backupText(store.state.value));
  store.markBackedUp();
}

/** Saves data the app couldn't use, exactly as it was found. */
export function downloadUnreadable(store: Store, text: string): void {
  downloadText(fileName('unreadable', store.today.value, 'json'), text);
}

let asked = false;

/**
 * Asks the browser not to clear this site's data when space runs low. Some browsers show a
 * question, so call it only once there is something worth keeping.
 */
export async function askToKeepData(): Promise<void> {
  if (asked) return;
  asked = true;
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not supported; the backup reminder still applies.
  }
}
