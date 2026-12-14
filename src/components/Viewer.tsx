import { useEffect, useRef } from 'react';
import type { Layout } from '../lib/layout';
import type { BaseplateParams } from '../lib/params';
import type { ExportMeshes } from '../useExporter';
import { DrawerScene } from '../viewer/scene';

interface Props {
  layout: Layout | null;
  params: BaseplateParams;
  selected: string | null;
  onSelect: (key: string | null) => void;
  /** Exact print meshes, when built: shows the real underside. */
  exact: ExportMeshes | null;
}

export default function Viewer({ layout, params, selected, onSelect, exact }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<DrawerScene | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const selectedRef = useRef(selected);
  selectedRef.current = selected;

  useEffect(() => {
    const s = new DrawerScene(host.current!, (k) => onSelectRef.current(k));
    scene.current = s;
    return () => {
      s.dispose();
      scene.current = null;
    };
  }, []);

  // Rebuild the preview when the layout or plate geometry changes...
  useEffect(() => {
    scene.current?.update(layout, params, selectedRef.current, exact?.meshes ?? null);
  }, [layout, params, exact]);

  // ...but a selection change only recolours.
  useEffect(() => {
    scene.current?.select(selected);
  }, [selected]);

  return (
    <div className="viewer-host" ref={host}>
      <div className="view-btns">
        <button className="view-btn" onClick={() => scene.current?.resetView()}>
          Top view
        </button>
        <button className="view-btn" onClick={() => scene.current?.bottomView()}>
          Underside
        </button>
      </div>
      {params.shell !== 'solid' && !exact && <div className="view-note">Quick preview · underside detail loading…</div>}
    </div>
  );
}
