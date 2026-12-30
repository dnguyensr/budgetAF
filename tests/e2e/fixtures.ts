// SPDX-License-Identifier: GPL-3.0-or-later
import AxeBuilder from '@axe-core/playwright';
import { test as base, expect, type Page } from '@playwright/test';

/** All e2e tests run "on" this date so month-dependent views don't change results over time. */
export const FIXED_TIME = new Date('2026-11-08T12:00:00');

export const test = base.extend({
  page: async ({ page }, use) => {
    await page.clock.setFixedTime(FIXED_TIME);
    await use(page);
  },
});

export { expect };

/**
 * Serious/critical axe violations on the page. Skipped on Firefox: Playwright's Firefox build
 * crashes intermittently while axe runs after a modal <dialog> has been used. axe checks the
 * DOM and ARIA tree, which doesn't differ by engine, so Chromium and WebKit cover it.
 */
export async function seriousViolations(page: Page) {
  if (page.context().browser()?.browserType().name() === 'firefox') {
    test.info().annotations.push({
      type: 'axe-skipped',
      description: 'axe runs on Chromium and WebKit only (Playwright Firefox crash)',
    });
    return [];
  }
  const results = await new AxeBuilder({ page }).analyze();
  return results.violations
    .filter((v) => ['serious', 'critical'].includes(v.impact ?? ''))
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
}
