import type { Layout, TileShape } from './layout';
import type { BaseplateParams } from './params';

const PETG = 1.27; // g/cm³
const LINE = 0.42; // extrusion width
const WALLS = 2;
const TOP_BOTTOM = 1.6; // 5 top + 3 bottom layers at 0.2 mm
const INFILL = 0.15;
const PERIMETER = 1.6; // must match baseplate.ts

/**
 * Filament estimate for one tile, in grams. Calibrated against PrusaSlicer
 * (PETG, 0.2 mm layers, 2 walls, 15% gyroid, 5 top / 3 bottom layers):
 * within about 3% on the test tiles. Real numbers shift with slicer settings.
 */
export function tileGrams(s: TileShape, p: BaseplateParams): number {
  const h = p.thickness;
  const r = p.holeDiameter / 2;
  const n = s.cellsX * s.cellsY;
  const holeArea = n * Math.PI * r * r;
  const area = s.width * s.depth - holeArea;
  const edge = 2 * (s.width + s.depth);
  let mm3: number;

  if (p.shell === 'solid') {
    const wall = WALLS * LINE;
    const shellTB = Math.min(TOP_BOTTOM, h);
    const mid = Math.max(0, h - shellTB);
    const rings = n * Math.PI * ((r + wall) ** 2 - r * r) + edge * wall;
    mm3 = (area * shellTB + rings * mid + INFILL * Math.max(0, area - rings) * mid) * 1.09;
  } else {
    const t = p.shellWall;
    const skin = Math.min(p.shellSkin, h);
    const below = h - skin;
    const tubes = n * Math.PI * ((r + t) ** 2 - r * r);
    const every = Math.max(1, p.shellRibEvery);
    const rows = Math.ceil(s.cellsY / every);
    const cols = Math.ceil(s.cellsX / every);
    const tubeSpan = 2 * (r + t);
    const ribs = (rows * Math.max(0, s.width - s.cellsX * tubeSpan) + cols * Math.max(0, s.depth - s.cellsY * tubeSpan)) * t;
    const frame = edge * PERIMETER;
    mm3 = (area * skin + (tubes + ribs + frame) * below) * 1.025;
  }
  return (mm3 / 1000) * PETG;
}

export function layoutGrams(layout: Layout, p: BaseplateParams): number {
  if (!layout.ok) return 0;
  return layout.types.reduce((sum, t) => sum + tileGrams(t.shape, p) * t.placements.length, 0);
}
