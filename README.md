# budgetAF

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue.svg)](LICENSE)

A private budget that runs entirely in your browser: what your life costs per week, month and year.

**Status:** early development. Try it at <https://dnguyensr.github.io/budgetAF/>.

## What it does

- Add take-home income and expenses, each on its own schedule: weekly, every 2 weeks, twice a month, monthly, yearly, any number of weeks or months, or one time.
- See what it averages out to per week, per month and per year, and what's left over.
- Count savings and investments as money kept, not spent.
- Enter just your take-home pay, or a full paycheck: gross pay, before-tax deductions, taxes withheld, after-tax deductions and the employer match. Amounts come from your pay stub; the app never calculates taxes.
- See where the money goes in a pie chart you can open category by category, and in a flow chart from income to take-home pay to expenses, savings and what's left. Count full pay or take-home pay only.
- Switch from averages to what's actually due in any week, month or year of the budget.
- Cover a week, a month, a year, several years or your own dates, and count everything, only from today on, or only the past.
- Enter car insurance and other bills the way they're billed: a price for 6 or 12 months, paid in full, in 2 to 4 payments, monthly, or in amounts and on dates you choose, with installment fees.
- Plan a raise or a price increase: give an item a new amount from a date.
- Group items by category, including your own. Pause items, set an end date, and undo deletions.
- Keep several budgets, and duplicate one to try out a change.
- Back up everything to a file, or export one budget, and import it in another browser. Export averages or dated payments to a spreadsheet (CSV).
- Works offline after the first visit.

## Privacy

- No accounts, no bank logins, no tracking or analytics.
- Your budgets are saved in your browser's local storage and are never sent anywhere. Clearing your browser data erases them, so back them up under **Import and export**.

## Development

Prerequisites: Node.js 22 or later (see `.nvmrc`). Docker is only needed to update screenshot baselines locally.

```sh
npm ci                     # install dependencies
npx playwright install     # one-time: download test browsers
npm run dev                # start the dev server at http://localhost:5173/budgetAF/
```

| Command                              | What it does                                              |
| ------------------------------------ | --------------------------------------------------------- |
| `npm test`                           | Unit tests (Vitest)                                       |
| `npm run test:coverage`              | Unit tests with coverage thresholds                       |
| `npm run coverage:check`             | Coverage ratchet: no file may lose coverage               |
| `npm run test:e2e`                   | Playwright end-to-end tests against the production build  |
| `npm run test:e2e:docker`            | Same, inside the Linux Playwright image used by CI        |
| `npm run lint` / `npm run typecheck` | ESLint / TypeScript                                       |
| `npm run format`                     | Format with Prettier                                      |
| `npm run licenses:check`             | Fail if any dependency's license isn't GPL-3.0 compatible |
| `npm run verify`                     | Everything CI runs, in order                              |

### Baselines

- **Coverage** (`tests/baselines/coverage.json`): a file may not drop more than 0.5 points, and new files need at least 90% lines and 85% branches. After adding tests, record higher numbers with `npm run coverage:update`.
- **Screenshots** (`tests/e2e/__screenshots__/`): always generated in Linux, because font rendering differs between operating systems. Run `npm run test:e2e:update` (needs Docker) or the **Update screenshots** workflow on GitHub. Never use `playwright test --update-snapshots` directly on Windows or macOS.

## Deployment

CI can publish `main` to GitHub Pages once the tests pass. It is off by default. To turn it on, set **Settings → Pages → Source** to **GitHub Actions**, and add a repository variable `DEPLOY_PAGES` with the value `true` under **Settings → Secrets and variables → Actions → Variables → Repository variables**.

A variable on the `github-pages` environment doesn't work: the deploy job would be skipped, because GitHub decides whether to run it before loading the environment.

## License

budgetAF is free software, licensed under the [GNU General Public License v3.0 or later](LICENSE). Third-party components are listed, with their licenses, in `third-party-licenses.txt` (linked from the app's footer).
