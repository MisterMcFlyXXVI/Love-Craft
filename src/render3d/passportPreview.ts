import * as THREE from 'three';
import { buildHead, disposeHead, setExpr, type HeadLook } from './charHeads';
import { pose, rigBody, type Limbs } from './charRig';
import { makeBlobShadow } from './gcMaterial';
import { gcUniforms } from './gcShader';
import { loadModel } from './models';

/**
 * Pass 21: live Passport turnaround preview. A tiny Three.js scene (its own WebGL renderer on a small canvas) that uses
 * the same runtime character pieces as the world: the shared `villager` body split by `charRig.rigBody` plus the
 * smooth `charHeads.buildHead` head and its NearestFilter face atlas. The stage rotates slowly, can be dragged, and
 * re-renders whenever the Passport look changes. No world curvature (`uCurve = 0`), same warm light + cool rim, blob shadow,
 * and the Dread tint follows the shared `uDread` uniform so Dread 100 bleaches the preview exactly like the island.
 */
export interface PassportPreview {
  /** Swap the head for a new look (rebuilds the head mesh in place). */
  setLook(look: HeadLook): void;
  /** Turn the stage by `delta` radians (the ⟲ / ⟳ buttons). */
  spin(delta: number): void;
  /** Stop the loop and release the renderer (the canvas is replaced on the next open). */
  dispose(): void;
}

const SPIN_SPEED = 0.45;

export async function createPassportPreview(canvas: HTMLCanvasElement, initial: HeadLook): Promise<PassportPreview | null> {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, preserveDrawingBuffer: true });
  } catch {
    return null;
  }
  renderer.setPixelRatio(1);
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  const sun = new THREE.DirectionalLight('#fff1c9', 2.3);
  sun.position.set(-2.2, 4.2, 3.4);
  const rim = new THREE.DirectionalLight('#9fd0e8', 0.8);
  rim.position.set(2.4, 2.6, -3.2);
  scene.add(sun, rim, new THREE.HemisphereLight('#bfe0ff', '#6b5a3a', 1.15));
  const shadow = makeBlobShadow(0.52, 0.5);
  shadow.position.y = 0.012;
  scene.add(shadow);

  const root = new THREE.Group();
  scene.add(root);
  const body = new THREE.Group();
  body.scale.setScalar(1.1);
  root.add(body);

  let limbs: Limbs | null = null;
  let head: THREE.Group | null = null;
  let look = initial;
  let spinY = 0;
  let auto = true;
  let dragging = false;
  let lastX = 0;
  let disposed = false;
  let raf = 0;
  let last = performance.now();

  const applyLook = (): void => {
    if (head) {
      body.remove(head);
      disposeHead(head);
    }
    head = buildHead(look);
    setExpr(head, 'neutral');
    body.add(head);
  };
  applyLook();

  // Shared villager body (baked GLB or its procedural twin), rigged with the same limb pivots as the world.
  try {
    const { object } = await loadModel('villager');
    if (!disposed) {
      const rb = rigBody(object);
      limbs = rb.limbs;
      body.add(rb.root);
      pose(limbs, { armN: 0.12, armP: 0.12, spreadN: 0.12, spreadP: 0.12 }, 1);
    }
  } catch {
    // Keep the head-only stage rather than failing the creator.
  }
  if (limbs) pose(limbs, { armN: 0.12, armP: 0.12, spreadN: 0.12, spreadP: 0.12 }, 1);

  const fit = (): void => {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (canvas.width !== w || canvas.height !== h) {
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
    }
    // Narrow stages (the 480x320 portrait column) pull the camera back so the whole figure stays in frame.
    const dist = 4.0 * Math.max(1, 0.8 / (w / h));
    camera.position.set(0, 1.22, dist);
    camera.lookAt(0, 0.92, 0);
    camera.updateProjectionMatrix();
  };

  const down = (e: PointerEvent): void => {
    dragging = true;
    lastX = e.clientX;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* not captured */ }
  };
  const move = (e: PointerEvent): void => {
    if (!dragging) return;
    spinY += (e.clientX - lastX) * 0.012;
    lastX = e.clientX;
  };
  const up = (e: PointerEvent): void => {
    dragging = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch { /* already released */ }
  };
  canvas.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);

  const frame = (now: number): void => {
    if (disposed) return;
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    fit();
    if (auto && !dragging) spinY += dt * SPIN_SPEED;
    root.rotation.y = spinY;
    // The world renders the rolling-log bend every frame; the passport stage is flat and fully lit, and the sightline
    // fade must be off (0, as in the model gallery) or it dithers holes through the preview body. Restore the world's values after.
    const curve = gcUniforms.uCurve.value, sight = gcUniforms.uSight.value;
    gcUniforms.uCurve.value = 0;
    gcUniforms.uSight.value = 0;
    renderer.render(scene, camera);
    gcUniforms.uCurve.value = curve;
    gcUniforms.uSight.value = sight;
  };
  raf = requestAnimationFrame(frame);

  return {
    setLook(next: HeadLook): void {
      look = next;
      applyLook();
    },
    spin(delta: number): void {
      spinY += delta;
      auto = true;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      canvas.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      if (head) { body.remove(head); disposeHead(head); head = null; }
      renderer.dispose();
      try { renderer.forceContextLoss(); } catch { /* already lost */ }
    },
  };
}
