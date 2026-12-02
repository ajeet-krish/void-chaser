// GLB models are pre-normalized to unit radius by tools/export_glb.sh; this loader re-normalizes defensively after applying the mesh transform.
import * as THREE from "three";
import { DRACOLoader, GLTFLoader, MeshoptDecoder, type GLTF } from "three-stdlib";
import type { ModelKind } from "../game/types";

export type { ModelKind };

// boost-bolt.glb remains in public/models unreferenced (kept for possible future reuse).
const MODEL_PATHS: Record<ModelKind, string> = {
  asteroid: "/models/asteroid-rock.glb",
  satellite: "/models/satellite-dish.glb",
  debris: "/models/debris-panel.glb",
  coin: "/models/coin-crystal.glb",
};

const DRACO_DECODER_PATH = "https://www.gstatic.com/draco/versioned/decoders/1.5.5/";
const UNIT_RADIUS_TOLERANCE = 0.01;
const MODEL_KINDS = Object.keys(MODEL_PATHS) as ModelKind[];

const geometryCache = new Map<ModelKind, THREE.BufferGeometry>();
const subscribers = new Set<(kind: ModelKind) => void>();

let started = false;
let sharedLoader: GLTFLoader | null = null;

function getLoader(): GLTFLoader {
  if (sharedLoader === null) {
    sharedLoader = new GLTFLoader();
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath(DRACO_DECODER_PATH);
    sharedLoader.setDRACOLoader(dracoLoader);
    sharedLoader.setMeshoptDecoder(MeshoptDecoder());
  }
  return sharedLoader;
}

function normalizeGeometry(geometry: THREE.BufferGeometry): void {
  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  if (box) {
    const center = box.getCenter(new THREE.Vector3());
    geometry.translate(-center.x, -center.y, -center.z);
  }
  geometry.computeBoundingSphere();
  const radius = geometry.boundingSphere ? geometry.boundingSphere.radius : 0;
  if (radius > 0 && Math.abs(radius - 1) > UNIT_RADIUS_TOLERANCE) {
    const factor = 1 / radius;
    geometry.scale(factor, factor, factor);
  }
  if (!geometry.getAttribute("normal")) {
    geometry.computeVertexNormals();
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

function disposeMeshes(meshes: THREE.Mesh[]): void {
  for (const mesh of meshes) {
    mesh.geometry.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      material.dispose();
    }
  }
}

function extractGeometry(gltf: GLTF, kind: ModelKind, path: string): THREE.BufferGeometry | null {
  gltf.scene.updateMatrixWorld(true);

  const meshes: THREE.Mesh[] = [];
  gltf.scene.traverse((child) => {
    if (child instanceof THREE.Mesh) meshes.push(child);
  });

  const firstMesh = meshes[0];
  if (!firstMesh) {
    console.warn(`[model-geometries] no mesh found in ${kind} model at ${path}`);
    disposeMeshes(meshes);
    return null;
  }
  if (meshes.length > 1) {
    console.warn(`[model-geometries] ${kind} model at ${path} has ${meshes.length} meshes; keeping only the first`);
  }

  const geometry = firstMesh.geometry.clone();
  geometry.applyMatrix4(firstMesh.matrixWorld);
  normalizeGeometry(geometry);
  disposeMeshes(meshes);
  return geometry;
}

function loadModel(kind: ModelKind): void {
  const path = MODEL_PATHS[kind];
  getLoader()
    .loadAsync(path)
    .then((gltf) => {
      const geometry = extractGeometry(gltf, kind, path);
      if (geometry === null) return;
      geometryCache.set(kind, geometry);
      for (const subscriber of subscribers) {
        subscriber(kind);
      }
    })
    .catch((error: unknown) => {
      console.warn(`[model-geometries] could not load ${kind} model from ${path}`, error);
    });
}

/**
 * Starts loading every model GLB once. Safe to call repeatedly; failures warn
 * and leave the primitive fallback in place.
 */
export function preloadModels(): void {
  if (started) return;
  started = true;
  for (const kind of MODEL_KINDS) {
    loadModel(kind);
  }
}

/**
 * Returns the cached geometry for a kind, or null while it is still loading
 * or if it failed to load.
 */
export function modelGeometry(kind: ModelKind): THREE.BufferGeometry | null {
  return geometryCache.get(kind) ?? null;
}

/**
 * Subscribes to model readiness. The subscriber hears about every kind from
 * registration until unsubscribe; kinds already cached are delivered on a
 * microtask, and the rest as they finish loading.
 */
export function whenModelReady(cb: (kind: ModelKind) => void): () => void {
  subscribers.add(cb);
  const unsubscribe = () => {
    subscribers.delete(cb);
  };
  const ready: ModelKind[] = [];
  for (const kind of MODEL_KINDS) {
    if (geometryCache.has(kind)) ready.push(kind);
  }
  if (ready.length > 0) {
    queueMicrotask(() => {
      for (const kind of ready) cb(kind);
    });
  }
  return unsubscribe;
}
