// SPDX-License-Identifier: GPL-3.0-or-later
import { Component, type ComponentChildren } from 'preact';
import type { Store } from '../state/store';
import { backUp } from './back-up';

interface Props {
  store: Store;
  children: ComponentChildren;
}

/** Shown in place of the app if drawing it fails, so that people can still get their data out. */
export class ErrorScreen extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static override getDerivedStateFromError() {
    return { failed: true };
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main class="panel">
        <h1>Something went wrong</h1>
        <p role="alert">
          budgetAF ran into a problem it can't recover from. Reloading usually helps. To be safe,
          save a backup of your budgets first.
        </p>
        <div class="button-row">
          <button type="button" class="btn" onClick={() => backUp(this.props.store)}>
            Back up everything
          </button>
          <button type="button" class="btn btn-primary" onClick={() => location.reload()}>
            Reload
          </button>
        </div>
        <p class="hint">
          If it keeps happening,{' '}
          <a href="https://github.com/dnguyensr/budgetAF/issues">report it on GitHub</a>. Reports
          are public, so don't attach your backup.
        </p>
      </main>
    );
  }
}
