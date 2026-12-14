import type { Layout } from '../lib/layout';
import type { MeshData } from '../lib/baseplate';
import { build3mf, buildStl, downloadBytes, type ExportPart } from '../lib/export';

interface Props {
  layout: Layout | null;
  meshes: Record<string, MeshData>;
  busy: boolean;
  error: string | null;
  selected: string | null;
  onSelect: (key: string | null) => void;
}

const fmt = (v: number) => (Math.round(v * 100) / 100).toString();

export function TileList({ layout, meshes, busy, error, selected, onSelect }: Props) {
  if (error) return <div className="panel error">{error}</div>;
  if (!layout?.ok) return <div className="panel muted">Working out the layout…</div>;

  const ready = layout.types.every((t) => meshes[t.key]);

  const partFor = (key: string, offset?: [number, number, number]): ExportPart | null => {
    const t = layout.types.find((x) => x.key === key);
    const m = meshes[key];
    if (!t || !m) return null;
    return { name: `Tile ${t.id} - print ${t.placements.length}x`, positions: m.positions, indices: m.indices, offset };
  };

  const exportAll = () => {
    let x = 0;
    const parts: ExportPart[] = [];
    for (const t of layout.types) {
      const p = partFor(t.key, [x, 0, 0]);
      if (p) parts.push(p);
      x += t.shape.width + 10;
    }
    downloadBytes(build3mf(parts), 'toolgrid-baseplates.3mf', 'model/3mf');
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <div className="big">
            {layout.tileCount} tiles · {layout.types.length} unique
          </div>
          <div className="muted small">
            {layout.x.totalCells} × {layout.y.totalCells} holes · {fmt(layout.x.border)} mm edge border
          </div>
        </div>
        <button className="primary" disabled={!ready} onClick={exportAll}>
          {ready ? 'Download 3MF' : busy ? 'Building…' : 'Download 3MF'}
        </button>
      </div>

      <table className="tiles">
        <thead>
          <tr>
            <th>Tile</th>
            <th>Print</th>
            <th>Size (mm)</th>
            <th>Holes</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {layout.types.map((t) => (
            <tr key={t.key} className={selected === t.key ? 'sel' : ''} onClick={() => onSelect(selected === t.key ? null : t.key)}>
              <td>
                <span className="tag">{t.id}</span>
              </td>
              <td>×{t.placements.length}</td>
              <td>
                {fmt(t.shape.width)} × {fmt(t.shape.depth)}
              </td>
              <td>
                {t.shape.cellsX} × {t.shape.cellsY}
              </td>
              <td>
                <button
                  className="ghost"
                  disabled={!meshes[t.key]}
                  onClick={(e) => {
                    e.stopPropagation();
                    const p = partFor(t.key);
                    if (p) downloadBytes(buildStl(p), `toolgrid-tile-${t.id}.stl`, 'model/stl');
                  }}
                >
                  STL
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted small">
        Tiles marked with the same letter are identical; some sit rotated 180° in the drawer. The 3MF holds one of each, named with how many to print.
      </p>
    </div>
  );
}
