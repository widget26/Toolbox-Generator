import { useEffect, useMemo } from 'react';
import { Canvas } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { Layout } from '../lib/layout';
import type { MeshData } from '../lib/baseplate';
import type { BaseplateParams } from '../lib/params';

interface Props {
  layout: Layout | null;
  meshes: Record<string, MeshData>;
  params: BaseplateParams;
  selected: string | null;
  onSelect: (key: string | null) => void;
}

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

function useGeometries(meshes: Record<string, MeshData>) {
  const geoms = useMemo(() => {
    const out: Record<string, THREE.BufferGeometry> = {};
    for (const [k, m] of Object.entries(meshes)) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
      g.setIndex(new THREE.BufferAttribute(m.indices, 1));
      g.computeBoundingSphere();
      out[k] = g;
    }
    return out;
  }, [meshes]);
  useEffect(() => () => Object.values(geoms).forEach((g) => g.dispose()), [geoms]);
  return geoms;
}

const BASE = new THREE.Color('#2b2a33');
const ALT = new THREE.Color('#34333d');
const ACCENT = new THREE.Color('#8b7cf6');

export function Viewer({ layout, meshes, params, selected, onSelect }: Props) {
  const geoms = useGeometries(meshes);
  const W = params.drawerWidth;
  const D = params.drawerDepth;
  const span = Math.max(W, D);

  const drawerOutline = useMemo(() => {
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(W, 0, 0),
      new THREE.Vector3(W, D, 0),
      new THREE.Vector3(0, D, 0),
      new THREE.Vector3(0, 0, 0),
    ];
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [W, D]);

  return (
    <Canvas
      camera={{ position: [W / 2, -D * 0.55, span * 0.95], fov: 40, near: 1, far: span * 10 }}
      onPointerMissed={() => onSelect(null)}
      dpr={[1, 2]}
    >
      <color attach="background" args={['#15141a']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[W * 0.3, -D, span]} intensity={1.6} />
      <directionalLight position={[W, D * 2, span * 0.5]} intensity={0.4} />
      <OrbitControls target={[W / 2, D / 2, 0]} makeDefault maxPolarAngle={Math.PI / 2.05} />

      <lineLoop geometry={drawerOutline}>
        <lineBasicMaterial color="#6b6878" />
      </lineLoop>
      {/* Front edge of the drawer, highlighted */}
      <mesh position={[W / 2, -3, 0.5]}>
        <boxGeometry args={[W, 2, 1]} />
        <meshBasicMaterial color="#8b7cf6" />
      </mesh>

      {layout?.ok &&
        layout.types.map((t) => {
          const g = geoms[t.key];
          const isSel = selected === t.key;
          return t.placements.map((pl, i) => {
            const { width: w, depth: d } = t.shape;
            const color = isSel ? ACCENT : (pl.col + pl.row) % 2 ? ALT : BASE;
            return (
              <group
                key={`${t.key}-${i}`}
                position={[pl.x + w / 2, pl.y + d / 2, 0]}
                rotation={[0, 0, pl.rotated ? Math.PI : 0]}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelect(isSel ? null : t.key);
                }}
              >
                {g ? (
                  <mesh geometry={g} position={[-w / 2, -d / 2, 0]}>
                    <meshStandardMaterial color={color} flatShading roughness={0.65} metalness={0.05} />
                  </mesh>
                ) : (
                  <mesh position={[0, 0, params.thickness / 2]}>
                    <boxGeometry args={[w - 1, d - 1, params.thickness]} />
                    <meshStandardMaterial color="#3a3846" transparent opacity={0.5} />
                  </mesh>
                )}
                <Html position={[0, 0, params.thickness + 1]} center zIndexRange={[10, 0]}>
                  <div className={`tile-tag ${isSel ? 'sel' : ''}`}>{t.id}</div>
                </Html>
              </group>
            );
          });
        })}
    </Canvas>
  );
}
