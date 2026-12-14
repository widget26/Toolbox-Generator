import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Controls } from './components/Controls';
import { TileList } from './components/TileList';
import { computeLayout } from './lib/layout';
import { DEFAULT_PARAMS, sanitize, type BaseplateParams } from './lib/params';
import { useExporter } from './useExporter';

// three.js is the heaviest dependency, so the viewer loads in its own chunk
// while the controls and tile list render straight away.
const Viewer = lazy(() => import('./components/Viewer'));

const STORAGE_KEY = 'toolgrid-generator:baseplate:v2';

function loadParams(): BaseplateParams {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return sanitize(JSON.parse(raw));
  } catch {
    /* storage unavailable */
  }
  return DEFAULT_PARAMS;
}

export default function App() {
  const [params, setParams] = useState<BaseplateParams>(loadParams);
  const [selected, setSelected] = useState<string | null>(null);
  // The layout is plain arithmetic, so it's recomputed instantly on every change.
  const layout = useMemo(() => computeLayout(params), [params]);
  const exporter = useExporter(params);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
    } catch {
      /* storage unavailable */
    }
  }, [params]);

  const update = useCallback((p: Partial<BaseplateParams>) => setParams((prev) => sanitize({ ...prev, ...p })), []);

  return (
    <div className="app">
      <aside className="sidebar">
        <header className="brand">
          <img src="/favicon.svg" alt="" />
          <div>
            <h1>Toolgrid Generator</h1>
            <div className="muted small">Baseplates · rail designer coming next</div>
          </div>
        </header>
        <Controls params={params} onChange={update} />
      </aside>
      <main className="main">
        <div className="viewer">
          <Suspense fallback={<div className="viewer-loading">Loading 3D view…</div>}>
            <Viewer layout={layout} params={params} selected={selected} onSelect={setSelected} exact={exporter.exact} />
          </Suspense>
          <div className="legend">
            <span className="legend-swatch" /> Front of drawer · drag to orbit · right-drag to pan · scroll to zoom · click a tile
          </div>
        </div>
        <TileList layout={layout} params={params} exporter={exporter} selected={selected} onSelect={setSelected} />
      </main>
    </div>
  );
}
