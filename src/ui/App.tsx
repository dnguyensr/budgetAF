// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import { defaultScope } from '../core/scope';
import type { Store } from '../state/store';
import { BudgetBar } from './BudgetBar';
import { BudgetForm } from './BudgetForm';
import { BudgetView } from './BudgetView';
import { FilesDialog } from './FilesDialog';
import { ThemeToggle } from './ThemeToggle';
import { UndoToast } from './UndoToast';

export function App({ store }: { store: Store }) {
  const budget = store.budget.value;
  const [importing, setImporting] = useState(false);
  return (
    <>
      <header class="site-header">
        <div>
          <h1>
            budget<span class="brand-accent">AF</span>
          </h1>
          <p class="tagline">What your life costs per week, month and year</p>
        </div>
        <ThemeToggle />
      </header>
      {store.loadStatus === 'unavailable' && (
        <p class="notice" role="status">
          This browser isn't letting budgetAF save. You can still use it, but your budget will be
          gone when you close the page.
        </p>
      )}
      {store.loadStatus === 'unreadable' && (
        <p class="notice" role="status">
          Your saved budget couldn't be read, so you're starting fresh. The old data was kept in
          this browser's storage and hasn't been deleted.
        </p>
      )}
      {store.saveFailed.value && (
        <p class="notice" role="alert">
          Your last change couldn't be saved. The browser's storage may be full.
        </p>
      )}
      <main>
        {budget ? (
          <>
            <BudgetBar store={store} budget={budget} />
            <BudgetView store={store} budget={budget} />
          </>
        ) : (
          <section class="panel">
            <h2>Start a budget</h2>
            <p>
              Add what you take home and what you pay for, however often each happens. budgetAF
              works out what it comes to per week, per month and per year.
            </p>
            <BudgetForm
              nameOnly
              name="My budget"
              scope={defaultScope(store.today.value)}
              today={store.today.value}
              submit="Create budget"
              onSubmit={store.createBudget}
            />
            <button type="button" class="link-button" onClick={() => setImporting(true)}>
              Have a budget file or backup? Import it
            </button>
            <FilesDialog
              store={store}
              budget={undefined}
              open={importing}
              onClose={() => setImporting(false)}
            />
          </section>
        )}
      </main>
      <footer class="site-footer hint">
        <p>
          Your budget is saved only in this browser. No accounts, no tracking. Clearing this site's
          data erases it, so back it up now and then under Import and export.
        </p>
        <a href="https://github.com/dnguyensr/budgetAF">Source code</a>
        <a href={`${import.meta.env.BASE_URL}third-party-licenses.txt`}>Third-party notices</a>
      </footer>
      <UndoToast store={store} />
    </>
  );
}
