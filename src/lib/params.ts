// All dimensions in millimetres.

export interface BaseplateParams {
  /** Inside width of the drawer (left to right). */
  drawerWidth: number;
  /** Inside depth of the drawer (front to back). */
  drawerDepth: number;
  /** Gap left between the plates and each drawer wall. */
  wallClearance: number;

  /** Printable bed size. */
  bedWidth: number;
  bedDepth: number;
  /** Space kept free around each tile on the bed (brim, skirt, purge). */
  bedMargin: number;

  /** Toolgrid hole pitch (centre to centre). Standard is 9.5. */
  pitch: number;
  /** Hole diameter. Standard is 4.0; bump slightly to tune pin fit. */
  holeDiameter: number;
  /** Chamfer at the top of each hole to guide pins. 0 = none. */
  holeChamfer: number;

  /** Overall plate height. */
  thickness: number;
}

export const DEFAULT_PARAMS: BaseplateParams = {
  drawerWidth: 940.5,
  drawerDepth: 494,
  wallClearance: 0.5,

  bedWidth: 256,
  bedDepth: 256,
  bedMargin: 5,

  pitch: 9.5,
  holeDiameter: 4.0,
  holeChamfer: 0.4,

  thickness: 8,
};

export const PETG_DENSITY = 1.27; // g/cm³
