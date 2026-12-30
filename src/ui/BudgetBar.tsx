// SPDX-License-Identifier: GPL-3.0-or-later
import { useLayoutEffect, useState } from 'preact/hooks';
import { defaultScope } from '../core/scope';
import type { Budget } from '../core/types';
import { MAX_BUDGETS } from '../state/schema';
import type { Store } from '../state/store';
import { BudgetForm } from './BudgetForm';
import { FilesDialog } from './FilesDialog';
import { Modal } from './Modal';

/** Choosing between budgets, and creating, editing, copying and deleting them. */
export function BudgetBar({ store, budget }: { store: Store; budget: Budget }) {
  const [dialog, setDialog] = useState<'new' | 'edit' | 'files' | 'delete' | null>(null);
  const { budgets } = store.state.value;
  const full = budgets.length >= MAX_BUDGETS;
  const items = budget.items.length;
  const close = () => setDialog(null);
  // Another tab deleted the budget: a form left open would save into the wrong one.
  useLayoutEffect(close, [budget.id]);

  return (
    <section class="budget-bar" aria-label="Budgets">
      {budgets.length > 1 && (
        <div class="field">
          <label for="budget-select">Budget</label>
          <select
            id="budget-select"
            value={budget.id}
            onChange={(e) => store.selectBudget(e.currentTarget.value)}
          >
            {budgets.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}
      <div class="button-row">
        <button
          type="button"
          class="btn btn-small"
          disabled={full}
          onClick={() => setDialog('new')}
        >
          New budget
        </button>
        <button type="button" class="btn btn-small" onClick={() => setDialog('edit')}>
          Edit budget
        </button>
        <button
          type="button"
          class="btn btn-small"
          disabled={full}
          onClick={() => store.duplicateBudget(budget)}
        >
          Duplicate
        </button>
        <button type="button" class="btn btn-small" onClick={() => setDialog('files')}>
          Import and export
        </button>
        <button type="button" class="btn btn-small btn-danger" onClick={() => setDialog('delete')}>
          Delete budget
        </button>
      </div>
      <Modal
        open={dialog === 'new' || dialog === 'edit'}
        onClose={close}
        title={dialog === 'edit' ? 'Edit budget' : 'New budget'}
        titleId="budget-dialog-title"
      >
        <BudgetForm
          name={dialog === 'edit' ? budget.name : ''}
          scope={dialog === 'edit' ? budget.scope : defaultScope(store.today.value)}
          today={store.today.value}
          submit={dialog === 'edit' ? 'Save changes' : 'Create budget'}
          onSubmit={(name, scope) => {
            if (dialog === 'edit') store.editBudget(budget.id, name, scope);
            else store.createBudget(name, scope);
            close();
          }}
        />
      </Modal>
      <Modal
        open={dialog === 'delete'}
        onClose={close}
        title={`Delete “${budget.name}”?`}
        titleId="delete-dialog-title"
      >
        <div class="form">
          <p>
            This removes the budget
            {items > 0 && ` and its ${items === 1 ? 'one item' : `${items} items`}`}. You can undo
            it until your next change, or until you reload the page.
          </p>
          <div class="button-row">
            <button type="button" class="btn" onClick={close}>
              Keep it
            </button>
            <button
              type="button"
              class="btn btn-danger"
              onClick={() => {
                close();
                store.deleteBudget(budget);
              }}
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
      <FilesDialog store={store} budget={budget} open={dialog === 'files'} onClose={close} />
    </section>
  );
}
