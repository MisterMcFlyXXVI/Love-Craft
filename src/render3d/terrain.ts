import * as THREE from 'three';
import {
  INTERIOR_EXIT_POS,
  INTERIOR_H,
  INTERIOR_W,
  PENINSULA_ELEV,
  PENINSULA_GRID,
  PENINSULA_H,
  PENINSULA_W,
  PUDDLES,
  TIDEPOOLS,
  TileKind,
} from '../state/gameState';
import { LANDMARKS, TERRACE_H } from '../data/worldMap';
import { applyGcShader } from './gcShader';
import { cliffTexture, cobbleTexture, flagstoneTexture, foamTexture, grassTexture, plankTexture, sandTexture, waterTexture } from './pixelTextures';

/** World-aligned UVs: one 64px texture spans 2x2 tiles => 32 texels per tile. */
const UV_PER_TILE = 0.5;
export const CLIFF_HEIGHT = 0.85;

export class MeshBuilder {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];

  /** Add a quad (p0..p3 around its perimeter). Winding is flipped automatically so its normal faces `outward`. */
  quad(p: THREE.Vector3[], uvs: Array<[number, number]>, outward: THREE.Vector3, shade = 1): void {
    const n = new THREE.Vector3().subVectors(p[1], p[0]).cross(new THREE.Vector3().subVectors(p[2], p[0]));
    const order = n.dot(outward) >= 0 ? [0, 1, 2, 3] : [0, 3, 2, 1];
    const base = this.pos.length / 3;
    for (const i of order) {
      this.pos.push(p[i].x, p[i].y, p[i].z);
      this.uv.push(uvs[i][0], uvs[i][1]);
      this.col.push(shade, shade, shade);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  top(x: number, z: number, y: number, shade = 1, w = 1, d = 1): void {
    const v = (a: number, b: number) => new THREE.Vector3(a, y, b);
    this.quad([v(x, z), v(x, z + d), v(x + w, z + d), v(x + w, z)],
      [[x * UV_PER_TILE, z * UV_PER_TILE], [x * UV_PER_TILE, (z + d) * UV_PER_TILE], [(x + w) * UV_PER_TILE, (z + d) * UV_PER_TILE], [(x + w) * UV_PER_TILE, z * UV_PER_TILE]],
      new THREE.Vector3(0, 1, 0), shade);
  }

  /** Vertical face on the edge of tile (x,z) toward (dx,dz), from y0 up to y1. */
  side(x: number, z: number, dx: number, dz: number, y0: number, y1: number, shade = 0.78): void {
    let a: [number, number], b: [number, number];
    if (dx === -1) { a = [x, z]; b = [x, z + 1]; } else if (dx === 1) { a = [x + 1, z]; b = [x + 1, z + 1]; }
    else if (dz === -1) { a = [x, z]; b = [x + 1, z]; } else { a = [x, z + 1]; b = [x + 1, z + 1]; }
    const along = (dx !== 0 ? z : x) * UV_PER_TILE;
    this.quad([new THREE.Vector3(a[0], y0, a[1]), new THREE.Vector3(b[0], y0, b[1]), new THREE.Vector3(b[0], y1, b[1]), new THREE.Vector3(a[0], y1, a[1])],
      [[along, y0 * UV_PER_TILE], [along + UV_PER_TILE, y0 * UV_PER_TILE], [along + UV_PER_TILE, y1 * UV_PER_TILE], [along, y1 * UV_PER_TILE]],
      new THREE.Vector3(dx, 0, dz), shade);
  }

  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

export const tint = (x: number, z: number): number => 0.94 + ((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1 + 1) % 1 * 0.1;

export function texturedMesh(geo: THREE.BufferGeometry | null, map: THREE.Texture, name: string, season?: 'grass' | 'pave'): THREE.Mesh | null {
  if (!geo) return null;
  const m = new THREE.Mesh(geo, applyGcShader(new THREE.MeshLambertMaterial({ map, vertexColors: true }), { season }));
  m.name = name;
  return m;
}

export interface PuddleDef { x: number; z: number; r: number; oil: boolean }

export interface PeninsulaTerrain {
  group: THREE.Group;
  puddles: PuddleDef[];
  puddleMeshes: THREE.Mesh[];
  setUnlocks(bridge: boolean, incline: boolean): void;
  /** `tide01`: 0 dead low .. 1 full high. `rain01` wets the plaza puddles; `chop01` livens the foam. `blood01` stains the sea. */
  update(timeSec: number, tide01: number, dread01: number, waterTint?: THREE.Color, rain01?: number, chop01?: number, blood01?: number, light01?: number): void;
}

const isLand = (t: TileKind | undefined): boolean => t !== undefined && t !== 'deep_water' && t !== 'shallow_water' && t !== 'bridge_gap' && t !== 'channel';

export function buildPeninsulaTerrain(): PeninsulaTerrain {
  const group = new THREE.Group();
  const B: Record<string, MeshBuilder> = { grass: new MeshBuilder(), cobble: new MeshBuilder(), sand: new MeshBuilder(), plank: new MeshBuilder(), cliff: new MeshBuilder() };
  const bridgeB = new MeshBuilder();
  const seabed = new MeshBuilder();
  const shallow = new MeshBuilder();
  const channel = new MeshBuilder();
  const foam = new MeshBuilder();
  const wet = new MeshBuilder();

  const at = (x: number, y: number): TileKind | undefined => (x < 0 || y < 0 || x >= PENINSULA_W || y >= PENINSULA_H ? undefined : PENINSULA_GRID[y][x]);

  // Wrecks, cairns and the grotto are solid but sit on ordinary ground (no stone pedestal under them); sea-stacks keep theirs
  const FLAT_SOLID = new Set(LANDMARKS.filter((l) => l.solid && l.kind !== 'seaStack').map((l) => `${l.tx},${l.ty}`));
  const elevAt = (x: number, y: number): number => PENINSULA_ELEV[y]?.[x] ?? 0;
  /** Terrace faces: where a raised tile meets lower ground (or sea) draw a cliff-textured wall down to it. */
  const terraceSides = (x: number, y: number, e: number): void => {
    for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
      const n = at(x + dx, y + dz);
      const ne = elevAt(x + dx, y + dz);
      const water = n === undefined || n === 'deep_water' || n === 'shallow_water' || n === 'channel';
      if (n === 'cliff' || (!water && ne >= e)) continue;
      B.cliff.side(x, y, dx, dz, water ? -0.1 : ne * TERRACE_H, e * TERRACE_H, 0.8);
    }
  };

  for (let y = 0; y < PENINSULA_H; y++) {
    for (let x = 0; x < PENINSULA_W; x++) {
      const t = PENINSULA_GRID[y][x];
      const s = tint(x, y);
      const e = elevAt(x, y);
      const eh = e * TERRACE_H;
      switch (t) {
        case 'grass': B.grass.top(x, y, eh, s); if (e > 0) terraceSides(x, y, e); break;
        case 'cobble': B.cobble.top(x, y, eh, s); if (e > 0) terraceSides(x, y, e); break;
        case 'sand': B.sand.top(x, y, eh, s); if (e > 0) terraceSides(x, y, e); if (e === 0 && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dz]) => { const n = at(x + dx, y + dz); return n === 'shallow_water' || n === 'deep_water' || n === 'channel'; })) wet.top(x, y, 0.022, 1); break;
        case 'channel': seabed.top(x, y, -0.09, s); channel.top(x, y, 0, 1); break;
        case 'plank': B.plank.top(x, y, 0.12, 1); break;
        case 'incline_gap': B.plank.top(x, y, 0.12, 1); break;
        case 'cliff': {
          if (FLAT_SOLID.has(`${x},${y}`)) {
            (e > 0 ? B.grass : B.sand).top(x, y, eh, s);
            if (e > 0) terraceSides(x, y, e);
            break;
          }
          B.cliff.top(x, y, CLIFF_HEIGHT, s);
          for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
            const n = at(x + dx, y + dz);
            if (n !== 'cliff') B.cliff.side(x, y, dx, dz, n === undefined ? 0 : -0.1, CLIFF_HEIGHT);
          }
          break;
        }
        case 'shallow_water': seabed.top(x, y, -0.07, s); shallow.top(x, y, 0, 1); break;
        case 'bridge_gap': bridgeB.top(x, y, 0.1, 1); break;
        default: break;
      }
      // Shoreline foam on the water side of every land/water edge
      if (t === 'shallow_water' || t === 'deep_water' || t === 'bridge_gap' || t === 'channel') {
        for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          if (!isLand(at(x + dx, y + dz))) continue;
          const W = 0.34;
          const fx = dx === -1 ? x : dx === 1 ? x + 1 - W : x, fz = dz === -1 ? y : dz === 1 ? y + 1 - W : y;
          foam.top(fx, fz, 0.03, 1, dx !== 0 ? W : 1, dz !== 0 ? W : 1);
        }
      }
    }
  }

  // Terrain meshes (all share the rolling-log shader via texturedMesh)
  const tex = { grass: grassTexture(), cobble: cobbleTexture(), sand: sandTexture(), plank: plankTexture(), cliff: cliffTexture() };
  for (const k of Object.keys(B)) {
    const m = texturedMesh(B[k].build(), tex[k as keyof typeof tex], `terrain-${k}`, k === 'grass' ? 'grass' : 'pave');
    if (m) group.add(m);
  }
  const seabedMesh = texturedMesh(seabed.build(), tex.sand, 'seabed');
  if (seabedMesh) { (seabedMesh.material as THREE.MeshLambertMaterial).color.set('#9db6a8'); group.add(seabedMesh); }
  const bridge = texturedMesh(bridgeB.build(), tex.plank, 'bridge');
  if (bridge) { bridge.visible = false; group.add(bridge); }

  // Deep ocean: one big tessellated plane (1 vertex per tile) so the log curve + waves apply. Covers the margin too.
  const MARGIN = 26;
  const ow = PENINSULA_W + MARGIN * 2, oh = PENINSULA_H + MARGIN * 2;
  const oceanGeo = new THREE.PlaneGeometry(ow, oh, ow, oh);
  oceanGeo.rotateX(-Math.PI / 2);
  oceanGeo.translate(PENINSULA_W / 2, 0, PENINSULA_H / 2);
  const deepTex = waterTexture(true);
  deepTex.repeat.set(ow / 2, oh / 2);
  const oceanMat = applyGcShader(new THREE.MeshLambertMaterial({ map: deepTex, color: '#cfe4ee' }), { wave: true, oil: true });
  const ocean = new THREE.Mesh(oceanGeo, oceanMat);
  ocean.position.y = -0.14;
  ocean.name = 'ocean';
  group.add(ocean);

  // Shallow water: translucent layer over shallow tiles, lifted by the tide
  const shTex = waterTexture(false);
  const shMat = applyGcShader(new THREE.MeshLambertMaterial({ map: shTex, vertexColors: true, transparent: true, opacity: 0.62, depthWrite: false }), { oil: true });
  const shGeo = shallow.build();
  const shallowMesh = shGeo ? new THREE.Mesh(shGeo, shMat) : null;
  if (shallowMesh) { shallowMesh.renderOrder = 1; shallowMesh.name = 'shallow'; group.add(shallowMesh); }

  // Tidal channels: turquoise shallows you can only cross with the Vaulting Pole
  const chGeo = channel.build();
  const chanMat = applyGcShader(new THREE.MeshLambertMaterial({ map: shTex, vertexColors: true, transparent: true, opacity: 0.7, depthWrite: false, color: '#86e6d6' }), { oil: true });
  const chanMesh = chGeo ? new THREE.Mesh(chGeo, chanMat) : null;
  if (chanMesh) { chanMesh.renderOrder = 1; chanMesh.name = 'channel'; group.add(chanMesh); }

  // Foam strips
  const foamTex = foamTexture();
  const foamMat = applyGcShader(new THREE.MeshBasicMaterial({ map: foamTex, vertexColors: true, transparent: true, depthWrite: false, opacity: 0.8 }));
  const foamGeo = foam.build();
  const foamMesh = foamGeo ? new THREE.Mesh(foamGeo, foamMat) : null;
  if (foamMesh) { foamMesh.renderOrder = 2; foamMesh.name = 'foam'; group.add(foamMesh); }

  // Wet sand: the strip of beach the water has just left. Darker and more opaque as the tide comes up.
  const wetGeo = wet.build();
  const wetMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#4a3b2a', vertexColors: true, transparent: true, opacity: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  if (wetGeo) { const wm = new THREE.Mesh(wetGeo, wetMat); wm.renderOrder = 1; wm.name = 'wet-sand'; group.add(wm); }

  // Puddles (wet plaza) + tidepools on the west cove sand. Plain wet decals (no reflections).
  const puddles: PuddleDef[] = [
    ...PUDDLES.map((p) => ({ x: p.tx + 0.5, z: p.ty + 0.5, r: 0.68, oil: false })),
    ...TIDEPOOLS.map((p) => ({ ...p, oil: true })),
  ];
  /** Irregular multi-lobed pool: wavy, scalloped perimeter, stretched per pool. `grow` > 1 makes the wider wet-sand rim. */
  const poolGeo = (r: number, seed: number, grow = 1): THREE.BufferGeometry => {
    const N = 36, asp = 0.78 + ((seed * 37) % 7) * 0.07, rot = seed * 1.3;
    const pos: number[] = [0, 0, 0], uv: number[] = [0.5, 0.5], idx: number[] = [];
    for (let j = 0; j < N; j++) {
      const a = (j / N) * Math.PI * 2;
      const w = 1 + 0.2 * Math.sin(3 * a + seed * 2.1) + 0.12 * Math.sin(5 * a + seed * 1.3 + 1) + 0.07 * Math.sin(8 * a + seed * 0.7);
      const rr = r * w * grow;
      const x = Math.cos(a + rot) * rr, y = Math.sin(a + rot) * rr * asp;       // built in XY: the mesh is laid flat below
      pos.push(x, y, 0); uv.push(0.5 + x / (2 * r * 1.35), 0.5 + y / (2 * r * 1.35));
    }
    for (let j = 0; j < N; j++) idx.push(0, 1 + j, 1 + ((j + 1) % N));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };
  const puddleMeshes = puddles.map((p, i) => {
    const mat = applyGcShader(new THREE.MeshBasicMaterial({
      map: shTex, color: p.oil ? '#8fb0b8' : '#7d97a2', transparent: true, opacity: 0.9, depthWrite: false,
    }), { oil: p.oil });
    const m = new THREE.Mesh(poolGeo(p.r, i + 1), mat);
    // a darker, wider rim of wet ground gives the pool a soft edge falloff instead of a hard disc
    const rimMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#4d4a3c', transparent: true, opacity: 0.32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }));
    const rim = new THREE.Mesh(poolGeo(p.r, i + 4, 1.22), rimMat);
    rim.position.z = -0.004; rim.renderOrder = 2;
    m.add(rim);
    m.rotation.x = -Math.PI / 2;
    m.position.set(p.x, 0.035, p.z);
    m.renderOrder = 3;
    m.name = `puddle-${i}`;
    group.add(m);
    return m;
  });

  let lastTide = -1;
  return {
    group, puddles, puddleMeshes,
    setUnlocks(bridgeOn: boolean) { if (bridge) bridge.visible = bridgeOn; },
    update(t, tide01, dread01, waterTint, rain01 = 0, chop01 = 0.1, blood01 = 0, light01 = 1) {
      wetMat.opacity = 0.14 + tide01 * 0.3 + rain01 * 0.08;
      foamMat.color.setScalar(0.5 + 0.5 * Math.min(1, light01)); // unlit foam must not glow against an overcast sea
      // the waterline follows the real tide continuously: the shallows lie thin at dead low, deep and opaque at full high
      const lift = -0.02 + tide01 * 0.15;
      const key = Math.round(tide01 * 200);
      if (key !== lastTide) { if (shallowMesh) shallowMesh.position.y = lift; if (chanMesh) chanMesh.position.y = lift * 0.6; shMat.opacity = 0.4 + tide01 * 0.32; chanMat.opacity = 0.55 + tide01 * 0.2; lastTide = key; }
      for (const m of puddleMeshes) (m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.9 + rain01 * 0.1);
      puddleMeshes.forEach((m, i) => { if (puddles[i].oil) m.scale.setScalar(1 + tide01 * 0.28); else m.scale.setScalar(1 + rain01 * 0.45); });
      deepTex.offset.set(t * 0.012, t * 0.008);
      shTex.offset.set(-t * 0.02, t * 0.015);
      foamMat.opacity = Math.min(0.88, 0.5 + chop01 * 0.12 + (0.3 + chop01 * 0.1) * Math.sin(t * (1.7 + chop01 * 1.6)));
      foamTex.offset.set(Math.sin(t * 0.9) * 0.04, Math.cos(t * 0.7) * 0.04);
      oceanMat.color.set('#cfe4ee');
      if (waterTint) oceanMat.color.lerp(waterTint, 0.8);
      oceanMat.color.lerp(new THREE.Color('#bda96a'), Math.min(1, dread01));
      if (blood01 > 0) oceanMat.color.lerp(new THREE.Color('#a8403a'), blood01 * 0.7);
    },
  };
}

/** Sanctum (wood) or Reliquary (flagstone): 14x12 floor, tall back/side walls, low cut-away front wall. */
export function buildInterior(kind: 'sanctum' | 'reliquary'): THREE.Group {
  const group = new THREE.Group();
  const floor = new MeshBuilder();
  const walls = new MeshBuilder();
  for (let y = 2; y < INTERIOR_H; y++) {
    for (let x = 1; x < INTERIOR_W - 1; x++) {
      if (y === INTERIOR_H - 1 && x !== INTERIOR_EXIT_POS.tx) continue;
      floor.top(x, y, 0, tint(x, y));
    }
  }
  const box = (x0: number, z0: number, w: number, d: number, h: number, shade: number) => {
    walls.top(x0, z0, h, shade * 1.05, w, d);
    const sideShade = shade * 0.8;
    const faces: Array<[number, number, number, number, number, number]> = [
      [x0, z0 + d, 0, 1, w, 0], [x0, z0, 0, -1, w, 0], [x0, z0, -1, 0, 0, d], [x0 + w, z0, 1, 0, 0, d],
    ];
    for (const [fx, fz, dx, dz, w2, d2] of faces) {
      for (let i = 0; i < Math.max(w2, d2); i++) {
        const tx = dx !== 0 ? (dx === 1 ? x0 + w - 1 : x0) : fx + i;
        const tz = dz !== 0 ? (dz === 1 ? z0 + d - 1 : z0) : fz + i;
        walls.side(tx, tz, dx, dz, 0, h, sideShade);
      }
    }
  };
  box(0, 0, INTERIOR_W, 2, 1.9, 0.85);                        // north wall
  box(0, 2, 1, INTERIOR_H - 2, 1.5, 0.85);                    // west
  box(INTERIOR_W - 1, 2, 1, INTERIOR_H - 2, 1.5, 0.85);       // east
  box(0, INTERIOR_H - 1, INTERIOR_EXIT_POS.tx, 1, 0.45, 0.85);                                  // south, left of the exit
  box(INTERIOR_EXIT_POS.tx + 1, INTERIOR_H - 1, INTERIOR_W - INTERIOR_EXIT_POS.tx - 1, 1, 0.45, 0.85); // south, right of the exit
  const floorTex = kind === 'sanctum' ? plankTexture() : flagstoneTexture();
  const wallTex = kind === 'sanctum' ? cliffTexture() : flagstoneTexture();
  const f = texturedMesh(floor.build(), floorTex, `${kind}-floor`);
  const w = texturedMesh(walls.build(), wallTex, `${kind}-walls`);
  if (kind === 'sanctum' && w) (w.material as THREE.MeshLambertMaterial).color.set('#c8a07a');
  if (f) group.add(f);
  if (w) group.add(w);
  group.name = `interior-${kind}`;
  return group;
}
