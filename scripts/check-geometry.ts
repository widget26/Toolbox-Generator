// Sanity check for the layout + geometry code outside the browser.
// Run: npm run check
import Module from 'manifold-3d';
import { computeLayout } from '../src/lib/layout';
import { buildTile } from '../src/lib/baseplate';
import { DEFAULT_PARAMS, PETG_DENSITY, type BaseplateParams } from '../src/lib/params';

async function main() {
  const wasm = await Module();
  wasm.setup();

  for (const thickness of [8, 6]) {
    const p: BaseplateParams = { ...DEFAULT_PARAMS, thickness };
    const layout = computeLayout(p);
    if (!layout.ok) throw new Error(layout.error);
    console.log(`\n== ${thickness} mm == ${layout.x.spans.length} x ${layout.y.spans.length} tiles, ${layout.types.length} types, holes ${layout.x.totalCells} x ${layout.y.totalCells}, border ${layout.x.border} / ${layout.y.border}`);
    let totalVol = 0;
    for (const t of layout.types) {
      const t0 = performance.now();
      const m = buildTile(wasm, t.shape, p);
      const ms = performance.now() - t0;
      totalVol += m.volume * t.placements.length;
      const fits = t.shape.width <= p.bedWidth - 2 * p.bedMargin && t.shape.depth <= p.bedDepth - 2 * p.bedMargin;
      console.log(
        `  ${t.id} x${t.placements.length}: ${t.shape.width.toFixed(2)} x ${t.shape.depth.toFixed(2)} mm, ` +
          `${t.shape.cellsX}x${t.shape.cellsY} holes, ${m.triangles} tris, ${(m.volume / 1000).toFixed(1)} cm³, fits=${fits}, ${ms.toFixed(0)} ms`,
      );
    }
    // Every seam must keep the exact pitch: tile edges sum to the usable length.
    const sumX = layout.x.spans.reduce((a, s) => a + s.length, 0);
    const sumY = layout.y.spans.reduce((a, s) => a + s.length, 0);
    console.log(`  span sums ${sumX.toFixed(3)} / ${layout.x.usable}  ${sumY.toFixed(3)} / ${layout.y.usable}`);
    console.log(`  whole drawer modeled volume ${(totalVol / 1000).toFixed(0)} cm³ ≈ ${((totalVol / 1000) * PETG_DENSITY).toFixed(0)} g PETG at 100% fill`);
  }
}

main();
