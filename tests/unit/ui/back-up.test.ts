// SPDX-License-Identifier: GPL-3.0-or-later
import { beforeEach, expect, it, vi } from 'vitest';

const persist = vi.fn(() => Promise.resolve(true));
const persisted = vi.fn(() => Promise.resolve(false));
let askToKeepData: () => Promise<void>;

beforeEach(async () => {
  persist.mockClear();
  // It remembers having asked, so each test needs its own copy.
  vi.resetModules();
  ({ askToKeepData } = await import('../../../src/ui/back-up'));
  return () => vi.unstubAllGlobals();
});

it('asks the browser to keep the data, once', async () => {
  vi.stubGlobal('navigator', { storage: { persisted, persist } });
  await askToKeepData();
  await askToKeepData();
  expect(persist).toHaveBeenCalledTimes(1);
});

it('does not ask when the browser already keeps it', async () => {
  vi.stubGlobal('navigator', { storage: { persisted: () => Promise.resolve(true), persist } });
  await askToKeepData();
  expect(persist).not.toHaveBeenCalled();
});

it('goes on without browsers that cannot', async () => {
  vi.stubGlobal('navigator', {});
  await expect(askToKeepData()).resolves.toBeUndefined();
});
