// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Budget files. A backup and a single shared budget are the same format, which is also what the
 * browser saves, so there is one thing to read, check and keep working.
 */
import type { Budget, IsoDate } from '../core/types';
import { CURRENT_VERSION, emptyState, SavedStateSchema, type SavedState } from './schema';

/** Browsers store about 5 MB per site, so nothing bigger could be saved anyway. */
export const MAX_FILE_SIZE = 5_000_000;

export function backupText(state: SavedState): string {
  return `${JSON.stringify(state, null, 2)}\n`;
}

/** Only this budget, with only the categories it uses. */
export function budgetText(budget: Budget, state: SavedState): string {
  const used = new Set(budget.items.map((i) => i.categoryId));
  return backupText({
    ...emptyState(),
    budgets: [budget],
    activeBudgetId: budget.id,
    categories: state.categories.filter((c) => used.has(c.id)),
  });
}

/** "budgetaf-trip-to-japan-2026-11-08.json" */
export function fileName(label: string, today: IsoDate, extension: 'json' | 'csv'): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `budgetaf-${slug || 'budget'}-${today}.${extension}`;
}

const TOO_BIG = 'This file is too big to be a budgetAF file.';

export type ImportResult = { state: SavedState; error?: undefined } | { error: string };

/** Reads and checks a file completely before anything in it is used. */
export async function readFile(file: Blob): Promise<ImportResult> {
  // Before reading it: a huge file could freeze the page.
  if (file.size > MAX_FILE_SIZE) return { error: TOO_BIG };
  try {
    return checkText(await file.text());
  } catch {
    return { error: "This file couldn't be opened." };
  }
}

export function checkText(text: string): ImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "This isn't a budgetAF file, or it's damaged." };
  }
  const { app, version } = (raw ?? {}) as { app?: unknown; version?: unknown };
  if (app === 'effectiveAF') {
    return { error: 'This is an effectiveAF card backup. Restore it in effectiveAF instead.' };
  }
  if (app !== 'budgetaf') return { error: "This isn't a budgetAF file." };
  if (typeof version === 'number' && version > CURRENT_VERSION) {
    return {
      error: 'This file is from a newer version of budgetAF. Reload this page, then try again.',
    };
  }
  const result = SavedStateSchema.safeParse(raw);
  if (!result.success) {
    const where = result.error.issues[0]?.path.join('.');
    return { error: `This file has something budgetAF can't use${where ? ` (${where})` : ''}.` };
  }
  if (result.data.budgets.length === 0) return { error: 'This file has no budgets in it.' };
  return { state: result.data };
}
