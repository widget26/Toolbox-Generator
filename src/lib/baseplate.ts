import type { ManifoldToplevel, Manifold } from 'manifold-3d';
import type { BaseplateParams } from './params';
import { holeCentres, type TileShape } from './layout';

export interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
  /** Volume in mm³. */
  volume: number;
  triangles: number;
}

const HOLE_SEGMENTS = 24;

/**
 * Build one baseplate tile. Origin is the tile's front-left bottom corner;
 * the plate prints top-up.
 */
export function buildTile(wasm: ManifoldToplevel, shape: TileShape, p: BaseplateParams): MeshData {
  const { Manifold } = wasm;
  const trash: Manifold[] = [];
  const keep = <T extends Manifold>(m: T) => (trash.push(m), m);

  const w = shape.width;
  const d = shape.depth;
  const h = p.thickness;
  const r = p.holeDiameter / 2;
  const centres = holeCentres(shape, p.pitch);

  // Plain slab: the slicer's sparse infill is lighter and faster than any
  // rib structure we could model, so the geometry stays simple.
  const body = keep(Manifold.cube([w, d, h]));

  // Holes (through), with an optional lead-in chamfer at the top
  const cutters: Manifold[] = [];
  const hole = keep(Manifold.cylinder(h + 2, r, r, HOLE_SEGMENTS).translate([0, 0, -1]));
  const c = Math.min(Math.max(p.holeChamfer, 0), h / 2);
  const chamfer = c > 0 ? keep(Manifold.cylinder(c + 0.01, r, r + c + 0.01, HOLE_SEGMENTS).translate([0, 0, h - c])) : null;
  for (const [x, y] of centres) {
    cutters.push(keep(hole.translate([x, y, 0])));
    if (chamfer) cutters.push(keep(chamfer.translate([x, y, 0])));
  }
  const holes = keep(Manifold.union(cutters));
  const result = keep(body.subtract(holes));

  const mesh = result.getMesh();
  const np = mesh.numProp;
  const nv = mesh.vertProperties.length / np;
  const positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    positions[i * 3] = mesh.vertProperties[i * np];
    positions[i * 3 + 1] = mesh.vertProperties[i * np + 1];
    positions[i * 3 + 2] = mesh.vertProperties[i * np + 2];
  }
  const out: MeshData = {
    positions,
    indices: new Uint32Array(mesh.triVerts),
    volume: result.volume(),
    triangles: result.numTri(),
  };
  for (const m of trash) m.delete();
  return out;
}
