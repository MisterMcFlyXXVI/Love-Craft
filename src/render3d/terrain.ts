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
  cornerCuts,
} from '../state/gameState';
import { LANDMARKS, RAMPS, rampAt, rampHeight, TERRACE_H } from '../data/worldMap';
import { dreadLookAt } from '../data/dreadLook';
import { applyGcShader } from './gcShader';
const tc = new THREE.Color();
import { cliffTexture, cobbleTexture, flagstoneTexture, foamTexture, grassTexture, plankTexture, sandTexture, tuftMaskTexture, waterTexture } from './pixelTextures';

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

  /** Flat convex polygon at height y (fan from its centroid), world-aligned UVs. */
  poly(pts: Array<[number, number]>, y: number, shade = 1): void {
    if (pts.length < 3) return;
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length, cz = pts.reduce((a, p) => a + p[1], 0) / pts.length;
    const base = this.pos.length / 3;
    this.pos.push(cx, y, cz); this.uv.push(cx * UV_PER_TILE, cz * UV_PER_TILE); this.col.push(shade, shade, shade);
    for (const [x, z] of pts) { this.pos.push(x, y, z); this.uv.push(x * UV_PER_TILE, z * UV_PER_TILE); this.col.push(shade, shade, shade); }
    for (let i = 0; i < pts.length; i++) {
      const a = base + 1 + i, b = base + 1 + ((i + 1) % pts.length);
      // wind so the face points up (+y): (a - c) x (b - c) must have a negative cross z-term in xz
      const ax = pts[i][0] - cx, az = pts[i][1] - cz, bx = pts[(i + 1) % pts.length][0] - cx, bz = pts[(i + 1) % pts.length][1] - cz;
      if (ax * bz - az * bx < 0) this.idx.push(base, a, b); else this.idx.push(base, b, a);
    }
  }

  /** Vertical wall along the segment a->b from y0 up to y1, facing `outward` (x, z). */
  wall(ax: number, az: number, bx: number, bz: number, y0: number, y1: number, ox: number, oz: number, shade = 0.78): void {
    if (y1 - y0 < 0.001) return;
    const len = Math.hypot(bx - ax, bz - az);
    const along = (Math.abs(bx - ax) >= Math.abs(bz - az) ? Math.min(ax, bx) : Math.min(az, bz)) * UV_PER_TILE;
    this.quad([new THREE.Vector3(ax, y0, az), new THREE.Vector3(bx, y0, bz), new THREE.Vector3(bx, y1, bz), new THREE.Vector3(ax, y1, az)],
      [[along, y0 * UV_PER_TILE], [along + len * UV_PER_TILE, y0 * UV_PER_TILE], [along + len * UV_PER_TILE, y1 * UV_PER_TILE], [along, y1 * UV_PER_TILE]],
      new THREE.Vector3(ox, 0, oz), shade);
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
  setUnlocks(bridge: boolean): void;
  /** `tide01`: 0 dead low .. 1 full high. `rain01` wets the plaza puddles; `chop01` livens the foam. `blood01` stains the sea. */
  update(timeSec: number, tide01: number, dread01: number, waterTint?: THREE.Color, rain01?: number, chop01?: number, blood01?: number, light01?: number): void;
}

const isLand = (t: TileKind | undefined): boolean => t !== undefined && t !== 'deep_water' && t !== 'shallow_water' && t !== 'bridge_gap' && t !== 'channel';
const isWaterT = (t: TileKind | undefined): boolean => t === undefined || t === 'deep_water' || t === 'shallow_water' || t === 'channel' || t === 'bridge_gap';

export function buildPeninsulaTerrain(): PeninsulaTerrain {
  const group = new THREE.Group();
  const B: Record<string, MeshBuilder> = { grass: new MeshBuilder(), cobble: new MeshBuilder(), sand: new MeshBuilder(), plank: new MeshBuilder(), cliff: new MeshBuilder() };
  const bridgeB = new MeshBuilder();
  const seabed = new MeshBuilder();
  const shallow = new MeshBuilder();
  const channel = new MeshBuilder();
  const foam = new MeshBuilder();
  const wet = new MeshBuilder();
  // grass tufts overhanging sand / paving at the same height (uv = world, for the grass colour; uv1 = across the edge, for the mask)
  const fringe = { pos: [] as number[], uv: [] as number[], uv1: [] as number[], idx: [] as number[] };
  const FRINGE_W = 0.3;
  const addFringe = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number, y: number): void => {
    const base = fringe.pos.length / 3;
    const along0 = (Math.abs(bx - ax) > 0 ? ax : az) * UV_PER_TILE, along1 = (Math.abs(bx - ax) > 0 ? bx : bz) * UV_PER_TILE;
    const pts: Array<[number, number, number, number]> = [
      [ax, az, along0, 0], [bx, bz, along1, 0], [bx + nx * FRINGE_W, bz + nz * FRINGE_W, along1, FRINGE_W * UV_PER_TILE], [ax + nx * FRINGE_W, az + nz * FRINGE_W, along0, FRINGE_W * UV_PER_TILE],
    ];
    for (const [px, pz, u, v] of pts) { fringe.pos.push(px, y, pz); fringe.uv.push(px * UV_PER_TILE, pz * UV_PER_TILE); fringe.uv1.push(u, v); }
    // wind the quad so it faces up (+y): normal.y of (p1-p0) x (p2-p0) = dz1*dx2 - dx1*dz2 must be positive
    const ex = bx - ax, ez = bz - az;
    if (ez * nx - ex * nz > 0) fringe.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
    else fringe.idx.push(base, base + 2, base + 1, base, base + 3, base + 2);
  };

  const at = (x: number, y: number): TileKind | undefined => (x < 0 || y < 0 || x >= PENINSULA_W || y >= PENINSULA_H ? undefined : PENINSULA_GRID[y][x]);
  const fresh = new MeshBuilder();          // ponds and the upper rivers (tier 1-3): never tidal
  const brokenB = new MeshBuilder();

  // Wrecks, cairns and the grotto are solid but sit on ordinary ground (no stone pedestal under them); sea-stacks keep theirs
  const FLAT_SOLID = new Set(LANDMARKS.filter((l) => l.solid && l.kind !== 'seaStack').map((l) => `${l.tx},${l.ty}`));
  const elevAt = (x: number, y: number): number => PENINSULA_ELEV[y]?.[x] ?? 0;
  const H = TERRACE_H;
  /** What a tile is for shaping: land (with its top height), water (with its surface level) or 'x' (piers, bridges, stairs, rock: never reshaped). */
  type Cls = { c: 'land' | 'water' | 'x'; h: number; t: TileKind | undefined };
  const cls = (x: number, y: number): Cls => {
    const t = at(x, y);
    if (t === undefined || t === 'deep_water' || t === 'shallow_water') return { c: 'water', h: 0, t };
    if (t === 'channel') return { c: 'water', h: elevAt(x, y) * H, t };
    if (rampAt(x, y) || t === 'plank' || t === 'bridge_gap') return { c: 'x', h: elevAt(x, y) * H, t };
    if (t === 'cliff' && !FLAT_SOLID.has(`${x},${y}`)) return { c: 'x', h: CLIFF_HEIGHT, t };
    return { c: 'land', h: elevAt(x, y) * H, t };
  };
  /** Comparison height: water sits a hair below the land at the same tier, so beaches and banks get rounded too. */
  const ch = (c: Cls): number => (c.c === 'water' ? c.h - 0.05 : c.h);
  const sameLow = (a: Cls, b: Cls): boolean => a.c === b.c && a.c !== 'x' && Math.abs(a.h - b.h) < 0.01 && (a.c === 'land' || a.t === b.t);
  const builderFor = (t: TileKind | undefined): MeshBuilder => (t === 'sand' ? B.sand : t === 'cobble' ? B.cobble : B.grass);
  /** Water fill for a cut corner over water of the given kind. */
  const waterTri = (c: Cls, pts: Array<[number, number]>): void => {
    if (c.t === 'shallow_water') { seabed.poly(pts, -0.07); shallow.poly(pts, 0); }
    else if (c.t === 'channel' && c.h <= 0) { seabed.poly(pts, -0.09); channel.poly(pts, 0); }
    else if (c.t === 'channel') { seabed.poly(pts, c.h - 0.3); fresh.poly(pts, c.h - 0.06); }
  };
  // corners: [name, corner offset, the two orthogonal neighbours, the diagonal]
  const CORNERS: Array<{ cx: number; cz: number; a: [number, number]; b: [number, number]; d: [number, number] }> = [
    { cx: 0, cz: 0, a: [0, -1], b: [-1, 0], d: [-1, -1] }, // NW
    { cx: 1, cz: 0, a: [0, -1], b: [1, 0], d: [1, -1] },   // NE
    { cx: 1, cz: 1, a: [0, 1], b: [1, 0], d: [1, 1] },     // SE
    { cx: 0, cz: 1, a: [0, 1], b: [-1, 0], d: [-1, 1] },   // SW
  ];
  const lowerBase = (n: Cls): number => (n.c === 'water' ? n.h - 0.12 : n.h);

  for (let y = 0; y < PENINSULA_H; y++) {
    for (let x = 0; x < PENINSULA_W; x++) {
      const t = PENINSULA_GRID[y][x];
      const s = tint(x, y);
      const me = cls(x, y);
      const e = elevAt(x, y);
      const eh = e * H;
      if (me.c === 'land') {
        // --- convex corners: round off any corner whose three outer neighbours all sit lower (and agree on what is there)
        const mask = cornerCuts(x, y); // shared with the movement code, so what is drawn as water can never be stood on
        const cut = [0, 1, 2, 3].map((i) => (mask & (1 << i)) !== 0);
        const pts: Array<[number, number]> = [];
        CORNERS.forEach((k, i) => {
          const px = x + k.cx, pz = y + k.cz;
          if (!cut[i]) { pts.push([px, pz]); return; }
          // the two half-edge points around this corner, in perimeter order (NW, NE, SE, SW clockwise in x/z)
          const prev = CORNERS[(i + 3) % 4], next = CORNERS[(i + 1) % 4];
          pts.push([px + (x + prev.cx - px) * 0.5, pz + (y + prev.cz - pz) * 0.5]);
          pts.push([px + (x + next.cx - px) * 0.5, pz + (y + next.cz - pz) * 0.5]);
        });
        const top = t === 'cliff' ? (e > 0 ? B.grass : B.sand) : builderFor(t);
        top.poly(pts, eh, s);
        if (top === B.grass && t !== 'cliff') {
          for (const [dx, dz] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as Array<[number, number]>) {
            const n = cls(x + dx, y + dz);
            if (n.c !== 'land' || (n.t !== 'sand' && n.t !== 'cobble') || Math.abs(n.h - eh) > 0.01) continue;
            const ci = dx === 0 ? (dz < 0 ? [0, 1] : [3, 2]) : dx > 0 ? [1, 2] : [0, 3];
            if (cut[ci[0]] || cut[ci[1]]) continue;
            const a = CORNERS[ci[0]], b = CORNERS[ci[1]];
            addFringe(x + a.cx, y + a.cz, x + b.cx, y + b.cz, dx, dz, eh + 0.006);
          }
        }
        if (t === 'sand' && e === 0 && [[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dz]) => { const n = at(x + dx, y + dz); return n === 'shallow_water' || n === 'deep_water' || n === 'channel'; })) wet.poly(pts, 0.022, 1);
        // walls on the four edges (trimmed where a corner was cut), down to whatever is lower beyond
        const EDGES: Array<{ dx: number; dz: number; c0: number; c1: number }> = [
          { dx: 0, dz: -1, c0: 0, c1: 1 }, { dx: 1, dz: 0, c0: 1, c1: 2 }, { dx: 0, dz: 1, c0: 2, c1: 3 }, { dx: -1, dz: 0, c0: 3, c1: 0 },
        ];
        for (const ed of EDGES) {
          const n = cls(x + ed.dx, y + ed.dz);
          if (n.c === 'x' && n.t === 'cliff') continue;
          if (ch(n) >= me.h - 0.001 && !(n.c === 'x' && n.h < me.h - 0.01)) continue;
          const base = n.c === 'x' ? n.h : lowerBase(n);
          if (base >= eh) continue;
          const p0 = CORNERS[ed.c0], p1 = CORNERS[ed.c1];
          let ax = x + p0.cx, az = y + p0.cz, bx = x + p1.cx, bz = y + p1.cz;
          if (cut[ed.c0]) { ax = (ax + bx) / 2; az = (az + bz) / 2; }
          if (cut[ed.c1]) { bx = (x + p0.cx + bx) / 2; bz = (y + p0.cz + bz) / 2; }
          if (Math.hypot(bx - ax, bz - az) < 0.01) continue;
          B.cliff.wall(ax, az, bx, bz, base, eh, ed.dx, ed.dz, 0.8);
        }
        // the diagonal face and the lower floor of each cut corner
        CORNERS.forEach((k, i) => {
          if (!cut[i]) return;
          const A = cls(x + k.a[0], y + k.a[1]);
          const px = x + k.cx, pz = y + k.cz;
          const prev = CORNERS[(i + 3) % 4], next = CORNERS[(i + 1) % 4];
          const q1: [number, number] = [px + (x + prev.cx - px) * 0.5, pz + (y + prev.cz - pz) * 0.5];
          const q2: [number, number] = [px + (x + next.cx - px) * 0.5, pz + (y + next.cz - pz) * 0.5];
          const ox = px - (x + 0.5), oz = pz - (y + 0.5);
          B.cliff.wall(q1[0], q1[1], q2[0], q2[1], lowerBase(A), eh, ox, oz, 0.8);
          const tri: Array<[number, number]> = [q1, [px, pz], q2];
          if (A.c === 'land') builderFor(A.t).poly(tri, A.h, s); else waterTri(A, tri);
        });
      } else if (me.c === 'water') {
        // --- concave corners: where three neighbours stand higher, fill the inside corner so the cliff line runs diagonally
        CORNERS.forEach((k) => {
          const A = cls(x + k.a[0], y + k.a[1]), Bn = cls(x + k.b[0], y + k.b[1]), D = cls(x + k.d[0], y + k.d[1]);
          if (A.c !== 'land' || !sameLow(A, Bn) || !sameLow(A, D) || A.h <= ch(me) + 0.001) return;
          const px = x + k.cx, pz = y + k.cz;
          const q1: [number, number] = [px + (k.cx ? -0.5 : 0.5), pz], q2: [number, number] = [px, pz + (k.cz ? -0.5 : 0.5)];
          builderFor(A.t).poly([q1, [px, pz], q2], A.h, s);
          B.cliff.wall(q1[0], q1[1], q2[0], q2[1], lowerBase(me), A.h, (x + 0.5) - px, (y + 0.5) - pz, 0.8);
        });
      }
      switch (t) {
        case 'channel': {
          if (e > 0) {
            seabed.top(x, y, eh - 0.3, s); fresh.top(x, y, eh - 0.06, 1);
            // rock under the lip wherever the ground or water beyond is lower (behind the waterfall sheets)
            for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
              const n = cls(x + dx, y + dz);
              const nb = n.c === 'water' ? n.h - 0.12 : n.h;
              if (nb < eh - 0.3) B.cliff.side(x, y, dx, dz, nb, eh - 0.06, 0.72);
            }
          } else { seabed.top(x, y, -0.09, s); channel.top(x, y, 0, 1); }
          break;
        }
        case 'plank': B.plank.top(x, y, 0.12, 1); break;
        case 'cliff': {
          if (FLAT_SOLID.has(`${x},${y}`)) break; // drawn as land above
          B.cliff.top(x, y, CLIFF_HEIGHT, s);
          for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
            const n = at(x + dx, y + dz);
            if (n !== 'cliff') B.cliff.side(x, y, dx, dz, n === undefined ? 0 : -0.1, CLIFF_HEIGHT);
          }
          break;
        }
        case 'shallow_water': {
          // round the shallow rim against open sea the same way as the land: cut convex corners, fill concave ones
          const deep = (xx: number, yy: number): boolean => { const n = at(xx, yy); return n === undefined || n === 'deep_water'; };
          const pts: Array<[number, number]> = [];
          CORNERS.forEach((k, i) => {
            const px = x + k.cx, pz = y + k.cz;
            if (!(deep(x + k.a[0], y + k.a[1]) && deep(x + k.b[0], y + k.b[1]) && deep(x + k.d[0], y + k.d[1]))) { pts.push([px, pz]); return; }
            const prev = CORNERS[(i + 3) % 4], next = CORNERS[(i + 1) % 4];
            pts.push([px + (x + prev.cx - px) * 0.5, pz + (y + prev.cz - pz) * 0.5]);
            pts.push([px + (x + next.cx - px) * 0.5, pz + (y + next.cz - pz) * 0.5]);
          });
          seabed.poly(pts, -0.07, s); shallow.poly(pts, 0, 1);
          break;
        }
        case 'deep_water': {
          CORNERS.forEach((k) => {
            const sh = (xx: number, yy: number): boolean => at(xx, yy) === 'shallow_water';
            if (!(sh(x + k.a[0], y + k.a[1]) && sh(x + k.b[0], y + k.b[1]) && sh(x + k.d[0], y + k.d[1]))) return;
            const px = x + k.cx, pz = y + k.cz;
            const tri: Array<[number, number]> = [[px + (k.cx ? -0.5 : 0.5), pz], [px, pz], [px, pz + (k.cz ? -0.5 : 0.5)]];
            seabed.poly(tri, -0.07, s); shallow.poly(tri, 0, 1);
          });
          break;
        }
        case 'bridge_gap': {
          // the river runs on under the bridge; the bridge itself is planks + rails (repaired) or splintered stubs (broken)
          seabed.top(x, y, -0.09, s); channel.top(x, y, 0, 1);
          bridgeB.top(x, y, 0.16, 1);
          const edgeRow = at(x, y - 1) !== 'bridge_gap';
          bridgeB.side(x, y, 0, edgeRow ? -1 : 1, -0.05, 0.16, 0.7);
          const stub = at(x - 1, y) !== 'bridge_gap' || at(x + 1, y) !== 'bridge_gap';
          if (stub) { brokenB.top(x, y, 0.16, 0.9, 1, 1); brokenB.side(x, y, 0, edgeRow ? -1 : 1, -0.05, 0.16, 0.7); }
          break;
        }
        default: break;
      }
      // Shoreline foam on the water side of every land/water edge, at that water's own level
      if (t === 'shallow_water' || t === 'deep_water' || t === 'bridge_gap' || t === 'channel') {
        const fy = (t === 'channel' && e > 0 ? eh - 0.03 : 0.03);
        for (const [dx, dz] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) {
          const nt = at(x + dx, y + dz);
          if (!isLand(nt) || elevAt(x + dx, y + dz) * H < fy - 0.1) continue;
          const W = 0.34;
          const fx = dx === -1 ? x : dx === 1 ? x + 1 - W : x, fz = dz === -1 ? y : dz === 1 ? y + 1 - W : y;
          foam.top(fx, fz, fy, 1, dx !== 0 ? W : 1, dz !== 0 ? W : 1);
        }
      }
    }
  }
  void isWaterT;

  // Stairs / Ramp: stone steps (four per tile) climbing along the ramp's direction, with stepped side walls
  for (const r of RAMPS) {
    const len = (r.dx !== 0 ? r.x1 - r.x0 : r.y1 - r.y0) + 1;
    const steps = len * 4;
    for (let i = 0; i < steps; i++) {
      const u0 = i / steps * len, u1 = (i + 1) / steps * len;
      const hStep = (r.lo + (r.hi - r.lo) * (i + 1) / steps) * H;
      const hPrev = (r.lo + (r.hi - r.lo) * i / steps) * H;
      // map (u along the rise, v across) to world
      const toW = (u: number, v: number): [number, number] => {
        if (r.dx > 0) return [r.x0 + u, r.y0 + v];
        if (r.dx < 0) return [r.x1 + 1 - u, r.y0 + v];
        if (r.dy > 0) return [r.x0 + v, r.y0 + u];
        return [r.x0 + v, r.y1 + 1 - u];
      };
      const wid = r.dx !== 0 ? r.y1 - r.y0 + 1 : r.x1 - r.x0 + 1;
      const c = [toW(u0, 0), toW(u1, 0), toW(u1, wid), toW(u0, wid)];
      B.cobble.poly(c, hStep, i % 2 ? 0.95 : 1.02);
      const [rx0, rz0] = toW(u0, 0), [rx1, rz1] = toW(u0, wid);
      B.cliff.wall(rx0, rz0, rx1, rz1, hPrev, hStep, -r.dx, -r.dy, 0.86);   // riser
      for (const v of [0, wid]) {                                         // side walls down to the ground beside the stairs
        const [ax, az] = toW(u0, v), [bx, bz] = toW(u1, v);
        const sx = r.dx !== 0 ? 0 : (v === 0 ? -1 : 1), sz = r.dx !== 0 ? (v === 0 ? -1 : 1) : 0;
        const nx = Math.floor((ax + bx) / 2 + sx * 0.5), nz = Math.floor((az + bz) / 2 + sz * 0.5);
        const nb = cls(nx, nz);
        const floor = nb.c === 'water' ? nb.h - 0.12 : nb.h;
        if (floor < hStep) B.cliff.wall(ax, az, bx, bz, floor, hStep, sx, sz, 0.74);
      }
    }
    void rampHeight;
  }

  // Terrain meshes (all share the rolling-log shader via texturedMesh)
  const tex = { grass: grassTexture(), cobble: cobbleTexture(), sand: sandTexture(), plank: plankTexture(), cliff: cliffTexture() };
  for (const k of Object.keys(B)) {
    const m = texturedMesh(B[k].build(), tex[k as keyof typeof tex], `terrain-${k}`, k === 'grass' ? 'grass' : 'pave');
    if (m) group.add(m);
  }
  if (fringe.pos.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(fringe.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(fringe.uv, 2));
    g.setAttribute('uv1', new THREE.Float32BufferAttribute(fringe.uv1, 2));
    g.setAttribute('aSway', new THREE.Float32BufferAttribute(fringe.uv1.filter((_, i) => i % 2 === 1).map((v) => (v > 0 ? 0.035 : 0)), 1)); // tuft tips stir
    g.setAttribute('color', new THREE.Float32BufferAttribute(fringe.pos.map(() => 1), 3));
    g.setIndex(fringe.idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(fringe.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // flat ground: always up
    const mask = tuftMaskTexture(); mask.channel = 1; mask.flipY = false; // row 0 = the grass edge
    const fm = new THREE.Mesh(g, applyGcShader(new THREE.MeshLambertMaterial({ map: tex.grass, alphaMap: mask, alphaTest: 0.5, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), { season: 'grass' }));
    fm.name = 'terrain-fringe';
    group.add(fm);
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

  // Ponds and upper rivers: clear fresh water, a little bluer than the tidal channels, and never lifted by the tide
  const frGeo = fresh.build();
  const freshTex = waterTexture(false);
  const freshMat = applyGcShader(new THREE.MeshLambertMaterial({ map: freshTex, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, color: '#7fcfe6' }), { oil: true });
  if (frGeo) { const fm = new THREE.Mesh(frGeo, freshMat); fm.renderOrder = 1; fm.name = 'fresh-water'; group.add(fm); }
  const broken = texturedMesh(brokenB.build(), tex.plank, 'bridge-broken');
  if (broken) { (broken.material as THREE.MeshLambertMaterial).color.set('#8a7a66'); group.add(broken); }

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

  // Low-tide wrack line: organic kelp clumps and broken foam lace along the sand's waterline. Two merged decal meshes
  // (cheap), exposed as the tide falls and hidden again as it climbs, so the shore reads differently at each tide state.
  interface BlobBuf { pos: number[]; idx: number[] }
  const kelpBuf: BlobBuf = { pos: [], idx: [] }, laceBuf: BlobBuf = { pos: [], idx: [] };
  const addLobed = (buf: BlobBuf, cx: number, cz: number, r: number, asp: number, rot: number, seed: number, y: number, N = 18): void => {
    const base = buf.pos.length / 3;
    buf.pos.push(cx, y, cz);
    for (let j = 0; j < N; j++) {
      const a = (j / N) * Math.PI * 2;
      const w = 1 + 0.24 * Math.sin(3 * a + seed * 2.1) + 0.13 * Math.sin(5 * a + seed * 1.3 + 1) + 0.07 * Math.sin(7 * a + seed * 0.7);
      const rr = r * w, lx = Math.cos(a) * rr, lz = Math.sin(a) * rr * asp;
      buf.pos.push(cx + lx * Math.cos(rot) - lz * Math.sin(rot), y, cz + lx * Math.sin(rot) + lz * Math.cos(rot));
    }
    for (let j = 0; j < N; j++) buf.idx.push(base, base + 1 + j, base + 1 + ((j + 1) % N));
  };
  const geoFromBlob = (buf: BlobBuf): THREE.BufferGeometry | null => {
    if (!buf.pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    g.setIndex(buf.idx);
    return g;
  };
  const tHash = (x: number, y: number, s: number): number => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  for (let y = 1; y < PENINSULA_H - 1; y++) for (let x = 1; x < PENINSULA_W - 1; x++) {
    if (PENINSULA_GRID[y][x] !== 'sand' || elevAt(x, y) !== 0) continue;
    const dirs: Array<[number, number]> = [];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nt = at(x + dx, y + dz);
      if (nt === 'shallow_water' || nt === 'deep_water' || nt === 'channel') dirs.push([dx, dz]);
    }
    if (!dirs.length) continue;
    const h = tHash(x, y, 7);
    if (h > 0.72) continue;                                  // sparse, uneven clumps (never a row of discs)
    const [dx, dz] = dirs[Math.floor(tHash(x, y, 11) * dirs.length)];
    const tx = -dz, tz = dx, side = tHash(x, y, 13) * 2 - 1;
    const cx = x + 0.5 + dx * 0.3 + tx * side * 0.24, cz = y + 0.5 + dz * 0.3 + tz * side * 0.24;
    const seed = x * 1.7 + y * 2.3, rot = Math.atan2(tz, tx), r = 0.15 + tHash(x, y, 17) * 0.16;
    addLobed(kelpBuf, cx, cz, r, 1.6 + tHash(x, y, 19) * 0.8, rot + tHash(x, y, 23) * 0.6, seed, 0.027);
    if (h < 0.42) addLobed(laceBuf, cx - dx * 0.08, cz - dz * 0.08, r * 1.35, 0.65, rot + 0.4, seed + 2.3, 0.03, 14);
  }
  const kelpMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#57502e', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const kelpGeo = geoFromBlob(kelpBuf);
  const kelpMesh = kelpGeo ? new THREE.Mesh(kelpGeo, kelpMat) : null;
  if (kelpMesh) { kelpMesh.renderOrder = 2; kelpMesh.name = 'tide-wrack-kelp'; group.add(kelpMesh); }
  const laceMat = applyGcShader(new THREE.MeshBasicMaterial({ color: '#e4f2e8', transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  const laceGeo = geoFromBlob(laceBuf);
  const laceMesh = laceGeo ? new THREE.Mesh(laceGeo, laceMat) : null;
  if (laceMesh) { laceMesh.renderOrder = 2; laceMesh.name = 'tide-wrack-foam'; group.add(laceMesh); }

  let lastTide = -1;
  return {
    group, puddles, puddleMeshes,
    setUnlocks(bridgeOn: boolean) { if (bridge) bridge.visible = bridgeOn; if (broken) broken.visible = !bridgeOn; },
    update(t, tide01, dread01, waterTint, rain01 = 0, chop01 = 0.1, blood01 = 0, light01 = 1) {
      wetMat.opacity = 0.14 + tide01 * 0.3 + rain01 * 0.08;
      foamMat.color.setScalar(0.5 + 0.5 * Math.min(1, light01)); // unlit foam must not glow against an overcast sea
      // the wrack line shows as the tide falls, and storm chop lifts pale foam lace off it
      const exposed = Math.max(0, 1 - tide01 * 1.12);
      kelpMat.opacity = 0.68 * exposed;
      laceMat.opacity = exposed * (0.18 + chop01 * 0.22 + rain01 * 0.08) * (0.78 + 0.22 * Math.sin(t * 1.1));
      // the waterline follows the real tide continuously: the shallows lie thin at dead low, deep and opaque at full high
      const lift = -0.02 + tide01 * 0.15;
      const key = Math.round(tide01 * 200);
      if (key !== lastTide) { if (shallowMesh) shallowMesh.position.y = lift; if (chanMesh) chanMesh.position.y = lift * 0.6; shMat.opacity = 0.4 + tide01 * 0.32; chanMat.opacity = 0.55 + tide01 * 0.2; lastTide = key; }
      for (const m of puddleMeshes) (m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, 0.9 + rain01 * 0.1);
      puddleMeshes.forEach((m, i) => { const rip = 1 + Math.sin(t * (1.1 + chop01 * 1.4) + i * 1.7) * (0.012 + chop01 * 0.03 + rain01 * 0.02) * (puddles[i].oil ? 1.6 : 1); if (puddles[i].oil) m.scale.setScalar((1 + tide01 * 0.28) * rip); else m.scale.setScalar((1 + rain01 * 0.45) * rip); });
      deepTex.offset.set(t * 0.012, t * 0.008);
      shTex.offset.set(-t * 0.02, t * 0.015);
      freshTex.offset.set(t * 0.03, t * 0.05);
      // Pass 22: surf sets. A slow swell envelope makes the shoreline foam surge and ebb; rougher seas surge harder and faster, calm ones barely at all.
      const surge = Math.pow(0.5 + 0.5 * Math.sin(t * (0.42 + chop01 * 0.5)), 2);
      foamMat.opacity = Math.min(0.9, 0.46 + surge * (0.1 + chop01 * 0.18) + chop01 * 0.1 + (0.26 + chop01 * 0.1) * Math.sin(t * (1.7 + chop01 * 1.6)) * (0.7 + 0.3 * surge));
      // Dread tints the foam with the grade's water highlight (stays bright: it keeps the shoreline readable against the dark sea)
      if (dread01 > 0.05) { const dw = dreadLookAt(dread01).water; tc.setRGB(Math.min(1, dw[0] * 1.5 + 0.35), Math.min(1, dw[1] * 1.5 + 0.35), Math.min(1, dw[2] * 1.5 + 0.35)); foamMat.color.multiplyScalar(0.6).add(tc.multiplyScalar(0.4 * Math.min(1, light01 + 0.3))); foamMat.color.r = Math.min(1, foamMat.color.r); foamMat.color.g = Math.min(1, foamMat.color.g); foamMat.color.b = Math.min(1, foamMat.color.b); }
      foamTex.offset.set(Math.sin(t * 0.9) * 0.04, Math.cos(t * 0.7) * 0.04);
      oceanMat.color.set('#cfe4ee');
      if (waterTint) oceanMat.color.lerp(waterTint, 0.8);
      // Pass A Dread guardrail: hue-shift the sea (bruised teal -> violet-slate), never grey it out
      if (dread01 > 0) {
        const dw = dreadLookAt(dread01).water;
        oceanMat.color.lerp(tc.setRGB(dw[0], dw[1], dw[2]), Math.min(0.82, dread01 * 0.82));
      }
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
