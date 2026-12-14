/// <reference lib="webworker" />
import Module, { type ManifoldToplevel } from 'manifold-3d';
import wasmUrl from 'manifold-3d/manifold.wasm?url';
import { computeLayout, type Layout } from '../lib/layout';
import { buildClip, buildTile, type MeshData } from '../lib/baseplate';
import type { BaseplateParams } from '../lib/params';

export interface GenerateRequest {
  id: number;
  params: BaseplateParams;
}

export type GenerateResponse =
  | { id: number; kind: 'layout'; layout: Layout }
  | { id: number; kind: 'tile'; typeKey: string; mesh: MeshData }
  | { id: number; kind: 'clip'; mesh: MeshData }
  | { id: number; kind: 'done' }
  | { id: number; kind: 'error'; message: string };

let wasmPromise: Promise<ManifoldToplevel> | null = null;
function getWasm() {
  if (!wasmPromise) {
    wasmPromise = Module({ locateFile: () => wasmUrl }).then((m) => {
      m.setup();
      return m;
    });
  }
  return wasmPromise;
}

// Meshes only depend on the tile shape and the hole/plate settings, so
// changing the drawer size reuses most of them.
const cache = new Map<string, MeshData>();
let latest = 0;

self.onmessage = async (e: MessageEvent<GenerateRequest>) => {
  const { id, params } = e.data;
  latest = id;
  const post = (msg: GenerateResponse) => (self as unknown as Worker).postMessage(msg);
  try {
    const layout = computeLayout(params);
    post({ id, kind: 'layout', layout });
    if (!layout.ok) return post({ id, kind: 'done' });

    const wasm = await getWasm();
    const geomKey = [
      params.pitch,
      params.holeDiameter,
      params.holeChamfer,
      params.thickness,
      params.seamGap,
      params.connector,
      params.connectorEvery,
      params.connectorFit,
    ].join('|');
    for (const t of layout.types) {
      if (id !== latest) return; // a newer request arrived; stop early
      const key = `${geomKey}#${t.key}`;
      let mesh = cache.get(key);
      if (!mesh) {
        mesh = buildTile(wasm, t.shape, params);
        if (cache.size > 40) cache.clear();
        cache.set(key, mesh);
      }
      // Send copies so the cached buffers stay usable for later requests.
      post({ id, kind: 'tile', typeKey: t.key, mesh: { ...mesh, positions: mesh.positions.slice(), indices: mesh.indices.slice() } });
      // Yield so a newer request can be picked up between tiles.
      await new Promise((r) => setTimeout(r, 0));
    }
    if (params.connector === 'clip' && id === latest) post({ id, kind: 'clip', mesh: buildClip(wasm, params) });
    post({ id, kind: 'done' });
  } catch (err) {
    post({ id, kind: 'error', message: err instanceof Error ? err.message : String(err) });
  }
};
