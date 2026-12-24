// Pass 25: lineage anatomy. Kin resolution, socket bounds and clearances on the real recipe geometry, tint masks, and the expression rule.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createAppServer, installLocalStorage } from './helpers.mjs';

let app, dress, kin, heads, models, visitors, THREE;
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const rig = JSON.parse(read('src/render3d/recipes/rig.json'));
const recipes = JSON.parse(read('src/render3d/recipes/kin.json'));
const VILLAGERS = { malakor: 'dream', vespera: 'cephalopod', barnaby: 'deep', gideon: 'deep', mordecai: 'carapace' };
const VISITING = { quillon: 'carapace', marrow: 'deep', lamplighter: 'dream', pip_pym: 'deep', maren_selene: 'cephalopod', salt_draper: 'cephalopod', vex: 'carapace', orin: 'deep' };
const TWINS = { pip_pym: 'carapace', maren_selene: 'dream' };
const everyone = () => [...Object.keys(VILLAGERS).map((id) => [id, false]), ...Object.keys(VISITING).map((id) => [id, false]), ...Object.keys(TWINS).map((id) => [id, true])];
let originalLocalStorage;

before(async () => {
  originalLocalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  installLocalStorage?.();
  const p = ['/src/render3d/npcDress.ts', '/src/render3d/kinRig.ts', '/src/render3d/charHeads.ts', '/src/render3d/proceduralModels.ts', '/src/data/visitors.ts'];
  app = await createAppServer(p);
  [dress, kin, heads, models, visitors] = p.map((x) => app.modules[x]);
  THREE = await import('three');
});
after(async () => {
  await app?.server.close();
  if (originalLocalStorage) Object.defineProperty(globalThis, 'localStorage', originalLocalStorage); else delete globalThis.localStorage;
});

const names = (id, twin) => dress.kinPlanFor(id, twin).map((p) => p.model);
/** World-space vertices of one model as the game places it (mirror offset + scale applied). */
const verts = (part) => {
  const pos = models.PROCEDURAL_MODELS[part.model]().geometry.attributes.position, out = [];
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i); out.push([x * part.scale[0] + Math.sign(x) * part.offset[0], pos.getY(i) + part.offset[1], pos.getZ(i) + part.offset[2]]); }
  return out;
};
const raw = (model) => verts({ model, scale: [1, 1, 1], offset: [0, 0, 0] });
const partOf = (id, twin, model) => dress.kinPlanFor(id, twin).find((p) => p.model === model);

test('every villager, visitor and twin resolves to its own lineage and the anatomy that belongs to it', () => {
  const must = { deep: ['kin_deep', 'kin_gills'], cephalopod: ['kin_cephalopod'], carapace: ['kin_carapace', 'kin_pauldrons'], dream: ['kin_dream'] };
  const bodies = Object.values(must).flat().filter((m) => m !== 'kin_gills');
  const check = (id, twin, k) => {
    const n = names(id, twin);
    for (const m of must[k]) assert.ok(n.includes(m), `${id}${twin ? ' twin' : ''} (${k}) is missing ${m}`);
    for (const m of bodies) if (!must[k].includes(m)) assert.ok(!n.includes(m), `${id}${twin ? ' twin' : ''} (${k}) must not wear ${m}`);
    assert.equal(new Set(n).size, n.length, 'no part is worn twice');
    assert.equal(heads.headLookFor(id, twin).skin, heads.KIN_SKIN[k], `${id} skin agrees with its lineage`);
    assert.equal(heads.headLookFor(id, twin).jaw, rig.jaw[k], `${id} jaw agrees with its lineage`);
  };
  for (const [id, k] of Object.entries(VILLAGERS)) check(id, false, k);
  for (const [id, k] of Object.entries(VISITING)) check(id, false, k);
  for (const [id, k] of Object.entries(TWINS)) check(id, true, k);
  // the roster above is the whole roster: a new visitor must be classified here (the Wisp has no body)
  assert.deepEqual(visitors.VISITORS.map((v) => v.id).filter((id) => id !== 'wisp').sort(), Object.keys(VISITING).sort());
  assert.deepEqual(visitors.VISITORS.filter((v) => v.twin).map((v) => v.id).sort(), Object.keys(TWINS).sort());
  assert.deepEqual(names('wisp', false), []);
});

test('gills take the skin of the character that wears them, twins included', () => {
  for (const [id, twin] of everyone()) { const g = partOf(id, twin, 'kin_gills'); if (g) assert.equal(g.palette.hide, heads.headLookFor(id, twin).skin, `${id} ${twin}`); }
  assert.equal(partOf('pip_pym', true, 'kin_gills').palette.hide, heads.KIN_SKIN.carapace);
});

test('the skull fin only grows on bald heads, so no fin can cut through hair', () => {
  for (const [id, twin] of everyone()) assert.equal(names(id, twin).includes('kin_deep_nape'), names(id, twin).includes('kin_deep') && heads.headLookFor(id, twin).hairStyle === 'bald', id);
  // the spine fin stays below the lowest point of the bob's back rim (polar 2.35 rad on the skull)
  const rim = rig.head.c[1] + Math.cos(2.35) * rig.head.r[1] * 1.1;
  assert.ok(Math.max(...raw('kin_deep').map((v) => v[1])) < rim, 'spine fin clears the bob');
});

test('every part touches its attachment socket and stays inside the character envelope', () => {
  for (const [id, twin] of everyone()) for (const part of dress.kinPlanFor(id, twin)) {
    const s = rig.sockets[part.socket];
    assert.ok(s, `${part.model} names a real socket (${part.socket})`);
    const vs = verts(part);
    for (const side of s.mirror ? [-1, 1] : [1]) {
      const near = Math.min(...vs.map((v) => Math.hypot(v[0] - s.p[0] * side, v[1] - s.p[1], v[2] - s.p[2])));
      assert.ok(near <= s.r, `${id} ${part.model} floats ${near.toFixed(3)} from ${part.socket} (max ${s.r})`);
    }
    for (const v of vs) {
      assert.ok(v.every(Number.isFinite), `${part.model} has finite vertices`);
      assert.ok(Math.abs(v[0]) < 0.72 && v[1] > 0.02 && v[1] < 2.1 && v[2] > -0.62 && v[2] < 0.5, `${id} ${part.model} leaves the envelope at ${v.map((n) => n.toFixed(2))}`);
    }
  }
});

test('fins are thick from behind, never a razor edge', () => {
  for (const m of ['kin_deep', 'kin_deep_nape']) {
    const vs = raw(m), back = Math.min(...vs.map((v) => v[2]));
    const rear = vs.filter((v) => v[2] < back + 0.05).map((v) => v[0]);
    assert.ok(Math.max(...rear) - Math.min(...rear) >= 0.03, `${m} rear edge is ${(Math.max(...rear) - Math.min(...rear)).toFixed(3)} wide`);
    assert.ok(Math.max(...vs.map((v) => v[0])) * 2 >= 0.09, `${m} root is seated on a broad base`);
  }
});

test('the brow shelf clears the glasses, the worried brows and the hat rim; the beard never covers the mouth', () => {
  const shelf = raw('kin_carapace').filter((v) => v[1] > 1.1 && v[2] > 0.3);
  assert.ok(shelf.length > 0);
  assert.ok(Math.min(...shelf.map((v) => v[1])) > 1.3, `shelf front dips to ${Math.min(...shelf.map((v) => v[1]))} (worried brow band 1.24-1.30, glasses top 1.245)`);
  // painted mouth bottom: atlas row 46 of 64 on a 0.62 tile face
  const mouth = 1.11 + ((32 - 46) / 64) * 0.62;
  for (const v of raw('kin_beard')) if (Math.abs(v[0]) < 0.05 && v[2] > 0.3) assert.ok(v[1] < mouth, `beard rises to ${v[1]} over the mouth (${mouth.toFixed(3)})`);
});

test('horns are mirrored and re-seated for brimmed hats', () => {
  for (const m of ['kin_horn_curl', 'kin_horn_antler', 'kin_pauldrons']) { const xs = raw(m).map((v) => v[0]); assert.ok(Math.abs(Math.max(...xs) + Math.min(...xs)) < 0.01, `${m} is symmetric`); }
  assert.deepEqual(kin.hornSeat('sombrero'), rig.hornSeat.none);
  for (const [id, twin] of everyone()) { const h = dress.kinPlanFor(id, twin).find((p) => p.socket === 'temples'); if (h) assert.ok(h.offset.every(Number.isFinite)); }
  assert.ok(kin.hornSeat('top')[1] > kin.hornSeat('cap')[1], 'horns rise above a stiff brim');
});

test('recipes are pure tint masks and decode to the palette', () => {
  for (const [name, m] of Object.entries(recipes)) for (const op of m.ops) assert.match(op.c, /^#(?:[0-9a-f]{2}0000|00[0-9a-f]{2}00|0000[0-9a-f]{2})$/, `${name} uses a paint colour ${op.c}`);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 1, 0], 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute([1, 0, 0, 0, 0.5, 0, 0, 0, 1], 3));
  const c = kin.tintKin(g, { hide: '#ff0000', accent: '#00ff00', trim: '#0000ff' }).attributes.color;
  assert.deepEqual([...c.array].map((n) => +n.toFixed(3)), [1, 0, 0, 0, 0.5, 0, 0, 0, 1]);
});

test('shoulder plates split cleanly onto the two arms', () => {
  const src = models.PROCEDURAL_MODELS.kin_pauldrons().geometry, pal = kin.KIN_PALETTE.carapace, id = new THREE.Matrix4();
  const n = kin.tintKin(src, pal, id, -1), p = kin.tintKin(src, pal, id, 1);
  assert.equal(n.attributes.position.count + p.attributes.position.count, src.attributes.position.count);
  assert.ok(Math.max(...[...Array(n.attributes.position.count).keys()].map((i) => n.attributes.position.getX(i))) < 0);
});

test('baked GLBs exist for every kin recipe and match it triangle for triangle', () => {
  for (const name of Object.keys(recipes)) {
    const b = readFileSync(new URL(`../public/models/${name}.glb`, import.meta.url));
    const gltf = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8'));
    const prims = gltf.meshes.flatMap((m) => m.primitives);
    const tris = prims.reduce((t, p) => t + gltf.accessors[p.indices].count / 3, 0);
    assert.equal(tris, models.PROCEDURAL_MODELS[name]().geometry.attributes.position.count / 3, `${name}.glb is stale: run the baker`);
    assert.ok(prims.every((p) => 'COLOR_0' in p.attributes && !('TEXCOORD_0' in p.attributes)), `${name} is vertex-coloured only`);
    assert.ok(!gltf.images && !gltf.textures, `${name} embeds no texture`);
  }
});

test('Dread maps to the worried face for everyone, and calm never does', () => {
  const { moodFor, WORRY_DREAD } = heads;
  assert.equal(moodFor({ dread01: 0 }), 'neutral');
  assert.equal(moodFor({ dread01: 0, happy: true }), 'happy');
  assert.equal(moodFor({ dread01: 0.5, happy: true }), 'happy');
  assert.equal(moodFor({ dread01: 0.5 }), 'neutral');
  assert.equal(moodFor({ dread01: WORRY_DREAD }), 'neutral');
  assert.equal(moodFor({ dread01: WORRY_DREAD + 0.01, happy: true }), 'worried');
  assert.equal(moodFor({ dread01: 1 }), 'worried');
  assert.equal(moodFor({ dread01: 0.66, averting: true, happy: true }), 'worried');
});
