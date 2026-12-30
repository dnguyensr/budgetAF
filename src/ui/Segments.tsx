// SPDX-License-Identifier: GPL-3.0-or-later
interface Props<T extends string> {
  /** Also names the radio group, so it must be unique on the page. */
  legend: string;
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

/** A row of options, one of them chosen. */
export function Segments<T extends string>({ legend, options, value, onChange }: Props<T>) {
  return (
    <fieldset class="segments">
      <legend class="visually-hidden">{legend}</legend>
      {options.map(({ id, label }) => (
        <label key={id}>
          <input type="radio" name={legend} checked={value === id} onChange={() => onChange(id)} />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
