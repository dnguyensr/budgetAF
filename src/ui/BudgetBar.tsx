// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import type { Budget } from '../core/types';
import { MAX_BUDGETS } from '../state/schema';
import type { Store } from '../state/store';
import { FilesDialog } from './FilesDialog';
import { Modal } from './Modal';
import { NameForm } from './NameForm';

/** Choosing between budgets, and creating, renaming, copying and deleting them. */
export function BudgetBar({ store, budget }: { store: Store; budget: Budget }) {
  const [dialog, setDialog] = useState<'new' | 'rename' | 'files' | null>(null);
  const { budgets } = store.state.value;
  const full = budgets.length >= MAX_BUDGETS;
  const close = () => setDialog(null);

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
        <button type="button" class="btn btn-small" onClick={() => setDialog('rename')}>
          Rename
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
        <button
          type="button"
          class="btn btn-small btn-danger"
          onClick={() => store.deleteBudget(budget)}
        >
          Delete budget
        </button>
      </div>
      <Modal
        open={dialog === 'new' || dialog === 'rename'}
        onClose={close}
        title={dialog === 'rename' ? 'Rename budget' : 'New budget'}
        titleId="budget-dialog-title"
      >
        <NameForm
          label="Budget name"
          initial={dialog === 'rename' ? budget.name : ''}
          submit={dialog === 'rename' ? 'Save name' : 'Create budget'}
          onSubmit={(name) => {
            if (dialog === 'rename') store.renameBudget(budget.id, name);
            else store.createBudget(name);
            close();
          }}
        />
      </Modal>
      <FilesDialog store={store} budget={budget} open={dialog === 'files'} onClose={close} />
    </section>
  );
}
