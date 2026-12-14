import {
  AmbientLight,
  BoxGeometry,
  CircleGeometry,
  Color,
  DirectionalLight,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Line,
  LineBasicMaterial,
  BufferAttribute,
  BufferGeometry,
  Float32BufferAttribute,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  MOUSE,
  Object3D,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Shape,
  TOUCH,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Layout } from '../lib/layout';
import type { MeshData } from '../lib/baseplate';
import type { BaseplateParams } from '../lib/params';
import { drawerHoles, tileOutline } from '../lib/preview';

const COLORS = {
  background: new Color('#15141a'),
  tileA: new Color('#3b3a45'),
  tileB: new Color('#43424e'),
  selected: new Color('#8b7cf6'),
  hole: new Color('#0c0b10'),
  seam: new Color('#4a4856'),
  front: new Color('#8b7cf6'),
};

interface TileView {
  key: string;
  mesh: Mesh;
  label: HTMLDivElement;
  centre: Vector3;
  baseColor: Color;
}

/**
 * The drawer preview. Plain three.js (no React renderer) and render-on-demand:
 * a frame is drawn only when the camera moves or the data changes, so
 * orbiting stays crisp and the page is idle otherwise.
 */
export class DrawerScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(40, 1, 1, 20000);
  private controls: OrbitControls;
  private content = new Group();
  private labelLayer: HTMLDivElement;
  private tiles: TileView[] = [];
  private framePending = false;
  private resizeObs: ResizeObserver;
  private drawerKey = '';
  private selected: string | null = null;
  private disposables: { dispose(): void }[] = [];
  private raycaster = new Raycaster();
  private downAt: Vector2 | null = null;
  private tmp = new Vector3();

  constructor(
    private container: HTMLElement,
    private onSelect: (key: string | null) => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setClearColor(COLORS.background);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';

    this.labelLayer = document.createElement('div');
    this.labelLayer.className = 'label-layer';
    container.appendChild(this.labelLayer);

    this.camera.up.set(0, 0, 1);
    this.scene.add(this.content);
    this.scene.add(new AmbientLight(0xffffff, 1.4));
    const key = new DirectionalLight(0xffffff, 2.2);
    key.position.set(0.3, -1, 1.2);
    this.scene.add(key);
    const fill = new DirectionalLight(0xffffff, 0.5);
    fill.position.set(1, 1.5, 0.6);
    this.scene.add(fill);
    const under = new DirectionalLight(0xffffff, 2.0);
    under.position.set(-0.3, -0.8, -1);
    this.scene.add(under);

    // Direct, undamped controls: the view stops the moment you stop moving.
    const c = new OrbitControls(this.camera, this.renderer.domElement);
    c.enableDamping = false;
    c.rotateSpeed = 0.9;
    c.zoomSpeed = 1.4;
    c.panSpeed = 1;
    c.screenSpacePanning = true;
    c.zoomToCursor = true;
    c.mouseButtons = { LEFT: MOUSE.ROTATE, MIDDLE: MOUSE.DOLLY, RIGHT: MOUSE.PAN };
    c.touches = { ONE: TOUCH.ROTATE, TWO: TOUCH.DOLLY_PAN };
    c.addEventListener('change', () => this.requestRender());
    this.controls = c;

    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', this.onPointerDown);
    el.addEventListener('pointerup', this.onPointerUp);

    this.resizeObs = new ResizeObserver(() => this.resize());
    this.resizeObs.observe(container);
    this.resize();
  }

  update(layout: Layout | null, p: BaseplateParams, selected: string | null, exact: Record<string, MeshData> | null = null) {
    this.selected = selected;
    this.clearContent();
    if (!layout?.ok) return this.requestRender();

    const h = p.thickness;
    const W = p.drawerWidth;
    const D = p.drawerDepth;

    // Drawer outline + front edge marker
    this.addLine(
      [
        [0, 0],
        [W, 0],
        [W, D],
        [0, D],
        [0, 0],
      ],
      0,
      new LineBasicMaterial({ color: '#6b6878' }),
    );
    const frontGeo = this.track(new BoxGeometry(W, 2.5, 1));
    const front = new Mesh(frontGeo, this.track(new MeshBasicMaterial({ color: COLORS.front })));
    front.position.set(W / 2, -4, 0.5);
    this.content.add(front);

    // One extruded outline per tile type, shared by every copy of it.
    const seamMat = this.track(new LineBasicMaterial({ color: COLORS.seam }));
    // Use the exact print meshes when they're ready (shows the real underside);
    // until then, a quick extruded outline.
    const useExact = !!exact && layout.types.every((t) => exact[t.key]);
    for (const t of layout.types) {
      const outline = tileOutline(t.shape, p);
      let geo: BufferGeometry;
      if (useExact) {
        const m = exact![t.key];
        geo = this.track(new BufferGeometry());
        geo.setAttribute('position', new Float32BufferAttribute(m.positions, 3));
        geo.setIndex(new BufferAttribute(m.indices, 1));
        geo.computeVertexNormals();
      } else {
        const shape = new Shape(outline.map(([x, y]) => new Vector2(x, y)));
        geo = this.track(new ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 1 }));
      }
      const outlineGeo = this.track(new BufferGeometry());
      const pts: number[] = [];
      for (const [x, y] of [...outline, outline[0]]) pts.push(x, y, h + 0.05);
      outlineGeo.setAttribute('position', new Float32BufferAttribute(pts, 3));

      for (const pl of t.placements) {
        const base = (pl.col + pl.row) % 2 ? COLORS.tileB : COLORS.tileA;
        const mat = this.track(new MeshLambertMaterial({ color: t.key === selected ? COLORS.selected : base, flatShading: useExact }));
        const holder = new Group();
        holder.position.set(pl.x + t.shape.width / 2, pl.y + t.shape.depth / 2, 0);
        holder.rotation.z = pl.rotated ? Math.PI : 0;
        const mesh = new Mesh(geo, mat);
        mesh.position.set(-t.shape.width / 2, -t.shape.depth / 2, 0);
        mesh.userData.key = t.key;
        holder.add(mesh);
        const seam = new Line(outlineGeo, seamMat);
        seam.position.copy(mesh.position);
        holder.add(seam);
        this.content.add(holder);

        const label = document.createElement('div');
        label.className = `tile-tag${t.key === selected ? ' sel' : ''}`;
        label.textContent = t.id;
        this.labelLayer.appendChild(label);
        this.tiles.push({
          key: t.key,
          mesh,
          label,
          centre: new Vector3(pl.x + t.shape.width / 2, pl.y + t.shape.depth / 2, h + 1),
          baseColor: base,
        });
      }
    }

    // All holes in one draw call (the exact meshes already have real holes).
    const holes = useExact ? [] : drawerHoles(layout, p);
    if (holes.length) {
      const discGeo = this.track(new CircleGeometry(p.holeDiameter / 2, 14));
      const discMat = this.track(new MeshBasicMaterial({ color: COLORS.hole }));
      const inst = new InstancedMesh(discGeo, discMat, holes.length);
      const m = new Matrix4();
      holes.forEach(([x, y], i) => inst.setMatrixAt(i, m.makeTranslation(x, y, h + 0.03)));
      inst.instanceMatrix.needsUpdate = true;
      inst.raycast = () => {}; // never pick holes
      this.content.add(inst);
    }

    // Re-frame the camera only when the drawer itself changes size.
    const dk = `${W}|${D}`;
    if (dk !== this.drawerKey) {
      this.drawerKey = dk;
      this.fitView(W, D);
    }
    this.requestRender();
  }

  /** Change the highlighted tile type without rebuilding anything. */
  select(key: string | null) {
    this.selected = key;
    for (const t of this.tiles) {
      const on = t.key === key;
      (t.mesh.material as MeshLambertMaterial).color.copy(on ? COLORS.selected : t.baseColor);
      t.label.classList.toggle('sel', on);
    }
    this.requestRender();
  }

  /** Look at the drawer from underneath, to check the plates' bottoms. */
  bottomView() {
    const [W, D] = this.drawerKey.split('|').map(Number);
    if (!W || !D) return;
    const span = Math.max(W, D * 1.4);
    this.controls.target.set(W / 2, D / 2, 0);
    this.camera.position.set(W / 2, D / 2 - span * 0.45, -span * 0.9);
    this.controls.update();
    this.requestRender();
  }

  resetView() {
    const [W, D] = this.drawerKey.split('|').map(Number);
    if (W && D) this.fitView(W, D);
  }

  dispose() {
    this.resizeObs.disconnect();
    this.controls.dispose();
    this.clearContent();
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.labelLayer.remove();
  }

  // ---- internals ----

  private fitView(W: number, D: number) {
    const span = Math.max(W, D * 1.4);
    this.controls.target.set(W / 2, D / 2, 0);
    this.camera.position.set(W / 2, D / 2 - span * 0.62, span * 0.95);
    this.camera.near = Math.max(1, span / 500);
    this.camera.far = span * 20;
    this.camera.updateProjectionMatrix();
    this.controls.minDistance = 20;
    this.controls.maxDistance = span * 4;
    this.controls.update();
    this.requestRender();
  }

  private addLine(pts: [number, number][], z: number, mat: LineBasicMaterial) {
    const geo = this.track(new BufferGeometry());
    geo.setAttribute('position', new Float32BufferAttribute(pts.flatMap(([x, y]) => [x, y, z]), 3));
    this.track(mat);
    this.content.add(new Line(geo, mat));
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  private clearContent() {
    this.content.clear();
    this.disposables.forEach((d) => d.dispose());
    this.disposables = [];
    this.tiles = [];
    this.labelLayer.replaceChildren();
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.requestRender();
  }

  requestRender() {
    if (this.framePending) return;
    this.framePending = true;
    requestAnimationFrame(() => {
      this.framePending = false;
      this.render();
    });
  }

  private render() {
    this.renderer.render(this.scene, this.camera);
    // Keep the HTML tile labels pinned over their tiles.
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    for (const t of this.tiles) {
      const v = this.tmp.copy(t.centre).project(this.camera);
      const visible = v.z < 1 && Math.abs(v.x) < 1.1 && Math.abs(v.y) < 1.1;
      t.label.style.display = visible ? '' : 'none';
      if (visible) t.label.style.transform = `translate(-50%, -50%) translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  }

  private onPointerDown = (e: PointerEvent) => {
    this.downAt = new Vector2(e.clientX, e.clientY);
  };

  private onPointerUp = (e: PointerEvent) => {
    // A click (not the end of a drag) selects the tile type under the cursor.
    if (!this.downAt || e.button !== 0) return;
    const moved = this.downAt.distanceTo(new Vector2(e.clientX, e.clientY));
    this.downAt = null;
    if (moved > 4) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.intersectObjects(this.tiles.map((t) => t.mesh as Object3D), false)[0];
    const key = (hit?.object.userData.key as string | undefined) ?? null;
    this.onSelect(key === this.selected ? null : key);
  };
}
