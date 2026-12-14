import { tabLength, type BaseplateParams } from './params';

/** One strip along a single axis: how many hole cells it holds and any solid border on each end. */
export interface Span {
  cells: number;
  borderStart: number;
  borderEnd: number;
  /** Position of the strip's start, measured from the drawer wall (after clearance). */
  offset: number;
  length: number;
}

export interface AxisSplit {
  spans: Span[];
  totalCells: number;
  usable: number;
  /** Space left unfilled at the edge (too thin to print), mm. */
  leftover: number;
}

/**
 * What a tile edge looks like:
 * plain  – flat edge
 * male   – dovetail/round tabs stick out
 * female – sockets for a neighbour's tabs
 * pocket – underside pockets for a separate clip
 */
export type EdgeKind = 'plain' | 'male' | 'female' | 'pocket';

export interface TileEdges {
  left: EdgeKind;
  right: EdgeKind;
  front: EdgeKind;
  back: EdgeKind;
}

/** A tile's shape, independent of where it sits in the drawer. */
export interface TileShape {
  cellsX: number;
  cellsY: number;
  borderLeft: number;
  borderRight: number;
  borderFront: number;
  borderBack: number;
  width: number;
  depth: number;
  edges: TileEdges;
}

export interface TilePlacement {
  /** Position of the tile's front-left corner in drawer coordinates. */
  x: number;
  y: number;
  /** Rotated 180° relative to its tile type. */
  rotated: boolean;
  col: number;
  row: number;
}

export interface TileType {
  id: string; // "A", "B", ...
  key: string;
  shape: TileShape;
  placements: TilePlacement[];
}

export interface Layout {
  ok: boolean;
  error?: string;
  x: AxisSplit;
  y: AxisSplit;
  types: TileType[];
  tileCount: number;
  /** Separate clips to print (clip connector only). */
  clipCount: number;
}

const EPS = 1e-6;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

function withOffsets(raw: Omit<Span, 'offset' | 'length'>[], pitch: number): Span[] {
  let offset = 0;
  return raw.map((s) => {
    const length = round3(s.cells * pitch + s.borderStart + s.borderEnd);
    const span = { ...s, borderStart: round3(s.borderStart), borderEnd: round3(s.borderEnd), offset: round3(offset), length };
    offset += length;
    return span;
  });
}

/**
 * Standard split: full-size tiles (as many holes as fit the bed), then one
 * odd-sized piece on the chosen end that takes up the remainder.
 */
export function splitStandard(
  drawerLen: number,
  clearance: number,
  pitch: number,
  maxLen: number,
  edgeAtEnd: boolean,
): AxisSplit | string {
  const usable = drawerLen - 2 * clearance;
  if (usable < pitch) return 'Drawer is smaller than one grid cell.';
  const totalCells = Math.floor(usable / pitch + EPS);
  const frac = usable - totalCells * pitch;
  const full = Math.floor(maxLen / pitch + EPS);
  if (full < 1) return 'Bed is too small to fit even one grid cell.';

  const q = Math.floor(totalCells / full);
  const r = totalCells - q * full;
  const raw: Omit<Span, 'offset' | 'length'>[] = [];
  for (let i = 0; i < q; i++) raw.push({ cells: full, borderStart: 0, borderEnd: 0 });
  let leftover = 0;
  if (r > 0) {
    raw.push({ cells: r, borderStart: 0, borderEnd: frac });
  } else if (frac >= 1.5) {
    const last = raw[raw.length - 1];
    if (last && last.cells * pitch + frac <= maxLen + EPS) last.borderEnd = frac;
    else raw.push({ cells: 0, borderStart: 0, borderEnd: frac }); // thin filler strip, no holes
  } else {
    // Under 1.5 mm: not worth printing, it just becomes a little extra wall gap.
    leftover = frac;
  }

  const ordered = edgeAtEnd ? raw : raw.reverse().map((s) => ({ cells: s.cells, borderStart: s.borderEnd, borderEnd: s.borderStart }));
  const spans = withOffsets(ordered, pitch);
  if (!edgeAtEnd && leftover > 0) spans.forEach((s) => (s.offset = round3(s.offset + leftover)));
  return { spans, totalCells, usable: round3(usable), leftover: round3(leftover) };
}

/**
 * Balanced split: the hole grid is centred in the drawer and tiles are sized
 * as evenly as possible, with the leftover split between both outer edges.
 */
export function splitBalanced(drawerLen: number, clearance: number, pitch: number, maxLen: number): AxisSplit | string {
  const usable = drawerLen - 2 * clearance;
  if (usable < pitch) return 'Drawer is smaller than one grid cell.';
  const totalCells = Math.floor(usable / pitch + EPS);
  const border = (usable - totalCells * pitch) / 2;
  if (maxLen < pitch + 2 * border) return 'Bed is too small to fit even one grid cell.';

  for (let k = 1; k <= totalCells; k++) {
    const raw: Omit<Span, 'offset' | 'length'>[] = [];
    let remaining = totalCells;
    let used = 0;
    let ok = true;
    for (let i = 0; i < k; i++) {
      const bs = i === 0 ? border : 0;
      const be = i === k - 1 ? border : 0;
      let cells: number;
      if (i === k - 1) cells = remaining;
      else {
        const target = (usable - used) / (k - i);
        cells = Math.max(1, Math.min(Math.round((target - bs - be) / pitch), remaining - (k - i - 1)));
      }
      const length = cells * pitch + bs + be;
      if (length > maxLen + EPS || cells < 1) {
        ok = false;
        break;
      }
      raw.push({ cells, borderStart: bs, borderEnd: be });
      used += length;
      remaining -= cells;
    }
    if (ok && remaining === 0) return { spans: withOffsets(raw, pitch), totalCells, usable: round3(usable), leftover: 0 };
  }
  return 'Could not split the drawer to fit the bed.';
}

/**
 * Which seam positions along an edge get a connector. Positions between rows
 * of holes are numbered 1..cells-1; connectors are spread evenly and kept
 * symmetric about the middle so a tile and its 180° twin match.
 */
export function connectorPositions(cellsAlong: number, every: number): number[] {
  if (cellsAlong < 2) return [];
  let n = Math.max(1, Math.round(cellsAlong / Math.max(1, every)));
  // With an odd number of cells there's no seam exactly in the middle, so use
  // an even count to avoid a crowded pair at the centre.
  if (cellsAlong % 2 === 1 && n % 2 === 1) n = n === 1 ? 2 : n - 1;
  const set = new Set<number>();
  for (let i = 0; i < Math.ceil(n / 2); i++) {
    const x = ((i + 0.5) * cellsAlong) / n;
    // Round halves down so x and its mirror (cells - x) land symmetrically.
    const k = Math.min(cellsAlong - 1, Math.max(1, x - Math.floor(x) === 0.5 ? Math.floor(x) : Math.round(x)));
    set.add(k);
    set.add(cellsAlong - k);
  }
  return [...set].sort((a, b) => a - b);
}

function shapeKey(s: TileShape) {
  const e = s.edges;
  return [s.cellsX, s.cellsY, s.borderLeft, s.borderRight, s.borderFront, s.borderBack, e.left, e.right, e.front, e.back].join('|');
}

function rotate180(s: TileShape): TileShape {
  return {
    ...s,
    borderLeft: s.borderRight,
    borderRight: s.borderLeft,
    borderFront: s.borderBack,
    borderBack: s.borderFront,
    edges: { left: s.edges.right, right: s.edges.left, front: s.edges.back, back: s.edges.front },
  };
}

export function computeLayout(p: BaseplateParams): Layout {
  const empty: AxisSplit = { spans: [], totalCells: 0, usable: 0, leftover: 0 };
  const fail = (error: string): Layout => ({ ok: false, error, x: empty, y: empty, types: [], tileCount: 0, clipCount: 0 });

  // Tabs stick out past the tile, so leave room for them on the bed.
  const tab = tabLength(p.connector);
  const maxX = p.bedWidth - 2 * p.bedMargin - tab;
  const maxY = p.bedDepth - 2 * p.bedMargin - tab;
  const sx =
    p.layoutMode === 'standard'
      ? splitStandard(p.drawerWidth, p.wallClearance, p.pitch, maxX, p.edgeSideX === 'right')
      : splitBalanced(p.drawerWidth, p.wallClearance, p.pitch, maxX);
  const sy =
    p.layoutMode === 'standard'
      ? splitStandard(p.drawerDepth, p.wallClearance, p.pitch, maxY, p.edgeSideY === 'back')
      : splitBalanced(p.drawerDepth, p.wallClearance, p.pitch, maxY);
  if (typeof sx === 'string') return fail(`Width: ${sx}`);
  if (typeof sy === 'string') return fail(`Depth: ${sy}`);

  // Tabs point toward the odd-sized edge pieces, so every full tile is identical
  // (it has sockets on its far side whether that's a seam or the drawer wall).
  const maleRight = p.edgeSideX === 'right';
  const maleBack = p.edgeSideY === 'back';

  const edgeKind = (seam: boolean, border: number, towardMale: boolean): EdgeKind => {
    switch (p.connector) {
      case 'none':
        return 'plain';
      case 'clip':
        return seam || border === 0 ? 'pocket' : 'plain';
      default:
        if (towardMale) return seam ? 'male' : 'plain';
        return seam || border === 0 ? 'female' : 'plain';
    }
  };

  const types = new Map<string, TileType>();
  let tileCount = 0;
  let clipCount = 0;
  const nx = sx.spans.length;
  const ny = sy.spans.length;

  sy.spans.forEach((ys, row) => {
    sx.spans.forEach((xs, col) => {
      const leftN = col > 0;
      const rightN = col < nx - 1;
      const frontN = row > 0;
      const backN = row < ny - 1;
      // Seams between rows of holes along each edge. Both tiles at a seam share
      // this count, so their connectors line up.
      const alongY = connectorPositions(ys.cells, p.connectorEvery).length;
      const alongX = connectorPositions(xs.cells, p.connectorEvery).length;
      const edges: TileEdges = {
        left: alongY ? edgeKind(leftN, xs.borderStart, !maleRight) : 'plain',
        right: alongY ? edgeKind(rightN, xs.borderEnd, maleRight) : 'plain',
        front: alongX ? edgeKind(frontN, ys.borderStart, !maleBack) : 'plain',
        back: alongX ? edgeKind(backN, ys.borderEnd, maleBack) : 'plain',
      };

      if (p.connector === 'clip') {
        if (rightN) clipCount += alongY;
        if (backN) clipCount += alongX;
      }

      const shape: TileShape = {
        cellsX: xs.cells,
        cellsY: ys.cells,
        borderLeft: xs.borderStart,
        borderRight: xs.borderEnd,
        borderFront: ys.borderStart,
        borderBack: ys.borderEnd,
        width: xs.length,
        depth: ys.length,
        edges,
      };
      // A tile and its 180° twin print the same, so group them.
      const k0 = shapeKey(shape);
      const rot = rotate180(shape);
      const k1 = shapeKey(rot);
      const useRot = k1 < k0;
      const key = useRot ? k1 : k0;
      let t = types.get(key);
      if (!t) {
        t = { id: '', key, shape: useRot ? rot : shape, placements: [] };
        types.set(key, t);
      }
      t.placements.push({ x: p.wallClearance + xs.offset, y: p.wallClearance + ys.offset, rotated: useRot, col, row });
      tileCount++;
    });
  });

  const list = [...types.values()].sort((a, b) => b.placements.length - a.placements.length || b.shape.width * b.shape.depth - a.shape.width * a.shape.depth);
  list.forEach((t, i) => (t.id = i < 26 ? String.fromCharCode(65 + i) : `Z${i - 25}`));
  return { ok: true, x: sx, y: sy, types: list, tileCount, clipCount };
}

/** Hole centres in a tile's own coordinates (origin at its front-left bottom corner). */
export function holeCentres(s: TileShape, pitch: number): [number, number][] {
  const out: [number, number][] = [];
  for (let j = 0; j < s.cellsY; j++) {
    for (let i = 0; i < s.cellsX; i++) {
      out.push([s.borderLeft + (i + 0.5) * pitch, s.borderFront + (j + 0.5) * pitch]);
    }
  }
  return out;
}
