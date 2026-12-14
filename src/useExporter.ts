import { useCallback, useEffect, useRef, useState } from 'react';
import type { MeshData } from './lib/baseplate';
import type { BaseplateParams } from './lib/params';
import type { GenerateRequest, GenerateResponse } from './workers/geometry.worker';

export interface ExportMeshes {
  meshes: Record<string, MeshData>;
  clip: MeshData | null;
}

export interface ExportStatus {
  /** Exact print geometry for the current settings is ready. */
  ready: boolean;
  building: boolean;
  done: number;
  total: number;
  error: string | null;
}

interface Job {
  id: number;
  meshes: Record<string, MeshData>;
  clip: MeshData | null;
  total: number;
  finished: boolean;
  waiters: { resolve: (m: ExportMeshes) => void; reject: (e: Error) => void }[];
}

/**
 * Builds the exact print geometry (manifold CSG) in a web worker, away from
 * the page's startup path. The worker and its WASM only load once the page is
 * idle, and meshes are built in the background a moment after settings stop
 * changing, so downloads are usually instant.
 */
export function useExporter(params: BaseplateParams, settleMs = 900) {
  const worker = useRef<Worker | null>(null);
  const job = useRef<Job | null>(null);
  const nextId = useRef(0);
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const [status, setStatus] = useState<ExportStatus>({ ready: false, building: false, done: 0, total: 0, error: null });
  // Exact meshes for the current settings, once built (the viewer shows them too).
  const [exact, setExact] = useState<ExportMeshes | null>(null);

  const getWorker = useCallback(() => {
    if (worker.current) return worker.current;
    const w = new Worker(new URL('./workers/geometry.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = (e: MessageEvent<GenerateResponse>) => {
      const msg = e.data;
      const j = job.current;
      if (!j || msg.id !== j.id) return;
      switch (msg.kind) {
        case 'layout':
          j.total = msg.layout.ok ? msg.layout.types.length : 0;
          setStatus({ ready: false, building: true, done: 0, total: j.total, error: msg.layout.ok ? null : msg.layout.error ?? 'Invalid layout' });
          break;
        case 'tile':
          j.meshes[msg.typeKey] = msg.mesh;
          setStatus((s) => ({ ...s, done: Object.keys(j.meshes).length }));
          break;
        case 'clip':
          j.clip = msg.mesh;
          break;
        case 'done':
          j.finished = true;
          setStatus((s) => ({ ...s, ready: true, building: false, done: j.total }));
          setExact({ meshes: j.meshes, clip: j.clip });
          j.waiters.forEach((wt) => wt.resolve({ meshes: j.meshes, clip: j.clip }));
          j.waiters = [];
          break;
        case 'error':
          setStatus((s) => ({ ...s, building: false, error: msg.message }));
          j.waiters.forEach((wt) => wt.reject(new Error(msg.message)));
          j.waiters = [];
          break;
      }
    };
    worker.current = w;
    return w;
  }, []);

  const start = useCallback(() => {
    const id = ++nextId.current;
    const prev = job.current;
    job.current = { id, meshes: {}, clip: null, total: 0, finished: false, waiters: prev?.finished ? [] : prev?.waiters ?? [] };
    setStatus({ ready: false, building: true, done: 0, total: 0, error: null });
    getWorker().postMessage({ id, params: paramsRef.current } satisfies GenerateRequest);
  }, [getWorker]);

  // Settings changed: the old geometry is stale. Rebuild once things settle.
  useEffect(() => {
    if (job.current) job.current = { ...job.current, id: -1, finished: false };
    setStatus((s) => ({ ...s, ready: false }));
    setExact(null);
    const idle = (cb: () => void) =>
      typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(cb, { timeout: 2000 }) : setTimeout(cb, 200);
    let cancelled = false;
    const t = window.setTimeout(() => idle(() => !cancelled && start()), settleMs);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [params, settleMs, start]);

  /** Resolves with exact meshes for the current settings, building them now if needed. */
  const getMeshes = useCallback((): Promise<ExportMeshes> => {
    const j = job.current;
    if (j && j.id === nextId.current && j.finished) return Promise.resolve({ meshes: j.meshes, clip: j.clip });
    return new Promise((resolve, reject) => {
      if (!j || j.id !== nextId.current || j.id === -1) start();
      job.current!.waiters.push({ resolve, reject });
    });
  }, [start]);

  useEffect(() => () => worker.current?.terminate(), []);

  return { status, getMeshes, exact };
}
