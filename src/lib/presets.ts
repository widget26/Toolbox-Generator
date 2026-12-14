export interface BedPreset {
  name: string;
  width: number;
  depth: number;
}

// Nominal build-plate sizes. Users can always type their own.
export const BED_PRESETS: BedPreset[] = [
  { name: 'Bambu X1 / P1 / P2S / A1 / X2D', width: 256, depth: 256 },
  { name: 'Bambu H2D (both nozzles)', width: 325, depth: 320 },
  { name: 'Bambu A1 mini', width: 180, depth: 180 },
  { name: 'Prusa MK4 / MK4S', width: 250, depth: 210 },
  { name: 'Prusa Core One', width: 250, depth: 220 },
  { name: 'Creality Ender-3 class', width: 220, depth: 220 },
];

export interface DrawerPreset {
  name: string;
  width: number;
  depth: number;
}

export const DRAWER_PRESETS: DrawerPreset[] = [
  { name: 'US General 42" top drawer', width: 940.5, depth: 494 },
];
