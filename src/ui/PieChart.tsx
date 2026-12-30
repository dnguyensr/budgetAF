// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef, useState } from 'preact/hooks';
import { formatShare, ringPath, slices } from '../core/charts';
import { byCategory, byLabel, type Line } from '../core/ledger';
import { formatDollars } from '../core/money';
import type { Period } from '../core/snapshot';
import { fill } from './chart-colors';

interface Props {
  /** Money out only. */
  lines: readonly Line[];
  period: Period;
  /** The category whose items are shown, or null for all categories. */
  open: string | null;
  onOpen: (categoryId: string | null) => void;
  onEdit: (itemId: string) => void;
}

/** One slice per category, or per item of the open category, next to the same numbers as a list. */
export function PieChart({ lines, period, open, onOpen, onEdit }: Props) {
  const [hovered, setHovered] = useState<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const lastOpen = useRef(open);

  const inside = lines.filter((l) => l.categoryId === open);
  const category = inside[0];
  const parts = category ? byLabel(inside) : byCategory(lines);
  const total = parts.reduce((sum, p) => sum + p.amount, 0);
  const pie = slices(parts);
  const colors = new Map(pie.map((s) => [s.id, s.color]));

  // The clicked button is gone after moving in or out, so say where the keyboard is now.
  useEffect(() => {
    if (lastOpen.current === open) return;
    const target = open ?? lastOpen.current;
    lastOpen.current = open;
    setHovered(null);
    const rows = [...(panel.current?.querySelectorAll<HTMLElement>('[data-part]') ?? [])];
    const row = open === null ? rows.find((r) => r.dataset.part === target) : undefined;
    (row ?? panel.current?.querySelector<HTMLElement>('button'))?.focus();
  }, [open]);

  const choose = (id: string) => {
    if (category) onEdit(id.slice(0, id.indexOf(':')));
    else onOpen(id);
  };
  const chooseSlice = (id: string) => {
    if (id) choose(id);
    // Several small ones: go to the first of them in the list.
    else panel.current?.querySelector<HTMLElement>('[data-small]')?.focus();
  };

  const shown = pie.find((s) => s.id === hovered);
  const title = category ? category.categoryName : 'Where your money goes';
  let angle = 0;
  return (
    <section class="panel" aria-label="Pie chart" ref={panel}>
      <div class="panel-head">
        <h3>{title}</h3>
        {category && (
          <button type="button" class="btn btn-small" onClick={() => onOpen(null)}>
            Back to all categories
          </button>
        )}
      </div>
      <div class="pie">
        <div class="pie-chart">
          {/* The list has the same numbers and buttons, for screen readers and keyboards. */}
          <svg viewBox="-100 -100 200 200" aria-hidden="true">
            {pie.map((slice) => {
              const from = angle;
              angle += slice.share;
              return (
                <path
                  key={slice.id}
                  data-slice={slice.name}
                  d={ringPath(from, angle, 98, 56)}
                  fill={fill(slice.color)}
                  class={hovered !== null && hovered !== slice.id ? 'faded' : undefined}
                  onClick={() => chooseSlice(slice.id)}
                  onMouseEnter={() => setHovered(slice.id)}
                  onMouseLeave={() => setHovered(null)}
                />
              );
            })}
          </svg>
          <div class="pie-center" aria-hidden="true">
            <span class="hint">{shown ? shown.name : `Per ${period}`}</span>
            <strong>{formatDollars(shown ? shown.amount : total)}</strong>
            {shown && <span class="hint">{formatShare(shown.share)}</span>}
          </div>
        </div>
        <ul class="pie-list">
          {parts.map((part) => {
            const color = colors.get(part.id) ?? null;
            const sliceId = colors.has(part.id) ? part.id : '';
            return (
              <li key={part.id}>
                <button
                  type="button"
                  data-part={part.id}
                  data-small={sliceId === '' || undefined}
                  onClick={() => choose(part.id)}
                  onMouseEnter={() => setHovered(sliceId)}
                  onMouseLeave={() => setHovered(null)}
                  onFocus={() => setHovered(sliceId)}
                  onBlur={() => setHovered(null)}
                >
                  <span class="swatch" style={{ background: fill(color) }} />
                  <span class="pie-name">
                    <span class="visually-hidden">{category ? 'Edit' : 'Show'}</span> {part.name}
                  </span>
                  <span>{formatDollars(part.amount)}</span>
                  <span class="hint">{formatShare(part.amount / total)}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <p class="hint">
        {category ? 'Choose an item to edit it.' : 'Choose a category to see what is in it.'}
      </p>
    </section>
  );
}
