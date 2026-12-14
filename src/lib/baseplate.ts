import type { ManifoldToplevel, Manifold, CrossSection } from 'manifold-3d';
import { tabLength, type BaseplateParams } from './params';
import { connectorPositions, holeCentres, type EdgeKind, type TileShape } from './layout';

export interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
  /** Volume in mm³. */
  volume: number;
  triangles: number;
}

const HOLE_SEGMENTS = 24;
const ARC_SEGMENTS = 32;

// Connector dimensions (mm), sized to fit between holes at 9.5 mm pitch with
// at least ~1 mm of wall left around every hole.
const DOVETAIL = { root: 2.8, tip: 4.2 };
const ROUND = { neck: 2.2, radius: 2.0 };
const CLIP = { offset: 2.4, radius: 1.9, bar: 2.0, depth: 3.0 };
/** Shelled plates: closed frame around each tile's edge. */
const PERIMETER = 1.6;
/** Shelled plates: solid material kept around a socket or clip pocket. */
const BOSS = 1.2;

/**
 * Connector outlines in a "seam frame": the seam is the line x = 0, the tile
 * with the tab is on the x < 0 side and the tab points toward +x.
 */
function tabOutline(wasm: ManifoldToplevel, p: BaseplateParams): CrossSection | null {
  const { CrossSection } = wasm;
  const L = tabLength(p.connector);
  if (p.connector === 'dovetail') {
    const a = DOVETAIL.root / 2;
    const b = DOVETAIL.tip / 2;
    return new CrossSection([
      [
        [-1, -a],
        [0, -a],
        [L, -b],
        [L, b],
        [0, a],
        [-1, a],
      ],
    ]);
  }
  if (p.connector === 'round') {
    const c = L - ROUND.radius;
    const n = ROUND.neck / 2;
    const neck = new CrossSection([
      [
        [-1, -n],
        [c, -n],
        [c, n],
        [-1, n],
      ],
    ]);
    const head = CrossSection.circle(ROUND.radius, ARC_SEGMENTS).translate([c, 0]);
    const out = neck.add(head);
    neck.delete();
    head.delete();
    return out;
  }
  return null;
}

/** Dog-bone clip outline, centred on the seam. */
function clipOutline(wasm: ManifoldToplevel): CrossSection {
  const { CrossSection } = wasm;
  const a = CLIP.offset;
  const h = CLIP.bar / 2;
  const bar = new CrossSection([
    [
      [-a, -h],
      [a, -h],
      [a, h],
      [-a, h],
    ],
  ]);
  const c1 = CrossSection.circle(CLIP.radius, ARC_SEGMENTS).translate([-a, 0]);
  const c2 = CrossSection.circle(CLIP.radius, ARC_SEGMENTS).translate([a, 0]);
  const t = bar.add(c1);
  const out = t.add(c2);
  [bar, c1, c2, t].forEach((m) => m.delete());
  return out;
}

function clipDepth(p: BaseplateParams) {
  return Math.max(1, Math.min(CLIP.depth, p.thickness - 2));
}

type Side = 'left' | 'right' | 'front' | 'back';

/**
 * Rotation (degrees) that turns the seam frame so a tab belonging to this tile
 * points outward (male) or a tab coming in from the neighbour points inward (female).
 */
function frameRotation(side: Side, kind: EdgeKind): number {
  const outward = { right: 0, back: 90, left: 180, front: 270 }[side];
  return kind === 'male' || kind === 'pocket' ? outward : (outward + 180) % 360;
}

/**
 * Build one baseplate tile. Origin is the tile's front-left bottom corner;
 * the plate prints top-up.
 */
export function buildTile(wasm: ManifoldToplevel, shape: TileShape, p: BaseplateParams): MeshData {
  const { Manifold } = wasm;
  const trash: { delete(): void }[] = [];
  const keep = <T extends { delete(): void }>(m: T) => (trash.push(m), m);

  const w = shape.width;
  const d = shape.depth;
  const h = p.thickness;
  const r = p.holeDiameter / 2;
  const g = p.seamGap / 2;
  const centres = holeCentres(shape, p.pitch);

  const adds: Manifold[] = []; // the plate itself, trimmed to the tile's footprint
  const tabs: Manifold[] = []; // male tabs, which stick out past it
  const cuts: Manifold[] = [];
  const inner = [w - 2 * g, d - 2 * g] as const;
  if (p.shell === 'solid') {
    adds.push(keep(keep(Manifold.cube([inner[0], inner[1], h])).translate([g, g, 0])));
  } else {
    // Lightweight shell: everything is thin walls the slicer prints solid,
    // so there's no infill and much less plastic.
    const t = p.shellWall;
    const pw = Math.min(PERIMETER, inner[0] / 2, inner[1] / 2);
    const outer = keep(keep(Manifold.cube([inner[0], inner[1], h])).translate([g, g, 0]));
    const hollow = keep(keep(Manifold.cube([inner[0] - 2 * pw, inner[1] - 2 * pw, h + 2])).translate([g + pw, g + pw, -1]));
    adds.push(keep(outer.subtract(hollow)));
    const skin = Math.min(p.shellSkin, h);
    adds.push(keep(keep(Manifold.cube([inner[0], inner[1], skin])).translate([g, g, h - skin])));
    const tube = keep(Manifold.cylinder(h, r + t, r + t, HOLE_SEGMENTS));
    for (const [x, y] of centres) adds.push(keep(tube.translate([x, y, 0])));
    // Ribs through the hole centres on every Nth row and column stiffen the skin.
    const every = Math.max(1, p.shellRibEvery);
    const rib = t;
    for (let j = 0; j < shape.cellsY; j += every) {
      const y = shape.borderFront + (j + 0.5) * p.pitch;
      adds.push(keep(keep(Manifold.cube([inner[0], rib, h])).translate([g, y - rib / 2, 0])));
    }
    for (let i = 0; i < shape.cellsX; i += every) {
      const x = shape.borderLeft + (i + 0.5) * p.pitch;
      adds.push(keep(keep(Manifold.cube([rib, inner[1], h])).translate([x - rib / 2, g, 0])));
    }
  }

  // Connector solids, built once in the seam frame and then placed.
  const tab = tabOutline(wasm, p);
  if (tab) keep(tab);
  const clip = p.connector === 'clip' ? keep(clipOutline(wasm)) : null;
  const tabSolid = tab ? keep(tab.extrude(h)) : null;
  const socketOutline = tab ? keep(tab.offset(p.connectorFit, 'Miter', 2)) : null;
  const socketSolid = socketOutline ? keep(keep(socketOutline.extrude(h + 2)).translate([0, 0, -1])) : null;
  const pocketOutline = clip ? keep(clip.offset(p.connectorFit, 'Round', 2, ARC_SEGMENTS)) : null;
  const pocketSolid = pocketOutline ? keep(keep(pocketOutline.extrude(clipDepth(p) + 1)).translate([0, 0, -1])) : null;

  const ys = connectorPositions(shape.cellsY, p.connectorEvery).map((k) => shape.borderFront + k * p.pitch);
  const xs = connectorPositions(shape.cellsX, p.connectorEvery).map((k) => shape.borderLeft + k * p.pitch);
  const sides: { side: Side; kind: EdgeKind; along: number[]; at: (t: number) => [number, number] }[] = [
    { side: 'left', kind: shape.edges.left, along: ys, at: (y) => [0, y] },
    { side: 'right', kind: shape.edges.right, along: ys, at: (y) => [w, y] },
    { side: 'front', kind: shape.edges.front, along: xs, at: (x) => [x, 0] },
    { side: 'back', kind: shape.edges.back, along: xs, at: (x) => [x, d] },
  ];

  // In a shelled plate, sockets and pockets need solid material around them.
  const shelled = p.shell !== 'solid';
  const socketBoss = shelled && socketOutline ? keep(keep(socketOutline.offset(BOSS, 'Round', 2, ARC_SEGMENTS)).extrude(h)) : null;
  const pocketBoss = shelled && pocketOutline ? keep(keep(pocketOutline.offset(BOSS, 'Round', 2, ARC_SEGMENTS)).extrude(Math.min(h, clipDepth(p) + 1.2))) : null;

  for (const s of sides) {
    if (s.kind === 'plain') continue;
    const solid = s.kind === 'male' ? tabSolid : s.kind === 'female' ? socketSolid : pocketSolid;
    if (!solid) continue;
    const rot = keep(solid.rotate([0, 0, frameRotation(s.side, s.kind)]));
    const boss = s.kind === 'female' ? socketBoss : s.kind === 'pocket' ? pocketBoss : null;
    const bossRot = boss ? keep(boss.rotate([0, 0, frameRotation(s.side, s.kind)])) : null;
    for (const t of s.along) {
      const [x, y] = s.at(t);
      (s.kind === 'male' ? tabs : cuts).push(keep(rot.translate([x, y, 0])));
      if (bossRot) adds.push(keep(bossRot.translate([x, y, 0])));
    }
  }

  // Holes (through), with an optional lead-in chamfer at the top
  const hole = keep(keep(Manifold.cylinder(h + 2, r, r, HOLE_SEGMENTS)).translate([0, 0, -1]));
  const c = Math.min(Math.max(p.holeChamfer, 0), h / 2);
  const chamfer = c > 0 ? keep(keep(Manifold.cylinder(c + 0.01, r, r + c + 0.01, HOLE_SEGMENTS)).translate([0, 0, h - c])) : null;
  for (const [x, y] of centres) {
    cuts.push(keep(hole.translate([x, y, 0])));
    if (chamfer) cuts.push(keep(chamfer.translate([x, y, 0])));
  }

  let body = adds.length > 1 ? keep(Manifold.union(adds)) : adds[0];
  if (p.shell !== 'solid') {
    const footprint = keep(keep(Manifold.cube([w - 2 * g, d - 2 * g, h])).translate([g, g, 0]));
    body = keep(body.intersect(footprint));
  }
  if (tabs.length) body = keep(Manifold.union([body, ...tabs]));
  const result = cuts.length ? keep(body.subtract(keep(Manifold.union(cuts)))) : body;
  const out = toMeshData(result);
  for (const m of trash) m.delete();
  return out;
}

/** The separate dog-bone clip used by the "clip" connector. Prints flat. */
export function buildClip(wasm: ManifoldToplevel, p: BaseplateParams): MeshData {
  const outline = clipOutline(wasm);
  const solid = outline.extrude(clipDepth(p) - 0.2);
  const out = toMeshData(solid);
  outline.delete();
  solid.delete();
  return out;
}

function toMeshData(m: Manifold): MeshData {
  const mesh = m.getMesh();
  const np = mesh.numProp;
  const nv = mesh.vertProperties.length / np;
  const positions = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    positions[i * 3] = mesh.vertProperties[i * np];
    positions[i * 3 + 1] = mesh.vertProperties[i * np + 1];
    positions[i * 3 + 2] = mesh.vertProperties[i * np + 2];
  }
  return { positions, indices: new Uint32Array(mesh.triVerts), volume: m.volume(), triangles: m.numTri() };
}
