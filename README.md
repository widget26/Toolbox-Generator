# Toolgrid Generator

Browser app for designing 3D-printed Toolgrid drawer layouts: baseplates sized to your drawer and printer, and (next) removable socket rails.

Everything runs in the browser — no server. Geometry is built with [manifold-3d](https://github.com/elalish/manifold) in a web worker and previewed with three.js.

## Baseplate generator

- Enter the drawer's inside size and your printer's bed size.
- The 9.5 mm hole grid is centred in the drawer. Seams fall halfway between holes, so spacing stays exact across tiles, and leftover space becomes a solid border on the outer tiles.
- Identical tiles (including 180° twins) are grouped, so you only slice each shape once.
- Export one 3MF with every unique tile, or an STL per tile.

Defaults: 9.5 mm pitch, 4.0 mm holes, 8 mm plate, 256 × 256 mm bed.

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
