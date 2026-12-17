import * as THREE from 'three';
import { DOORS, DoorDef, HALL_EXIT_TILE, ROOMS, RoomDef, doorOpen, roomUnlocked } from '../data/sanctumRooms';
import type { RoomId } from '../types';
import { applyGcShader } from './gcShader';
import { Kit, Tone } from './proceduralModels';
import { cliffTexture, flagstoneTexture, plankTexture } from './pixelTextures';
import { MeshBuilder, texturedMesh, tint } from './terrain';

/** Default floor / wall look per room (colour multipliers on the shared painted 64px textures). */
export const ROOM_LOOK: Record<RoomId, { floor: string; wall: string; floorTex: 'plank' | 'flag'; wallTex: 'cliff' | 'flag' }> = {
  hall: { floor: '#ffffff', wall: '#c8a07a', floorTex: 'plank', wallTex: 'cliff' },
  study: { floor: '#b8946c', wall: '#9a7656', floorTex: 'plank', wallTex: 'cliff' },
  kitchen: { floor: '#e6d8c2', wall: '#dcb88a', floorTex: 'flag', wallTex: 'cliff' },
  bedchamber: { floor: '#d6b8c4', wall: '#b898a8', floorTex: 'plank', wallTex: 'cliff' },
  cellar: { floor: '#8fa6a6', wall: '#6c868c', floorTex: 'flag', wallTex: 'flag' },
};

export interface PlanDoor { def: DoorDef; closed: THREE.Group; open: THREE.Group }
export interface SanctumPlan {
  group: THREE.Group;
  rooms: Record<RoomId, THREE.Group>;
  doors: PlanDoor[];
  /** Show only the rooms / doorways the manor tier has opened. */
  setTier(tier: number): void;
}

const lambert = (color: string): THREE.MeshLambertMaterial => applyGcShader(new THREE.MeshLambertMaterial({ color }));
const boxMesh = (w: number, h: number, d: number, x: number, y: number, z: number, color: string): THREE.Mesh => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), lambert(color));
  m.position.set(x, y, z);
  return m;
};

/** Walls for one room: [x0, z0, w, d, height] boxes, drawn with the same four-sided block the original interior used. */
const WALLS: Record<RoomId, Array<[number, number, number, number, number]>> = {
  hall: [[0, 0, 14, 2, 1.9], [0, 2, 1, 10, 1.5], [13, 2, 1, 4, 1.5], [13, 7, 1, 5, 1.5], [0, 11, 7, 1, 0.45], [8, 11, 6, 1, 0.45]],
  study: [[14, 0, 9, 2, 1.9], [22, 2, 1, 4, 1.5], [22, 7, 1, 4, 1.5], [14, 11, 3, 1, 0.45], [18, 11, 5, 1, 0.45]],
  kitchen: [[23, 0, 9, 2, 1.9], [31, 2, 1, 10, 1.5], [23, 11, 3, 1, 0.45], [27, 11, 5, 1, 0.45]],
  bedchamber: [[13, 12, 1, 9, 1.5], [22, 12, 1, 9, 1.5], [14, 20, 8, 1, 0.45]],
  cellar: [[31, 12, 1, 9, 1.5], [23, 20, 8, 1, 0.45]],
};

function addBox(b: MeshBuilder, x0: number, z0: number, w: number, d: number, h: number, shade: number): void {
  b.top(x0, z0, h, shade * 1.05, w, d);
  const side = shade * 0.8;
  for (let i = 0; i < w; i++) { b.side(x0 + i, z0 + d - 1, 0, 1, 0, h, side); b.side(x0 + i, z0, 0, -1, 0, h, side); }
  for (let i = 0; i < d; i++) { b.side(x0, z0 + i, -1, 0, 0, h, side); b.side(x0 + w - 1, z0 + i, 1, 0, 0, h, side); }
}

function floorTiles(room: RoomDef): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let y = room.y0; y <= room.y1; y++) for (let x = room.x0; x <= room.x1; x++) out.push([x, y]);
  for (const d of DOORS) if (d.from === room.id) out.push([d.tx, d.ty]);
  if (room.id === 'hall') out.push([HALL_EXIT_TILE.tx, HALL_EXIT_TILE.ty]);
  return out;
}

// ---------------------------------------------------------------- fixed furniture (vertex-coloured, procedural, no textures)
function mesh(k: Kit, x: number, z: number): THREE.Mesh { const m = k.build(); m.position.set(x, 0, z); return m; }
const BOOKS: Tone[] = ['#8a2f2f', '#2f5a6a', '#c9a24a', '#4a3a6a', '#3f6a3a', '#a85a2f', '#d8cdb0'];

function studyFurniture(): THREE.Object3D[] {
  const k = new Kit();
  k.box([6.1, 1.7, 0.5], [18.0, 0.85, 2.3], '#5a3d26');                       // shelf carcass
  for (let row = 0; row < 4; row++) {
    k.box([5.9, 0.06, 0.52], [18.0, 0.22 + row * 0.4, 2.31], '#3a2616');
    let x = 15.15;
    for (let i = 0; i < 17; i++) {
      const w = 0.18 + ((i * 7 + row * 3) % 4) * 0.05, h = 0.26 + ((i * 5 + row) % 4) * 0.04;
      k.box([w, h, 0.3], [x + w / 2, 0.25 + row * 0.4 + h / 2, 2.46], BOOKS[(i + row * 2) % BOOKS.length]);
      x += w + 0.03;
      if (x > 20.9) break;
    }
  }
  const d = new Kit();                                                           // reading desk (x19..20, y4)
  d.box([2.0, 0.1, 0.9], [20.0, 0.7, 4.5], '#7a5233').box([0.12, 0.7, 0.12], [19.1, 0.35, 4.15], '#4a3220').box([0.12, 0.7, 0.12], [20.9, 0.35, 4.15], '#4a3220')
    .box([0.12, 0.7, 0.12], [19.1, 0.35, 4.85], '#4a3220').box([0.12, 0.7, 0.12], [20.9, 0.35, 4.85], '#4a3220')
    .box([0.55, 0.05, 0.4], [19.7, 0.78, 4.5], '#e6dcc0').box([0.3, 0.3, 0.05], [20.5, 0.95, 4.3], '#5a4a30').blob(0.09, [20.45, 1.05, 4.62], 'glow');
  const a = mesh(k, 0, 0), b = mesh(d, 0, 0);
  return [a, b];
}
function kitchenFurniture(): THREE.Object3D[] {
  const k = new Kit();
  k.box([3.0, 0.75, 0.62], [25.5, 0.375, 2.36], '#8a7a66').box([3.1, 0.07, 0.7], [25.5, 0.78, 2.38], '#d8cdb8');
  for (let i = 0; i < 3; i++) k.box([0.9, 0.04, 0.3], [24.5 + i, 1.4, 2.2], '#5a4430');
  const jars: Tone[] = ['#7fb878', '#e0b0c8', '#d8c46a', '#8aa8d0', '#c9703a'];
  for (let i = 0; i < 9; i++) k.cyl(0.11, 0.26, [24.2 + i * 0.32, 1.57, 2.22], jars[i % jars.length], 6);
  k.box([2.0, 0.95, 0.72], [29.0, 0.475, 2.4], '#2a2626').box([0.6, 0.34, 0.05], [28.6, 0.5, 2.78], 'flame').box([0.6, 0.34, 0.05], [29.4, 0.5, 2.78], '#ff9a3d')
    .cyl(0.14, 1.0, [29.0, 1.45, 2.3], '#1c1a1a', 6).box([1.9, 0.05, 0.62], [29.0, 0.98, 2.4], '#403a3a').cyl(0.2, 0.2, [28.7, 1.1, 2.4], '#8a8a90', 8);
  k.box([2.0, 0.55, 2.0], [28.0, 0.275, 7.0], '#8a6a46').box([2.1, 0.06, 2.1], [28.0, 0.58, 7.0], '#d8cdb0')
    .cyl(0.24, 0.12, [27.6, 0.67, 6.7], '#e8e0cc', 8).cyl(0.18, 0.1, [28.4, 0.67, 7.3], '#7a5a3a', 6).box([0.5, 0.05, 0.3], [28.2, 0.64, 6.6], '#9a2f2f');
  return [mesh(k, 0, 0)];
}
function bedFurniture(): THREE.Object3D[] {
  const k = new Kit();
  k.box([2.0, 0.34, 3.0], [20.0, 0.17, 13.5], '#4a2f3a').box([1.82, 0.22, 2.8], [20.0, 0.45, 13.5], '#c9b6d4').box([1.82, 0.1, 1.5], [20.0, 0.61, 14.25], '#8a5a78')
    .box([1.5, 0.16, 0.5], [20.0, 0.62, 12.35], '#ece4f0').box([2.1, 1.1, 0.14], [20.0, 0.75, 12.05], '#3a2230');
  for (const sx of [-1, 1]) for (const sz of [12.1, 14.9]) k.cyl(0.07, 0.95, [20.0 + sx * 0.98, 0.5, sz], '#3a2230', 5);
  k.box([1.9, 1.5, 0.6], [16.0, 0.75, 12.4], '#5a3a46').box([0.9, 1.3, 0.05], [15.55, 0.78, 12.72], '#6a4656').box([0.9, 1.3, 0.05], [16.45, 0.78, 12.72], '#6a4656')
    .blob(0.05, [15.95, 0.8, 12.76], '#c9a24a', [1, 1, 1], 0).blob(0.05, [16.05, 0.8, 12.76], '#c9a24a', [1, 1, 1], 0);
  k.box([0.5, 0.45, 0.4], [17.6, 0.225, 13.7], '#4a2f3a').blob(0.08, [17.6, 0.55, 13.7], 'glow');                // night table + candle
  return [mesh(k, 0, 0)];
}
function cellarFurniture(): THREE.Object3D[] {
  const k = new Kit();
  k.box([2.0, 1.3, 0.55], [25.0, 0.65, 12.35], '#4a3a2c');
  for (let row = 0; row < 3; row++) for (let i = 0; i < 6; i++) k.cyl(0.1, 0.42, [24.2 + i * 0.32, 0.3 + row * 0.4, 12.65], i % 3 === 0 ? '#3f6a3a' : '#6a2a2a', 6, 0.1, [Math.PI / 2, 0, 0]);
  k.cyl(0.9, 0.22, [27.0, 0.11, 16.0], '#5a5a60', 8).cyl(0.62, 0.7, [27.0, 0.55, 16.0], '#3a3a42', 8).cyl(0.7, 0.12, [27.0, 0.95, 16.0], '#6a6a72', 8).blob(0.2, [27.0, 1.2, 16.0], '#9ff0d0', [1, 1.3, 1], 1);
  k.box([0.5, 0.9, 0.5], [29.6, 0.45, 12.6], '#3a3a42').blob(0.12, [29.6, 1.0, 12.6], 'flame', [1, 1.4, 1], 1);
  k.box([0.5, 0.9, 0.5], [23.6, 0.45, 18.6], '#3a3a42').blob(0.12, [23.6, 1.0, 18.6], '#7fe0c0', [1, 1.4, 1], 1);
  const out: THREE.Object3D[] = [mesh(k, 0, 0)];
  const chalk = (r0: number, r1: number): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.RingGeometry(r0, r1, 28), applyGcShader(new THREE.MeshBasicMaterial({ color: '#e0dcc8', transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
    m.rotation.x = -Math.PI / 2; m.position.set(27.0, 0.035, 16.0); m.renderOrder = 2;
    return m;
  };
  out.push(chalk(2.15, 2.27), chalk(1.55, 1.63));
  for (let i = 0; i < 5; i++) {                                                  // pentagram spokes
    const a = (i / 5) * Math.PI * 2 - Math.PI / 2, a2 = ((i + 2) / 5) * Math.PI * 2 - Math.PI / 2;
    const dx = Math.cos(a2) - Math.cos(a), dz = Math.sin(a2) - Math.sin(a), len = Math.hypot(dx, dz) * 2.15;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.07), applyGcShader(new THREE.MeshBasicMaterial({ color: '#e0dcc8', transparent: true, opacity: 0.7, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })));
    m.rotation.x = -Math.PI / 2; m.rotation.z = Math.atan2(-dz, dx);
    m.position.set(27.0 + ((Math.cos(a) + Math.cos(a2)) / 2) * 2.15, 0.036, 16.0 + ((Math.sin(a) + Math.sin(a2)) / 2) * 2.15); m.renderOrder = 2;
    out.push(m);
  }
  return out;
}

/** Pass 11: the Storage chest against the Hall's north wall (tile 5,2). */
function hallFurniture(): THREE.Object3D[] {
  const k = new Kit();
  k.box([1.0, 0.55, 0.62], [5.5, 0.275, 2.55], '#6a4528').box([1.06, 0.07, 0.68], [5.5, 0.1, 2.55], '#3a2616').box([1.06, 0.07, 0.68], [5.5, 0.5, 2.55], '#3a2616')
    .cyl(0.31, 1.0, [5.5, 0.62, 2.55], '#7a5230', 8, 0.31, [0, 0, Math.PI / 2])
    .box([0.1, 0.62, 0.7], [5.1, 0.31, 2.55], '#b89a4a').box([0.1, 0.62, 0.7], [5.9, 0.31, 2.55], '#b89a4a')
    .box([0.12, 0.16, 0.06], [5.5, 0.48, 2.88], '#d8b45a').blob(0.05, [5.5, 0.48, 2.92], '#f0d890', [1, 1, 0.6], 0);
  return [mesh(k, 0, 0)];
}
const FURNITURE: Record<RoomId, () => THREE.Object3D[]> = {
  hall: hallFurniture, study: studyFurniture, kitchen: kitchenFurniture, bedchamber: bedFurniture, cellar: cellarFurniture,
};

// ---------------------------------------------------------------- doorways
function buildDoor(d: DoorDef): PlanDoor {
  const closed = new THREE.Group(), open = new THREE.Group();
  const cx = d.tx + 0.5, cz = d.ty + 0.5, wood = '#6b4a2e', dark = '#3a2616', brass = '#c9a24a';
  if (d.axis === 'x') {
    closed.add(boxMesh(0.8, 1.45, 1.0, cx, 0.725, cz, wood), boxMesh(0.86, 0.1, 1.04, cx, 1.0, cz, dark), boxMesh(0.86, 0.1, 1.04, cx, 0.4, cz, dark));
    const lock = boxMesh(0.12, 0.2, 0.16, cx + 0.44, 0.72, cz + 0.28, brass); closed.add(lock);
    open.add(boxMesh(1.0, 0.4, 1.12, cx, 1.3, cz, dark), boxMesh(1.04, 0.07, 1.16, cx, 1.1, cz, '#8a6a42'));
    open.add(boxMesh(1.0, 0.025, 0.86, cx, 0.015, cz, '#7a2f2f'));
  } else {
    closed.add(boxMesh(1.0, 0.95, 0.45, cx, 0.475, cz, wood), boxMesh(1.04, 0.1, 0.5, cx, 0.7, cz, dark));
    closed.add(boxMesh(0.2, 0.12, 0.1, cx + 0.28, 0.5, cz + 0.26, brass));
    open.add(boxMesh(0.14, 0.9, 0.34, d.tx + 0.08, 0.45, cz, dark), boxMesh(0.14, 0.9, 0.34, d.tx + 0.92, 0.45, cz, dark));
    open.add(boxMesh(0.2, 0.06, 0.4, d.tx + 0.08, 0.93, cz, '#8a6a42'), boxMesh(0.2, 0.06, 0.4, d.tx + 0.92, 0.93, cz, '#8a6a42'));
    open.add(boxMesh(0.86, 0.025, 1.0, cx, 0.015, cz, '#7a2f2f'));
  }
  return { def: d, closed, open };
}

export function buildSanctumPlan(): SanctumPlan {
  const group = new THREE.Group();
  group.name = 'interior-sanctum';
  const rooms = {} as Record<RoomId, THREE.Group>;
  for (const room of ROOMS) {
    const g = new THREE.Group();
    g.name = `room-${room.id}`;
    const floor = new MeshBuilder(), walls = new MeshBuilder();
    for (const [x, y] of floorTiles(room)) floor.top(x, y, 0, tint(x, y));
    for (const [x0, z0, w, d, h] of WALLS[room.id]) addBox(walls, x0, z0, w, d, h, 0.85);
    const look = ROOM_LOOK[room.id];
    const f = texturedMesh(floor.build(), look.floorTex === 'plank' ? plankTexture() : flagstoneTexture(), `sanctum-floor-${room.id}`);
    const w = texturedMesh(walls.build(), look.wallTex === 'cliff' ? cliffTexture() : flagstoneTexture(), `sanctum-walls-${room.id}`);
    if (f) { (f.material as THREE.MeshLambertMaterial).color.set(look.floor); g.add(f); }
    if (w) { (w.material as THREE.MeshLambertMaterial).color.set(look.wall); g.add(w); }
    for (const o of FURNITURE[room.id]()) g.add(o);
    rooms[room.id] = g;
    group.add(g);
  }
  const doors = DOORS.map(buildDoor);
  for (const d of doors) group.add(d.closed, d.open);
  return {
    group, rooms, doors,
    setTier(tier: number): void {
      for (const room of ROOMS) rooms[room.id].visible = roomUnlocked(tier, room.id);
      for (const d of doors) {
        const op = doorOpen(tier, d.def);
        d.open.visible = op;
        d.closed.visible = !op && roomUnlocked(tier, d.def.from);
      }
    },
  };
}
