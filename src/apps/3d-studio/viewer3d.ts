/**
 * The three.js part of the STL viewer. Only ever loaded with `import("./viewer3d")`
 * (StlViewer.tsx), so three.js is its own chunk and never weighs on other apps.
 *
 * Renders on demand (no animation loop): a frame after orbit/zoom, load, reset,
 * resize and measure. `preserveDrawingBuffer` keeps the last frame readable, so
 * the Live feedback screenshot (modern-screenshot copies a canvas with
 * toDataURL) shows the model instead of a blank box.
 */
import {
  AmbientLight,
  Box3,
  BufferGeometry,
  Color,
  DirectionalLight,
  GridHelper,
  Line,
  LineBasicMaterial,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SphereGeometry,
  Vector2,
  Vector3,
  MeshBasicMaterial,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import type { ModelSize, Viewer, ViewerColors } from "./viewerTypes";

/** The WebGL renderer's options. `preserveDrawingBuffer` is what makes screenshots work (a test checks). */
export const RENDERER_OPTIONS = { antialias: true, alpha: true, preserveDrawingBuffer: true } as const;

export function createViewer(container: HTMLElement, colors: ViewerColors): Viewer {
  const renderer = new WebGLRenderer(RENDERER_OPTIONS);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.domElement.setAttribute("aria-hidden", "true");
  renderer.domElement.className = "s3d-viewer__canvas";
  container.appendChild(renderer.domElement);

  const scene = new Scene();
  const camera = new PerspectiveCamera(40, 1, 0.1, 10_000);
  camera.up.set(0, 0, 1); // STL and OpenSCAD are Z-up.
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;

  scene.add(new AmbientLight(0xffffff, 0.55));
  const key = new DirectionalLight(0xffffff, 1.1);
  key.position.set(1, -1.5, 2);
  scene.add(key);
  const fill = new DirectionalLight(0xffffff, 0.45);
  fill.position.set(-1.5, 1, 0.5);
  scene.add(fill);

  const material = new MeshStandardMaterial({
    color: new Color(colors.model),
    metalness: 0.05,
    roughness: 0.6,
  });
  let mesh: Mesh | null = null;
  let grid: GridHelper | null = null;
  let home = { position: new Vector3(80, -120, 90), target: new Vector3() };
  let markerSize = 1;

  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  function resize() {
    const { clientWidth: w, clientHeight: h } = container;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    render();
  }
  const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
  observer?.observe(container);

  function placeGrid(size: Vector3, colorsNow: ViewerColors) {
    if (grid) {
      scene.remove(grid);
      grid.geometry.dispose();
    }
    const span = Math.max(size.x, size.y) * 1.6;
    const step = span > 200 ? 20 : span > 60 ? 10 : 5;
    const cells = Math.max(4, Math.ceil(span / step));
    grid = new GridHelper(cells * step, cells, new Color(colorsNow.grid), new Color(colorsNow.grid));
    grid.rotation.x = Math.PI / 2; // into the XY plane (Z-up)
    scene.add(grid);
  }

  let currentColors = colors;

  // ---- measure tool: click two points on the model ----
  const raycaster = new Raycaster();
  const pointer = new Vector2();
  let measureOn = false;
  let onMeasure: ((mm: number | null) => void) | null = null;
  const marks: Mesh[] = [];
  let measureLine: Line | null = null;
  const markMaterial = new MeshBasicMaterial({ color: new Color(colors.measure), depthTest: false });
  const lineMaterial = new LineBasicMaterial({ color: new Color(colors.measure), depthTest: false });

  function clearMarks() {
    for (const m of marks) {
      scene.remove(m);
      m.geometry.dispose();
    }
    marks.length = 0;
    if (measureLine) {
      scene.remove(measureLine);
      measureLine.geometry.dispose();
      measureLine = null;
    }
  }

  let downAt: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => {
    downAt = { x: e.clientX, y: e.clientY };
  };
  const onUp = (e: PointerEvent) => {
    if (!measureOn || !mesh || !downAt) return;
    // A drag is an orbit, not a pick.
    if (Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y) > 5) return;
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    );
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(mesh, false)[0];
    if (!hit) return;
    if (marks.length >= 2) clearMarks();
    const dot = new Mesh(new SphereGeometry(markerSize, 12, 8), markMaterial);
    dot.position.copy(hit.point);
    dot.renderOrder = 2;
    scene.add(dot);
    marks.push(dot);
    const [a, b] = marks;
    if (a && b) {
      measureLine = new Line(new BufferGeometry().setFromPoints([a.position, b.position]), lineMaterial);
      measureLine.renderOrder = 2;
      scene.add(measureLine);
      onMeasure?.(a.position.distanceTo(b.position));
    } else onMeasure?.(null);
    render();
  };
  renderer.domElement.addEventListener("pointerdown", onDown);
  renderer.domElement.addEventListener("pointerup", onUp);

  function reset() {
    camera.position.copy(home.position);
    controls.target.copy(home.target);
    controls.update();
    render();
  }

  resize();

  return {
    load(buffer: ArrayBuffer): ModelSize {
      const geometry = new STLLoader().parse(buffer);
      geometry.computeVertexNormals();
      geometry.computeBoundingBox();
      const box = geometry.boundingBox ?? new Box3();
      const size = box.getSize(new Vector3());
      // Sit the model on the bed, centred on X/Y.
      const centre = box.getCenter(new Vector3());
      geometry.translate(-centre.x, -centre.y, -box.min.z);
      clearMarks();
      if (mesh) {
        scene.remove(mesh);
        mesh.geometry.dispose();
      }
      mesh = new Mesh(geometry, material);
      scene.add(mesh);
      placeGrid(size, currentColors);
      const radius = Math.max(size.length() / 2, 1);
      markerSize = radius * 0.018;
      const target = new Vector3(0, 0, size.z / 2);
      const distance = radius / Math.sin((camera.fov * Math.PI) / 360);
      home = {
        target,
        position: target
          .clone()
          .add(new Vector3(0.55, -0.8, 0.5).normalize().multiplyScalar(distance * 1.05)),
      };
      camera.near = distance / 100;
      camera.far = distance * 100;
      camera.updateProjectionMatrix();
      reset();
      return { x: size.x, y: size.y, z: size.z };
    },
    reset,
    zoom(factor: number) {
      const offset = camera.position.clone().sub(controls.target).multiplyScalar(factor);
      camera.position.copy(controls.target).add(offset);
      controls.update();
      render();
    },
    setMeasure(on: boolean, callback: (mm: number | null) => void) {
      measureOn = on;
      onMeasure = callback;
      if (!on) {
        clearMarks();
        render();
      }
    },
    setColors(next: ViewerColors) {
      currentColors = next;
      material.color = new Color(next.model);
      markMaterial.color = new Color(next.measure);
      lineMaterial.color = new Color(next.measure);
      if (mesh?.geometry.boundingBox) placeGrid(mesh.geometry.boundingBox.getSize(new Vector3()), next);
      render();
    },
    snapshot() {
      render();
      return renderer.domElement.toDataURL("image/png");
    },
    dispose() {
      observer?.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      controls.dispose();
      clearMarks();
      mesh?.geometry.dispose();
      grid?.geometry.dispose();
      material.dispose();
      markMaterial.dispose();
      lineMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
