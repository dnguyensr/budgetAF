// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef, useState } from 'preact/hooks';
import { categoriesIn, findCategory, type Category, type Section } from '../core/categories';
import type { IsoDate, Item } from '../core/types';
import { MAX_NAME, MAX_NOTE } from '../state/schema';
import type { NewCategory, NewItem } from '../state/store';
import { ChangeFields } from './ChangeFields';
import { describedBy, Field } from './Field';
import {
  draftOf,
  emptyDraft,
  FREQUENCIES,
  isNewCategory,
  NEW_CATEGORY,
  NEW_SAVED_CATEGORY,
  readDraft,
  switchPayMode,
  usualFrequency,
  type DraftErrors,
  type Frequency,
  type ItemDraft,
  type TextField,
} from './item-draft';
import { moveStart } from './plan-draft';
import { PlanFields } from './PlanFields';
import { FullPaycheck, PaycheckExtras } from './PaycheckFields';
import { useUnsaved } from './unsaved';

interface Props {
  /** The item to edit, or what to add. */
  editing: Item | Adding;
  /** What the first date starts out as. */
  today: IsoDate;
  customCategories: readonly Category[];
  onSave: (item: NewItem, newCategory?: NewCategory) => void;
}

/** A list to add to, or income with everything on the pay stub. */
export type Adding = Section | 'paycheck';

const GROUP_LABELS = { income: 'Income', spending: 'Expenses', saved: 'Savings and investments' };

export function ItemForm({ editing, today, customCategories, onSave }: Props) {
  const original = typeof editing === 'string' ? undefined : editing;
  const [draft, setDraft] = useState<ItemDraft>(() => {
    if (typeof editing === 'string') {
      if (editing !== 'income' && editing !== 'paycheck') return emptyDraft('expense', today);
      const empty = emptyDraft('income', today);
      return editing === 'income' ? empty : { ...empty, ...switchPayMode(empty) };
    }
    const { id } = findCategory(editing.categoryId, editing.kind, customCategories);
    return { ...draftOf(editing), categoryId: id };
  });
  /** Once someone sets how often, choosing a category no longer changes it. */
  const [frequencyChosen, setFrequencyChosen] = useState(original !== undefined);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [payOpen, setPayOpen] = useState(original?.paycheck !== undefined);
  const [changesOpen, setChangesOpen] = useState(draft.changes.length > 0);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    form.current?.querySelector<HTMLElement>('[aria-invalid]')?.focus();
  }, [errors]);

  // The switch between take-home and full paycheck disappears when used, so move on from it.
  const lastMode = useRef(draft.payMode);
  useEffect(() => {
    if (lastMode.current === draft.payMode) return;
    lastMode.current = draft.payMode;
    const id = draft.payMode === 'stub' ? 'item-gross' : 'item-amount';
    form.current?.querySelector<HTMLElement>(`#${id}`)?.focus();
  }, [draft.payMode]);

  useUnsaved(draft);

  const set = (change: Partial<ItemDraft>) => setDraft((d) => ({ ...d, ...change }));
  const chooseCategory = (categoryId: string) =>
    set({ categoryId, ...(!frequencyChosen && { frequency: usualFrequency(categoryId) }) });
  /** Editing can move an expense to savings, or back. */
  const sections: Section[] = original
    ? original.kind === 'income'
      ? ['income']
      : ['spending', 'saved']
    : [editing === 'paycheck' ? 'income' : (editing as Section)];
  /** The name an item gets if none is typed. */
  const categoryName = isNewCategory(draft.categoryId)
    ? draft.newCategory
    : draft.categoryId && findCategory(draft.categoryId, draft.kind, customCategories).name;
  /** Everything a text-like input needs, for the draft field of the same name. */
  const input = (field: TextField) => ({
    ...describedBy(`item-${field}`, errors[field]),
    value: draft[field],
    autoComplete: 'off',
    onInput: (e: { currentTarget: { value: string } }) => set({ [field]: e.currentTarget.value }),
  });
  const field = (name: TextField, label: string) => ({
    id: `item-${name}`,
    label,
    error: errors[name],
  });
  const once = draft.frequency === 'once';
  const income = draft.kind === 'income';
  const amountField = income && draft.payMode === 'stub' ? 'gross' : 'amount';
  const planned = draft.frequency === 'payPlan';
  const amountLabel = !income
    ? planned
      ? 'Price for the whole term ($)'
      : 'Amount ($)'
    : amountField === 'gross'
      ? 'Gross pay ($)'
      : 'Take-home amount ($)';

  return (
    <form
      ref={form}
      class="form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const result = readDraft(draft, customCategories, original);
        if (result.errors) {
          setErrors(result.errors);
          // A mistake inside a closed section couldn't be seen.
          if (Object.keys(result.errors).some((k) => /^(retirement|match|deduction)/.test(k))) {
            setPayOpen(true);
          }
          if (Object.keys(result.errors).some((k) => k.startsWith('change'))) setChangesOpen(true);
        } else onSave(result.item, result.newCategory);
      }}
    >
      <Field {...field('categoryId', 'Category')}>
        <select
          {...describedBy('item-categoryId', errors.categoryId)}
          value={draft.categoryId}
          onChange={(e) => chooseCategory(e.currentTarget.value)}
        >
          {!draft.categoryId && <option value="">Choose one…</option>}
          {sections.map((section) => {
            const options = (
              <>
                {categoriesIn(section, customCategories).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
                <option value={section === 'saved' ? NEW_SAVED_CATEGORY : NEW_CATEGORY}>
                  New category…
                </option>
              </>
            );
            if (sections.length === 1) return options;
            return (
              <optgroup key={section} label={GROUP_LABELS[section]}>
                {options}
              </optgroup>
            );
          })}
        </select>
      </Field>
      {isNewCategory(draft.categoryId) && (
        <Field {...field('newCategory', 'New category name')}>
          <input {...input('newCategory')} type="text" maxLength={MAX_NAME} />
        </Field>
      )}
      <Field {...field('name', 'Name (optional)')}>
        <input {...input('name')} type="text" maxLength={MAX_NAME} placeholder={categoryName} />
      </Field>
      <div class="field-row">
        <Field {...field(amountField, amountLabel)}>
          <input {...input(amountField)} type="text" inputMode="decimal" placeholder="0.00" />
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
            {FREQUENCIES.filter((f) => !income || f.id !== 'payPlan' || planned).map((f) => (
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
            once
              ? 'Date'
              : planned
                ? 'Term starts'
                : draft.frequency === 'semiMonthly'
                  ? 'Starting from'
                  : 'First date',
          )}
        >
          <input
            {...input('date')}
            type="date"
            onInput={(e) => set(moveStart(draft.plan, e.currentTarget.value))}
          />
        </Field>
        {!once && (
          <Field {...field('end', 'Last date (optional)')}>
            <input {...input('end')} type="date" />
          </Field>
        )}
      </div>
      {planned && <PlanFields draft={draft} errors={errors} onChange={set} />}
      {income && draft.payMode === 'stub' && (
        <FullPaycheck draft={draft} errors={errors} onChange={set} />
      )}
      {!once && (
        <ChangeFields
          draft={draft}
          errors={errors}
          open={changesOpen}
          onOpen={setChangesOpen}
          onChange={set}
        />
      )}
      {income && draft.payMode === 'quick' && (
        <PaycheckExtras
          draft={draft}
          errors={errors}
          open={payOpen}
          onOpen={setPayOpen}
          onChange={set}
        />
      )}
      <Field {...field('note', 'Note (optional)')}>
        <input {...input('note')} type="text" maxLength={MAX_NOTE} />
      </Field>
      <button type="submit" class="btn btn-primary">
        {original ? 'Save changes' : 'Add'}
      </button>
    </form>
  );
}
