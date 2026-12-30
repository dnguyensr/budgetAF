// SPDX-License-Identifier: GPL-3.0-or-later
import type { Store } from '../state/store';
import { backUp, downloadUnreadable } from './back-up';

/** Anything people need to know about whether their budgets are being saved. */
export function Notices({ store }: { store: Store }) {
  const unreadable = store.unreadable.value.at(-1);
  return (
    <>
      {store.loadStatus === 'unavailable' && (
        <p class="notice" role="status">
          This browser isn't letting budgetAF save. You can still use it, but your budget will be
          gone when you close the page.
        </p>
      )}
      {store.outdated.value && (
        <div class="notice" role="alert">
          <p>
            Your budgets were saved by another version of budgetAF, so this page has stopped saving
            to avoid overwriting them. Reload to continue. Changes you make here will be lost.
          </p>
          <button type="button" class="btn btn-small" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
      )}
      {store.loadStatus === 'unreadable' && (
        <div class="notice" role="status">
          <p>
            Your saved budget couldn't be read, so you're starting fresh. The old data was kept in
            this browser's storage and hasn't been deleted.
          </p>
          {unreadable !== undefined && (
            <button
              type="button"
              class="btn btn-small"
              onClick={() => downloadUnreadable(store, unreadable)}
            >
              Download the old data
            </button>
          )}
        </div>
      )}
      {store.saveFailed.value && (
        <p class="notice" role="alert">
          Your last change couldn't be saved. The browser's storage may be full.
        </p>
      )}
      {store.backupDue.value && (
        <div class="notice" role="status">
          <p>
            It's been a while since your last backup. Your budgets are only in this browser, and
            some browsers clear a site's data if you don't visit for a while.
          </p>
          <div class="button-row">
            <button type="button" class="btn btn-small" onClick={() => backUp(store)}>
              Back up now
            </button>
            <button type="button" class="btn btn-small" onClick={() => store.postponeBackup()}>
              Remind me later
            </button>
          </div>
        </div>
      )}
    </>
  );
}
