// All stored dimensions are millimetres. `units` only changes how inputs are shown.

export type Units = 'mm' | 'in';
export type LayoutMode = 'standard' | 'balanced';
export type ConnectorType = 'none' | 'dovetail' | 'round' | 'clip';
export type ShellStyle = 'solid' | 'hollow';

export interface BaseplateParams {
  units: Units;

  /** Inside width of the drawer (left to right). */
  drawerWidth: number;
  /** Inside depth of the drawer (front to back). */
  drawerDepth: number;

  /** Printable bed size. */
  bedWidth: number;
  bedDepth: number;

  connector: ConnectorType;

  /**
   * solid: plain slab, the slicer's infill fills it.
   * hollow: open underside: a thin top skin over tubes around each hole, ribs
   * and an edge frame, all thin walls the slicer prints without infill.
   */
  shell: ShellStyle;

  // ---- Advanced ----

  /**
   * standard: every tile is the largest size the bed allows; the odd-sized
   * pieces go along one side and one end only.
   * balanced: tiles are split evenly so they all come out close to the same size.
   */
  layoutMode: LayoutMode;
  /** Which side gets the odd-sized edge pieces (standard mode). */
  edgeSideX: 'right' | 'left';
  edgeSideY: 'back' | 'front';

  /** Overall plate height. */
  thickness: number;
  /** Gap left between the plates and each drawer wall. */
  wallClearance: number;
  /** Space kept free around each tile on the bed (brim, skirt, purge). */
  bedMargin: number;
  /** Total gap between neighbouring tiles at a seam. */
  seamGap: number;

  /** Put a connector every N holes along a seam. */
  connectorEvery: number;
  /** Clearance per side between a tab or clip and its socket. */
  connectorFit: number;

  /** Hollow: solid top skin thickness. */
  shellSkin: number;
  /** Hollow: wall thickness of hole tubes and ribs. */
  shellWall: number;
  /** Hollow: a rib along every Nth row and column of holes. */
  shellRibEvery: number;

  /** Toolgrid hole pitch (centre to centre). Standard is 9.5. */
  pitch: number;
  /** Hole diameter. Standard is 4.0. */
  holeDiameter: number;
  /** Chamfer at the top of each hole to guide pins. 0 = none. */
  holeChamfer: number;
}

export const TOOLGRID_PITCH = 9.5;
export const TOOLGRID_HOLE = 4.0;

export const DEFAULT_PARAMS: BaseplateParams = {
  units: 'mm',
  drawerWidth: 940.5,
  drawerDepth: 494,
  bedWidth: 256,
  bedDepth: 256,
  connector: 'dovetail',
  shell: 'solid',

  layoutMode: 'standard',
  edgeSideX: 'right',
  edgeSideY: 'back',
  thickness: 8,
  wallClearance: 0.5,
  bedMargin: 5,
  seamGap: 0.2,
  connectorEvery: 6,
  connectorFit: 0.15,
  shellSkin: 1.0,
  shellWall: 0.84,
  shellRibEvery: 2,
  pitch: TOOLGRID_PITCH,
  holeDiameter: TOOLGRID_HOLE,
  holeChamfer: 0.4,
};

export const MM_PER_IN = 25.4;

/** How far a dovetail or round tab sticks out past the seam (mm). */
export function tabLength(c: ConnectorType): number {
  if (c === 'dovetail') return 2.8;
  if (c === 'round') return 4.2;
  return 0;
}

/** Turn saved or partial settings into a complete, sane set. */
export function sanitize(p: Partial<BaseplateParams>): BaseplateParams {
  const out = { ...DEFAULT_PARAMS, ...p } as BaseplateParams;
  const o = out as unknown as Record<string, unknown>;
  const d = DEFAULT_PARAMS as unknown as Record<string, unknown>;
  const num = (k: keyof BaseplateParams, min: number, max = Infinity) => {
    const v = o[k];
    o[k] = typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : d[k];
  };
  num('drawerWidth', 10);
  num('drawerDepth', 10);
  num('bedWidth', 50);
  num('bedDepth', 50);
  num('thickness', 2, 50);
  num('wallClearance', 0, 20);
  num('bedMargin', 0, 30);
  num('seamGap', 0, 2);
  num('connectorEvery', 1, 50);
  num('connectorFit', 0, 1);
  num('shellSkin', 0.4, 10);
  num('shellWall', 0.4, 5);
  num('shellRibEvery', 1, 20);
  num('pitch', 5, 50);
  num('holeDiameter', 1, 20);
  num('holeChamfer', 0, 3);
  if (!['mm', 'in'].includes(out.units)) out.units = 'mm';
  if (!['standard', 'balanced'].includes(out.layoutMode)) out.layoutMode = 'standard';
  if (!['none', 'dovetail', 'round', 'clip'].includes(out.connector)) out.connector = 'dovetail';
  if (!['solid', 'hollow'].includes(out.shell)) out.shell = 'solid';
  out.shellRibEvery = Math.round(out.shellRibEvery);
  if (!['right', 'left'].includes(out.edgeSideX)) out.edgeSideX = 'right';
  if (!['back', 'front'].includes(out.edgeSideY)) out.edgeSideY = 'back';
  out.connectorEvery = Math.round(out.connectorEvery);
  return out;
}

/**
 * Plate style presets. Measured in PrusaSlicer on a 95 mm test tile (PETG,
 * 0.2 mm layers, 2 walls, 15% gyroid): solid 39.5 g; light 29.5 g (-25%,
 * about 23% faster); extra light 27.4 g (-31%, about 27% faster).
 */
export const SHELL_PRESETS = {
  solid: { shell: 'solid' },
  light: { shell: 'hollow', shellSkin: 1.0, shellWall: 0.84, shellRibEvery: 2 },
  extra: { shell: 'hollow', shellSkin: 0.8, shellWall: 0.84, shellRibEvery: 3 },
} as const satisfies Record<string, Partial<BaseplateParams>>;

export type ShellPreset = keyof typeof SHELL_PRESETS | 'custom';

export function shellPreset(p: BaseplateParams): ShellPreset {
  if (p.shell === 'solid') return 'solid';
  for (const k of ['light', 'extra'] as const) {
    const s = SHELL_PRESETS[k];
    if (p.shellSkin === s.shellSkin && p.shellWall === s.shellWall && p.shellRibEvery === s.shellRibEvery) return k;
  }
  return 'custom';
}

/**
 * Settings that only decide where tiles go (their shape is captured by the
 * tile key), not what a tile's geometry looks like.
 */
const LAYOUT_ONLY: (keyof BaseplateParams)[] = [
  'units',
  'drawerWidth',
  'drawerDepth',
  'bedWidth',
  'bedDepth',
  'bedMargin',
  'wallClearance',
  'layoutMode',
  'edgeSideX',
  'edgeSideY',
];

/**
 * Cache key for tile meshes: every setting that can change a tile's geometry.
 * Built by exclusion so a new setting is included by default.
 */
export function geometryKey(p: BaseplateParams): string {
  const rest: Record<string, unknown> = { ...p };
  for (const k of LAYOUT_ONLY) delete rest[k];
  return JSON.stringify(Object.keys(rest).sort().map((k) => [k, rest[k]]));
}
