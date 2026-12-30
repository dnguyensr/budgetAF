// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'preact/hooks';
import type { Line } from '../core/ledger';
import { FlowChart } from './FlowChart';
import { PieChart } from './PieChart';

interface Props {
  lines: readonly Line[];
  /** What the amounts are, such as "Per month". */
  caption: string;
  /** Said when there is nothing to draw. */
  empty: string;
  onEdit: (itemId: string) => void;
}

export function Charts({ lines, caption, empty, onEdit }: Props) {
  const [chosen, setOpen] = useState<string | null>(null);
  const out = lines.filter((l) => l.group !== 'income');
  // The category goes away with its last item.
  const open = out.some((l) => l.categoryId === chosen) ? chosen : null;
  if (lines.length === 0) {
    return (
      <section class="panel" aria-label="Charts">
        <p class="hint">{empty}</p>
      </section>
    );
  }
  return (
    <>
      {out.length > 0 && (
        <PieChart lines={out} caption={caption} open={open} onOpen={setOpen} onEdit={onEdit} />
      )}
      <FlowChart lines={lines} caption={caption} onOpen={setOpen} />
    </>
  );
}
