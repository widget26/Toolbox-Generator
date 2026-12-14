import { useCallback, useEffect, useState } from 'react';
import { Controls } from './components/Controls';
import { Viewer } from './components/Viewer';
import { TileList } from './components/TileList';
import { DEFAULT_PARAMS, sanitize, type BaseplateParams } from './lib/params';
import { useGenerator } from './useGenerator';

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
  const gen = useGenerator(params);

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
          <Viewer layout={gen.layout} meshes={gen.meshes} params={params} selected={selected} onSelect={setSelected} />
          {gen.busy && <div className="busy">Building tiles…</div>}
          <div className="legend">
            <span className="legend-swatch" /> Front of drawer · drag to orbit, scroll to zoom, click a tile
          </div>
        </div>
        <TileList layout={gen.layout} meshes={gen.meshes} clip={gen.clip} params={params} busy={gen.busy} error={gen.error} selected={selected} onSelect={setSelected} />
      </main>
    </div>
  );
}
