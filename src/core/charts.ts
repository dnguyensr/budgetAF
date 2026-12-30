// SPDX-License-Identifier: GPL-3.0-or-later
/** Works out what the charts draw. No sizes on screen here, except the flow chart's heights. */
import { byCategory, totals, type Group, type Line, type Part } from './ledger';

/** How many parts get a color of their own; the rest are gray. */
export const COLORS = 6;
/** A slice smaller than this is hard to see or click. */
const MIN_SHARE = 0.015;

export interface Slice {
  /** Empty for the slice that stands for several small parts. */
  id: string;
  name: string;
  amount: number;
  /** Of the whole, 0 to 1. */
  share: number;
  /** 0 to COLORS - 1, or null for gray. */
  color: number | null;
}

/** The largest parts, each with a color, then one slice for whatever is left. Expects `parts` largest first. */
export function slices(parts: readonly Part[]): Slice[] {
  const whole = parts.reduce((sum, p) => sum + p.amount, 0);
  const big = parts.filter((p, i) => i < COLORS && p.amount / whole >= MIN_SHARE);
  const small = parts.slice(big.length);
  const result: Slice[] = big.map(({ id, name, amount }, color) => ({
    id,
    name,
    amount,
    share: amount / whole,
    color,
  }));
  const [only] = small;
  if (only) {
    const amount = small.reduce((sum, p) => sum + p.amount, 0);
    result.push({
      id: small.length === 1 ? only.id : '',
      name: small.length === 1 ? only.name : `${small.length} smaller ones`,
      amount,
      share: amount / whole,
      color: null,
    });
  }
  return result;
}

/** The outline of a ring segment around 0,0. `from` and `to` are shares of the circle, from the top. */
export function ringPath(from: number, to: number, outer: number, inner: number): string {
  const at = (share: number, radius: number) => {
    const angle = share * 2 * Math.PI;
    return `${(radius * Math.sin(angle)).toFixed(3)} ${(-radius * Math.cos(angle)).toFixed(3)}`;
  };
  // An arc that ends where it starts draws nothing, so a full ring is drawn in two halves.
  if (to - from > 0.9999) {
    const circle = (r: number, sweep: 0 | 1) =>
      `M${at(0, r)}A${r} ${r} 0 1 ${sweep} ${at(0.5, r)}A${r} ${r} 0 1 ${sweep} ${at(0, r)}Z`;
    return circle(outer, 1) + circle(inner, 0);
  }
  const large = to - from > 0.5 ? 1 : 0;
  return (
    `M${at(from, outer)}A${outer} ${outer} 0 ${large} 1 ${at(to, outer)}` +
    `L${at(to, inner)}A${inner} ${inner} 0 ${large} 0 ${at(from, inner)}Z`
  );
}

export interface FlowNode {
  /** A category ID, or one of the names below. */
  id: string;
  name: string;
  group: Group | 'left' | 'short';
  amount: number;
  /** Center of the node, for its label. */
  y: number;
  /** Thickness of its band. */
  size: number;
  /** Where its band meets the middle bar. */
  hubY: number;
}

export interface Flow {
  sources: FlowNode[];
  targets: FlowNode[];
  /** What flows through the middle: income, plus any shortfall. */
  amount: number;
  height: number;
  hub: { y: number; size: number };
}

/** Thickness of the middle bar. */
const HUB = 240;
/** Every node gets room for a two-line label. */
const ROW = 46;
const GAP = 6;
/** More spending categories than this are drawn as one band. */
const MAX_SPENDING = 9;
/** Less than half a cent is only rounding error. */
const NOTHING = 0.5;

type Unplaced = Pick<FlowNode, 'id' | 'name' | 'group' | 'amount'>;

function groupSmall(spending: Part[]): Unplaced[] {
  if (spending.length <= MAX_SPENDING) return spending;
  const small = spending.slice(MAX_SPENDING - 1);
  const amount = small.reduce((sum, p) => sum + p.amount, 0);
  const name = `${small.length} smaller ones`;
  return [
    ...spending.slice(0, MAX_SPENDING - 1),
    { id: 'smaller', name, group: 'spending', amount },
  ];
}

/** Income on the left, where it goes on the right. Null when there is nothing to draw. */
export function flow(lines: readonly Line[]): Flow | null {
  const parts = byCategory(lines);
  const of = (group: Group) => parts.filter((p) => p.group === group);
  const { left } = totals(lines);

  const sources: Unplaced[] = of('income');
  if (left < -NOTHING)
    sources.push({ id: 'short', name: 'Short by', group: 'short', amount: -left });
  const targets: Unplaced[] = [...of('taxes'), ...groupSmall(of('spending')), ...of('saved')];
  if (left > NOTHING) targets.push({ id: 'left', name: 'Left over', group: 'left', amount: left });
  const amount = sources.reduce((sum, s) => sum + s.amount, 0);
  if (amount === 0) return null;

  const scale = HUB / amount;
  const room = (node: Unplaced) => Math.max(node.amount * scale, ROW) + GAP;
  const tall = (nodes: Unplaced[]) => nodes.reduce((sum, n) => sum + room(n), 0);
  const height = Math.max(HUB, tall(sources), tall(targets));
  const hubTop = (height - HUB) / 2;
  const place = (nodes: Unplaced[]): FlowNode[] => {
    let top = (height - tall(nodes)) / 2;
    let hubY = hubTop;
    return nodes.map((node) => {
      const size = node.amount * scale;
      const placed = { ...node, size, y: top + room(node) / 2, hubY: hubY + size / 2 };
      top += room(node);
      hubY += size;
      return placed;
    });
  };
  return {
    sources: place(sources),
    targets: place(targets),
    amount,
    height,
    hub: { y: hubTop, size: HUB },
  };
}

/** 0.004 -> "<1%". */
export function formatShare(share: number): string {
  return share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`;
}
