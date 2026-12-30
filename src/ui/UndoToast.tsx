// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef } from 'preact/hooks';
import type { Store } from '../state/store';

/** Stays until the next change or until dismissed: no countdown to race against. */
export function UndoToast({ store }: { store: Store }) {
  const undo = store.undoable.value;
  const button = useRef<HTMLButtonElement>(null);

  // The button that was pressed is gone with the row, so keyboard focus moves here.
  useEffect(() => {
    if (undo) button.current?.focus();
  }, [undo]);

  return (
    <div role="status">
      {undo && (
        <div class="toast">
          <span>{undo.message}</span>
          <button ref={button} type="button" class="link-button" onClick={() => store.undo()}>
            Undo
          </button>
          <button type="button" class="link-button" onClick={() => store.dismissUndo()}>
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
