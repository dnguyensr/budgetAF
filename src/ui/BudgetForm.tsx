// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatRange } from '../core/describe';
import { MAX_YEARS, MIN_YEARS, resolveScope } from '../core/scope';
import type { IsoDate, Scope } from '../core/types';
import { MAX_NAME } from '../state/schema';
import { describedBy, Field } from './Field';
import {
  changeLength,
  readScope,
  scopeDraft,
  startChoices,
  type ScopeDraft,
  type ScopeErrors,
  type Starts,
} from './scope-draft';
import { useUnsaved } from './unsaved';

const LENGTHS: { id: Scope['length']; label: string }[] = [
  { id: 'week', label: 'A week' },
  { id: 'month', label: 'A month' },
  { id: 'year', label: 'A year' },
  { id: 'multiYear', label: 'Several years' },
  { id: 'custom', label: 'Dates I choose' },
];

const INCLUDES: { id: Scope['include']; label: string }[] = [
  { id: 'all', label: 'Everything, past and future' },
  { id: 'future', label: 'Only from today on' },
  { id: 'past', label: 'Only before today' },
];

const YEARS = Array.from({ length: MAX_YEARS - MIN_YEARS + 1 }, (_, i) => MIN_YEARS + i);

interface Props {
  name: string;
  scope: Scope;
  today: IsoDate;
  submit: string;
  /** Leaves out the dates, for a first budget. */
  nameOnly?: boolean;
  onSubmit: (name: string, scope: Scope) => void;
}

/** A budget's name and the dates it covers. */
export function BudgetForm({ name, scope, today, submit, nameOnly, onSubmit }: Props) {
  const [draft, setDraft] = useState(() => scopeDraft(name, scope, today));
  const [errors, setErrors] = useState<ScopeErrors>({});
  const form = useRef<HTMLFormElement>(null);
  useUnsaved(draft);
  const set = (change: Partial<ScopeDraft>) => setDraft((d) => ({ ...d, ...change }));
  const result = readScope({ ...draft, name: 'any' }, today);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
  }, [errors]);

  const date = (field: 'start' | 'end', label: string) => (
    <Field id={`budget-${field}`} label={label} error={errors[field]}>
      <input
        {...describedBy(`budget-${field}`, errors[field])}
        type="date"
        value={draft[field]}
        onInput={(e) => set({ [field]: e.currentTarget.value })}
      />
    </Field>
  );

  return (
    <form
      ref={form}
      class="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const read = readScope(draft, today);
        if (read.errors) setErrors(read.errors);
        else onSubmit(read.name, read.scope);
      }}
    >
      <Field id="budget-name" label="Budget name" error={errors.name}>
        <input
          {...describedBy('budget-name', errors.name)}
          type="text"
          maxLength={MAX_NAME}
          autoComplete="off"
          value={draft.name}
          onInput={(e) => set({ name: e.currentTarget.value })}
        />
      </Field>
      {!nameOnly && (
        <>
          <div class="field-row">
            <Field id="budget-length" label="Covers">
              <select
                id="budget-length"
                value={draft.length}
                onChange={(e) => set(changeLength(draft, e.currentTarget.value as Scope['length']))}
              >
                {LENGTHS.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.label}
                  </option>
                ))}
              </select>
            </Field>
            {draft.length === 'multiYear' && (
              <Field id="budget-years" label="How many years">
                <select
                  id="budget-years"
                  value={String(draft.years)}
                  onChange={(e) => set({ years: Number(e.currentTarget.value) })}
                >
                  {YEARS.map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {draft.length !== 'custom' && (
              <Field id="budget-starts" label="Starts">
                <select
                  id="budget-starts"
                  value={draft.starts}
                  onChange={(e) => set({ starts: e.currentTarget.value as Starts })}
                >
                  {startChoices(draft.length, today).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                  <option value="date">Another date</option>
                </select>
              </Field>
            )}
          </div>
          {(draft.length === 'custom' || draft.starts === 'date') && (
            <div class="field-row">
              {date('start', 'First date')}
              {draft.length === 'custom' && date('end', 'Last date')}
            </div>
          )}
          <Field id="budget-include" label="Count">
            <select
              id="budget-include"
              value={draft.include}
              onChange={(e) => set({ include: e.currentTarget.value as Scope['include'] })}
            >
              {INCLUDES.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.label}
                </option>
              ))}
            </select>
          </Field>
          <p class="hint">
            {!result.errors && `${formatRange(resolveScope(result.scope, today).whole)}. `}
            “Count” only affects what's actually due, not averages.
          </p>
        </>
      )}
      <button type="submit" class="btn btn-primary">
        {submit}
      </button>
    </form>
  );
}
