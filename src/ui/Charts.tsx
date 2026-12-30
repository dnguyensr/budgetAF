// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import type { Line } from '../core/ledger';
import type { Period } from '../core/snapshot';
import { FlowChart } from './FlowChart';
import { PieChart } from './PieChart';

interface Props {
  lines: readonly Line[];
  period: Period;
  onEdit: (itemId: string) => void;
}

export function Charts({ lines, period, onEdit }: Props) {
  const [chosen, setOpen] = useState<string | null>(null);
  const out = lines.filter((l) => l.group !== 'income');
  // The category goes away with its last item.
  const open = out.some((l) => l.categoryId === chosen) ? chosen : null;
  if (lines.length === 0) {
    return (
      <section class="panel" aria-label="Charts">
        <p class="hint">
          Nothing to draw yet. Charts show items that repeat, so add income and expenses under Items
          first.
        </p>
      </section>
    );
  }
  return (
    <>
      {out.length > 0 && (
        <PieChart lines={out} period={period} open={open} onOpen={setOpen} onEdit={onEdit} />
      )}
      <FlowChart lines={lines} period={period} onOpen={setOpen} />
    </>
  );
}
