import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { gcVertexMaterial } from './gcMaterial';
import { MODEL_NAMES, ModelName, PROCEDURAL_MODELS } from './proceduralModels';
import { MODEL_SWAY } from './sway';

export type { ModelName };
export { MODEL_NAMES };
export type ModelSource = 'glb' | 'procedural';
export interface LoadedModel { object: THREE.Object3D; source: ModelSource }

const loader = new GLTFLoader();
const templates = new Map<string, Promise<LoadedModel>>();

async function loadTemplate(name: ModelName, prefer: 'auto' | ModelSource): Promise<LoadedModel> {
  if (prefer !== 'procedural') {
    try {
      const gltf = await loader.loadAsync(`${import.meta.env.BASE_URL}models/${name}.glb`);
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) mesh.material = gcVertexMaterial(); // force GC Lambert; keeps COLOR_0 vertex colours
      });
      return withSway(name, { object: gltf.scene, source: 'glb' });
    } catch (err) {
      // Vite's dev server answers missing files with index.html (200) -> parse error lands here too.
      if (prefer === 'glb') throw err;
      console.info(`[models] ${name}.glb unavailable, using procedural fallback`);
    }
  }
  return withSway(name, { object: PROCEDURAL_MODELS[name](), source: 'procedural' });
}

/** Stamp the wind-sway amplitudes on the template once (GLB and procedural twin share the rule). */
function withSway(name: ModelName, m: LoadedModel): LoadedModel {
  const rule = MODEL_SWAY[name];
  if (rule) m.object.traverse((o) => { const mesh = o as THREE.Mesh; if (mesh.isMesh) rule(mesh.geometry); });
  return m;
}

/**
 * Baked .glb from public/models/ when CI has produced it, procedural low-poly mesh otherwise.
 * Returns a fresh clone each call; geometry and material are shared.
 */
export async function loadModel(name: ModelName, prefer: 'auto' | ModelSource = 'auto'): Promise<LoadedModel> {
  const key = `${name}:${prefer}`;
  let p = templates.get(key);
  if (!p) templates.set(key, (p = loadTemplate(name, prefer)));
  const t = await p;
  return { object: t.object.clone(true), source: t.source };
}
