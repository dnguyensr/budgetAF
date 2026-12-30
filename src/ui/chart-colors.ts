// SPDX-License-Identifier: GPL-3.0-or-later
/** A chart color from styles.css; null is gray. */
export function fill(color: number | null | undefined): string {
  return `var(--chart-${typeof color === 'number' ? color + 1 : 'rest'})`;
}
