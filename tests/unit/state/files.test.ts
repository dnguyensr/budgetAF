// SPDX-License-Identifier: GPL-3.0-or-later
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  backupText,
  budgetText,
  checkText,
  fileName,
  MAX_FILE_SIZE,
  readFile,
} from '../../../src/state/files';
import { emptyState, type SavedState } from '../../../src/state/schema';
import { budgetOf, rent, savedWith } from '../helpers';

const v1 = readFileSync(join(__dirname, '../../fixtures/file-v1.json'), 'utf8');
const state = JSON.parse(v1) as SavedState;

describe('round trip', () => {
  // Never edit file-v1.json: people have files like it. Add a new one when the format changes.
  it('opens a version 1 file with nothing lost', () => {
    expect(checkText(v1)).toEqual({ state });
  });

  it('opens its own backups', () => {
    expect(checkText(backupText(state))).toEqual({ state });
  });

  it('exports one budget with only its own categories', () => {
    const [home, trip] = state.budgets;
    if (!home || !trip) throw new Error('The fixture has two budgets');
    expect(checkText(budgetText(home, state))).toEqual({ state: { ...state, budgets: [home] } });
    expect(checkText(budgetText(trip, state))).toEqual({
      state: { ...emptyState(), budgets: [trip], activeBudgetId: 'b2' },
    });
  });
});

it.each(['paycheck', 'plan', 'insurance'])('opens a file with newer features: %s', (name) => {
  const text = readFileSync(join(__dirname, `../../fixtures/file-v1-${name}.json`), 'utf8');
  expect(checkText(text)).toEqual({ state: JSON.parse(text) as SavedState });
});

describe('refusing files', () => {
  const error = (text: string) => checkText(text).error;
  const changed = (change: object) => JSON.stringify({ ...state, ...change });

  it.each([
    ['damaged', v1.slice(0, -20), /damaged/],
    ['empty', '', /damaged/],
    ['not an object', 'null', /isn't a budgetAF file/],
    ['some other JSON', '{"a":1}', /isn't a budgetAF file/],
    ['an effectiveAF backup', '{"app":"effectiveAF","schemaVersion":2}', /card backup/],
    ['from a newer version', changed({ version: 2 }), /newer version/],
    ['without a version', changed({ version: undefined }), /can't use \(version\)/],
    ['without budgets', JSON.stringify(emptyState()), /no budgets/],
  ])('%s', (_name, text, message) => {
    expect(error(text)).toMatch(message);
  });

  it('says where a bad value is', () => {
    const bad = savedWith(budgetOf([rent({ kind: 'gift' as never })]));
    expect(error(JSON.stringify(bad))).toBe(
      "This file has something budgetAF can't use (budgets.0.items.0.kind).",
    );
  });

  it('drops anything it does not know, including attempts to change built-in objects', () => {
    const text = v1.replace('"app"', '"__proto__": { "hacked": true }, "extra": 1, "app"');
    const result = checkText(text);
    expect(result).toEqual({ state });
    expect(({} as { hacked?: boolean }).hacked).toBeUndefined();
    expect('state' in result && 'hacked' in result.state).toBe(false);
  });

  it('refuses an oversized file without reading it', async () => {
    const file = { size: MAX_FILE_SIZE + 1, text: () => Promise.reject(new Error('was read')) };
    expect((await readFile(file as unknown as Blob)).error).toMatch(/too big/);
  });

  it('says when a file cannot be opened', async () => {
    const file = { size: 1, text: () => Promise.reject(new Error('gone')) };
    expect((await readFile(file as unknown as Blob)).error).toMatch(/couldn't be opened/);
  });
});

describe('fileName', () => {
  it.each([
    ['backup', 'budgetaf-backup-2026-11-08.json'],
    ['Trip: Japan!', 'budgetaf-trip-japan-2026-11-08.json'],
    ['../..\\x', 'budgetaf-x-2026-11-08.json'],
    ['日本', 'budgetaf-budget-2026-11-08.json'],
  ])('%s', (label, expected) => {
    expect(fileName(label, '2026-11-08', 'json')).toBe(expected);
  });
});
