// All stored dimensions are millimetres. `units` only changes how inputs are shown.

export type Units = 'mm' | 'in';
export type LayoutMode = 'standard' | 'balanced';
export type ConnectorType = 'none' | 'dovetail' | 'round' | 'clip';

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

  layoutMode: 'standard',
  edgeSideX: 'right',
  edgeSideY: 'back',
  thickness: 8,
  wallClearance: 0.5,
  bedMargin: 5,
  seamGap: 0.2,
  connectorEvery: 6,
  connectorFit: 0.15,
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
  num('pitch', 5, 50);
  num('holeDiameter', 1, 20);
  num('holeChamfer', 0, 3);
  if (!['mm', 'in'].includes(out.units)) out.units = 'mm';
  if (!['standard', 'balanced'].includes(out.layoutMode)) out.layoutMode = 'standard';
  if (!['none', 'dovetail', 'round', 'clip'].includes(out.connector)) out.connector = 'dovetail';
  if (!['right', 'left'].includes(out.edgeSideX)) out.edgeSideX = 'right';
  if (!['back', 'front'].includes(out.edgeSideY)) out.edgeSideY = 'back';
  out.connectorEvery = Math.round(out.connectorEvery);
  return out;
}
