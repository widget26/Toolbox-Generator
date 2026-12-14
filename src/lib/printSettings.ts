import type { BaseplateParams } from './params';

export interface SettingTip {
  label: string;
  value: string;
  why: string;
}

export interface PrintSettings {
  /** Shown in the app. */
  tips: SettingTip[];
  /** Per-object overrides written into the 3MF for Bambu Studio / OrcaSlicer. */
  bambu: Record<string, string>;
  /** Same settings under PrusaSlicer's names. */
  prusa: Record<string, string>;
}

const LAYER = 0.2;

/**
 * Recommended slicer settings for the plates. Numbers come from slicing test
 * tiles in PrusaSlicer: 2 walls instead of 4 saves about 25% on a solid
 * plate, and the hollow styles need exactly enough top layers to make the
 * skin solid.
 */
export function printSettings(p: BaseplateParams): PrintSettings {
  const hollow = p.shell === 'hollow';
  const topLayers = hollow ? Math.max(3, Math.round(p.shellSkin / LAYER)) : 4;
  const bottomLayers = hollow ? 3 : 3;
  const infill = hollow ? 15 : 15;

  const tips: SettingTip[] = [
    { label: 'Material', value: 'PETG', why: 'Stiff enough, and won’t creep or soften in a hot garage like PLA can.' },
    { label: 'Layer height', value: `${LAYER} mm`, why: hollow ? `Keeps the ${p.shellSkin} mm top skin a whole number of layers.` : 'Good balance of speed and a clean top surface.' },
    { label: 'Wall loops', value: '2', why: hollow ? 'Matches the 0.84 mm tubes and ribs (two 0.42 mm lines).' : '4 walls uses about 25% more filament for no real gain here.' },
    { label: 'Top / bottom layers', value: `${topLayers} / ${bottomLayers}`, why: hollow ? 'Fills the top skin solid; the open underside has no bottom to fill.' : 'Enough for a flat, closed top over the infill.' },
    hollow
      ? { label: 'Infill', value: 'Doesn’t matter', why: 'Every part of a hollow plate is thinner than two walls, so there’s nothing to infill.' }
      : { label: 'Infill', value: `${infill}% gyroid`, why: 'Plenty for a part that sits flat in a drawer.' },
    { label: 'Supports', value: 'Off', why: 'Plates print top-up with nothing overhanging; the hollow skin bridges between ribs.' },
    { label: 'Brim', value: hollow ? '3–5 mm outer brim' : 'Only if corners lift', why: hollow ? 'Less of a hollow plate touches the bed, so a small brim stops corners lifting.' : 'Large flat PETG parts can curl at the corners on a cool bed.' },
    { label: 'Bed', value: 'Textured PEI, 70–80 °C', why: 'PETG can bond too well to smooth PEI; use glue stick as a release if you print on smooth.' },
  ];

  const bambu: Record<string, string> = {
    layer_height: String(LAYER),
    wall_loops: '2',
    top_shell_layers: String(topLayers),
    bottom_shell_layers: String(bottomLayers),
    sparse_infill_density: `${infill}%`,
    sparse_infill_pattern: 'gyroid',
    enable_support: '0',
    brim_type: hollow ? 'outer_only' : 'no_brim',
    brim_width: hollow ? '4' : '0',
  };

  const prusa: Record<string, string> = {
    layer_height: String(LAYER),
    perimeters: '2',
    top_solid_layers: String(topLayers),
    bottom_solid_layers: String(bottomLayers),
    fill_density: `${infill}%`,
    fill_pattern: 'gyroid',
    support_material: '0',
    brim_width: hollow ? '4' : '0',
  };

  return { tips, bambu, prusa };
}
