import type { BaseplateParams } from './params';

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
  border: number;
  usable: number;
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
}

const EPS = 1e-6;
const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Split one drawer axis into strips that each fit the bed. The hole grid is
 * centred in the drawer, seams fall halfway between holes so the 9.5 mm
 * spacing stays exact across tiles, and leftover space becomes a solid border
 * on the two outer strips.
 */
export function splitAxis(drawerLen: number, clearance: number, pitch: number, maxLen: number): AxisSplit | string {
  const usable = drawerLen - 2 * clearance;
  if (usable < pitch) return 'Drawer is smaller than one grid cell.';
  const totalCells = Math.floor(usable / pitch + EPS);
  const border = (usable - totalCells * pitch) / 2;
  if (maxLen < pitch + 2 * border) return 'Bed is too small to fit even one grid cell.';

  for (let k = 1; k <= totalCells; k++) {
    const spans: Span[] = [];
    let remaining = totalCells;
    let offset = 0;
    let ok = true;
    for (let i = 0; i < k; i++) {
      const bs = i === 0 ? border : 0;
      const be = i === k - 1 ? border : 0;
      let cells: number;
      if (i === k - 1) {
        cells = remaining;
      } else {
        // Aim each strip at an equal share of what's left so tiles come out close to the same size.
        const target = (usable - offset) / (k - i);
        cells = Math.round((target - bs - be) / pitch);
        cells = Math.max(1, Math.min(cells, remaining - (k - i - 1)));
      }
      const length = cells * pitch + bs + be;
      if (length > maxLen + EPS || cells < 1) {
        ok = false;
        break;
      }
      spans.push({ cells, borderStart: round3(bs), borderEnd: round3(be), offset: round3(offset), length: round3(length) });
      offset += length;
      remaining -= cells;
    }
    if (ok && remaining === 0) return { spans, totalCells, border: round3(border), usable: round3(usable) };
  }
  return 'Could not split the drawer to fit the bed.';
}

function shapeKey(s: TileShape) {
  return [s.cellsX, s.cellsY, s.borderLeft, s.borderRight, s.borderFront, s.borderBack].join('|');
}

function rotate180(s: TileShape): TileShape {
  return {
    ...s,
    borderLeft: s.borderRight,
    borderRight: s.borderLeft,
    borderFront: s.borderBack,
    borderBack: s.borderFront,
  };
}

export function computeLayout(p: BaseplateParams): Layout {
  const maxX = p.bedWidth - 2 * p.bedMargin;
  const maxY = p.bedDepth - 2 * p.bedMargin;
  const sx = splitAxis(p.drawerWidth, p.wallClearance, p.pitch, maxX);
  const sy = splitAxis(p.drawerDepth, p.wallClearance, p.pitch, maxY);
  const empty: AxisSplit = { spans: [], totalCells: 0, border: 0, usable: 0 };
  if (typeof sx === 'string') return { ok: false, error: `Width: ${sx}`, x: empty, y: empty, types: [], tileCount: 0 };
  if (typeof sy === 'string') return { ok: false, error: `Depth: ${sy}`, x: empty, y: empty, types: [], tileCount: 0 };

  const types = new Map<string, TileType>();
  let tileCount = 0;
  sy.spans.forEach((ys, row) => {
    sx.spans.forEach((xs, col) => {
      const shape: TileShape = {
        cellsX: xs.cells,
        cellsY: ys.cells,
        borderLeft: xs.borderStart,
        borderRight: xs.borderEnd,
        borderFront: ys.borderStart,
        borderBack: ys.borderEnd,
        width: xs.length,
        depth: ys.length,
      };
      // A plate with no connectors is symmetric, so a tile and its 180° twin print the same.
      const k0 = shapeKey(shape);
      const rot = rotate180(shape);
      const k1 = shapeKey(rot);
      const useRot = k1 < k0;
      const key = useRot ? k1 : k0;
      const canonical = useRot ? rot : shape;
      let t = types.get(key);
      if (!t) {
        t = { id: '', key, shape: canonical, placements: [] };
        types.set(key, t);
      }
      t.placements.push({
        x: p.wallClearance + xs.offset,
        y: p.wallClearance + ys.offset,
        rotated: useRot,
        col,
        row,
      });
      tileCount++;
    });
  });

  const list = [...types.values()].sort((a, b) => b.placements.length - a.placements.length);
  list.forEach((t, i) => (t.id = String.fromCharCode(65 + i)));
  return { ok: true, x: sx, y: sy, types: list, tileCount };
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
