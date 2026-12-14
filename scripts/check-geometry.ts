// Sanity checks for the layout + geometry code outside the browser.
// Run: npm run check
import Module, { type ManifoldToplevel } from 'manifold-3d';
import { computeLayout, type Layout } from '../src/lib/layout';
import { buildTile, buildClip, type MeshData } from '../src/lib/baseplate';
import { tileOutline } from '../src/lib/preview';
import { tileGrams } from '../src/lib/estimate';
import { geometryKey } from '../src/lib/params';
import { DEFAULT_PARAMS, sanitize, tabLength, type BaseplateParams, type ConnectorType } from '../src/lib/params';

let failures = 0;
const fail = (msg: string) => {
  failures++;
  console.log(`  FAIL ${msg}`);
};

function toManifold(wasm: ManifoldToplevel, m: MeshData, dx: number, dy: number, rotated: boolean, w: number, d: number) {
  const mesh = new wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices });
  mesh.merge();
  let man = new wasm.Manifold(mesh);
  if (rotated) man = man.translate([-w / 2, -d / 2, 0]).rotate([0, 0, 180]).translate([w / 2, d / 2, 0]);
  return man.translate([dx, dy, 0]);
}

function checkLayout(name: string, p: BaseplateParams, layout: Layout) {
  if (!layout.ok) return fail(`${name}: ${layout.error}`);
  const tab = tabLength(p.connector);
  for (const t of layout.types) {
    if (t.shape.width + tab > p.bedWidth - 2 * p.bedMargin + 1e-6) fail(`${name}: tile ${t.id} too wide for bed`);
    if (t.shape.depth + tab > p.bedDepth - 2 * p.bedMargin + 1e-6) fail(`${name}: tile ${t.id} too deep for bed`);
  }
  const sumX = layout.x.spans.reduce((a, s) => a + s.length, 0) + layout.x.leftover;
  const sumY = layout.y.spans.reduce((a, s) => a + s.length, 0) + layout.y.leftover;
  if (Math.abs(sumX - layout.x.usable) > 1e-3) fail(`${name}: width spans ${sumX} != ${layout.x.usable}`);
  if (Math.abs(sumY - layout.y.usable) > 1e-3) fail(`${name}: depth spans ${sumY} != ${layout.y.usable}`);
  // Holes must stay on one continuous grid across every seam.
  const xs = layout.x.spans.flatMap((s) => Array.from({ length: s.cells }, (_, i) => s.offset + s.borderStart + (i + 0.5) * p.pitch));
  for (let i = 1; i < xs.length; i++) if (Math.abs(xs[i] - xs[i - 1] - p.pitch) > 1e-6) fail(`${name}: hole spacing broken at x=${xs[i]}`);
}

async function main() {
  const wasm = await Module();
  wasm.setup();

  const connectors: ConnectorType[] = ['none', 'dovetail', 'round', 'clip'];
  const cases: [string, Partial<BaseplateParams>][] = [
    ['default', {}],
    ['balanced', { layoutMode: 'balanced' }],
    ['edges left/front', { edgeSideX: 'left', edgeSideY: 'front' }],
    ['small bed', { bedWidth: 180, bedDepth: 180 }],
    ['exact fit', { drawerWidth: 9.5 * 50 + 1, drawerDepth: 9.5 * 30 + 1 }],
    ['thin filler', { drawerWidth: 9.5 * 50 + 1 + 6, drawerDepth: 300 }],
    ['tiny drawer', { drawerWidth: 100, drawerDepth: 60 }],
  ];

  for (const [name, over] of cases) {
    for (const connector of connectors) {
      const p = sanitize({ ...DEFAULT_PARAMS, ...over, connector });
      const layout = computeLayout(p);
      const label = `${name}/${connector}`;
      checkLayout(label, p, layout);
      if (!layout.ok) continue;
      const summary = layout.types.map((t) => `${t.id}x${t.placements.length} ${t.shape.cellsX}x${t.shape.cellsY}`).join(', ');
      console.log(`${label}: ${layout.x.spans.length}x${layout.y.spans.length} tiles, ${layout.types.length} unique [${summary}]${layout.clipCount ? `, ${layout.clipCount} clips` : ''}`);
    }
  }

  // The mesh cache key must change whenever a setting can change a tile's
  // geometry (a missing key once made Light/Extra light export as solid).
  {
    const base = sanitize({ ...DEFAULT_PARAMS, shell: 'hollow', connector: 'dovetail' });
    const changed: Partial<BaseplateParams>[] = [
      { shell: 'solid' }, { shellSkin: 0.6 }, { shellWall: 1.2 }, { shellRibEvery: 3 }, { thickness: 6 },
      { pitch: 10 }, { holeDiameter: 4.2 }, { holeChamfer: 0 }, { seamGap: 0.4 }, { connector: 'round' },
      { connectorEvery: 3 }, { connectorFit: 0.3 },
    ];
    for (const c of changed) if (geometryKey(base) === geometryKey(sanitize({ ...base, ...c }))) fail(`geometryKey ignores ${Object.keys(c)[0]}`);
    // Real proof: a hollow tile must be lighter than a solid one.
    const shape = { cellsX: 6, cellsY: 6, borderLeft: 0, borderRight: 0, borderFront: 0, borderBack: 0, width: 57, depth: 57,
      edges: { left: 'plain', right: 'plain', front: 'plain', back: 'plain' } } as const;
    const vs = buildTile(wasm, { ...shape, edges: { ...shape.edges } }, sanitize({ ...base, shell: 'solid' })).volume;
    const vh = buildTile(wasm, { ...shape, edges: { ...shape.edges } }, base).volume;
    console.log(`hollow vs solid volume: ${(vh / vs * 100).toFixed(0)}%`);
    if (!(vh < vs * 0.6)) fail('hollow tile is not hollow');
  }

  // Filament estimate vs real PrusaSlicer results on a 95 mm test tile
  // (PETG, 0.2 mm layers, 2 walls, 15% gyroid, 5 top / 3 bottom).
  const test = { cellsX: 10, cellsY: 10, borderLeft: 0, borderRight: 0, borderFront: 0, borderBack: 0, width: 95, depth: 95,
    edges: { left: 'plain', right: 'plain', front: 'plain', back: 'plain' } } as const;
  const sliced: [string, Partial<BaseplateParams>, number][] = [
    ['solid 8 mm', { shell: 'solid' }, 39.46],
    ['solid 6 mm', { shell: 'solid', thickness: 6 }, 32.39],
    ['light', { shell: 'hollow', shellSkin: 1.0, shellWall: 0.84, shellRibEvery: 2 }, 29.53],
    ['extra light', { shell: 'hollow', shellSkin: 0.8, shellWall: 0.84, shellRibEvery: 3 }, 27.39],
    ['light 6 mm', { shell: 'hollow', thickness: 6, shellSkin: 1.0, shellWall: 0.84, shellRibEvery: 2 }, 24.12],
  ];
  for (const [name, over, grams] of sliced) {
    const est = tileGrams({ ...test, edges: { ...test.edges } }, sanitize({ ...DEFAULT_PARAMS, connector: 'none', ...over }));
    const err = (est - grams) / grams;
    console.log(`estimate ${name}: ${est.toFixed(1)} g vs sliced ${grams} g (${(err * 100).toFixed(1)}%)`);
    if (Math.abs(err) > 0.06) fail(`filament estimate for ${name} off by ${(err * 100).toFixed(1)}%`);
  }

  // Full geometry: build real drawers and make sure neighbouring tiles
  // interlock without overlapping.
  const geomCases: [string, Partial<BaseplateParams>][] = [
    ['default', {}],
    ['hollow', { shell: 'hollow', drawerWidth: 600, drawerDepth: 400 }],
    ['balanced', { layoutMode: 'balanced' }],
    ['edges left/front', { edgeSideX: 'left', edgeSideY: 'front', drawerWidth: 600, drawerDepth: 400 }],
  ];
  for (const [name, over] of geomCases) {
    for (const connector of connectors) {
      const p = sanitize({ ...DEFAULT_PARAMS, ...over, connector });
      const layout = computeLayout(p);
      const t0 = performance.now();
      const meshes = new Map<string, MeshData>();
      for (const t of layout.types) meshes.set(t.key, buildTile(wasm, t.shape, p));
      const placed: { col: number; row: number; m: ReturnType<typeof toManifold> }[] = [];
      for (const t of layout.types) {
        const mesh = meshes.get(t.key)!;
        for (const pl of t.placements) {
          const m = toManifold(wasm, mesh, pl.x, pl.y, pl.rotated, t.shape.width, t.shape.depth);
          if (m.status() !== 'NoError') fail(`${name}/${connector}: tile ${t.id} not manifold (${m.status()})`);
          placed.push({ col: pl.col, row: pl.row, m });
        }
      }
      let overlaps = 0;
      for (const a of placed) {
        for (const b of placed) {
          if (Math.abs(a.col - b.col) + Math.abs(a.row - b.row) !== 1 || b.col < a.col || b.row < a.row) continue;
          const v = a.m.intersect(b.m).volume();
          if (v > 0.01) {
            overlaps++;
            fail(`${name}/${connector}: tiles (${a.col},${a.row}) and (${b.col},${b.row}) overlap by ${v.toFixed(3)} mm³`);
          }
        }
      }
      // Tabs must actually reach into the neighbour.
      if (connector === 'dovetail' || connector === 'round') {
        for (const t of layout.types) {
          const m = meshes.get(t.key)!;
          let maxX = -Infinity;
          let minX = Infinity;
          for (let i = 0; i < m.positions.length; i += 3) {
            maxX = Math.max(maxX, m.positions[i]);
            minX = Math.min(minX, m.positions[i]);
          }
          const L = tabLength(connector);
          if (t.shape.edges.right === 'male' && Math.abs(maxX - (t.shape.width + L)) > 0.01) fail(`${name}/${connector}: ${t.id} right tab reaches ${maxX}`);
          if (t.shape.edges.left === 'male' && Math.abs(minX + L) > 0.01) fail(`${name}/${connector}: ${t.id} left tab reaches ${minX}`);
        }
      }
      if (connector === 'clip' && !(buildClip(wasm, p).volume > 0)) fail('clip has no volume');
      // The quick preview outline must match the exact geometry's footprint.
      for (const t of p.shell === 'solid' ? layout.types : []) {
        const pts = tileOutline(t.shape, p);
        let area = 0;
        for (let i = 0; i < pts.length; i++) {
          const [x1, y1] = pts[i];
          const [x2, y2] = pts[(i + 1) % pts.length];
          area += x1 * y2 - x2 * y1;
        }
        area /= 2;
        const m = meshes.get(t.key)!;
        const mesh = new wasm.Mesh({ numProp: 3, vertProperties: m.positions, triVerts: m.indices });
        mesh.merge();
        const man = new wasm.Manifold(mesh);
        const sec = man.slice(p.thickness / 2);
        const holeArea = t.shape.cellsX * t.shape.cellsY * Math.PI * (p.holeDiameter / 2) ** 2;
        const exact = sec.area() + holeArea * 0.995; // 24-gon holes are ~0.5% smaller than circles
        if (area <= 0) fail(`${name}/${connector}: preview outline of ${t.id} is not counter-clockwise`);
        if (Math.abs(area - exact) > Math.max(2, exact * 0.001)) fail(`${name}/${connector}: preview outline of ${t.id} area ${area.toFixed(1)} vs exact ${exact.toFixed(1)}`);
        sec.delete();
        man.delete();
      }
      const ms = performance.now() - t0;
      const tris = [...meshes.values()].reduce((a, m) => a + m.triangles, 0);
      console.log(`geometry ${name}/${connector}: ${layout.types.length} meshes, ${tris} tris, ${placed.length} tiles, ${overlaps} overlaps, ${ms.toFixed(0)} ms`);
      placed.forEach((x) => x.m.delete());
    }
  }

  console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll checks passed');
  process.exit(failures ? 1 : 0);
}

main();
