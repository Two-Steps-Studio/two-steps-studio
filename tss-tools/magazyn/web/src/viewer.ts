// Everything 3D. Loaded only when a model is opened or uploaded.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";
import { FBXLoader } from "three/examples/jsm/loaders/FBXLoader.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { OBJLoader } from "three/examples/jsm/loaders/OBJLoader.js";
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { FileInfo } from "../../shared/api.ts";

type Model = { object: THREE.Object3D; clips: THREE.AnimationClip[] };

export async function loadModel(data: ArrayBuffer, ext: string): Promise<Model> {
  if (ext === "glb" || ext === "gltf") {
    const draco = new DRACOLoader();
    const loader = new GLTFLoader().setDRACOLoader(draco).setMeshoptDecoder(MeshoptDecoder);
    try {
      const gltf = await loader.parseAsync(data, "");
      return { object: gltf.scene, clips: gltf.animations };
    } finally { draco.dispose(); }
  }
  if (ext === "fbx") {
    // Textures of an FBX are separate files on the author's disk, so asking
    // the server for them would only give errors.
    const manager = new THREE.LoadingManager();
    manager.setURLModifier((url) => (/^(blob|data):/.test(url) ? url : EMPTY_PIXEL));
    const object = new FBXLoader(manager).parse(data, "");
    return { object, clips: object.animations };
  }
  if (ext === "obj") {
    const object = new OBJLoader().parse(new TextDecoder().decode(data));
    object.traverse((o) => { if (o instanceof THREE.Mesh) o.material = plainMaterial(); });
    return { object, clips: [] };
  }
  const geometry = new STLLoader().parse(data);
  const mesh = new THREE.Mesh(geometry, plainMaterial());
  mesh.rotation.x = -Math.PI / 2; // STL is made for printing: Z is up
  return { object: mesh, clips: [] };
}

const EMPTY_PIXEL = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const plainMaterial = () => new THREE.MeshStandardMaterial({ color: 0xc9c2b8, roughness: 0.75, side: THREE.DoubleSide });

const meshes = (object: THREE.Object3D) => {
  const list: THREE.Mesh[] = [];
  object.traverse((o) => { if (o instanceof THREE.Mesh) list.push(o); });
  return list;
};
const materialsOf = (mesh: THREE.Mesh) => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]);

export function measure({ object, clips }: Model): FileInfo {
  const all = meshes(object);
  const triangles = all.reduce((n, m) => {
    const g = m.geometry as THREE.BufferGeometry;
    return n + (g.index ? g.index.count : g.getAttribute("position")?.count ?? 0) / 3;
  }, 0);
  return { triangles: Math.round(triangles), materials: new Set(all.flatMap(materialsOf)).size, animations: clips.length };
}

export interface Stage {
  setWireframe(on: boolean): void;
  setGrid(on: boolean): void;
  reset(): void;
  picture(size: number): Promise<Blob | null>;
  dispose(): void;
}

/** Draws only when something moves, so an open model does not heat the laptop. */
export function createStage(canvas: HTMLCanvasElement, model: Model, live: boolean): Stage {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: !live });
  renderer.toneMapping = THREE.NeutralToneMapping;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.7;
  room.dispose();
  pmrem.dispose();
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  sun.position.set(2, 4, 3);
  scene.add(sun, model.object);

  const box = new THREE.Box3().setFromObject(model.object);
  const size = Math.max(box.getSize(new THREE.Vector3()).length(), 1e-4);
  const center = box.getCenter(new THREE.Vector3());
  model.object.position.sub(center);
  const camera = new THREE.PerspectiveCamera(35, 1, size / 200, size * 20);
  const grid = new THREE.GridHelper(size * 2, 20, 0x9a8f86, 0x9a8f86);
  grid.position.y = box.min.y - center.y;
  (grid.material as THREE.Material).transparent = true;
  (grid.material as THREE.Material).opacity = 0.35;
  grid.visible = false;
  scene.add(grid);

  const home = new THREE.Vector3(0.75, 0.5, 1).normalize().multiplyScalar(size * 1.45);
  camera.position.copy(home);
  camera.lookAt(0, 0, 0);

  let queued = 0;
  const draw = () => { queued = 0; renderer.render(scene, camera); };
  const redraw = () => { queued ||= requestAnimationFrame(draw); };
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    draw();
  };

  const stop: (() => void)[] = [];
  let controls: OrbitControls | null = null;
  if (live) {
    controls = new OrbitControls(camera, canvas);
    controls.addEventListener("change", redraw);
    const watch = new ResizeObserver(resize);
    watch.observe(canvas);
    stop.push(() => { controls?.dispose(); watch.disconnect(); });
    if (model.clips.length && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const mixer = new THREE.AnimationMixer(model.object);
      mixer.clipAction(model.clips[0]).play();
      const clock = new THREE.Clock();
      renderer.setAnimationLoop(() => { mixer.update(clock.getDelta()); draw(); });
      stop.push(() => renderer.setAnimationLoop(null));
    }
  }

  return {
    setWireframe(on) {
      for (const mesh of meshes(model.object)) for (const m of materialsOf(mesh)) if ("wireframe" in m) m.wireframe = on;
      redraw();
    },
    setGrid(on) { grid.visible = on; redraw(); },
    reset() { camera.position.copy(home); controls?.target.set(0, 0, 0); controls?.update(); redraw(); },
    picture(pixels) {
      renderer.setSize(pixels, pixels * 0.75, false);
      camera.aspect = 4 / 3;
      camera.updateProjectionMatrix();
      draw();
      return new Promise((done) => canvas.toBlob(done, "image/webp", 0.85));
    },
    dispose() {
      cancelAnimationFrame(queued);
      for (const end of stop) end();
      for (const mesh of meshes(model.object)) {
        mesh.geometry.dispose();
        for (const m of materialsOf(mesh)) {
          for (const value of Object.values(m)) if (value instanceof THREE.Texture) value.dispose();
          m.dispose();
        }
      }
      environment.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}

export async function photograph(file: File, ext: string): Promise<{ info: FileInfo; thumb: Blob | null }> {
  const model = await loadModel(await file.arrayBuffer(), ext);
  const info = measure(model);
  const stage = createStage(document.createElement("canvas"), model, false);
  try { return { info, thumb: await stage.picture(480) }; } finally { stage.dispose(); }
}
