# Toolgrid Generator

Browser app for designing 3D-printed Toolgrid drawer layouts: baseplates sized to your drawer and printer, and (next) removable socket rails.

Everything runs in the browser — no server. Geometry is built with [manifold-3d](https://github.com/elalish/manifold) in a web worker and previewed with three.js.

## Baseplate generator

The basics are three choices: drawer inside size (mm or inches, fractions OK), printer, and how tiles connect.

- **Layout:** every tile is the biggest the bed allows. Odd-sized edge pieces go along one side and one end only (right/back by default). An "even split" mode is under Advanced.
- **Hole grid:** locked to the Toolgrid standard (9.5 mm spacing, 4.0 mm holes). It stays exact across every seam. Unlock it under Advanced.
- **Connectors:** none, dovetail, round (jigsaw), or clip (pockets underneath plus separate dog-bone clips). Tabs point toward the edge pieces, so every full tile comes out identical.
- **Export:** one 3MF with each unique tile (named with how many to print, plus clips), or an STL per tile.

## Running locally

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # production build in dist/
npm run check    # layout + geometry sanity check in Node
```

## Layout

```
src/
  lib/params.ts        settings + defaults
  lib/layout.ts        drawer → tiles split (pure, testable)
  lib/baseplate.ts     tile geometry (manifold-3d)
  lib/export.ts        3MF / STL writers
  workers/             geometry runs off the main thread
  components/          Controls, Viewer, TileList
scripts/check-geometry.ts
```
