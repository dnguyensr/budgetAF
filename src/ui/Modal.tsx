// SPDX-License-Identifier: GPL-3.0-or-later
import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { UnsavedContext } from './unsaved';

interface Props {
  open: boolean;
  onClose: () => void;
  title: string;
  titleId: string;
  children: ComponentChildren;
}

function show(dialog: HTMLDialogElement) {
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}

/**
 * A native modal <dialog> (focus trap, Escape and backdrop for free). Children mount only while
 * open, so each opening starts fresh. Closing asks first if a form inside has unsaved changes.
 */
export function Modal({ open, onClose, title, titleId, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [unsaved, setUnsaved] = useState(false);
  const [asking, setAsking] = useState(false);
  // Layout effect: open in the same tick as the render, so nothing can interact with a
  // half-open dialog.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) show(dialog);
    else if (!open && dialog.open) {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  // Reloading or closing the tab loses the form too. The browser words this question itself.
  useEffect(() => {
    if (!open || !unsaved) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [open, unsaved]);

  const blocked = open && unsaved;
  const requestClose = () => (blocked ? setAsking(true) : onClose());

  return (
    <>
      <dialog
        ref={ref}
        class="dialog"
        aria-labelledby={titleId}
        onKeyDown={(e) => {
          // Browsers differ on a second Escape in a row, and some close two dialogs at once.
          if (e.key !== 'Escape' || e.isComposing) return;
          e.preventDefault();
          if (!e.repeat) requestClose();
        }}
        onCancel={(e) => {
          // A file picker inside sends "cancel" as well.
          if (e.target !== e.currentTarget || !blocked) return;
          e.preventDefault();
          setAsking(true);
        }}
        onClose={(e) => {
          // Browsers may close it without asking, for example on a second Back gesture in a row.
          if (blocked) show(e.currentTarget);
          requestClose();
        }}
      >
        <div class="dialog-head">
          <h2 id={titleId}>{title}</h2>
          <button type="button" class="btn btn-small" onClick={requestClose}>
            Close
          </button>
        </div>
        <UnsavedContext.Provider value={setUnsaved}>{open && children}</UnsavedContext.Provider>
      </dialog>
      {blocked && (
        <Modal
          open={asking}
          onClose={() => setAsking(false)}
          title="Discard your changes?"
          titleId="discard-title"
        >
          <div class="form">
            <p>What you entered hasn't been saved.</p>
            <div class="button-row">
              <button type="button" class="btn" onClick={() => setAsking(false)}>
                Keep editing
              </button>
              <button
                type="button"
                class="btn btn-danger"
                onClick={() => {
                  setAsking(false);
                  onClose();
                }}
              >
                Discard
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
