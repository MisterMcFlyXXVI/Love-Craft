import * as THREE from 'three';
import { applyGcShader } from './gcShader';

/**
 * GameCube-style surface: vertex colours (with baked AO) lit by simple Lambert.
 * No specular, no PBR, no image textures. One shared instance for every prop.
 */
let shared: THREE.MeshLambertMaterial | null = null;
export function gcVertexMaterial(): THREE.MeshLambertMaterial {
  shared ??= applyGcShader(new THREE.MeshLambertMaterial({ vertexColors: true }));
  return shared;
}

/**
 * Characters use the same vertex-coloured Lambert plus the actor block of gcShader (soft knee on close lamps, moonlit rim and fill).
 * Still one shared instance, still no textures, specular or PBR; world props keep `gcVertexMaterial()`.
 */
let actor: THREE.MeshLambertMaterial | null = null;
export function gcActorMaterial(): THREE.MeshLambertMaterial {
  actor ??= applyGcShader(new THREE.MeshLambertMaterial({ vertexColors: true }), { actor: true });
  return actor;
}
/** Move every plain vertex-coloured mesh under a character onto the actor material (dress kits, wearables, body shells). */
export function asActor<T extends THREE.Object3D>(root: T): T {
  root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.material === shared) m.material = gcActorMaterial(); });
  return root;
}

/** Crisp painted-texture helper: every GC texture is 64x64 or 128x128 with NearestFilter. */
export function gcTexture(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const size = canvas.width;
  if (size !== canvas.height || (size !== 64 && size !== 128)) {
    throw new Error(`GC textures must be 64x64 or 128x128, got ${canvas.width}x${canvas.height}`);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter; // no mipmaps: texels stay crisp at any distance
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 1;
  return tex;
}

let blobTex: THREE.CanvasTexture | null = null;
/** Soft circular blob shadow that sits just above the ground beneath characters and trees. */
export function makeBlobShadow(radius: number, opacity = 0.42): THREE.Mesh {
  if (!blobTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(20,12,24,1)');
    grad.addColorStop(0.55, 'rgba(20,12,24,0.7)');
    grad.addColorStop(1, 'rgba(20,12,24,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    blobTex = new THREE.CanvasTexture(c);
    blobTex.colorSpace = THREE.SRGBColorSpace;
  }
  // Must share the rolling-log shader or shadows slide off their props as the world bends.
  const mat = applyGcShader(new THREE.MeshBasicMaterial({
    map: blobTex, transparent: true, opacity, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }));
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 20), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.012;
  mesh.renderOrder = 1;
  mesh.name = 'blob-shadow';
  return mesh;
}

let poolTex: THREE.CanvasTexture | null = null;
/** Posterised radial light-pool texture (5 hard rings, Nearest-filtered: GC-style glow). */
export function getPoolTex(): THREE.CanvasTexture {
  if (poolTex) return poolTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const img = g.createImageData(64, 64);
  for (let py = 0; py < 64; py++) for (let px = 0; px < 64; px++) {
    const d = Math.hypot(px - 31.5, py - 31.5) / 32;
    const a = d > 1 ? 0 : Math.ceil((1 - d) * 4) / 4;
    const i = (py * 64 + px) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round(255 * a * a);
  }
  g.putImageData(img, 0, 0);
  poolTex = gcTexture(c);
  return poolTex;
}

