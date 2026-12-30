// SPDX-License-Identifier: GPL-3.0-or-later
import { ThemeToggle } from './ThemeToggle';

/** Placeholder shell: proves the tooling end to end until the first budget view exists. */
export function App() {
  return (
    <>
      <header class="site-header">
        <div>
          <h1>
            budget<span class="brand-accent">AF</span>
          </h1>
          <p class="tagline">A private monthly budget</p>
        </div>
        <ThemeToggle />
      </header>
      <main>
        <p>Nothing to budget yet. The app is under construction.</p>
      </main>
      <footer class="site-footer hint">
        <a href="https://github.com/dnguyensr/budgetAF">Source code</a>
        <a href={`${import.meta.env.BASE_URL}third-party-licenses.txt`}>Third-party notices</a>
      </footer>
    </>
  );
}
