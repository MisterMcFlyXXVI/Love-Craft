// Generates src/render3d/recipes/heroes.json: hero landmarks and decorations baked by Blender AND drawn as procedural fallbacks.
// `node scripts/recipes/heroes.mjs`. Both src/render3d/proceduralModels.ts (`playRecipe`) and scripts/bpy/bake_eldritch_props.py (`Kit.play`)
// read the JSON, so a baked GLB and its fallback cannot drift. Three space (Y up, front +Z), 1 unit = 1 tile, origin at the footprint centre
// on the ground. Colours are plain sRGB hex (warm and cheerful; the Dread shader sours them at runtime).
//
// ops: box  {s:[x,y,z], p, c, r:[rx,ry,rz]}            (Euler XYZ, like THREE)
//      cyl  {r, h, p, c, s: segs, t: top radius, rot}   (t = 0 makes a cone)
//      blob {r, p, c, sc:[x,y,z], d: detail}            (icosphere; detail 0 = 20 tris, 1 = 80)
//      lump / tube: as in recipes/villager.json

import { writeFileSync } from 'node:fs';

const r3 = (n) => Math.round(n * 1000) / 1000;
const C = {
  timber: '#9a6a3e', timberDark: '#6b4528', plank: '#b58650', stone: '#9a9a8c', stoneDark: '#6d6e66', stoneLight: '#b4b2a2',
  roof: '#b8553c', roofHi: '#d0694a', glow: '#ffd877', door: '#7c3f2b', bone: '#efe4c4', slate: '#7b8da3', rust: '#a8532f',
  brass: '#c9a24a', brassDark: '#8f7330', moss: '#5f8a45', mossHi: '#79a556', iron: '#3c4347', rope: '#c8b07a', glass: '#9fd6d8',
  eyeDark: '#2a1f2d', trim: '#f2e3a4', teal: '#34c7b0', tealDark: '#1f8a7a', kelp: '#4f7a4a', barnacle: '#d8cfb8', sail: '#d9cba6',
  vinyl: '#1e1a22', red: '#c0453a', cream: '#f6edd2', soil: '#5a4430',
  // Pass 1 blood-cult accents: crimson cloth and glass, bone, a soft violet for the cheerful little idol
  crimson: '#a3202c', crimsonHi: '#d23a3a', blood: '#6e0f18', emberGlass: '#ff6a4a', idol: '#8a6aa8', idolHi: '#b496cc', sucker: '#f0d6dc',
};
const hx = (c) => C[c] ?? c;
let ops = [];
const v3 = (a) => a.map(r3);
const box = (s, p, c, r = [0, 0, 0]) => ops.push({ o: 'box', s: v3(s), p: v3(p), c: hx(c), r: v3(r) });
const cyl = (r, h, p, c, s = 6, t = r, rot = [0, 0, 0]) => ops.push({ o: 'cyl', r: r3(r), h: r3(h), p: v3(p), c: hx(c), s, t: r3(t), rot: v3(rot) });
const blob = (r, p, c, sc = [1, 1, 1], d = 0) => ops.push({ o: 'blob', r: r3(r), p: v3(p), c: hx(c), sc: v3(sc), d });
const lump = (r, p, c, seed = 0, sc = [1, 1, 1], amp = 0.2, d = 0) => ops.push({ o: 'lump', r: r3(r), p: v3(p), c: hx(c), seed, sc: v3(sc), amp, d });
/** A tapered organic tube through [x, y, z, radius] points (bone posts, tentacles, horns). */
const tube = (pts, c, s = 5) => ops.push({ o: 'tube', pts: pts.map(v3), c: hx(c), s });
/** n items around a ring of radius rad at height y; f(x, z, angle, i). */
const ring = (n, rad, f, phase = 0) => { for (let i = 0; i < n; i++) { const a = phase + (i / n) * Math.PI * 2; f(Math.cos(a) * rad, Math.sin(a) * rad, a, i); } };
/** Y rotation that turns a box's local +X along the ring tangent at angle a. */
const tan = (a) => -(a + Math.PI / 2);

const out = {};
const model = (name, build) => { ops = []; build(); out[name] = { ops }; };

// ---------------------------------------------------------------- lighthouse: the Area 1 hero landmark (world scale 1.15)
model('lighthouse', () => {
  lump(0.5, [-0.62, 0.12, 0.38], 'stoneDark', 1, [1.2, 0.55, 1], 0.2, 0);      // rocks it stands on
  lump(0.42, [0.66, 0.1, 0.22], 'stone', 2, [1.1, 0.5, 1.1], 0.2, 0);
  lump(0.36, [0.1, 0.1, -0.72], 'stoneDark', 3, [1.3, 0.5, 1], 0.2, 0);
  cyl(0.92, 0.36, [0, 0.18, 0], 'stoneDark', 8, 0.86);                         // plinth
  cyl(0.8, 0.06, [0, 0.39, 0], 'stone', 8, 0.8);
  const bands = ['bone', 'roof', 'bone', 'roof', 'bone'];
  const y0 = 0.42, y1 = 3.28, r0 = 0.68, r1 = 0.47;
  bands.forEach((c, i) => {
    const a = i / bands.length, b = (i + 1) / bands.length, h = (y1 - y0) / bands.length;
    cyl(r0 + (r1 - r0) * a, h, [0, y0 + h * (i + 0.5), 0], c, 8, r0 + (r1 - r0) * b);
  });
  box([0.4, 0.66, 0.08], [0, 0.78, 0.66], 'timberDark');                        // door frame
  box([0.3, 0.56, 0.06], [0, 0.74, 0.69], 'door');
  blob(0.03, [0.09, 0.74, 0.73], 'brass');
  box([0.5, 0.06, 0.24], [0, 1.12, 0.7], 'roof');                              // door hood
  for (const [y, a] of [[1.55, 0.25], [2.25, 2.4], [2.85, 0.9]]) {               // lit slit windows around the tower
    const rad = r0 + (r1 - r0) * ((y - y0) / (y1 - y0)) + 0.01;
    box([0.14, 0.24, 0.06], [Math.sin(a) * rad, y, Math.cos(a) * rad], 'glow', [0, a, 0]);
    box([0.2, 0.04, 0.08], [Math.sin(a) * (rad + 0.02), y - 0.14, Math.cos(a) * (rad + 0.02)], 'bone', [0, a, 0]);
  }
  cyl(0.72, 0.1, [0, 3.33, 0], 'slate', 10, 0.66);                              // gallery deck
  ring(10, 0.67, (x, z) => box([0.04, 0.24, 0.04], [x, 3.5, z], 'iron'));        // railing posts
  cyl(0.68, 0.035, [0, 3.62, 0], 'iron', 10, 0.68);                             // rail
  cyl(0.4, 0.6, [0, 3.68, 0], 'glow', 8, 0.38);                                 // lantern room
  ring(8, 0.4, (x, z, a) => box([0.035, 0.6, 0.035], [x, 3.68, z], 'iron', [0, tan(a), 0]), Math.PI / 8);
  cyl(0.5, 0.08, [0, 4.0, 0], 'roof', 8, 0.5);
  cyl(0.5, 0.48, [0, 4.28, 0], 'roof', 8, 0);                                   // cap
  cyl(0.03, 0.26, [0, 4.6, 0], 'iron', 5);
  blob(0.075, [0, 4.76, 0], 'brass', [1, 1, 1], 0);
});

// ---------------------------------------------------------------- workbench: the Area 1 crafting table
model('workbench', () => {
  for (let i = 0; i < 3; i++) box([1.06, 0.09, 0.22], [0, 0.79 + (i === 1 ? 0.008 : 0), -0.22 + i * 0.22], i % 2 ? 'timber' : 'plank');   // planked top
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box([0.1, 0.76, 0.1], [sx * 0.44, 0.38, sz * 0.25], 'timberDark');
  box([0.94, 0.06, 0.5], [0, 0.26, 0], 'timber');                                // lower shelf
  for (const sx of [-1, 1]) box([0.06, 0.06, 0.5], [sx * 0.44, 0.56, 0], 'timberDark');
  box([0.12, 0.12, 0.08], [-0.28, 0.12, 0.05], 'stoneDark');                       // stone + chest on the shelf
  box([0.3, 0.18, 0.22], [0.22, 0.38, 0.0], 'door');
  box([0.32, 0.04, 0.24], [0.22, 0.48, 0.0], 'timberDark');
  box([0.06, 0.06, 0.03], [0.22, 0.4, 0.12], 'brass');
  box([0.16, 0.12, 0.16], [-0.42, 0.9, 0.22], 'iron');                             // vise
  box([0.05, 0.05, 0.22], [-0.42, 0.9, 0.36], 'iron');
  box([0.05, 0.3, 0.05], [-0.18, 0.96, 0.08], 'timberDark', [0, 0, 0.9]);          // mallet
  box([0.18, 0.1, 0.1], [-0.07, 1.04, 0.08], 'timber', [0, 0, 0.9]);
  box([0.36, 0.02, 0.1], [0.12, 0.85, 0.2], '#c4ccd0', [0, 0.3, 0]);              // saw blade + handle
  box([0.1, 0.08, 0.04], [-0.06, 0.86, 0.26], 'door', [0, 0.3, 0]);
  cyl(0.06, 0.18, [0.34, 0.93, -0.12], 'cream', 6);                                // candle on a dish
  cyl(0.1, 0.03, [0.34, 0.85, -0.12], 'brass', 6);
  blob(0.045, [0.34, 1.06, -0.12], 'glow', [1, 1.5, 1], 0);
  cyl(0.05, 0.42, [0.05, 0.87, -0.18], 'sail', 6, 0.05, [0, 0, Math.PI / 2]);      // rolled plans
  box([0.04, 0.1, 0.1], [0.05, 0.87, -0.18], 'red');
});

// ---------------------------------------------------------------- sea stack: barnacled rock pillar off the coast
model('sea_stack', () => {
  lump(0.66, [0, 0.45, 0], 'stoneDark', 4, [1.05, 1.0, 1], 0.24, 1);
  lump(0.5, [0.06, 1.25, 0.02], 'stone', 5, [0.92, 1.25, 0.9], 0.24, 0);
  lump(0.38, [-0.05, 1.95, 0], 'stone', 6, [0.9, 1.2, 0.85], 0.25, 0);
  lump(0.24, [0.02, 2.5, 0.02], 'stoneLight', 7, [0.9, 1.1, 0.9], 0.22, 0);
  ring(7, 0.62, (x, z, a, i) => blob(0.07 + (i % 3) * 0.015, [x, 0.38 + (i % 2) * 0.12, z], 'barnacle', [1, 0.6, 1], 0), 0.3);  // barnacle band
  blob(0.28, [0.04, 2.72, 0.02], 'timberDark', [1.15, 0.35, 1.15], 0);            // gull nest
  blob(0.055, [-0.04, 2.8, 0.05], 'cream', [1, 1.2, 1], 0);
  blob(0.05, [0.08, 2.8, -0.02], 'cream', [1, 1.2, 1], 0);
  for (const [x, z, s] of [[0.5, 0.35, 1], [-0.45, 0.4, 0.8], [0.25, -0.55, 0.9]]) blob(0.2 * s, [x, 0.08, z], 'kelp', [1.4, 0.45, 1.1], 0);  // weed at the foot
  blob(0.16, [0.38, 1.5, 0.22], 'mossHi', [1.1, 0.5, 0.9], 0);
});

// ---------------------------------------------------------------- ruin arch: two broken pillars and a fallen lintel
model('ruin_arch', () => {
  box([0.46, 0.16, 0.46], [-0.62, 0.08, 0], 'stoneDark');
  box([0.34, 1.3, 0.34], [-0.62, 0.81, 0], 'stone');
  for (let i = 0; i < 3; i++) box([0.38, 0.04, 0.38], [-0.62, 0.42 + i * 0.36, 0], 'stoneDark');   // drum seams
  box([0.44, 0.14, 0.44], [-0.62, 1.53, 0], 'stoneDark');
  box([0.46, 0.16, 0.46], [0.62, 0.08, 0.02], 'stoneDark');
  box([0.34, 0.78, 0.34], [0.62, 0.55, 0.02], 'stone');
  box([0.3, 0.18, 0.3], [0.6, 1.02, 0.02], 'stone', [0.12, 0.3, 0.16]);              // broken crown
  box([1.05, 0.24, 0.3], [-0.15, 1.72, 0], 'stoneLight', [0, 0, 0.12]);              // leaning lintel
  box([0.3, 0.26, 0.04], [-0.15, 1.72, 0.16], 'stone', [0, 0, 0.12]);
  box([0.16, 0.16, 0.02], [-0.15, 1.73, 0.19], 'brass', [0, 0, 0.12 + Math.PI / 4]);  // carved sigil inlay
  box([0.28, 0.2, 0.26], [0.2, 0.1, 0.32], 'stone', [0.2, 0.6, 0.1]);                // rubble
  box([0.2, 0.14, 0.2], [0.45, 0.07, -0.3], 'stoneDark', [0, 0.3, 0.2]);
  blob(0.12, [-0.08, 0.07, -0.22], 'stoneDark', [1.2, 0.6, 1], 0);
  blob(0.2, [-0.62, 1.64, 0.02], 'moss', [1.2, 0.4, 1.1], 0);                       // moss + creeping ivy
  for (let i = 0; i < 4; i++) blob(0.07, [-0.45 + (i % 2) * 0.02, 0.4 + i * 0.28, 0.17], 'mossHi', [1, 1.2, 0.5], 0);
  blob(0.24, [0.1, 0.06, 0.05], 'moss', [1.6, 0.3, 1.2], 0);
});

// ---------------------------------------------------------------- cairn: stacked flat stones with a marker staff
model('cairn', () => {
  lump(0.46, [0, 0.16, 0], 'stoneDark', 8, [1.2, 0.42, 1.15], 0.18, 0);
  lump(0.36, [0.03, 0.48, -0.02], 'stone', 9, [1.15, 0.45, 1.1], 0.18, 0);
  lump(0.28, [-0.02, 0.77, 0.01], 'stoneDark', 10, [1.15, 0.48, 1.05], 0.18, 0);
  lump(0.2, [0.02, 1.02, 0], 'stoneLight', 11, [1.1, 0.55, 1.05], 0.18, 0);
  blob(0.1, [0, 1.19, 0], 'stone', [1.1, 0.7, 1], 0);
  cyl(0.035, 1.5, [0.42, 0.72, 0.26], 'timber', 5, 0.03, [0.05, 0, -0.08]);       // driftwood staff
  box([0.26, 0.34, 0.02], [0.56, 1.24, 0.26], 'teal', [0, 0, -0.08]);              // weathered pennant
  box([0.26, 0.05, 0.025], [0.56, 1.3, 0.27], 'cream', [0, 0, -0.08]);
  cyl(0.045, 0.06, [0.43, 1.02, 0.26], 'rope', 6);
  blob(0.05, [0.47, 0.95, 0.3], 'bone', [1, 1.3, 0.7], 0);                         // bone charm on a cord
  blob(0.14, [-0.3, 0.05, 0.3], 'moss', [1.3, 0.35, 1.1], 0);
});

// ---------------------------------------------------------------- wreck: a beached hull's ribs, keel and broken mast
model('wreck', () => {
  box([0.24, 0.16, 2.3], [0, 0.08, 0], 'timberDark');                               // keel
  for (let i = -4; i <= 4; i++) {
    const h = 0.5 + Math.cos(i * 0.38) * 0.48, w = 0.3 + 0.1 * Math.cos(i * 0.36);
    for (const s of [-1, 1]) box([0.07, h, 0.09], [s * w, 0.1 + h / 2, i * 0.25], i % 2 ? 'timber' : 'timberDark', [0, 0, -s * 0.3]);
  }
  for (const s of [-1, 1]) box([0.06, 0.12, 1.5], [s * 0.42, 0.42, -0.25], 'plank', [0, 0, -s * 0.25]);   // surviving strakes
  box([0.5, 0.06, 0.4], [0, 0.32, 0.95], 'plank', [0.15, 0, 0]);                    // bow deck
  cyl(0.06, 1.6, [0.08, 0.85, -0.5], 'timberDark', 6, 0.045, [0.12, 0, 0.32]);     // broken mast
  box([0.62, 0.42, 0.02], [0.14, 1.22, -0.54], 'sail', [0, 0.2, 0.32]);              // torn sail
  box([0.3, 0.16, 0.021], [0.06, 0.98, -0.55], 'sail', [0, 0.2, 0.62]);
  cyl(0.03, 0.9, [-0.2, 0.55, 0.6], 'rope', 5, 0.03, [0.9, 0, 0.4]);                 // trailing rope
  for (let i = 0; i < 6; i++) blob(0.06, [-0.32 + (i % 3) * 0.3, 0.18 + (i % 2) * 0.1, -0.9 + i * 0.32], 'barnacle', [1, 0.6, 1], 0);
  blob(0.22, [0.1, 0.06, 1.05], 'kelp', [1.5, 0.35, 1.2], 0);
  blob(0.18, [-0.3, 0.05, -0.95], 'kelp', [1.3, 0.35, 1.2], 0);
});

// ---------------------------------------------------------------- pole rack (Area 2): the Vaulting Pole hangs on it (pole drawn separately)
model('pole_rack', () => {
  for (const sx of [-1, 1]) {
    box([0.24, 0.1, 0.24], [sx * 0.44, 0.05, 0], 'stoneDark');
    box([0.11, 1.0, 0.11], [sx * 0.44, 0.55, 0], 'timberDark');
    box([0.16, 0.06, 0.16], [sx * 0.44, 1.07, 0], 'timber');
    box([0.06, 0.14, 0.12], [sx * 0.44, 0.86, 0.08], 'brass');                        // pole hooks
  }
  box([1.04, 0.08, 0.12], [0, 0.42, 0], 'timber');
  box([1.04, 0.08, 0.12], [0, 1.0, -0.02], 'timber');
  box([0.36, 0.26, 0.03], [0, 0.66, 0.07], 'teal');                                    // painted board
  box([0.26, 0.04, 0.032], [0, 0.7, 0.075], 'cream');
  box([0.18, 0.04, 0.032], [0, 0.62, 0.075], 'cream');
  box([1.2, 0.05, 0.4], [0, 1.16, 0.0], 'roof', [0.12, 0, 0]);                         // little shingle roof
  box([1.2, 0.05, 0.4], [0, 1.16, -0.02], 'roofHi', [-0.12, 0, 0]);
});

// ---------------------------------------------------------------- trophy plinth: Orin / Tillinghast figurines stand on it (species added at runtime)
model('trophy_plinth', () => {
  cyl(0.42, 0.1, [0, 0.05, 0], 'timberDark', 8, 0.4);
  cyl(0.36, 0.1, [0, 0.15, 0], 'timber', 8, 0.34);
  cyl(0.37, 0.035, [0, 0.21, 0], 'brass', 8, 0.37);
  cyl(0.32, 0.03, [0, 0.24, 0], 'plank', 8, 0.32);
  box([0.28, 0.1, 0.03], [0, 0.1, 0.375], 'brass', [-0.12, 0, 0]);                       // nameplate
  box([0.18, 0.016, 0.01], [0, 0.115, 0.392], 'brassDark', [-0.12, 0, 0]);
  box([0.12, 0.016, 0.01], [0, 0.085, 0.389], 'brassDark', [-0.12, 0, 0]);
  ring(4, 0.39, (x, z) => blob(0.035, [x, 0.06, z], 'brass', [1, 1, 1], 0), Math.PI / 4);  // brass feet
});

// ---------------------------------------------------------------- gramophone (Sanctum furniture)
model('gramophone', () => {
  box([0.54, 0.34, 0.5], [0, 0.2, 0], 'timberDark');
  box([0.5, 0.04, 0.46], [0, 0.39, 0], 'timber');
  ring(4, 0.33, (x, z) => box([0.06, 0.34, 0.06], [x * 0.85, 0.2, z * 0.8], 'brass'), Math.PI / 4);   // brass corners
  for (const sx of [-1, 1]) box([0.06, 0.04, 0.06], [sx * 0.2, 0.015, 0.18], 'brassDark');
  box([0.18, 0.1, 0.02], [0, 0.22, 0.26], 'brass');                                    // cabinet badge
  cyl(0.06, 0.04, [0.29, 0.25, 0.1], 'brass', 6, 0.06, [0, 0, Math.PI / 2]);           // crank
  box([0.12, 0.03, 0.03], [0.33, 0.25, 0.14], 'brass');
  cyl(0.2, 0.03, [0, 0.43, 0], 'vinyl', 12, 0.2);                                      // record
  cyl(0.06, 0.032, [0, 0.435, 0], 'red', 8, 0.06);
  cyl(0.025, 0.12, [0.16, 0.48, -0.14], 'brass', 5);                                  // tone-arm column
  box([0.03, 0.03, 0.26], [0.12, 0.54, -0.02], 'brass', [0, 0.3, 0]);
  cyl(0.04, 0.22, [0.13, 0.62, -0.19], 'brass', 6, 0.05, [-0.4, 0, 0.2]);              // neck
  cyl(0.05, 0.52, [0.1, 0.85, -0.02], 'brass', 10, 0.38, [0.95, 0, 0]);                // flared horn, bell up and forward
  cyl(0.39, 0.04, [0.1, 1.0, 0.19], 'brassDark', 10, 0.39, [0.95, 0, 0]);             // bell lip
});

// ---------------------------------------------------------------- Pass 1: blood-cult tithe shrine (1 tile, faces +Z; ~1.7 tall)
model('tithe_shrine', () => {
  lump(0.62, [0, 0.1, 0], 'stoneDark', 4, [1.05, 0.32, 0.85], 0.16, 0);              // rough stone step
  lump(0.46, [0, 0.24, -0.04], 'stone', 5, [1.05, 0.28, 0.8], 0.12, 0);
  for (const sx of [-1, 1]) {                                                       // knuckled bone posts, leaning in
    tube([[sx * 0.42, 0.28, -0.12, 0.075], [sx * 0.44, 0.8, -0.14, 0.06], [sx * 0.38, 1.36, -0.12, 0.055]], 'bone', 6);
    lump(0.085, [sx * 0.44, 0.78, -0.14], 'bone', 6 + sx, [1, 0.8, 1], 0.1, 0);
    lump(0.08, [sx * 0.38, 1.4, -0.12], 'bone', 8 + sx, [1, 1, 1], 0.12, 0);
  }
  tube([[-0.48, 1.3, -0.12, 0.05], [0, 1.38, -0.14, 0.06], [0.48, 1.3, -0.12, 0.05]], 'bone', 5);   // crossbeam
  box([0.62, 0.66, 0.03], [0, 0.98, -0.12], 'crimson', [0.04, 0, 0]);                 // the hanging tithe cloth
  for (const x of [-0.24, -0.08, 0.08, 0.24]) box([0.12, 0.08, 0.028], [x, 0.62, -0.11], 'blood', [0, 0, x * 0.6]); // ragged hem
  cyl(0.15, 0.02, [0, 1.0, -0.094], 'bone', 10, 0.15, [Math.PI / 2, 0, 0]);          // bone-thread sigil: an eye in a ring
  cyl(0.11, 0.024, [0, 1.0, -0.09], 'crimson', 10, 0.11, [Math.PI / 2, 0, 0]);
  blob(0.05, [0, 1.0, -0.085], 'bone', [1.5, 0.8, 0.4], 0);
  blob(0.025, [0, 1.0, -0.07], 'eyeDark', [1, 1, 0.5], 0);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; box([0.02, 0.07, 0.02], [Math.cos(a) * 0.2, 1.0 + Math.sin(a) * 0.2, -0.092], 'bone', [0, 0, a + Math.PI / 2]); }
  // the cheerful little idol on top: a round-headed squid with curling arms
  lump(0.15, [0, 1.62, -0.12], 'idol', 11, [1, 1.12, 0.95], 0.08, 1);
  blob(0.04, [-0.06, 1.63, 0.0], 'cream', [1, 1.1, 0.6], 0); blob(0.04, [0.06, 1.63, 0.0], 'cream', [1, 1.1, 0.6], 0);
  blob(0.02, [-0.06, 1.63, 0.03], 'eyeDark', [1, 1, 0.6], 0); blob(0.02, [0.06, 1.63, 0.03], 'eyeDark', [1, 1, 0.6], 0);
  ring(5, 0.1, (x, z, a, i) => tube([[x, 1.52, z - 0.12, 0.035], [x * 1.9, 1.44, (z - 0.12) * 1.0 + z * 0.9, 0.025], [x * 2.4, 1.48 + (i % 2) * 0.04, z * 2.2 - 0.12, 0.012]], 'idolHi', 4), 0.3);
  // offering basin of brass with a dark crimson pool, and two stubby candles
  cyl(0.2, 0.12, [0, 0.36, 0.18], 'brassDark', 8, 0.24);
  cyl(0.19, 0.02, [0, 0.43, 0.18], 'blood', 8, 0.19);
  for (const sx of [-1, 1]) { cyl(0.045, 0.16, [sx * 0.32, 0.38, 0.22], 'cream', 6, 0.04); blob(0.03, [sx * 0.32, 0.5, 0.22], 'glow', [0.8, 1.4, 0.8], 0); }
  for (let i = 0; i < 3; i++) blob(0.04, [-0.12 + i * 0.12, 0.3, 0.42], 'bone', [1.1, 0.6, 1], 0);     // little bone tokens
});

// ---------------------------------------------------------------- ritual lantern: a bent bone post with a crimson glass lamp (~1.4 tall)
model('ritual_lantern', () => {
  lump(0.2, [0, 0.06, 0], 'stoneDark', 13, [1.1, 0.4, 1], 0.2, 0);
  tube([[0, 0.08, 0, 0.07], [0.03, 0.6, 0, 0.055], [-0.02, 1.15, 0, 0.05], [0.05, 1.34, 0, 0.04]], 'bone', 6);
  lump(0.07, [0.03, 0.62, 0], 'bone', 14, [1, 0.7, 1], 0.12, 0);
  tube([[0.04, 1.28, 0, 0.03], [0.22, 1.36, 0.02, 0.025], [0.34, 1.3, 0.02, 0.02]], 'iron', 4);       // hook arm
  cyl(0.11, 0.05, [0.34, 1.2, 0.02], 'iron', 6, 0.07);                                             // lamp cap
  cyl(0.09, 0.2, [0.34, 1.07, 0.02], 'emberGlass', 6, 0.1);                                         // crimson glass
  cyl(0.115, 0.04, [0.34, 0.96, 0.02], 'iron', 6, 0.115);
  blob(0.04, [0.34, 0.92, 0.02], 'crimson', [1, 1.3, 1], 0);                                        // a hanging bead
  box([0.16, 0.1, 0.02], [0.0, 0.82, 0.06], 'crimson', [0, 0, 0.12]);                               // a little cloth tag
});

// ---------------------------------------------------------------- sigil stone: a mossy standing stone with a painted crimson eye-sigil
model('sigil_stone', () => {
  lump(0.4, [0, 0.52, 0], 'stone', 21, [0.78, 1.32, 0.5], 0.1, 1);
  lump(0.3, [0.12, 0.08, 0.06], 'stoneDark', 22, [1.4, 0.35, 1.1], 0.2, 0);
  lump(0.16, [-0.18, 0.92, 0.02], 'moss', 23, [1, 0.55, 1.1], 0.25, 0);
  lump(0.12, [0.2, 0.3, 0.14], 'mossHi', 24, [1.1, 0.5, 0.9], 0.25, 0);
  const z = 0.205;
  cyl(0.16, 0.02, [0, 0.6, z], 'crimson', 10, 0.16, [Math.PI / 2, 0, 0]);
  cyl(0.12, 0.024, [0, 0.6, z + 0.004], 'stoneLight', 10, 0.12, [Math.PI / 2, 0, 0]);
  blob(0.07, [0, 0.6, z + 0.012], 'crimsonHi', [1.5, 0.75, 0.35], 0);
  blob(0.03, [0, 0.6, z + 0.03], 'eyeDark', [1, 1, 0.5], 0);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2 + 0.2; box([0.025, 0.08, 0.02], [Math.cos(a) * 0.22, 0.6 + Math.sin(a) * 0.22, z - 0.01], 'crimson', [0, 0, a + Math.PI / 2]); }
  for (let i = 0; i < 3; i++) box([0.05, 0.05, 0.02], [-0.1 + i * 0.1, 0.24, z + 0.04], 'bone', [0, 0, 0.78]);  // bone studs
});


writeFileSync('src/render3d/recipes/heroes.json', JSON.stringify(out));
for (const [n, m] of Object.entries(out)) console.log(n, m.ops.length, 'ops');
