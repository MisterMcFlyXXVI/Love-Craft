import * as THREE from 'three';
import { heightSway } from './sway';
import {
  COLOSSUS_TILES, GROTTO_EXIT, GROTTO_GLOWS, GROTTO_GRID, GROTTO_H, GROTTO_NODES, GROTTO_PILLARS, GROTTO_RUBBLE, GROTTO_W, grottoTile, GrottoNode, nodeUpG,
} from '../data/grotto';
import type { SaveState } from '../types';
import { applyGcShader } from './gcShader';
import { Kit, Tone } from './proceduralModels';
import { cliffTexture, flagstoneTexture, foamTexture, waterTexture } from './pixelTextures';
import { MeshBuilder, texturedMesh, tint } from './terrain';

/**
 * Pass 5: the Abyssal Grotto scene. A low-poly sunken temple cavern built from the tile grid in data/grotto.ts:
 * flagstone floor, a recessed deep pool with an oil-slick surface, tall rock walls, ruined pillars, a carved colossus,
 * glow-kelp and crystals, drifting bubbles and slow deep currents. Pure Three, no game logic; world3d drives `update`.
 * Every material goes through applyGcShader so the rolling-log bend and Dread uniforms apply like everywhere else.
 */
const POOL_DEPTH = -0.7;
const WATER_Y = -0.05;
const hash = (x: number, y: number, s = 0): number => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };

const glowMat = (color: string, opacity = 1, vertexColors = false): THREE.MeshBasicMaterial =>
  applyGcShader(new THREE.MeshBasicMaterial({ color: vertexColors ? '#ffffff' : color, vertexColors, transparent: opacity < 1, opacity, depthWrite: opacity >= 1 }));

function wrapTex(t: THREE.Texture): THREE.Texture { t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }

// ------------------------------------------------------------------ ruin pieces (Kit = vertex-coloured, baked-AO, flat shaded)
function pillar(h: number, seed: number): THREE.Mesh {
  const k = new Kit();
  k.box([0.95, 0.2, 0.95], [0, 0.1, 0], '#4d5f60').cyl(0.4, 0.14, [0, 0.27, 0], '#5f7a78', 8, 0.4);
  k.cyl(0.36, h, [0, 0.34 + h / 2, 0], '#7f9a96', 8, 0.31);
  k.cyl(0.4, 0.1, [0, 0.8, 0], '#5f7a78', 8, 0.4).cyl(0.38, 0.1, [0, 0.34 + h * 0.62, 0], '#5f7a78', 8, 0.38);
  // snapped crown, plus brine growth creeping up one side
  k.box([0.62, 0.24, 0.5], [0.05, 0.34 + h + 0.06, 0], '#8aa5a0', [0.1, seed, 0.18]);
  k.blob(0.14, [0.3, 0.55, 0.12], '#2f8f86', [1, 0.8, 1], 0).blob(0.1, [0.26, 0.9, -0.1], '#3fb8a6', [1, 0.8, 1], 0).blob(0.12, [-0.32, 0.45, 0.1], '#2c6f70', [1, 0.8, 1], 0);
  return k.build();
}
function rubble(seed: number): THREE.Mesh {
  const k = new Kit();
  for (let i = 0; i < 4; i++) {
    const a = seed * 3.1 + i * 1.7;
    k.box([0.3 + hash(i, seed) * 0.28, 0.2 + hash(seed, i) * 0.22, 0.28 + hash(i, seed, 2) * 0.24], [Math.cos(a) * 0.22, 0.12 + i * 0.03, Math.sin(a) * 0.2], i % 2 ? '#7f9a96' : '#5f7a78', [hash(i, seed, 3), a, hash(seed, i, 4) * 0.6]);
  }
  k.blob(0.1, [0.15, 0.3, 0.1], '#3fb8a6', [1, 0.8, 1], 0);
  return k.build();
}
/** The carved sea-god's head that watches the hall from its plinth. Eyes are separate glow meshes (see below). */
function colossus(): THREE.Mesh {
  const k = new Kit();
  k.box([5.0, 0.5, 1.5], [0, 0.25, 0], '#4d5f60').box([4.6, 0.3, 1.3], [0, 0.65, 0], '#5f7a78');
  k.box([2.6, 1.7, 1.3], [0, 1.65, 0], '#7f9a96');                                    // head
  k.box([2.8, 0.34, 1.45], [0, 2.6, 0.02], '#6a8582');                                // brow
  k.box([0.5, 0.9, 0.6], [0, 1.45, 0.8], '#8aa5a0');                                  // nose
  k.box([1.4, 0.14, 0.2], [0, 0.98, 0.7], '#1a2e2e');                                 // slit mouth
  for (const s of [-1, 1]) {
    k.box([0.7, 0.5, 0.3], [s * 0.62, 1.95, 0.62], '#2a4140');                        // eye sockets
    k.box([0.4, 0.9, 0.4], [s * 1.5, 1.55, 0.1], '#6a8582');                          // ear fins
  }
  // tendril beard sagging down the plinth
  for (let i = 0; i < 7; i++) {
    const x = -1.05 + i * 0.35;
    for (let j = 0; j < 4; j++) k.blob(0.13 - j * 0.02, [x + Math.sin(i + j) * 0.05, 0.85 - j * 0.15, 0.74 + j * 0.1], i % 2 ? '#2f6f70' : '#3b8a82', [1, 1.1, 1], 0);
  }
  return k.build();
}
function stairs(): THREE.Mesh {
  const k = new Kit();
  for (let i = 0; i < 5; i++) k.box([2.6 - i * 0.05, 0.12, 0.42], [0, 0.06 + i * 0.11, 0.2 + i * 0.42], i % 2 ? '#a89f8a' : '#c0b49a');
  for (const s of [-1, 1]) { k.box([0.12, 0.9, 0.12], [s * 1.25, 0.5, 0.4], '#b8963f').box([0.1, 0.1, 2.1], [s * 1.25, 0.95, 1.2], '#b8963f', [0.2, 0, 0]); }
  return k.build();
}

// ------------------------------------------------------------------ harvest nodes
function nodeMeshes(kind: GrottoNode['kind'], seed: number): { rock: THREE.Mesh | null; glow: THREE.Mesh; sway: boolean } {
  const rk = new Kit(), gk = new Kit();
  switch (kind) {
    case 'crystal':
      rk.blob(0.32, [0, 0.06, 0], '#3c4f56', [1.2, 0.5, 1.1], 0);
      for (let i = 0; i < 5; i++) { const a = i * 1.25 + seed; const h = 0.38 + hash(i, seed) * 0.36; gk.cyl(0.09, h, [Math.cos(a) * 0.14, 0.15 + h / 2, Math.sin(a) * 0.14], i % 2 ? '#7ad8e8' : '#b0f2ff', 5, 0.02, [Math.cos(a) * 0.25, 0, Math.sin(a) * 0.25]); }
      return { rock: rk.build(), glow: gk.build(), sway: false };
    case 'kelp':
      rk.blob(0.2, [0, 0.05, 0], '#33403a', [1.3, 0.45, 1.3], 0);
      for (let i = 0; i < 6; i++) { const a = i * 1.05; gk.cyl(0.04, 0.7 + (i % 3) * 0.14, [Math.cos(a) * 0.1, 0.4 + (i % 3) * 0.07, Math.sin(a) * 0.1], i % 2 ? '#4fe0b8' : '#8affd8', 3, 0.012); }
      { const glow = gk.build(); heightSway(glow.geometry, 0.12, 0.1, 1.2); return { rock: rk.build(), glow, sway: true }; }
    case 'clam':
      rk.blob(0.4, [0, 0.14, 0], '#46494f', [1.1, 0.4, 1.0], 1).blob(0.38, [0, 0.36, -0.08], '#5b5f68', [1.1, 0.28, 0.95], 1).blob(0.2, [0, 0.2, 0.1], '#1d2030', [1, 0.7, 1], 1);
      gk.blob(0.13, [0, 0.31, 0.1], '#8ac8ff', [1, 1, 1], 1);
      return { rock: rk.build(), glow: gk.build(), sway: false };
    case 'relic':
    default:
      rk.box([0.5, 0.6, 0.42], [0, 0.3, 0], '#6f8a88', [0, 0.4 + seed, 0.1]).box([0.4, 0.3, 0.36], [0.18, 0.68, 0], '#8aa5a0', [0.2, 0.2, -0.3]).blob(0.09, [0.2, 0.2, 0.24], '#2f8f86', [1, 0.8, 1], 0);
      gk.blob(0.1, [-0.04, 0.5, 0.24], '#9ae8ff', [1.3, 0.8, 0.5], 0);
      return { rock: rk.build(), glow: gk.build(), sway: false };
  }
}

export interface GrottoScene {
  group: THREE.Group;
  syncNodes(state: SaveState): void;
  update(t: number, d01: number): void;
}

export function buildGrotto(): GrottoScene {
  const group = new THREE.Group();
  group.name = 'interior-grotto';
  const glowMats: Array<{ m: THREE.MeshBasicMaterial; base: THREE.Color }> = [];
  const trackGlow = <T extends THREE.MeshBasicMaterial>(m: T): T => { glowMats.push({ m, base: m.color.clone() }); return m; };

  // ---- floor, walls and pool bed from the grid
  const floor = new MeshBuilder(), pit = new MeshBuilder(), walls = new MeshBuilder(), water = new MeshBuilder();
  const solidAt = (x: number, y: number): boolean => grottoTile(x, y) === 'wall';
  const wallH = (x: number, y: number): number => (y >= 17 ? 0.5 : 2.0 + hash(x, y) * 0.9);
  for (let y = 0; y < GROTTO_H; y++) for (let x = 0; x < GROTTO_W; x++) {
    const t = GROTTO_GRID[y][x];
    if (t === 'wall') {
      const near = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => { const nx = x + dx, ny = y + dy; return nx >= 0 && ny >= 0 && nx < GROTTO_W && ny < GROTTO_H && !solidAt(nx, ny); });
      if (!near) continue;
      const h = wallH(x, y);
      walls.top(x, y, h, 0.78 + hash(x, y, 1) * 0.16);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dz;
        if (nx < 0 || ny < 0 || nx >= GROTTO_W || ny >= GROTTO_H) continue;
        if (!solidAt(nx, ny)) walls.side(x, y, dx, dz, grottoTile(nx, ny) === 'pool' ? POOL_DEPTH : 0, h, dx === 0 ? 0.62 : 0.5);
      }
    } else if (t === 'pool') {
      pit.top(x, y, POOL_DEPTH, 0.5 + hash(x, y, 2) * 0.12);
      water.top(x, y, WATER_Y, 1);
    } else {
      floor.top(x, y, 0, tint(x, y));
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (grottoTile(x + dx, y + dz) === 'pool') pit.side(x, y, dx, dz, POOL_DEPTH, 0, 0.55);
    }
  }
  const floorMesh = texturedMesh(floor.build(), flagstoneTexture(), 'grotto-floor');
  if (floorMesh) { (floorMesh.material as THREE.MeshLambertMaterial).color.set('#8fb8b4'); group.add(floorMesh); }
  const wallMesh = texturedMesh(walls.build(), cliffTexture(), 'grotto-walls');
  if (wallMesh) { (wallMesh.material as THREE.MeshLambertMaterial).color.set('#4f7378'); group.add(wallMesh); }
  const pitMesh = texturedMesh(pit.build(), flagstoneTexture(), 'grotto-pit');
  if (pitMesh) { (pitMesh.material as THREE.MeshLambertMaterial).color.set('#27474f'); group.add(pitMesh); }
  const waterTex = wrapTex(waterTexture(true));
  const waterGeo = water.build();
  const waterMat = applyGcShader(new THREE.MeshLambertMaterial({ map: waterTex, vertexColors: true, color: '#58e0d0', transparent: true, opacity: 0.8, depthWrite: false }), { oil: true });
  if (waterGeo) { const wm = new THREE.Mesh(waterGeo, waterMat); wm.name = 'grotto-water'; wm.renderOrder = 1; group.add(wm); }

  // ---- ruins
  GROTTO_PILLARS.forEach(([x, y], i) => { const p = pillar(1.7 + hash(x, y) * 1.3, i); p.position.set(x + 0.5, 0, y + 0.5); p.rotation.y = hash(x, y, 5) * 6; group.add(p); });
  GROTTO_RUBBLE.forEach(([x, y], i) => {
    if (COLOSSUS_TILES.some(([cx, cy]) => cx === x && cy === y)) return;
    const r = rubble(i); r.position.set(x + 0.5, 0, y + 0.5); group.add(r);
  });
  const col = colossus();
  col.position.set(13.5, 0, 3.55);
  group.add(col);
  const eyeMat = trackGlow(glowMat('#7af0e0'));
  const eyes: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const e = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 1), eyeMat);
    e.position.set(13.5 + s * 0.62, 1.95, 4.12); e.scale.set(1, 0.8, 0.5); group.add(e); eyes.push(e);
    const pupil = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.05), applyGcShader(new THREE.MeshBasicMaterial({ color: '#04141a' })));
    pupil.position.set(13.5 + s * 0.62, 1.95, 4.29); group.add(pupil);
  }
  const thirdEye = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), trackGlow(glowMat('#d9f0a0')));
  thirdEye.position.set(13.5, 2.62, 4.18); thirdEye.scale.set(1, 0.001, 0.5); group.add(thirdEye);
  // ---- stairs back up, with a pale shaft of surface light
  const st = stairs(); st.position.set(GROTTO_EXIT.tx + 0.5, 0, GROTTO_EXIT.ty + 1.0); group.add(st);
  const shaftMat = trackGlow(applyGcShader(new THREE.MeshBasicMaterial({ color: '#fff0c4', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })));
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.4, 1, 4), shaftMat);
  shaft.position.set(GROTTO_EXIT.tx + 0.5, 1.5, GROTTO_EXIT.ty + 0.55); shaft.rotation.x = -0.16; group.add(shaft);

  // ---- glow flora scattered along the walls (one merged mesh, vertex-coloured, unlit)
  const tufts = new Kit();
  for (let y = 3; y <= 17; y++) for (let x = 2; x <= 23; x++) {
    if (grottoTile(x, y) !== 'floor' || hash(x, y, 9) > 0.2) continue;
    const edge = [[1, 0], [-1, 0], [0, -1]].some(([dx, dy]) => grottoTile(x + dx, y + dy) === 'wall');
    if (!edge || GROTTO_NODES.some((n) => n.tx === x && n.ty === y)) continue;
    const cx = x + 0.2 + hash(x, y, 3) * 0.6, cz = y + 0.2 + hash(x, y, 4) * 0.6;
    const cool: Tone[] = ['#4fe0b8', '#58c8ff', '#9a7cff', '#8affd8'];
    for (let i = 0; i < 3; i++) tufts.cyl(0.03, 0.3 + hash(x, i) * 0.3, [cx + (i - 1) * 0.07, 0.18, cz], cool[Math.floor(hash(x, y, i) * 4)], 3, 0.01, [0, 0, (i - 1) * 0.25]);
    tufts.blob(0.07, [cx, 0.06, cz], '#2f8f86', [1.4, 0.5, 1.4], 0);
  }
  const tuftMesh = new THREE.Mesh(tufts.build().geometry, trackGlow(glowMat('#ffffff', 1, true)));
  group.add(tuftMesh);

  // ---- harvest nodes
  const nodeViews = new Map<string, { g: THREE.Group; glow: THREE.Mesh; sway: boolean; seed: number; kind: GrottoNode['kind'] }>();
  const nodeGlowMats: Record<string, THREE.MeshBasicMaterial> = {
    crystal: trackGlow(glowMat('#9ae8ff')), kelp: trackGlow(glowMat('#6affd0')), clam: trackGlow(glowMat('#9ad8ff')), relic: trackGlow(glowMat('#7af0e0')),
  };
  GROTTO_NODES.forEach((nd, i) => {
    const m = nodeMeshes(nd.kind, i);
    const g = new THREE.Group();
    if (m.rock) g.add(m.rock);
    const glowM = new THREE.Mesh(m.glow.geometry, nd.kind === 'crystal' || nd.kind === 'kelp' ? glowMat('#ffffff', 0.92, true) : nodeGlowMats[nd.kind]);
    if (glowM.material !== nodeGlowMats[nd.kind]) trackGlow(glowM.material as THREE.MeshBasicMaterial);
    g.add(glowM);
    g.position.set(nd.tx + 0.5, 0, nd.ty + 0.5);
    g.rotation.y = hash(nd.tx, nd.ty) * 6;
    g.name = nd.id;
    group.add(g);
    nodeViews.set(nd.id, { g, glow: glowM, sway: m.sway, seed: i * 1.9, kind: nd.kind });
  });

  // ---- bubbles drifting up from the pool, motes of silt, and slow deep currents over the floor
  const BUBBLES = 64;
  const bub = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.055, 0), trackGlow(glowMat('#a8f4ff', 0.55)), BUBBLES);
  bub.frustumCulled = false;
  const bd = Array.from({ length: BUBBLES }, (_, i) => ({ x: 3 + hash(i, 1) * 20, z: 4 + hash(i, 2) * 12, y: hash(i, 3) * 3, v: 0.2 + hash(i, 4) * 0.35, s: 0.6 + hash(i, 5), ph: hash(i, 6) * 6 }));
  group.add(bub);
  const cur1 = wrapTex(waterTexture(true)), cur2 = wrapTex(foamTexture());
  cur1.repeat.set(6, 4); cur2.repeat.set(5, 3);
  const curMats = [
    trackGlow(applyGcShader(new THREE.MeshBasicMaterial({ map: cur1, color: '#2fb8b0', transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false }), { oil: true })),
    trackGlow(applyGcShader(new THREE.MeshBasicMaterial({ map: cur2, color: '#7a5cff', transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending, depthWrite: false }), { oil: true })),
  ];
  curMats.forEach((cm, i) => {
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(22, 14, 22, 14), cm);
    pl.rotation.x = -Math.PI / 2; pl.position.set(13, 0.03 + i * 0.012, 10); pl.renderOrder = 2 + i; group.add(pl);
  });

  const dummy = new THREE.Object3D();
  const tmpC = new THREE.Color();
  const sallow = new THREE.Color('#b9a85a');
  let lastD = -1;

  return {
    group,
    syncNodes(state) {
      for (const nd of GROTTO_NODES) nodeViews.get(nd.id)!.g.visible = nodeUpG(state, nd);
    },
    update(t, d01) {
      waterTex.offset.set(t * 0.014, t * 0.009);
      cur1.offset.set(t * 0.02, -t * 0.012);
      cur2.offset.set(-t * 0.015, t * 0.018);
      for (let i = 0; i < BUBBLES; i++) {
        const b = bd[i];
        b.y += b.v * 0.016;
        if (b.y > 3.2) { b.y = 0; b.x = 3 + hash(i, t | 0) * 20; b.z = 4 + hash(i, (t | 0) + 7) * 12; }
        dummy.position.set(b.x + Math.sin(t * 0.8 + b.ph) * 0.25, 0.1 + b.y, b.z + Math.cos(t * 0.6 + b.ph) * 0.2);
        dummy.scale.setScalar(b.s * (1 - b.y / 4));
        dummy.updateMatrix();
        bub.setMatrixAt(i, dummy.matrix);
      }
      bub.instanceMatrix.needsUpdate = true;
      // the colossus blinks; at high Dread a third eye opens on its brow
      const blink = 0.55 + 0.45 * Math.sin(t * 0.7) ** 4;
      eyes.forEach((e) => e.scale.set(1, 0.2 + 0.7 * blink, 0.5));
      thirdEye.scale.set(1, Math.max(0.001, (d01 - 0.45) * 2.2) * (0.6 + 0.4 * Math.sin(t * 1.3)), 0.5);
      shaftMat.opacity = 0.17 + 0.05 * Math.sin(t * 1.1);
      for (const nv of nodeViews.values()) {
        if (!nv.g.visible) continue;
        if (nv.sway) nv.glow.rotation.z = Math.sin(t * 1.4 + nv.seed) * 0.08;
        nv.glow.scale.setScalar(nv.kind === 'kelp' ? 1 : 1 + Math.sin(t * 2.2 + nv.seed) * 0.05);
      }
      // Dread bleaches the bioluminescence toward sallow bone and turns the water oily
      if (Math.abs(d01 - lastD) > 0.004) {
        lastD = d01;
        for (const g of glowMats) { if (g.m.vertexColors) continue; g.m.color.copy(g.base).lerp(tmpC.copy(sallow), Math.min(0.7, d01 * 0.75)); }
        waterMat.color.set('#58e0d0').lerp(tmpC.set('#c9b86a'), Math.min(0.8, d01 * 0.9));
      }
    },
  };
}
export const GROTTO_GLOW_LIGHTS = GROTTO_GLOWS;
