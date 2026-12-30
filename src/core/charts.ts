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
}

/** Bars money passes through on its way from the sources to where it goes. */
export interface FlowBar {
  amount: number;
  /** Top edge. */
  y: number;
  size: number;
}

export interface FlowBand {
  /** The source or target it belongs to. Null for what goes on as take-home pay. */
  node: FlowNode | null;
  /**
   * 'in': source to the income bar. 'out': income bar to a target. 'net': income bar to the
   * take-home bar. 'after': take-home bar to a target.
   */
  stage: 'in' | 'out' | 'net' | 'after';
  amount: number;
  /** Centers of its two ends. */
  from: number;
  to: number;
  size: number;
}

export interface Flow {
  sources: FlowNode[];
  targets: FlowNode[];
  bands: FlowBand[];
  /** All income, plus any shortfall. */
  income: FlowBar;
  /** Only when something is taken out before payday. Its amount leaves out any shortfall. */
  takeHome: FlowBar | null;
  height: number;
}

/** Thickness of the income bar. */
const HUB = 240;
/** Every node gets room for a three-line label. */
const ROW = 54;
const GAP = 6;
/** Room under the bars for the take-home label. */
const LABEL = 48;
/** More spending categories than this are drawn as one band. */
const MAX_SPENDING = 9;
/** Less than half a cent is only rounding error. */
const NOTHING = 0.5;

interface Unplaced extends Pick<FlowNode, 'id' | 'name' | 'group' | 'amount'> {
  /** The part taken out before payday. */
  before: number;
}

const sum = (nodes: readonly { amount: number }[]) => nodes.reduce((t, n) => t + n.amount, 0);

function groupSmall(spending: Unplaced[]): Unplaced[] {
  if (spending.length <= MAX_SPENDING) return spending;
  const small = spending.slice(MAX_SPENDING - 1);
  return [
    ...spending.slice(0, MAX_SPENDING - 1),
    {
      id: 'smaller',
      name: `${small.length} smaller ones`,
      group: 'spending',
      amount: sum(small),
      before: small.reduce((t, n) => t + n.before, 0),
    },
  ];
}

/** Income on the left, where it goes on the right. Null when there is nothing to draw. */
export function flow(lines: readonly Line[]): Flow | null {
  const before = new Map(byCategory(lines.filter((l) => l.beforePay)).map((p) => [p.id, p.amount]));
  const parts = byCategory(lines).map((p) => ({ ...p, before: before.get(p.id) ?? 0 }));
  const of = (group: Group) => parts.filter((p) => p.group === group);
  const { left, beforePay } = totals(lines);
  const short = left < -NOTHING ? -left : 0;

  const sources: Unplaced[] = of('income');
  if (short)
    sources.push({ id: 'short', name: 'Short by', group: 'short', amount: short, before: 0 });
  const kept = [...groupSmall(of('spending')), ...of('saved')];
  const targets: Unplaced[] = [
    ...of('taxes'),
    // What leaves before payday goes on top, so its bands don't cross the take-home bar.
    ...kept.filter((t) => t.before > 0),
    ...kept.filter((t) => t.before === 0),
  ];
  if (left > NOTHING) {
    targets.push({ id: 'left', name: 'Left over', group: 'left', amount: left, before: 0 });
  }
  const amount = sum(sources);
  if (amount === 0) return null;

  const scale = HUB / amount;
  const room = (node: Unplaced) => Math.max(node.amount * scale, ROW) + GAP;
  const tall = (nodes: Unplaced[]) => nodes.reduce((total, n) => total + room(n), 0);
  const height = Math.max(HUB, tall(sources), tall(targets));
  const place = (nodes: Unplaced[]) => {
    let top = (height - tall(nodes)) / 2;
    return nodes.map(({ before, ...node }) => {
      const y = top + room({ before, ...node }) / 2;
      top += room({ before, ...node });
      return { node: { ...node, y }, before };
    });
  };
  const placedSources = place(sources);
  const placedTargets = place(targets);

  const income: FlowBar = { amount, y: (height - HUB) / 2, size: HUB };
  let takeHome: FlowBar | null = null;
  const bands: FlowBand[] = [];

  let at = income.y;
  for (const { node } of placedSources) {
    const size = node.amount * scale;
    bands.push({ node, stage: 'in', amount: node.amount, from: node.y, to: at + size / 2, size });
    at += size;
  }

  // Each target's band from the income bar comes first, then the one from take-home pay below it.
  at = income.y;
  if (beforePay > 0) {
    for (const { node, before } of placedTargets) {
      if (before === 0) continue;
      const size = before * scale;
      const to = node.y - (node.amount * scale) / 2 + size / 2;
      bands.push({ node, stage: 'out', amount: before, from: at + size / 2, to, size });
      at += size;
    }
    const size = income.y + HUB - at;
    const after = placedTargets.filter(({ node, before }) => node.amount - before > NOTHING);
    const middle = ((after[0]?.node.y ?? height / 2) + (after.at(-1)?.node.y ?? height / 2)) / 2;
    // Level with what it pays for, but never above the bands that pass over it.
    const y = Math.max(at, Math.min(middle - size / 2, height - size));
    takeHome = { amount: amount - short - beforePay, y, size };
    const net = takeHome.size / scale;
    bands.push({
      node: null,
      stage: 'net',
      amount: net,
      from: at + size / 2,
      to: y + size / 2,
      size,
    });
    at = y;
  }
  for (const { node, before } of placedTargets) {
    const rest = node.amount - before;
    if (rest <= 0) continue;
    const size = rest * scale;
    const to = node.y + (node.amount * scale) / 2 - size / 2;
    bands.push({
      node,
      stage: takeHome ? 'after' : 'out',
      amount: rest,
      from: at + size / 2,
      to,
      size,
    });
    at += size;
  }
  const lowest = Math.max(
    income.y + income.size,
    takeHome ? takeHome.y + takeHome.size : 0,
    (height + tall(sources)) / 2,
  );
  return {
    sources: placedSources.map((p) => p.node),
    targets: placedTargets.map((p) => p.node),
    bands,
    income,
    takeHome,
    height: takeHome ? Math.max(height, lowest + LABEL) : height,
  };
}

/** 0.004 -> "<1%". */
export function formatShare(share: number): string {
  return share > 0 && share < 0.01 ? '<1%' : `${Math.round(share * 100)}%`;
}
