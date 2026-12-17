// Generates src/render3d/recipes/*.json: the single source of truth for the sculpted villager and pine.
// `node scripts/recipes/gen.mjs`. TS (src/render3d/recipe.ts) and Blender (bake_eldritch_props.py) both read the JSON,
// so a baked GLB and its procedural twin cannot drift. Three space (Y up, front +Z), 1 unit = 1 tile.
import { writeFileSync } from 'node:fs';
const r3 = (n) => Math.round(n * 1000) / 1000;
// palette (same hexes as proceduralModels.ts PALETTE + the extras below); recipes store plain hex so Blender needs no name map
const HEX = { skin: '#f3c9a1', cheek: '#f08c7c', eyeWhite: '#fffdf2', eyeDark: '#2a1f2d', hair: '#5a3a26', tunic: '#3f7fb5', trim: '#f2e3a4', boots: '#4a3326',
  leafDark: '#2f7a45', leafMid: '#3f9a53', leafHi: '#63b865', bark: '#6e4a2f', skinDeep: '#dba37e', socket: '#d58f6c', mouth: '#9a5a4a' };
const hx = (c) => HEX[c] ?? c;
const ops = [];
const tube = (pts, c, s = 5) => ops.push({ o: 'tube', pts: pts.map((p) => p.map(r3)), c: hx(c), s });
const loft = (rings, c, s = 7, fold = [0, 0], ph = 0) => ops.push({ o: 'loft', rings: rings.map((p) => p.map(r3)), c: hx(c), s, fold, ph });
const lump = (r, p, c, seed = 0, sc = [1, 1, 1], amp = 0.2, d = 1) => ops.push({ o: 'lump', r, p: p.map(r3), c: hx(c), seed, sc, amp, d });

// ---------------------------------------------------------------- villager (shared body; dressUp() layers coats, hats, horns on top)
const V = [];
{
  const H = 0.07;                                   // head lift: chin clears the collar
  const hy = (rings) => rings.map((r) => [r[0] + H, ...r.slice(1)]);
  const hp = (pts) => pts.map((p) => [p[0], p[1] + H, ...p.slice(2)]);
  // boots + legs: tapered, with a toe cap
  for (const s of [-1, 1]) {
    tube([[s * 0.1, 0.32, 0, 0.1], [s * 0.1, 0.17, 0.01, 0.082], [s * 0.1, 0.07, 0.01, 0.092]], 'boots', 6);
    lump(0.13, [s * 0.1, 0.075, 0.06], 'boots', 3 + s, [0.95, 0.62, 1.3], 0.12, 0);
  }
  // torso: hips -> waist -> broad chest -> narrow neck (tapered shoulders)
  loft([[0.24, 0.22, 0.17, 0, 0], [0.36, 0.255, 0.195, 0, 0.005], [0.47, 0.215, 0.165, 0, 0], [0.6, 0.285, 0.19, 0, -0.005], [0.71, 0.25, 0.165, 0, 0], [0.78, 0.13, 0.115, 0, 0.01], [0.83, 0.1, 0.1, 0, 0.015]], 'tunic', 8, [3, 0.05]);
  loft([[0.38, 0.262, 0.2, 0, 0.005], [0.44, 0.268, 0.205, 0, 0.005]], 'trim', 8);                       // belt
  loft([[0.78, 0.15, 0.13, 0, 0.01], [0.83, 0.135, 0.12, 0, 0.012], [0.87, 0.105, 0.1, 0, 0.012]], 'trim', 8, [4, 0.12]); // collar
  // arms: shoulder -> elbow -> wrist, mitten hands
  for (const s of [-1, 1]) {
    tube([[s * 0.25, 0.71, 0, 0.088], [s * 0.33, 0.55, 0.03, 0.07], [s * 0.33, 0.4, 0.1, 0.055]], 'tunic', 5);
    lump(0.07, [s * 0.33, 0.36, 0.12], 'skin', 5 + s, [1, 1.1, 1], 0.12, 0);
  }
  // head: chin -> jaw -> cheeks -> brow -> crown, built as one sculpted loft
  loft(hy([[0.76, 0.09, 0.09, 0, 0.05], [0.82, 0.22, 0.2, 0, 0.05], [0.9, 0.325, 0.3, 0, 0.03], [1.0, 0.375, 0.35, 0, 0.01], [1.1, 0.38, 0.355, 0, 0.005], [1.2, 0.34, 0.325, 0, -0.005], [1.29, 0.24, 0.235, 0, -0.01], [1.35, 0.1, 0.1, 0, -0.01]]), 'skin', 10);
  const L = (r, p, c, seed, sc, amp, d) => lump(r, [p[0], p[1] + H, p[2]], c, seed, sc, amp, d);
  L(0.055, [0, 0.97, 0.375], 'skinDeep', 1, [1, 1.1, 1.2], 0.1, 0);                                    // nose
  for (const s of [-1, 1]) {
    L(0.075, [s * 0.375, 1.0, 0.0], 'skinDeep', 7 + s, [0.4, 1, 0.75], 0.1, 0);                        // ears
    L(0.15, [s * 0.155, 1.03, 0.3], 'socket', 2, [1.05, 1.1, 0.45], 0.06, 0);                          // recessed eye socket
    L(0.115, [s * 0.155, 1.03, 0.315], 'eyeWhite', 0, [0.95, 1.1, 0.9], 0.02, 0);                      // eyeball sits inside the socket
    L(0.07, [s * 0.155, 1.025, 0.405], 'eyeDark', 0, [0.95, 1.12, 0.7], 0.02, 0);                      // iris / pupil
    L(0.022, [s * 0.135, 1.065, 0.45], 'eyeWhite', 0, [1, 1, 0.8], 0, 0);                              // catchlight
    L(0.135, [s * 0.155, 1.115, 0.325], 'skin', 3, [1.1, 0.5, 0.95], 0.05, 0);                         // upper eyelid
    L(0.11, [s * 0.155, 0.94, 0.33], 'skin', 4, [1.0, 0.35, 0.8], 0.05, 0);                            // lower lid
    tube(hp([[s * 0.07, 1.2, 0.35, 0.022], [s * 0.15, 1.225, 0.335, 0.026], [s * 0.25, 1.2, 0.29, 0.02]]), 'hair', 4); // brow
    L(0.06, [s * 0.255, 0.9, 0.285], 'cheek', 6, [1, 0.6, 0.45], 0.05, 0);                            // blush
  }
  tube(hp([[-0.085, 0.865, 0.335, 0.012], [-0.04, 0.84, 0.36, 0.014], [0.04, 0.84, 0.36, 0.014], [0.085, 0.865, 0.335, 0.012]]), 'mouth', 4); // small smile
  // hair: crown cap, brow tufts, nape
  loft(hy([[1.17, 0.4, 0.375, 0, -0.01], [1.25, 0.385, 0.365, 0, -0.025], [1.34, 0.27, 0.27, 0, -0.03], [1.42, 0.09, 0.1, 0, -0.03]]), 'hair', 10, [5, 0.07]);
  L(0.13, [-0.17, 1.235, 0.285], 'hair', 11, [1.15, 0.7, 0.8], 0.15, 0);
  L(0.14, [0, 1.255, 0.3], 'hair', 12, [1.1, 0.65, 0.8], 0.15, 0);
  L(0.13, [0.17, 1.235, 0.285], 'hair', 13, [1.15, 0.7, 0.8], 0.15, 0);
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
