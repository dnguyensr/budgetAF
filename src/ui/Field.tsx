// SPDX-License-Identifier: GPL-3.0-or-later
import type { ComponentChildren } from 'preact';

interface FieldProps {
  id: string;
  label: string;
  error?: string | undefined;
  children: ComponentChildren;
}

/** Attributes that tie an input to its label and error message. */
export function describedBy(id: string, error: string | undefined) {
  return { id, ...(error && { 'aria-invalid': true, 'aria-describedby': `${id}-error` }) };
}

export function Field({ id, label, error, children }: FieldProps) {
  return (
    <div class="field">
      <label for={id}>{label}</label>
      {children}
      {error && (
        <p id={`${id}-error`} class="error">
          {error}
        </p>
      )}
    </div>
  );
}
