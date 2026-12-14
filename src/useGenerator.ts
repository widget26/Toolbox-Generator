import { useEffect, useRef, useState } from 'react';
import type { Layout } from './lib/layout';
import type { MeshData } from './lib/baseplate';
import type { BaseplateParams } from './lib/params';
import type { GenerateRequest, GenerateResponse } from './workers/geometry.worker';

export interface GeneratorState {
  layout: Layout | null;
  meshes: Record<string, MeshData>;
  clip: MeshData | null;
  busy: boolean;
  error: string | null;
}

/** Runs layout + mesh generation in a web worker, debounced, so typing stays smooth. */
export function useGenerator(params: BaseplateParams, delay = 250): GeneratorState {
  const workerRef = useRef<Worker | null>(null);
  const reqId = useRef(0);
  const [state, setState] = useState<GeneratorState>({ layout: null, meshes: {}, clip: null, busy: true, error: null });

  useEffect(() => {
    const worker = new Worker(new URL('./workers/geometry.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onmessage = (e: MessageEvent<GenerateResponse>) => {
      const msg = e.data;
      if (msg.id !== reqId.current) return;
      setState((s) => {
        switch (msg.kind) {
          case 'layout':
            return { layout: msg.layout, meshes: {}, clip: null, busy: msg.layout.ok, error: msg.layout.ok ? null : msg.layout.error ?? 'Invalid layout' };
          case 'tile':
            return { ...s, meshes: { ...s.meshes, [msg.typeKey]: msg.mesh } };
          case 'clip':
            return { ...s, clip: msg.mesh };
          case 'done':
            return { ...s, busy: false };
          case 'error':
            return { ...s, busy: false, error: msg.message };
        }
      });
    };
    return () => worker.terminate();
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const id = ++reqId.current;
      setState((s) => ({ ...s, busy: true }));
      workerRef.current?.postMessage({ id, params } satisfies GenerateRequest);
    }, delay);
    return () => clearTimeout(t);
  }, [params, delay]);

  return state;
}
