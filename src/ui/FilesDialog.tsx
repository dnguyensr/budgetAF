// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import { paymentsCsv, summaryCsv } from '../core/csv';
import { resolveScope } from '../core/scope';
import type { Budget } from '../core/types';
import { budgetText, fileName, readFile, type ImportResult } from '../state/files';
import { MAX_BUDGETS } from '../state/schema';
import type { Store } from '../state/store';
import { backUp, downloadUnreadable } from './back-up';
import { downloadText } from './download';
import { Modal } from './Modal';

interface Props {
  store: Store;
  budget: Budget | undefined;
  open: boolean;
  onClose: () => void;
}

/** Everything that moves budgets in and out of this browser. */
export function FilesDialog({ store, budget, open, onClose }: Props) {
  return (
    <Modal open={open} onClose={onClose} title="Import and export" titleId="files-title">
      <div class="sections">
        {budget && <Export store={store} budget={budget} />}
        <Import store={store} onDone={onClose} />
        <Unreadable store={store} />
        {budget && <StartOver store={store} onDone={onClose} />}
      </div>
    </Modal>
  );
}

function Export({ store, budget }: { store: Store; budget: Budget }) {
  const today = store.today.value;
  const { categories } = store.state.value;
  const { whole, counted } = resolveScope(budget.scope, today);
  return (
    <>
      <section>
        <h3>Back up</h3>
        <p class="hint">
          Saves every budget to a file. Use it to move to another browser or device, or in case this
          browser's data gets cleared.
        </p>
        <button type="button" class="btn btn-primary" onClick={() => backUp(store)}>
          Back up everything
        </button>
      </section>
      <section>
        <h3>Export “{budget.name}”</h3>
        <p class="hint">
          The budget file opens in budgetAF. The other two open in a spreadsheet: averages for each
          item, or every payment by date that the budget counts.
        </p>
        <div class="button-row">
          <button
            type="button"
            class="btn"
            onClick={() =>
              downloadText(
                fileName(budget.name, today, 'json'),
                budgetText(budget, store.state.value),
              )
            }
          >
            Budget file
          </button>
          <button
            type="button"
            class="btn"
            onClick={() =>
              downloadText(
                fileName(`${budget.name} averages`, today, 'csv'),
                summaryCsv(budget.items, categories, whole, today),
              )
            }
          >
            Averages (CSV)
          </button>
          <button
            type="button"
            class="btn"
            onClick={() =>
              downloadText(
                fileName(`${budget.name} payments`, today, 'csv'),
                paymentsCsv(counted ? budget.items : [], categories, counted ?? whole),
              )
            }
          >
            Payments (CSV)
          </button>
        </div>
      </section>
    </>
  );
}

function Import({ store, onDone }: { store: Store; onDone: () => void }) {
  const [result, setResult] = useState<ImportResult>();
  const current = store.state.value.budgets.length;
  const found = result && result.error === undefined ? result.state : undefined;
  const tooMany = found !== undefined && current + found.budgets.length > MAX_BUDGETS;

  async function check(file: File | undefined) {
    setResult(file && (await readFile(file)));
  }

  return (
    <section>
      <h3>Import</h3>
      <div class="field">
        <label for="import-file">Choose a budget file or backup</label>
        <input
          id="import-file"
          type="file"
          accept="application/json,.json"
          onChange={(e) => void check(e.currentTarget.files?.[0])}
        />
      </div>
      <div role="status">
        {result?.error && <p class="error">{result.error}</p>}
        {found && (
          <>
            <p>This file has:</p>
            <ul>
              {found.budgets.map((b) => (
                <li key={b.id}>
                  {b.name} ({b.items.length} {b.items.length === 1 ? 'item' : 'items'})
                </li>
              ))}
            </ul>
            {tooMany && <p class="error">Adding these would go over the limit of {MAX_BUDGETS}.</p>}
          </>
        )}
      </div>
      {found && (
        <div class="button-row">
          <button
            type="button"
            class="btn btn-primary"
            disabled={tooMany}
            onClick={() => {
              store.addImported(found);
              onDone();
            }}
          >
            Add to my budgets
          </button>
          {current > 0 && (
            <button
              type="button"
              class="btn btn-danger"
              onClick={() => {
                store.replaceAll(found);
                onDone();
              }}
            >
              Replace all my budgets
            </button>
          )}
        </div>
      )}
    </section>
  );
}

/** Data set aside because the app couldn't use it. */
function Unreadable({ store }: { store: Store }) {
  const copies = store.unreadable.value;
  if (copies.length === 0) return null;
  return (
    <section>
      <h3>Data that couldn't be read</h3>
      <p class="hint">
        budgetAF once found saved data it couldn't use, and kept it. Starting over deletes it.
      </p>
      <div class="button-row">
        {copies.map((text, i) => (
          <button key={i} type="button" class="btn" onClick={() => downloadUnreadable(store, text)}>
            Download the old data{copies.length > 1 && ` (${i + 1} of ${copies.length})`}
          </button>
        ))}
      </div>
    </section>
  );
}

function StartOver({ store, onDone }: { store: Store; onDone: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <section>
      <h3>Start over</h3>
      {asking ? (
        <>
          <p>This erases every budget saved in this browser. Files you exported aren't affected.</p>
          <div class="button-row">
            <button type="button" class="btn" onClick={() => backUp(store)}>
              Back up first
            </button>
            <button
              type="button"
              class="btn btn-danger"
              onClick={() => {
                store.startOver();
                onDone();
              }}
            >
              Erase everything
            </button>
          </div>
        </>
      ) : (
        <button type="button" class="btn btn-danger" onClick={() => setAsking(true)}>
          Start over…
        </button>
      )}
    </section>
  );
}
