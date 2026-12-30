// SPDX-License-Identifier: GPL-3.0-or-later
import { flow, formatShare, slices, type FlowBand, type FlowNode } from '../core/charts';
import { byCategory, type Line } from '../core/ledger';
import { formatDollars } from '../core/money';
import { fill } from './chart-colors';

interface Props {
  lines: readonly Line[];
  /** What the amounts are, such as "Per month". */
  caption: string;
  /** Shows a category's items in the pie chart. */
  onOpen: (categoryId: string) => void;
}

/** How far across the right side the take-home bar stands, in percent. */
const TAKE_HOME_AT = 38;

const SPAN: Record<FlowBand['stage'], [number, number]> = {
  in: [0, 100],
  out: [0, 100],
  net: [0, TAKE_HOME_AT],
  after: [TAKE_HOME_AT, 100],
};

/** A band's outline, across a 100-wide drawing that is stretched to fit. */
function outline({ stage, from, to, size }: FlowBand): string {
  const [left, right] = SPAN[stage];
  const half = Math.max(size, 1) / 2;
  const mid = (left + right) / 2;
  return (
    `M${left} ${from - half}C${mid} ${from - half} ${mid} ${to - half} ${right} ${to - half}` +
    `V${to + half}C${mid} ${to + half} ${mid} ${from + half} ${left} ${from + half}Z`
  );
}

/** A Sankey diagram: income on the left, where it goes on the right. */
export function FlowChart({ lines, caption, onOpen }: Props) {
  const chart = flow(lines);
  if (!chart) return null;
  const out = lines.filter((l) => l.group !== 'income');
  // The same colors as the pie chart.
  const colors = new Map(slices(byCategory(out)).map((s) => [s.id, s.color]));
  const color = (node: FlowNode | null) => {
    if (!node) return 'var(--chart-income)';
    if (node.group === 'short') return 'var(--bad)';
    if (node.group === 'income' || node.group === 'left') return 'var(--chart-income)';
    return fill(colors.get(node.id));
  };
  const canOpen = (node: FlowNode | null) =>
    node !== null && out.some((l) => l.categoryId === node.id);

  const label = (node: FlowNode) => (
    <div key={node.id} class="flow-label" style={{ top: `${node.y}px` }}>
      <span title={node.name}>{node.name}</span>
      <strong>{formatDollars(node.amount)}</strong>
    </div>
  );
  const share = (amount: number) => formatShare(amount / chart.income.amount);
  const bands = (incoming: boolean) => (
    <svg viewBox={`0 0 100 ${chart.height}`} height={chart.height} preserveAspectRatio="none">
      {chart.bands
        .filter((b) => (b.stage === 'in') === incoming)
        .map((b) => {
          const { node } = b;
          const name = node ? node.name : 'Take-home pay';
          const open = !incoming && node && canOpen(node) ? () => onOpen(node.id) : undefined;
          return (
            <path
              key={`${b.stage}:${node?.id}`}
              data-band={name}
              d={outline(b)}
              fill={color(node)}
              class={open && 'clickable'}
              onClick={open}
            >
              <title>{`${name}: ${formatDollars(b.amount)}, ${share(b.amount)}`}</title>
            </path>
          );
        })}
    </svg>
  );
  const { income, takeHome } = chart;
  const lowest = Math.max(income.y + income.size, takeHome ? takeHome.y + takeHome.size : 0);
  // Half a label's room under the last source's center.
  const belowSources = Math.max(lowest, (chart.sources.at(-1)?.y ?? 0) + 27);
  const rows = (nodes: FlowNode[], direction: string) =>
    nodes.map((node) => (
      <tr key={node.id}>
        <th scope="row">{node.name}</th>
        <td>{direction}</td>
        <td>{formatDollars(node.amount)}</td>
        <td>{share(node.amount)}</td>
      </tr>
    ));

  return (
    <section class="panel" aria-label="Flow chart">
      <h3>From income to where it goes</h3>
      <p class="hint">{caption}. Choose a band on the right to see what's in it.</p>
      {/* The table below has the same numbers, and the pie chart's list the same buttons. */}
      <div class="flow" aria-hidden="true" style={{ height: `${chart.height}px` }}>
        <div>{chart.sources.map(label)}</div>
        {bands(true)}
        <div class="flow-hub" style={{ top: `${income.y}px`, height: `${income.size}px` }} />
        <div>
          {bands(false)}
          {takeHome && (
            <>
              <div
                class="flow-hub flow-take-home"
                style={{
                  left: `${TAKE_HOME_AT}%`,
                  top: `${takeHome.y}px`,
                  height: `${takeHome.size}px`,
                }}
              />
              <div
                class="flow-take-home-label"
                style={{
                  right: `${100 - TAKE_HOME_AT}%`,
                  '--under-bar': `${lowest + 6}px`,
                  '--under-sources': `${belowSources + 6}px`,
                }}
              >
                Take-home pay
                <strong>{formatDollars(takeHome.amount)}</strong>
              </div>
            </>
          )}
        </div>
        <div>{chart.targets.map(label)}</div>
      </div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Direction</th>
              <th scope="col">{caption}</th>
              <th scope="col">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows(chart.sources, 'In')}
            {takeHome && (
              <tr>
                <th scope="row">Take-home pay</th>
                <td>Reaches you</td>
                <td>{formatDollars(takeHome.amount)}</td>
                <td>{share(takeHome.amount)}</td>
              </tr>
            )}
            {rows(chart.targets, 'Out')}
          </tbody>
        </table>
      </details>
    </section>
  );
}
