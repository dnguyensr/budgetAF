// SPDX-License-Identifier: GPL-3.0-or-later
import { createContext } from 'preact';
import { useContext, useLayoutEffect, useRef } from 'preact/hooks';

/** How a form tells the dialog around it that closing would lose something. */
export const UnsavedContext = createContext<(unsaved: boolean) => void>(() => {});

/** Compares with what the form started as, so undoing a change by hand counts as unchanged. */
export function useUnsaved(draft: object): void {
  const report = useContext(UnsavedContext);
  const text = JSON.stringify(draft);
  const first = useRef(text);
  // Layout effects: a key pressed right after typing must already find this up to date.
  useLayoutEffect(() => report(text !== first.current), [text]);
  useLayoutEffect(() => () => report(false), []);
}
