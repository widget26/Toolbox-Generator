// Lightweight preview geometry: a tile's outline as a 2D polygon (tabs and
// sockets included) plus hole positions. The viewer extrudes the outline and
// draws holes as instanced discs, so the preview appears instantly without
// running the full CSG. Exported files still come from the exact manifold
// geometry in baseplate.ts.
import { connectorPositions, type EdgeKind, type Layout, type TileShape } from './layout';
import { tabLength, type BaseplateParams } from './params';

export type Pt = [number, number];

const ARC_STEPS = 14;

/**
 * Connector profile in an edge's local frame: u runs along the edge in the
 * direction of travel, n points outward from the tile, measured from the
 * nominal seam line (the tile's own edge sits at n = -gap).
 */
function profile(kind: EdgeKind, p: BaseplateParams, gap: number): [number, number][] {
  const L = tabLength(p.connector);
  const f = kind === 'female' ? p.connectorFit : 0;
  const sign = kind === 'male' ? 1 : -1;
  if (p.connector === 'dovetail') {
    const a = 1.4 + f;
    const b = 2.1 + f;
    const depth = L + f;
    return [
      [-a, -gap],
      [-b, sign * depth],
      [b, sign * depth],
      [a, -gap],
    ];
  }
  if (p.connector === 'round') {
    const R = 2.0 + f;
    const nk = 1.1 + f;
    const c = L - 2.0; // circle centre distance from the seam
    const s = Math.sqrt(R * R - nk * nk);
    const pts: [number, number][] = [[-nk, -gap]];
    const a0 = Math.atan2(-s, -nk);
    const sweep = 2 * Math.PI - (Math.atan2(-s, nk) - a0);
    for (let i = 0; i <= ARC_STEPS; i++) {
      const a = a0 - (sweep * i) / ARC_STEPS;
      pts.push([R * Math.cos(a), sign * (c + R * Math.sin(a))]);
    }
    pts.push([nk, -gap]);
    return pts;
  }
  return [];
}

/** Outline of one tile, counter-clockwise, in tile coordinates. */
export function tileOutline(s: TileShape, p: BaseplateParams): Pt[] {
  const g = p.seamGap / 2;
  const w = s.width;
  const d = s.depth;
  const ys = connectorPositions(s.cellsY, p.connectorEvery).map((k) => s.borderFront + k * p.pitch);
  const xs = connectorPositions(s.cellsX, p.connectorEvery).map((k) => s.borderLeft + k * p.pitch);
  const out: Pt[] = [];

  // Each edge: start corner, positions in travel order, and a mapping from
  // (position along edge, u, n) to tile x/y.
  const edges: { kind: EdgeKind; start: Pt; at: number[]; map: (t: number, u: number, n: number) => Pt }[] = [
    { kind: s.edges.front, start: [g, g], at: xs, map: (t, u, n) => [t + u, -n] },
    { kind: s.edges.right, start: [w - g, g], at: ys, map: (t, u, n) => [w + n, t + u] },
    { kind: s.edges.back, start: [w - g, d - g], at: [...xs].reverse(), map: (t, u, n) => [t - u, d + n] },
    { kind: s.edges.left, start: [g, d - g], at: [...ys].reverse(), map: (t, u, n) => [-n, t - u] },
  ];

  for (const e of edges) {
    out.push(e.start);
    if (e.kind !== 'male' && e.kind !== 'female') continue;
    const prof = profile(e.kind, p, g);
    for (const t of e.at) for (const [u, n] of prof) out.push(e.map(t, u, n));
  }
  return out;
}

/** Every hole centre in the drawer, in drawer coordinates. */
export function drawerHoles(layout: Layout, p: BaseplateParams): Pt[] {
  const xs = layout.x.spans.flatMap((s) => Array.from({ length: s.cells }, (_, i) => p.wallClearance + s.offset + s.borderStart + (i + 0.5) * p.pitch));
  const ys = layout.y.spans.flatMap((s) => Array.from({ length: s.cells }, (_, i) => p.wallClearance + s.offset + s.borderStart + (i + 0.5) * p.pitch));
  const out: Pt[] = [];
  for (const y of ys) for (const x of xs) out.push([x, y]);
  return out;
}
