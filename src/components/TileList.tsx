import { useState } from 'react';
import type { Layout } from '../lib/layout';
import type { BaseplateParams } from '../lib/params';
import { build3mf, buildStl, downloadBytes, type ExportPart } from '../lib/export';
import { formatLength, unitLabel } from '../lib/units';
import { layoutGrams, tileGrams } from '../lib/estimate';
import { printSettings } from '../lib/printSettings';
import type { ExportMeshes, ExportStatus } from '../useExporter';

interface Props {
  layout: Layout;
  params: BaseplateParams;
  exporter: { status: ExportStatus; getMeshes: () => Promise<ExportMeshes> };
  selected: string | null;
  onSelect: (key: string | null) => void;
}

export function TileList({ layout, params, exporter, selected, onSelect }: Props) {
  const [waiting, setWaiting] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [embed, setEmbed] = useState(true);
  if (!layout.ok) return <div className="panel error">{layout.error}</div>;

  const u = params.units;
  const needClip = params.connector === 'clip' && layout.clipCount > 0;
  const fmt = (mm: number) => formatLength(mm, u, u === 'in' ? 2 : 1);
  const { status } = exporter;
  const settings = printSettings(params);

  /** Get exact meshes (usually already built in the background), then save. */
  const run = async (what: string, save: (m: ExportMeshes) => void) => {
    setWaiting(what);
    setExportError(null);
    try {
      save(await exporter.getMeshes());
    } catch (e) {
      setExportError(e instanceof Error ? e.message : String(e));
    } finally {
      setWaiting(null);
    }
  };

  const exportAll = () =>
    run('all', ({ meshes, clip }) => {
      let x = 0;
      const parts: ExportPart[] = [];
      for (const t of layout.types) {
        const m = meshes[t.key];
        if (m) parts.push({ name: `Tile ${t.id} - print ${t.placements.length}x`, positions: m.positions, indices: m.indices, offset: [x, 0, 0] });
        x += t.shape.width + 15;
      }
      if (needClip && clip) parts.push({ name: `Clip - print ${layout.clipCount}x`, positions: clip.positions, indices: clip.indices, offset: [x, 0, 0] });
      downloadBytes(build3mf(parts, embed ? settings : undefined), 'toolgrid-baseplates.3mf', 'model/3mf');
    });

  const exportOne = (key: string, id: string) =>
    run(key, ({ meshes }) => {
      const m = meshes[key];
      if (m) downloadBytes(buildStl({ name: `Tile ${id}`, positions: m.positions, indices: m.indices }), `toolgrid-tile-${id}.stl`, 'model/stl');
    });

  const exportClip = () =>
    run('clip', ({ clip }) => {
      if (clip) downloadBytes(buildStl({ name: 'Clip', positions: clip.positions, indices: clip.indices }), 'toolgrid-clip.stl', 'model/stl');
    });

  const progress = status.total ? ` ${Math.min(status.done + 1, status.total)}/${status.total}` : '';
  const mainLabel = waiting === 'all' ? `Preparing…${progress}` : 'Download 3MF';
  const leftover = Math.max(layout.x.leftover, layout.y.leftover);

  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <div className="big">
            {layout.tileCount} tiles to print · {layout.types.length} different
            {needClip && ` · ${layout.clipCount} clips`}
            {` · ≈ ${(layoutGrams(layout, params) / 1000).toFixed(2)} kg PETG`}
          </div>
          <div className="muted small">
            {layout.x.totalCells} × {layout.y.totalCells} holes
            {leftover > 0 && ` · ${fmt(leftover)} ${unitLabel(u)} extra gap at the edge-piece wall`}
            {' · '}
            <span className={status.ready ? 'ok' : ''}>{status.ready ? 'print files ready' : status.building ? `preparing print files${progress}` : 'print files build when you stop editing'}</span>
          </div>
          {(exportError || status.error) && <div className="error small">{exportError || status.error}</div>}
        </div>
        <button className="primary" disabled={waiting !== null} onClick={exportAll}>
          {mainLabel}
        </button>
      </div>

      <table className="tiles">
        <thead>
          <tr>
            <th>Tile</th>
            <th>Print</th>
            <th>Size ({unitLabel(u)})</th>
            <th>Holes</th>
            <th title="Estimate per tile: PETG, 2 walls, 15% infill">Filament</th>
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
              <td>≈ {Math.round(tileGrams(t.shape, params))} g</td>
              <td>
                <button
                  className="ghost"
                  disabled={waiting !== null}
                  onClick={(e) => {
                    e.stopPropagation();
                    exportOne(t.key, t.id);
                  }}
                >
                  {waiting === t.key ? '…' : 'STL'}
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
              <td colSpan={3} className="muted">
                Push into the pockets under each seam
              </td>
              <td>
                <button className="ghost" disabled={waiting !== null} onClick={exportClip}>
                  {waiting === 'clip' ? '…' : 'STL'}
                </button>
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <details className="print-settings">
        <summary>Recommended print settings</summary>
        <label className="check embed">
          <input type="checkbox" checked={embed} onChange={(e) => setEmbed(e.target.checked)} />
          Build these into the 3MF (Bambu Studio, OrcaSlicer, PrusaSlicer). They show up as per-object settings you can still change.
        </label>
        <table className="settings">
          <tbody>
            {settings.tips.map((t) => (
              <tr key={t.label}>
                <td>{t.label}</td>
                <td className="val">{t.value}</td>
                <td className="muted">{t.why}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted small">The STL downloads don't carry settings; set these by hand for those.</p>
      </details>
      <p className="muted small">
        Tiles with the same letter are identical; some sit turned around in the drawer. The 3MF has one of each, named with how many to print. Sizes don't include tabs. Filament is an estimate for PETG with 2 walls and 15% infill.
      </p>
    </div>
  );
}
