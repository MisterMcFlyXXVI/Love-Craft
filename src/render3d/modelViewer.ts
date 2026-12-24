import * as THREE from 'three';
import { gcVertexMaterial, makeBlobShadow } from './gcMaterial';
import { setGcLook } from './gcShader';
import { galleryPalette, tintKin } from './kinRig';
import { loadModel, MODEL_NAMES, ModelSource } from './models';

/**
 * Dev/CI-only gallery (models.html): lays out every prop under the GC camera rig
 * so scripts/verify_3d.mjs can screenshot them.   ?source=auto|glb|procedural&only=<name prefix> (frames just those, e.g. only=kin_)
 */
const params = new URLSearchParams(location.search);
const only = params.get('only') ?? '';
const names = MODEL_NAMES.filter((n) => n.startsWith(only));
const prefer = (params.get('source') ?? 'auto') as 'auto' | ModelSource;

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
document.body.style.cssText = 'margin:0;overflow:hidden;background:#87b8d8';
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const sun = new THREE.DirectionalLight('#fff1c9', 2.4);
sun.position.set(-4, 7, 5);
scene.add(sun, new THREE.HemisphereLight('#bfe0ff', '#6b5a3a', 1.1));

// Tessellated, vertex-coloured ground: the rolling-log curve works per-vertex, so a 4-vertex plane would not bend.
const groundGeo = new THREE.PlaneGeometry(60, 60, 60, 60);
{
  const pos = groundGeo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const cell = (Math.floor(pos.getX(i) / 2) + Math.floor(pos.getY(i) / 2)) & 1; // clover-patch checker
    c.set(cell ? '#6fae52' : '#65a34b');
    col.set([c.r, c.g, c.b], i * 3);
  }
  groundGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
}
const ground = new THREE.Mesh(groundGeo, gcVertexMaterial());
ground.rotation.x = -Math.PI / 2;
scene.add(ground);

const dread01 = Number(params.get('dread') ?? 0) / 100;
setGcLook(dread01, 0, 12);
scene.background = new THREE.Color('#9cc6e0').lerp(new THREE.Color('#b8a972'), Math.min(1, dread01 * 1.1));

const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
const PITCH = THREE.MathUtils.degToRad(50);

function frame(): void {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  const dist = only ? (w / h < 1 ? 10 : 7.5) : w / h < 1 ? 15 : 10.5;
  camera.position.set(0, Math.sin(PITCH) * dist, Math.cos(PITCH) * dist + 0.4);
  camera.lookAt(0, 0.5, 0.4);
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}

const report: Record<string, ModelSource> = {};
const cols = window.innerWidth / window.innerHeight < 1 ? 2 : only ? 4 : 3;
const gap = only ? 1.5 : 3.1;
await Promise.all(names.map(async (name, i) => {
  const { object, source } = await loadModel(name, prefer);
  report[name] = source;
  const col = i % cols, row = Math.floor(i / cols);
  const rows = Math.ceil(names.length / cols);
  object.position.set((col - (cols - 1) / 2) * gap, 0, (row - (rows - 1) / 2) * gap);
  if (name === 'dock') object.rotation.y = Math.PI / 2;
  if (name.startsWith('kin_')) object.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) m.geometry = tintKin(m.geometry, galleryPalette(name)); });
  scene.add(object);
  const shadow = makeBlobShadow(name === 'villager' ? 0.4 : 0.8);
  shadow.position.set(object.position.x, 0.012, object.position.z);
  scene.add(shadow);
}));

window.addEventListener('resize', frame);
frame();
(window as unknown as Record<string, unknown>).__GC_READY__ = { models: report, scene: 'models' };
