// SPDX-License-Identifier: GPL-3.0-or-later
import { flow, formatShare, slices, type FlowNode } from '../core/charts';
import { byCategory, type Line } from '../core/ledger';
import { formatDollars } from '../core/money';
import type { Period } from '../core/snapshot';
import { fill } from './chart-colors';

interface Props {
  lines: readonly Line[];
  period: Period;
  /** Shows a category's items in the pie chart. */
  onOpen: (categoryId: string) => void;
}

/** A band between two heights, across a 100-wide drawing that is stretched to fit. */
function band(fromY: number, toY: number, size: number): string {
  const half = Math.max(size, 1) / 2;
  return (
    `M0 ${fromY - half}C50 ${fromY - half} 50 ${toY - half} 100 ${toY - half}` +
    `V${toY + half}C50 ${toY + half} 50 ${fromY + half} 0 ${fromY + half}Z`
  );
}

/** A Sankey diagram: income on the left, where it goes on the right. */
export function FlowChart({ lines, period, onOpen }: Props) {
  const chart = flow(lines);
  if (!chart) return null;
  const out = lines.filter((l) => l.group !== 'income');
  // The same colors as the pie chart.
  const colors = new Map(slices(byCategory(out)).map((s) => [s.id, s.color]));
  const color = (node: FlowNode) => {
    if (node.group === 'short') return 'var(--bad)';
    if (node.group === 'income' || node.group === 'left') return 'var(--chart-income)';
    return fill(colors.get(node.id));
  };
  const canOpen = (node: FlowNode) => out.some((l) => l.categoryId === node.id);

  const label = (node: FlowNode) => (
    <div key={node.id} class="flow-label" style={{ top: `${node.y}px` }}>
      <span title={node.name}>{node.name}</span>
      <strong>{formatDollars(node.amount)}</strong>
    </div>
  );
  const bands = (nodes: FlowNode[], side: 'in' | 'out') => (
    <svg viewBox={`0 0 100 ${chart.height}`} height={chart.height} preserveAspectRatio="none">
      {nodes.map((node) => (
        <path
          key={node.id}
          data-band={node.name}
          d={
            side === 'in' ? band(node.y, node.hubY, node.size) : band(node.hubY, node.y, node.size)
          }
          fill={color(node)}
          class={side === 'out' && canOpen(node) ? 'clickable' : undefined}
          onClick={() => side === 'out' && canOpen(node) && onOpen(node.id)}
        >
          <title>
            {`${node.name}: ${formatDollars(node.amount)}, ${formatShare(node.amount / chart.amount)}`}
          </title>
        </path>
      ))}
    </svg>
  );
  const rows = (nodes: FlowNode[], direction: string) =>
    nodes.map((node) => (
      <tr key={node.id}>
        <th scope="row">{node.name}</th>
        <td>{direction}</td>
        <td>{formatDollars(node.amount)}</td>
        <td>{formatShare(node.amount / chart.amount)}</td>
      </tr>
    ));

  return (
    <section class="panel" aria-label="Flow chart">
      <h3>From income to where it goes</h3>
      <p class="hint">Average per {period}. Choose a band on the right to see what's in it.</p>
      {/* The table below has the same numbers, and the pie chart's list the same buttons. */}
      <div class="flow" aria-hidden="true" style={{ height: `${chart.height}px` }}>
        <div>{chart.sources.map(label)}</div>
        {bands(chart.sources, 'in')}
        <div class="flow-hub" style={{ top: `${chart.hub.y}px`, height: `${chart.hub.size}px` }} />
        {bands(chart.targets, 'out')}
        <div>{chart.targets.map(label)}</div>
      </div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Direction</th>
              <th scope="col">Per {period}</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows(chart.sources, 'In')}
            {rows(chart.targets, 'Out')}
          </tbody>
        </table>
      </details>
    </section>
  );
}
