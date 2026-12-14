import { useEffect, useRef } from 'react';
import type { Layout } from '../lib/layout';
import type { BaseplateParams } from '../lib/params';
import { DrawerScene } from '../viewer/scene';

interface Props {
  layout: Layout | null;
  params: BaseplateParams;
  selected: string | null;
  onSelect: (key: string | null) => void;
}

export default function Viewer({ layout, params, selected, onSelect }: Props) {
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
    scene.current?.update(layout, params, selectedRef.current);
  }, [layout, params]);

  // ...but a selection change only recolours.
  useEffect(() => {
    scene.current?.select(selected);
  }, [selected]);

  return (
    <div className="viewer-host" ref={host}>
      <button className="view-btn" onClick={() => scene.current?.resetView()} title="Reset view">
        Reset view
      </button>
    </div>
  );
}
