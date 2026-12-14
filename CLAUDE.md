# Notes for Claude

- Vite + React + TypeScript, deployed on Vercel from `main`. No backend.
- Geometry: manifold-3d (WASM) in `src/workers/geometry.worker.ts`. Always `.delete()` intermediate Manifolds.
- Units are millimetres everywhere. Z is up; tiles print top-up with origin at the front-left bottom corner.
- Toolgrid standard: 9.5 mm pitch, 4.0 mm holes. Official boards are 9.5 mm thick.
- Keep `src/lib/layout.ts` pure (no WASM, no DOM) so `npm run check` can run it in Node.
- Inputs can be shown in inches (`units`), but params are always stored in mm. Use `LengthField` for any length input.
- `npm run check` builds real layouts for every connector type and fails if neighbouring tiles overlap, a tile doesn't fit the bed, or the hole grid breaks across a seam.
- Run `npm run build` and `npm run check` before committing.
- Current goal: baseplate generator fully working before starting the rail designer.
- Planned next: socket rail / chip designer (dock keys on the grid, keyhole slide-lock rails, O-ring posts, multi-color 3MF labels).
