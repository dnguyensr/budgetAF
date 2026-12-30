// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef, useState } from 'preact/hooks';
import { categoriesFor, findCategory, type Category } from '../core/categories';
import type { IsoDate, Item, Kind } from '../core/types';
import { MAX_NAME, MAX_NOTE } from '../state/schema';
import type { NewItem } from '../state/store';
import { describedBy, Field } from './Field';
import {
  draftOf,
  emptyDraft,
  FREQUENCIES,
  NEW_CATEGORY,
  readDraft,
  usualFrequency,
  type DraftErrors,
  type Frequency,
  type ItemDraft,
} from './item-draft';

interface Props {
  /** The item to edit, or which kind to add. */
  editing: Item | Kind;
  today: IsoDate;
  customCategories: readonly Category[];
  onSave: (item: NewItem, newCategory?: string) => void;
}

export function ItemForm({ editing, today, customCategories, onSave }: Props) {
  const original = typeof editing === 'string' ? undefined : editing;
  const [draft, setDraft] = useState<ItemDraft>(() => {
    if (typeof editing === 'string') return emptyDraft(editing, today);
    const { id } = findCategory(editing.categoryId, editing.kind, customCategories);
    return { ...draftOf(editing), categoryId: id };
  });
  /** Once someone sets how often, choosing a category no longer changes it. */
  const [frequencyChosen, setFrequencyChosen] = useState(original !== undefined);
  const [errors, setErrors] = useState<DraftErrors>({});
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
  }, [errors]);

  const set = (change: Partial<ItemDraft>) => setDraft((d) => ({ ...d, ...change }));
  const chooseCategory = (categoryId: string) =>
    set({ categoryId, ...(!frequencyChosen && { frequency: usualFrequency(categoryId) }) });
  /** The name an item gets if none is typed. */
  const categoryName =
    draft.categoryId === NEW_CATEGORY
      ? draft.newCategory
      : draft.categoryId && findCategory(draft.categoryId, draft.kind, customCategories).name;
  /** Everything a text-like input needs, for the draft field of the same name. */
  const input = (field: keyof ItemDraft) => ({
    ...describedBy(`item-${field}`, errors[field]),
    value: draft[field],
    autoComplete: 'off',
    onInput: (e: { currentTarget: { value: string } }) => set({ [field]: e.currentTarget.value }),
  });
  const field = (name: keyof ItemDraft, label: string) => ({
    id: `item-${name}`,
    label,
    error: errors[name],
  });
  const once = draft.frequency === 'once';

  return (
    <form
      ref={form}
      class="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const result = readDraft(draft, customCategories, original);
        if (result.errors) setErrors(result.errors);
        else onSave(result.item, result.newCategory);
      }}
    >
      <Field {...field('categoryId', 'Category')}>
        <select
          {...describedBy('item-categoryId', errors.categoryId)}
          value={draft.categoryId}
          onChange={(e) => chooseCategory(e.currentTarget.value)}
        >
          {!draft.categoryId && <option value="">Choose one…</option>}
          {categoriesFor(draft.kind, customCategories).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
          <option value={NEW_CATEGORY}>New category…</option>
        </select>
      </Field>
      {draft.categoryId === NEW_CATEGORY && (
        <Field {...field('newCategory', 'New category name')}>
          <input {...input('newCategory')} type="text" maxLength={MAX_NAME} />
        </Field>
      )}
      <Field {...field('name', 'Name (optional)')}>
        <input {...input('name')} type="text" maxLength={MAX_NAME} placeholder={categoryName} />
      </Field>
      <div class="field-row">
        <Field
          {...field('amount', draft.kind === 'income' ? 'Take-home amount ($)' : 'Amount ($)')}
        >
          <input {...input('amount')} type="text" inputMode="decimal" placeholder="0.00" />
        </Field>
        <Field {...field('frequency', 'How often')}>
          <select
            id="item-frequency"
            value={draft.frequency}
            onChange={(e) => {
              setFrequencyChosen(true);
              set({ frequency: e.currentTarget.value as Frequency });
            }}
          >
            {FREQUENCIES.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {draft.frequency === 'custom' && (
        <div class="field-row">
          <Field {...field('interval', 'Every')}>
            <input {...input('interval')} type="text" inputMode="numeric" />
          </Field>
          <Field {...field('unit', 'Weeks or months')}>
            <select
              id="item-unit"
              value={draft.unit}
              onChange={(e) => set({ unit: e.currentTarget.value as ItemDraft['unit'] })}
            >
              <option value="week">weeks</option>
              <option value="month">months</option>
            </select>
          </Field>
        </div>
      )}
      {draft.frequency === 'semiMonthly' && (
        <>
          <div class="field-row">
            <Field {...field('day1', 'First day of the month')}>
              <input {...input('day1')} type="text" inputMode="numeric" />
            </Field>
            <Field {...field('day2', 'Second day')}>
              <input {...input('day2')} type="text" inputMode="numeric" />
            </Field>
          </div>
          <p class="hint">
            In shorter months, 29 to 31 mean the last day. Paid every other week instead? Choose
            “Every 2 weeks”: that's 26 times a year, not 24.
          </p>
        </>
      )}
      <div class="field-row">
        <Field
          {...field(
            'date',
            once ? 'Date' : draft.frequency === 'semiMonthly' ? 'Starting from' : 'First date',
          )}
        >
          <input {...input('date')} type="date" />
        </Field>
        {!once && (
          <Field {...field('end', 'Last date (optional)')}>
            <input {...input('end')} type="date" />
          </Field>
        )}
      </div>
      <Field {...field('note', 'Note (optional)')}>
        <input {...input('note')} type="text" maxLength={MAX_NOTE} />
      </Field>
      <button type="submit" class="btn btn-primary">
        {original ? 'Save changes' : 'Add'}
      </button>
    </form>
  );
}
