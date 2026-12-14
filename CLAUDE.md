# Notes for Claude

- Vite + React + TypeScript, deployed on Vercel from `main`. No backend.
- Geometry: manifold-3d (WASM) in `src/workers/geometry.worker.ts`. Always `.delete()` intermediate Manifolds.
- Speed rules: the 3D preview never waits on WASM. `src/lib/preview.ts` makes a 2D outline (tabs/sockets) that `src/viewer/scene.ts` extrudes, with holes as one InstancedMesh. Exact meshes are only for export and are built in the background by `useExporter` after edits settle.
- The viewer is plain three.js (no react-three-fiber), lazy-loaded, render-on-demand, OrbitControls without damping. Keep it that way: don't add a continuous render loop.
- Units are millimetres everywhere. Z is up; tiles print top-up with origin at the front-left bottom corner.
- Toolgrid standard: 9.5 mm pitch, 4.0 mm holes. Official boards are 9.5 mm thick.
- Keep `src/lib/layout.ts` pure (no WASM, no DOM) so `npm run check` can run it in Node.
- Inputs can be shown in inches (`units`), but params are always stored in mm. Use `LengthField` for any length input.
- `npm run check` builds real layouts for every connector type and fails if neighbouring tiles overlap, a tile doesn't fit the bed, or the hole grid breaks across a seam.
- Run `npm run build` and `npm run check` before committing.
- Plate styles: `solid` (slicer infill) or `hollow` (skin + tubes + ribs + frame, thin walls printed without infill). Presets Light/Extra light in `SHELL_PRESETS`. `src/lib/estimate.ts` predicts grams; it's calibrated against PrusaSlicer and `npm run check` fails if it drifts >6% from the measured test tiles. An open-grid style was tried and dropped: it printed slower than solid.
- Print settings: `src/lib/printSettings.ts` gives tips for the UI and per-object overrides. `build3mf` writes them to `Metadata/model_settings.config` (Bambu Studio/OrcaSlicer read object metadata via set_deserialize) and `Metadata/Slic3r_PE_model.config` (PrusaSlicer; verified with the CLI that embedded settings override the active profile).
- Once exact meshes are built, the viewer swaps them in so the underside is real.
- Current goal: baseplate generator fully working before starting the rail designer.
- Planned next: socket rail / chip designer (dock keys on the grid, keyhole slide-lock rails, O-ring posts, multi-color 3MF labels).
