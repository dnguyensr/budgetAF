// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import { MAX_NAME } from '../state/schema';
import { cleanName } from '../state/store';
import { describedBy, Field } from './Field';

interface Props {
  label: string;
  initial: string;
  submit: string;
  onSubmit: (name: string) => void;
}

export function NameForm({ label, initial, submit, onSubmit }: Props) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState<string>();
  return (
    <form
      class="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (cleanName(name)) onSubmit(name);
        else setError('Enter a name.');
      }}
    >
      <Field id="budget-name" label={label} error={error}>
        <input
          {...describedBy('budget-name', error)}
          type="text"
          maxLength={MAX_NAME}
          autoComplete="off"
          value={name}
          onInput={(e) => setName(e.currentTarget.value)}
        />
      </Field>
      <button type="submit" class="btn btn-primary">
        {submit}
      </button>
    </form>
  );
}
