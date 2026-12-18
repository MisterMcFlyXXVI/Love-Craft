// Generates src/render3d/recipes/*.json: the single source of truth for the sculpted villager and pine.
// `node scripts/recipes/gen.mjs`. TS (src/render3d/recipe.ts) and Blender (bake_eldritch_props.py) both read the JSON,
// so a baked GLB and its procedural twin cannot drift. Three space (Y up, front +Z), 1 unit = 1 tile.
import { writeFileSync } from 'node:fs';
const r3 = (n) => Math.round(n * 1000) / 1000;
// palette (same hexes as proceduralModels.ts PALETTE + the extras below); recipes store plain hex so Blender needs no name map
const HEX = { skin: '#f3c9a1', cheek: '#f08c7c', eyeWhite: '#fffdf2', eyeDark: '#2a1f2d', hair: '#5a3a26', tunic: '#3f7fb5', trim: '#f2e3a4', boots: '#4a3326',
  leafDark: '#2f7a45', leafMid: '#3f9a53', leafHi: '#63b865', bark: '#6e4a2f', skinDeep: '#dba37e', socket: '#d58f6c', mouth: '#9a5a4a',
  trousers: '#55607a', bootCuff: '#8a5a3a', belt: '#7a5234', brass: '#d9b14a' };
const hx = (c) => HEX[c] ?? c;
const ops = [];
const tube = (pts, c, s = 5) => ops.push({ o: 'tube', pts: pts.map((p) => p.map(r3)), c: hx(c), s });
const loft = (rings, c, s = 7, fold = [0, 0], ph = 0) => ops.push({ o: 'loft', rings: rings.map((p) => p.map(r3)), c: hx(c), s, fold, ph });
const lump = (r, p, c, seed = 0, sc = [1, 1, 1], amp = 0.2, d = 1) => ops.push({ o: 'lump', r, p: p.map(r3), c: hx(c), seed, sc, amp, d });

// ---------------------------------------------------------------- villager (shared body; dressUp() layers coats, hats, horns on top)
// Character pass: a readable GameCube chibi instead of a bell. Boots, trousered legs, a short tunic with a belt, a shirt collar,
// a visible neck, and sleeved arms with cuffs and hands are separate shells, so src/render3d/charRig.ts can swing the limbs.
// Rig bands (keep them!): leg shells centre below y 0.30 at |x| > 0.02; arm shells centre at |x| > 0.20 between y 0.28 and 0.72;
// everything else (torso, collar, neck, head) stays inside |x| < 0.20 or above y 0.72. Shoulder pivot (+-0.235, 0.655), hip (+-0.1, 0.36).
const V = [];
{
  const H = 0.07;                                   // head lift: chin clears the collar
  const hy = (rings) => rings.map((r) => [r[0] + H, ...r.slice(1)]);
  const hp = (pts) => pts.map((p) => [p[0], p[1] + H, ...p.slice(2)]);
  for (const s of [-1, 1]) {
    // leg: trouser from under the tunic to the ankle, a cuffed boot with a rounded toe
    tube([[s * 0.095, 0.42, 0, 0.078], [s * 0.1, 0.27, 0.005, 0.07], [s * 0.1, 0.15, 0.01, 0.064]], 'trousers', 6);
    tube([[s * 0.1, 0.17, 0.005, 0.075], [s * 0.1, 0.12, 0.01, 0.078]], 'bootCuff', 7);
    tube([[s * 0.1, 0.13, 0.0, 0.07], [s * 0.1, 0.05, 0.01, 0.078]], 'boots', 7);
    lump(0.09, [s * 0.1, 0.055, 0.075], 'boots', 3 + s, [0.9, 0.62, 1.25], 0.1, 0);
  }
  // torso: a short tunic that flares a little at the hem (legs show below it), a nipped waist, rounded shoulders
  loft([[0.33, 0.205, 0.165, 0, 0.005], [0.4, 0.19, 0.152, 0, 0.005], [0.48, 0.17, 0.138, 0, 0], [0.57, 0.192, 0.15, 0, -0.005], [0.635, 0.185, 0.142, 0, -0.005], [0.69, 0.12, 0.105, 0, 0], [0.72, 0.08, 0.08, 0, 0]], 'tunic', 9, [3, 0.04]);
  loft([[0.405, 0.196, 0.158, 0, 0.006], [0.45, 0.188, 0.152, 0, 0.006]], 'belt', 9);                     // belt
  lump(0.032, [0, 0.428, 0.162], 'brass', 2, [1.2, 1, 0.5], 0.05, 0);                                     // buckle
  for (const y of [0.53, 0.6]) lump(0.018, [0, y, 0.152], 'trim', 1, [1, 1, 0.6], 0, 0);                    // tunic buttons
  // shirt collar with two folded points, and a short neck under the chin
  loft([[0.66, 0.135, 0.118, 0, 0], [0.715, 0.112, 0.1, 0, 0.004], [0.75, 0.09, 0.085, 0, 0.006]], 'trim', 9, [5, 0.06]);
  for (const s of [-1, 1]) lump(0.045, [s * 0.045, 0.69, 0.1], 'trim', 4 + s, [1.1, 0.7, 0.5], 0.06, 0);
  tube([[0, 0.7, 0.0, 0.066], [0, 0.82, 0.01, 0.07], [0, 0.88, 0.02, 0.07]], 'skinDeep', 7);
  // arms: rounded shoulder, sleeve to a cuff, mitten hand with a thumb
  for (const s of [-1, 1]) {
    lump(0.078, [s * 0.235, 0.645, 0], 'tunic', 6 + s, [1, 0.95, 1], 0.06, 0);
    tube([[s * 0.24, 0.65, 0, 0.068], [s * 0.272, 0.5, 0.015, 0.058], [s * 0.28, 0.39, 0.04, 0.05]], 'tunic', 6);
    tube([[s * 0.28, 0.405, 0.038, 0.056], [s * 0.282, 0.37, 0.045, 0.056]], 'trim', 7);              // cuff
    lump(0.058, [s * 0.285, 0.322, 0.05], 'skin', 5 + s, [0.95, 1.1, 0.85], 0.1, 0);                   // hand
    lump(0.026, [s * 0.255, 0.335, 0.095], 'skin', 9 + s, [1, 1.2, 1], 0.05, 0);                       // thumb
  }
  // head: chin -> jaw -> cheeks -> brow -> crown, built as one sculpted loft
  loft(hy([[0.76, 0.09, 0.09, 0, 0.05], [0.82, 0.22, 0.2, 0, 0.05], [0.9, 0.325, 0.3, 0, 0.03], [1.0, 0.375, 0.35, 0, 0.01], [1.1, 0.38, 0.355, 0, 0.005], [1.2, 0.34, 0.325, 0, -0.005], [1.29, 0.24, 0.235, 0, -0.01], [1.35, 0.1, 0.1, 0, -0.01]]), 'skin', 10);
  const L = (r, p, c, seed, sc, amp, d) => lump(r, [p[0], p[1] + H, p[2]], c, seed, sc, amp, d);
  L(0.05, [0, 0.965, 0.375], 'skinDeep', 1, [1, 1.05, 1.15], 0.1, 0);                                  // button nose
  for (const s of [-1, 1]) {
    L(0.075, [s * 0.375, 1.0, 0.0], 'skinDeep', 7 + s, [0.4, 1, 0.75], 0.1, 0);                        // ears
    L(0.15, [s * 0.155, 1.03, 0.3], 'socket', 2, [1.05, 1.12, 0.45], 0.06, 0);                         // recessed eye socket
    L(0.118, [s * 0.155, 1.035, 0.318], 'eyeWhite', 0, [0.95, 1.15, 0.9], 0.02, 0);                    // eyeball, a touch taller: wide-eyed
    L(0.072, [s * 0.152, 1.025, 0.408], 'eyeDark', 0, [0.95, 1.15, 0.7], 0.02, 0);                     // iris / pupil
    L(0.024, [s * 0.128, 1.07, 0.452], 'eyeWhite', 0, [1, 1, 0.8], 0, 0);                              // catchlight
    L(0.13, [s * 0.155, 1.15, 0.31], 'skin', 3, [1.1, 0.42, 0.95], 0.05, 0);                           // upper lid, set high so the eye reads open
    L(0.105, [s * 0.155, 0.925, 0.32], 'skin', 4, [1.0, 0.32, 0.8], 0.05, 0);                          // lower lid
    tube(hp([[s * 0.065, 1.215, 0.352, 0.022], [s * 0.15, 1.245, 0.338, 0.027], [s * 0.25, 1.22, 0.292, 0.02]]), 'hair', 4); // brow, lifted clear of the lid
    L(0.06, [s * 0.255, 0.9, 0.285], 'cheek', 6, [1, 0.6, 0.45], 0.05, 0);                            // blush
  }
  tube(hp([[-0.085, 0.865, 0.335, 0.012], [-0.04, 0.84, 0.36, 0.014], [0.04, 0.84, 0.36, 0.014], [0.085, 0.865, 0.335, 0.012]]), 'mouth', 4); // small smile
  // hair: crown cap, a short fringe that stops above the brows, nape
  loft(hy([[1.17, 0.4, 0.375, 0, -0.01], [1.25, 0.385, 0.365, 0, -0.025], [1.34, 0.27, 0.27, 0, -0.03], [1.42, 0.09, 0.1, 0, -0.03]]), 'hair', 10, [5, 0.07]);
  L(0.12, [-0.17, 1.27, 0.27], 'hair', 11, [1.15, 0.6, 0.8], 0.15, 0);
  L(0.13, [0, 1.29, 0.285], 'hair', 12, [1.1, 0.55, 0.8], 0.15, 0);
  L(0.12, [0.17, 1.27, 0.27], 'hair', 13, [1.15, 0.6, 0.8], 0.15, 0);
  L(0.24, [0, 1.03, -0.22], 'hair', 14, [1.35, 1.05, 0.7], 0.12, 1);
V.push(...ops); ops.length = 0;
}
writeFileSync('src/render3d/recipes/villager.json', JSON.stringify({ ops: V }));

// ---------------------------------------------------------------- pine: root flare, ridged trunk, drooping scalloped tiers
const P = [];
{
  const o2 = [];
  const l = (rings, c, s, fold, ph = 0) => o2.push({ o: 'loft', rings: rings.map((p) => p.map(r3)), c: hx(c), s, fold, ph });
  const t = (pts, c, s) => o2.push({ o: 'tube', pts: pts.map((p) => p.map(r3)), c: hx(c), s });
  // trunk: wide buttress flare narrowing to a ridged stem
  l([[0, 0.34, 0.3, 0, 0], [0.1, 0.24, 0.22, 0, 0], [0.35, 0.17, 0.16, 0.01, 0], [0.8, 0.12, 0.12, 0.02, 0]], 'bark', 8, [5, 0.14]);
  for (let i = 0; i < 5; i++) { const a = i * 1.26 + 0.4; t([[Math.cos(a) * 0.12, 0.2, Math.sin(a) * 0.12, 0.07], [Math.cos(a) * 0.3, 0.05, Math.sin(a) * 0.3, 0.05], [Math.cos(a) * 0.46, 0.015, Math.sin(a) * 0.46, 0.03]], 'bark', 4); }
  // three drooping tiers: a lower skirt edge that scallops, then a tapering cone; each tier twisted a little
  const tier = (y0, r, h, c, ph, lobes) => l([[y0, r * 0.96, r * 0.96, 0, 0], [y0 + 0.07, r, r, 0, 0], [y0 + h * 0.55, r * 0.58, r * 0.58, 0, 0], [y0 + h, r * 0.1, r * 0.1, 0, 0]], c, 9, [lobes, 0.2], ph);
  tier(0.62, 1.0, 0.9, 'leafDark', 0, 7);
  tier(1.12, 0.78, 0.85, 'leafMid', 0.7, 6);
  tier(1.58, 0.54, 0.8, 'leafHi', 1.4, 5);
  t([[0, 2.2, 0, 0.05], [0.02, 2.36, 0, 0.03], [0.07, 2.5, 0, 0.012]], 'trim', 4); // leaning tip
  P.push(...o2);
}
writeFileSync('src/render3d/recipes/pine_tree.json', JSON.stringify({ ops: P }));
console.log('villager ops', V.length, 'pine ops', P.length);
