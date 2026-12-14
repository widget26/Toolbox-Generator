import type { Layout } from '../lib/layout';
import type { MeshData } from '../lib/baseplate';
import type { BaseplateParams } from '../lib/params';
import { build3mf, buildStl, downloadBytes, type ExportPart } from '../lib/export';
import { formatLength, unitLabel } from '../lib/units';

interface Props {
  layout: Layout | null;
  meshes: Record<string, MeshData>;
  clip: MeshData | null;
  params: BaseplateParams;
  busy: boolean;
  error: string | null;
  selected: string | null;
  onSelect: (key: string | null) => void;
}

export function TileList({ layout, meshes, clip, params, busy, error, selected, onSelect }: Props) {
  if (error) return <div className="panel error">{error}</div>;
  if (!layout?.ok) return <div className="panel muted">Working out the layout…</div>;

  const u = params.units;
  const needClip = params.connector === 'clip' && layout.clipCount > 0;
  const ready = layout.types.every((t) => meshes[t.key]) && (!needClip || clip);
  const fmt = (mm: number) => formatLength(mm, u, u === 'in' ? 2 : 1);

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
      x += t.shape.width + 15;
    }
    if (needClip && clip) parts.push({ name: `Clip - print ${layout.clipCount}x`, positions: clip.positions, indices: clip.indices, offset: [x, 0, 0] });
    downloadBytes(build3mf(parts), 'toolgrid-baseplates.3mf', 'model/3mf');
  };

  const leftover = Math.max(layout.x.leftover, layout.y.leftover);

  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <div className="big">
            {layout.tileCount} tiles to print · {layout.types.length} different
            {needClip && ` · ${layout.clipCount} clips`}
          </div>
          <div className="muted small">
            {layout.x.totalCells} × {layout.y.totalCells} holes
            {leftover > 0 && ` · ${fmt(leftover)} ${unitLabel(u)} extra gap at the edge-piece wall`}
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
            <th>Size ({unitLabel(u)})</th>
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
              <td>{t.shape.cellsX * t.shape.cellsY ? `${t.shape.cellsX} × ${t.shape.cellsY}` : 'filler'}</td>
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
          {needClip && (
            <tr>
              <td>
                <span className="tag">clip</span>
              </td>
              <td>×{layout.clipCount}</td>
              <td colSpan={2} className="muted">
                Push into the pockets under each seam
              </td>
              <td>
                <button
                  className="ghost"
                  disabled={!clip}
                  onClick={() => clip && downloadBytes(buildStl({ name: 'Clip', positions: clip.positions, indices: clip.indices }), 'toolgrid-clip.stl', 'model/stl')}
                >
                  STL
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <p className="muted small">
        Tiles with the same letter are identical; some sit turned around in the drawer. The 3MF has one of each, named with how many to print. Sizes don't include tabs.
      </p>
    </div>
  );
}
