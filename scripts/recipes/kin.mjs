// Generates src/render3d/recipes/kin.json: the durable lineage anatomy (fins, gills, mantle, armour, cape, beard, horns).
// `node scripts/recipes/kin.mjs`. The TS twin (proceduralModels.ts) and the Blender baker both play the same ops, so the baked
// GLB and its fallback cannot drift. Skull and socket numbers come from recipes/rig.json, the rig every character shares.
//
// Colours are TINT MASKS, not paint: red = "hide" slot, green = "accent" slot, blue = "trim" slot, and the channel value is the
// linear brightness of that slot. kinRig.ts `tintKin()` turns them into each villager's own colours; the baked AO scales all
// three channels alike, so it survives the recolour. One GLB therefore serves every villager and visitor of a lineage.
import { readFileSync, writeFileSync } from 'node:fs';
const RIG = JSON.parse(readFileSync('src/render3d/recipes/rig.json', 'utf8'));
const r4 = (n) => Math.round(n * 1e3) / 1e3;
const PI = Math.PI, RAD = PI / 180, clamp = (v, a, b) => Math.min(b, Math.max(a, v)), lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };
/** linear slot brightness -> sRGB hex mask */
const mask = (slot, v) => { const s = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055, h = Math.round(clamp(s, 0, 1) * 255).toString(16).padStart(2, '0'); return slot === 'hide' ? `#${h}0000` : slot === 'accent' ? `#00${h}00` : `#0000${h}`; };
const hide = (v = 1) => mask('hide', v), accent = (v = 1) => mask('accent', v), trim = (v = 1) => mask('trim', v);

const out = {};
let ops = [];
const model = (name, fn) => { ops = []; fn(); out[name] = { ops }; };
const lump = (r, p, c, seed = 0, sc = [1, 1, 1], amp = 0.05, d = 0) => ops.push({ o: 'lump', r: r4(r), p: p.map(r4), c, seed, sc, amp, d });
/** A closed swept shell from explicit cross-section rings. Winding is fixed here (positive volume), so authors never think about it. */
function rings(rs, c) {
  const n = rs[0].length, mid = (r) => [0, 1, 2].map((k) => r.reduce((s, p) => s + p[k], 0) / r.length);
  let vol = 0;
  const tri = (a, b, d) => { vol += a[0] * (b[1] * d[2] - b[2] * d[1]) - a[1] * (b[0] * d[2] - b[2] * d[0]) + a[2] * (b[0] * d[1] - b[1] * d[0]); };
  const e0 = mid(rs[0]), e1 = mid(rs[rs.length - 1]), L = rs[rs.length - 1];
  for (let i = 0; i < rs.length - 1; i++) for (let j = 0; j < n; j++) { const a = rs[i][j], b = rs[i][(j + 1) % n], d = rs[i + 1][(j + 1) % n], e = rs[i + 1][j]; tri(a, d, b); tri(a, e, d); }
  for (let j = 0; j < n; j++) { tri(e0, rs[0][j], rs[0][(j + 1) % n]); tri(e1, L[(j + 1) % n], L[j]); }
  const use = vol < 0 ? rs.map((r) => [...r].reverse()) : rs;
  ops.push({ o: 'rings', rings: use.map((r) => r.map((p) => p.map(r4))), c });
}
// ---------------------------------------------------------------- surfaces of the shared character
const H = RIG.head;
/** Point on the real skull (same formula as charHeads.ts `skull`), azimuth from +Z toward +X, latitude above the eye line. */
export const skullPt = (az, lat, off = 0, jaw = 1) => {
  const dx = Math.sin(az) * Math.cos(lat), dy = Math.sin(lat), dz = Math.cos(az) * Math.cos(lat);
  const chin = dy < 0 ? 1 - H.chin * dy * dy : 1, flat = dz > 0 ? 1 - H.flat * dz * dz : 1, j = dy < 0 ? 1 + (jaw - 1) * Math.min(1, -dy * 1.6) : 1;
  return [H.c[0] + dx * (H.r[0] * chin * j + off), H.c[1] + dy * (H.r[1] + off), H.c[2] + dz * (H.r[2] * chin * flat + off)];
};
/** Half-extents of the dressed torso (coat or robe, whichever is wider) by height: [y, rx, rz]. */
const TORSO = [[0.05, 0.325, 0.3], [0.18, 0.285, 0.25], [0.33, 0.235, 0.2], [0.42, 0.218, 0.18], [0.49, 0.2, 0.166], [0.575, 0.22, 0.178], [0.64, 0.21, 0.17], [0.695, 0.14, 0.125], [0.76, 0.1, 0.09]];
const torso = (y) => { for (let i = 1; i < TORSO.length; i++) if (y <= TORSO[i][0]) { const a = TORSO[i - 1], b = TORSO[i], t = clamp((y - a[0]) / (b[0] - a[0]), 0, 1); return [lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; } return TORSO[TORSO.length - 1].slice(1); };

// ---------------------------------------------------------------- smooth tapered limbs (tentacles, horns): Catmull-Rom + parallel transport
const V = { sub: (a, b) => a.map((v, i) => v - b[i]), add: (a, b, s = 1) => a.map((v, i) => v + b[i] * s), dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); } };
/** keys = [x, y, z, r]; the curve passes through every key; no ring ever twists, so joints cannot pinch into a fork. */
function limb(keys, c, { n = 9, s = 6, ridge = 0, round = true } = {}) {
  const at = (u) => { const f = u * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(f)), t = f - i; const k = (j) => keys[clamp(j, 0, keys.length - 1)]; const [a, b, d, e] = [k(i - 1), k(i), k(i + 1), k(i + 2)];
    return b.map((_, q) => 0.5 * (2 * b[q] + (d[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * d[q] - e[q]) * t * t + (3 * b[q] - a[q] - 3 * d[q] + e[q]) * t * t * t)); };
  const P = Array.from({ length: n }, (_, i) => at(i / (n - 1)));
  let u = null; const rs = [];
  for (let i = 0; i < n; i++) {
    const t = V.norm(V.sub(P[Math.min(n - 1, i + 1)], P[Math.max(0, i - 1)]).slice(0, 3));
    if (!u) u = V.norm(V.cross(Math.abs(t[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0], t)); else u = V.norm(V.add(u, t, -V.dot(u, t)));
    const v = V.cross(t, u), r = P[i][3] * (1 + (ridge && i % 2 ? ridge : 0));
    rs.push(Array.from({ length: s }, (_, j) => { const a = (j / s) * PI * 2; return V.add(V.add(P[i].slice(0, 3), u, Math.cos(a) * r), v, Math.sin(a) * r); }));
    if (round && i === n - 1) rs.push(rs[rs.length - 1].map((p) => V.add(V.add(P[i].slice(0, 3), V.sub(p, P[i].slice(0, 3)), 0.55), t, P[i][3] * 0.7)));   // a blunt, rounded tip
  }
  rings(rs, c);
}
/**
 * A fin with real thickness, seated on a curved base. spine(t) -> [y, z] of the seat, depth(t) -> how far it stands off, dir(t) -> unit [dy, dz].
 * The section is a bevelled wedge: wide and sunk at the base, narrowing to a blunt rounded rear edge, never a razor.
 */
function fin(spine, depth, dir, { n, base, edge, sink = 0.03, c }) {
  const rs = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), [y, z] = spine(t), d = depth(t), [dy, dz] = dir(t), end = Math.min(1, 0.45 + 0.55 * Math.sin(PI * clamp(t * 1.0, 0, 1)) * 1.8);
    const at = (w, k) => [w, y + dy * k, z + dz * k], wb = base * end, we = edge * end, m = lerp(wb, we, 0.42);
    rs.push([at(wb * 0.8, -sink), at(wb, d * 0.12), at(m, d * 0.6), at(we, d * 0.93), at(we * 0.45, d), at(-we * 0.45, d), at(-we, d * 0.93), at(-m, d * 0.6), at(-wb, d * 0.12), at(-wb * 0.8, -sink)]);
  }
  rings(rs, c);
}
/** Raised fin ray: a tapering rib standing proud of both faces, from the seat to just past the edge. */
const ray = (a, b, r0, r1, c) => limb([[0, ...a, r0], [0, lerp(a[0], b[0], 0.5) + 0.006, lerp(a[1], b[1], 0.5), lerp(r0, r1, 0.45)], [0, ...b, r1]], c, { n: 5, s: 6 });
/** A thickened plate that follows a surface: f(u, v, off) -> point, u across 0..1, v down 0..1; `off(v)` lifts it, so lips can flare over the next plate. */
function plate(f, { nu, vs, thick, c, wu = () => 1 }) {
  rings(vs.map(([v, off]) => {
    const o = [], q = [];
    for (let i = 0; i <= nu; i++) { const u = i / nu, k = wu(u); o.push(f(u, v, off * k)); q.push(f(u, v, off * k - thick * Math.max(0.25, k))); }
    return [...o, ...q.reverse()];
  }), c);
}

// ================================================================ DEEP ONES
model('kin_deep', () => {
  // spine fin: from below every hair rim (y 0.82) to the small of the back, standing 0.05-0.2 off the coat
  const spine = (t) => { const y = lerp(0.785, 0.33, t); return [y, y > 0.74 ? -0.1 : -torso(y)[1]]; };
  const lobes = 3, depth = (t) => (0.035 + 0.165 * Math.sin(PI * clamp(0.12 + t * 0.86, 0, 1)) ** 0.9) * (1 - 0.32 * Math.abs(Math.sin(t * lobes * PI)) ** 1.5);
  const dir = (t) => V.norm([lerp(0.2, -0.1, t), -1]);
  fin(spine, depth, dir, { n: 15, base: 0.05, edge: 0.021, c: hide(0.62) });
  for (let i = 0; i <= lobes; i++) { const t = clamp(i / lobes, 0.04, 0.95), [y, z] = spine(t), d = depth(t), [dy, dz] = dir(t); ray([y, z + 0.01], [y + dy * (d + 0.034), z + dz * (d + 0.034)], 0.052 - i * 0.003, 0.022, accent(0.8)); }
});
model('kin_deep_nape', () => {
  // the same fin carried up a bald skull: from under the hat brim to the nape
  const spine = (t) => skullPt(PI, lerp(16, -46, t) * RAD).slice(1), depth = (t) => (0.02 + 0.1 * Math.sin(PI * clamp(0.1 + t * 0.85, 0, 1))) * (1 - 0.32 * Math.abs(Math.sin(t * 3 * PI)) ** 1.5);
  const dir = (t) => { const l = lerp(16, -46, t) * RAD; return V.norm([Math.sin(l) * 0.8 + 0.12, -Math.cos(l)]); };
  fin(spine, depth, dir, { n: 13, base: 0.048, edge: 0.021, c: hide(0.62) });
  for (let i = 0; i <= 3; i++) { const t = clamp(i / 3, 0.05, 0.94), [y, z] = spine(t), d = depth(t), [dy, dz] = dir(t); ray([y, z + 0.01], [y + dy * (d + 0.026), z + dz * (d + 0.026)], 0.05, 0.021, accent(0.8)); }
});
model('kin_gills', () => {
  // three soft folds sweeping down the cheek toward the jaw, thickest in the middle and melting into the skin at both ends
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const keys = [0, 1, 2, 3, 4].map((j) => { const p = skullPt((72 + j * 5.5 - i * 1.5) * RAD * s, (-17 - i * 8.5 - j * 2.2 + (j - 2) ** 2 * 0.5) * RAD, -0.003, RIG.jaw.deep); return [...p, 0.017 * Math.sin(PI * (0.16 + j * 0.17))]; });
    limb(keys, hide(0.52), { n: 7, s: 5, round: false });
  }
});
// ================================================================ CEPHALOPODS
model('kin_cephalopod', () => {
  // mantle: grows out of the back of the skull under the hat brim, swells, then gathers at the nape. Its front wall is inside the head.
  const M = [[1.225, 0.2, 0.09, -0.29], [1.17, 0.27, 0.15, -0.3], [1.08, 0.305, 0.195, -0.31], [0.98, 0.3, 0.21, -0.315], [0.88, 0.255, 0.19, -0.295], [0.79, 0.19, 0.15, -0.245], [0.71, 0.135, 0.11, -0.19], [0.65, 0.08, 0.07, -0.15]];
  const N = 14, sect = ([y, rx, rz, cz]) => Array.from({ length: N }, (_, j) => { const a = (j / N) * PI * 2, back = Math.max(0, -Math.sin(a)), f = 1 + 0.045 * back * Math.cos(Math.cos(a) * 7.5); return [Math.cos(a) * rx * f, y, cz + Math.sin(a) * rz * f]; });
  rings(M.map(sect), hide(0.72));
  // pores seated in the mantle wall (half sunk), paired down the back like an octopus
  for (const [x, y] of [[-0.13, 1.1], [0.13, 1.1], [0, 1.03], [-0.12, 0.95], [0.12, 0.95], [0, 0.87]]) {
    let k = 0; while (k < M.length - 2 && M[k + 1][0] > y) k++;
    const t = (y - M[k][0]) / (M[k + 1][0] - M[k][0]), rx = lerp(M[k][1], M[k + 1][1], t), rz = lerp(M[k][2], M[k + 1][2], t), cz = lerp(M[k][3], M[k + 1][3], t);
    lump(0.036, [x, y, cz - rz * Math.sqrt(1 - (x / rx) ** 2)], accent(0.85), 1, [1, 1, 0.42], 0, 0);
  }
  // six tentacles: rooted inside the mantle, one long S-curve each, held clear of the robe and curling outward at the tips
  [[0.045, 1, 0], [0.12, 0.93, 0.02], [0.185, 0.82, 0.05]].forEach(([x0, len, fwd], i) => { for (const s of [-1, 1]) {
    const L = (y) => 0.78 - (0.78 - y) * (len - (s > 0 ? 0.05 : 0)), z = (y) => -torso(L(y))[1] - 0.085 + fwd;
    limb([[s * x0, 0.8, -0.25, 0.05], [s * (x0 * 1.3 + 0.005), L(0.62), z(0.62) - 0.04, 0.05], [s * (x0 * 1.55 + 0.01), L(0.44), z(0.44) - 0.03, 0.042], [s * (x0 * 1.7 + 0.03), L(0.27), z(0.27) - 0.015, 0.032],
      [s * (x0 * 1.75 + 0.075), L(0.16), z(0.16) - 0.045, 0.024], [s * (x0 * 1.75 + 0.125), L(0.19), z(0.16) - 0.085, 0.016], [s * (x0 * 1.75 + 0.12), L(0.245), z(0.16) - 0.09, 0.01]], hide(i === 1 ? 0.6 : 0.8), { n: 11, s: 6 });
  } });
});
// ================================================================ CARAPACE
const SH = RIG.limbs.pivot.armP;
model('kin_carapace', () => {
  // back armour: four overlapping tergites that wrap the ribs; each lip flares over the next plate, and a dark rolled edge draws the seam
  const back = (y0, y1, spread) => (u, v, off) => { const y = lerp(y0, y1, v), [rx, rz] = torso(y), a = lerp(-spread, spread, u), taper = 1 - 0.18 * Math.abs(a / spread) ** 3; return [Math.sin(a) * (rx + off), y + 0.02 * Math.cos(a) * -v + 0.02 * (1 - taper), -Math.cos(a) * (rz + off)]; };
  const edgeFade = (u) => 1 - 0.55 * Math.abs(u * 2 - 1) ** 4;
  [[0.745, 0.6, 58], [0.63, 0.49, 66], [0.515, 0.385, 62], [0.41, 0.27, 52]].forEach(([y0, y1, sp], i) => {
    const f = back(y0, y1, sp * RAD);
    plate(f, { nu: 7, vs: [[0, 0.014], [0.35, 0.044], [0.93, 0.062]], thick: 0.034, wu: edgeFade, c: hide(i % 2 ? 0.62 : 0.8) });
    plate(f, { nu: 7, vs: [[0.89, 0.069], [1.05, 0.06]], thick: 0.04, wu: edgeFade, c: accent(0.6) });
  });
  // brow shelf: a carapace visor fused to the skull. It dies into the temples, so there is no floating bar in profile, and stays above the glasses.
  const shelf = (lat, prof, c) => { const rs = [], n = 14; for (let i = 0; i <= n; i++) {
    const a = lerp(-74, 74, i / n), k = smooth((74 - Math.abs(a)) / 34), la = lat + Math.abs(a) * 0.06 + (1 - Math.min(1, Math.abs(a) / 12)) * -1.2;
    rs.push(prof.map(([dl, off]) => skullPt(a * RAD, (la + dl * (0.35 + 0.65 * k)) * RAD, off > 0 ? off * k - (1 - k) * 0.012 : off))); } rings(rs, c); };
  shelf(42, [[-3.5, -0.03], [-3.5, 0.02], [-1, 0.042], [3.5, 0.042], [9, 0.028], [13, -0.02]], hide(0.7));
  shelf(42, [[-4.5, -0.03], [-4.7, 0.028], [-2.6, 0.047], [-0.6, 0.044], [-0.8, -0.02]], accent(0.6));
});
model('kin_pauldrons', () => {
  // each shoulder: a domed cap plate over two lames that follow the arm. World3D hangs them on the arm pivots, so they move with the shoulder.
  for (const s of [-1, 1]) {
    const lame = (t0, t1, r) => (u, v, off) => { const t = lerp(t0, t1, v) * RAD, a = lerp(-112, 112, u) * RAD, R = r + off; return [s * (SH[0] + 0.012 + Math.sin(t) * Math.cos(a) * R), SH[1] + 0.012 + Math.cos(t) * R * 0.92, Math.sin(t) * Math.sin(a) * R * 1.05]; };
    const fade = (u) => 1 - 0.35 * Math.abs(u * 2 - 1) ** 4;
    [[100, 128, 0.104], [68, 104, 0.112], [6, 74, 0.121]].forEach(([a, b, r], i) => {
      const f = lame(a, b, r), w = i === 2 ? 0 : 1;
      plate(f, { nu: 6, vs: i === 2 ? [[0, 0.004], [0.35, 0.008], [0.7, 0.012], [0.92, 0.017]] : [[0, 0], [0.9, 0.014]], thick: 0.026, wu: fade, c: hide(i === 1 ? 0.62 : 0.8) });
      plate(f, { nu: 6, vs: [[0.86, 0.021], [1.05 + w * 0.04, 0.016]], thick: 0.03, wu: fade, c: accent(0.6) });
    });
  }
});
// ================================================================ DREAMLANDS
model('kin_dream', () => {
  // three layered planes, each clear of the one below: the coat (0), a folded cape (+0.045..0.06, deep hem folds), a short yoke (+0.07) and a trim band
  const F = 4, spread = (y) => lerp(74, 50, smooth((y - 0.1) / 0.58)) * RAD;
  const cloth = (y, u, off, amp) => { const sp = spread(y), a = lerp(-sp, sp, u), [rx, rz] = torso(y), low = smooth((0.66 - y) / 0.5), w = amp * low * Math.cos((u - 0.5) * F * PI * 2); return [Math.sin(a) * (rx + 0.018 + off + w), y, -Math.cos(a) * (rz + 0.028 * low + off + w) - 0.01]; };
  const sheet = (ys, off, thick, amp, c, nu = 16) => rings(ys.map((y) => { const o = [], q = []; for (let i = 0; i <= nu; i++) { o.push(cloth(y, i / nu, off, amp)); q.push(cloth(y, i / nu, off - thick, amp)); } return [...o, ...q.reverse()]; }), c);
  sheet([0.7, 0.6, 0.48, 0.36, 0.25, 0.16], 0.045, 0.026, 0.026, hide(0.72));
  sheet([0.175, 0.14, 0.1], 0.054, 0.044, 0.027, accent(0.85));       // hem trim rides the same folds, proud on both faces
  const yoke = (y, u, off) => { const sp = 66 * RAD, a = lerp(-sp, sp, u), [rx, rz] = torso(y); return [Math.sin(a) * (rx + off), y - 0.035 * Math.cos(a * 1.35) * smooth((0.74 - y) / 0.12), -Math.cos(a) * (rz + off) - 0.012]; };
  const yk = (vs, thick, c) => rings(vs.map(([y, off]) => { const o = [], q = []; for (let i = 0; i <= 9; i++) { o.push(yoke(y, i / 9, off)); q.push(yoke(y, i / 9, off - thick)); } return [...o, ...q.reverse()]; }), c);
  yk([[0.745, 0.05], [0.7, 0.068], [0.65, 0.078], [0.605, 0.086]], 0.03, hide(1));
  yk([[0.615, 0.095], [0.577, 0.092]], 0.034, accent(0.85));
  // two clasps where the cape meets the collar
  for (const s of [-1, 1]) lump(0.026, [s * 0.125, 0.715, -0.075], trim(0.9), 2, [1, 1, 0.8], 0, 1);
});
// ================================================================ JAW & BEARD
model('kin_beard', () => {
  // one closed volume: sideburns hug the cheeks, the chin swells forward, the tip rests on the chest. The back wall is buried in the head and neck.
  // The top edge cradles the mouth (low at the centre, up beside it, then along the cheekbone) so the painted face is never covered.
  const N = 28, J = RIG.jaw.deep, rs = [];
  const hug = (mid, by, side, off, g) => Array.from({ length: N }, (_, j) => {
    const a = ((j / N) * 360 - 180) * RAD, d = Math.abs(a) / RAD;
    if (d > 80) { const p = skullPt(Math.sign(a) * 80 * RAD, side * RAD, -0.06, J), k = (d - 80) / 100; return [p[0] * (1 - k), p[1], lerp(p[2], -0.04, k)]; }
    const la = d < 26 ? lerp(mid, by, smooth(d / 26)) : lerp(by, side, smooth((d - 26) / 48));
    return skullPt(a, la * RAD, off * (1 - 0.78 * smooth((d - 24) / 56)) + g * Math.cos(a * 8), J);
  });
  const oval = (y, rx, front, back, g) => Array.from({ length: N }, (_, j) => { const a = ((j / N) * 360 - 180) * RAD, cz = (front + back) / 2, f = 1 + g * Math.cos(a * 8) * smooth(Math.cos(a) + 0.4); return [Math.sin(a) * rx * f, y, cz + Math.cos(a) * ((front - back) / 2) * f]; });
  rs.push(hug(-29, -19, 2, -0.02, 0), hug(-31, -23, -5, 0.028, 0.002), hug(-36, -31, -18, 0.075, 0.005), hug(-44, -41, -32, 0.125, 0.006));
  rs.push(oval(0.755, 0.222, 0.35, -0.08, 0.035), oval(0.705, 0.172, 0.342, -0.02, 0.05), oval(0.65, 0.118, 0.326, 0.05, 0.06), oval(0.598, 0.066, 0.302, 0.12, 0.05), oval(0.56, 0.026, 0.275, 0.19, 0.02));
  rings(rs, hide(0.9));
});
// ================================================================ HORNS
model('kin_horn_curl', () => { for (const s of [-1, 1])
  limb([[s * 0.32, 1.265, -0.01, 0.062], [s * 0.42, 1.285, -0.03, 0.06], [s * 0.515, 1.345, -0.055, 0.053], [s * 0.565, 1.45, -0.06, 0.045], [s * 0.525, 1.55, -0.035, 0.036], [s * 0.445, 1.565, 0.005, 0.027], [s * 0.42, 1.5, 0.035, 0.016]], hide(0.9), { n: 15, s: 7, ridge: 0.09 }); });
model('kin_horn_antler', () => { for (const s of [-1, 1]) {
  limb([[s * 0.3, 1.27, -0.01, 0.045], [s * 0.38, 1.4, -0.03, 0.042], [s * 0.44, 1.58, -0.05, 0.036], [s * 0.42, 1.76, -0.07, 0.029], [s * 0.35, 1.9, -0.07, 0.017]], hide(0.85), { n: 10, s: 6 });
  limb([[s * 0.42, 1.52, -0.045, 0.028], [s * 0.52, 1.6, -0.03, 0.025], [s * 0.585, 1.72, -0.015, 0.02], [s * 0.595, 1.84, -0.01, 0.011]], hide(0.85), { n: 7, s: 5 });
  limb([[s * 0.425, 1.72, -0.065, 0.022], [s * 0.49, 1.81, -0.075, 0.018], [s * 0.505, 1.92, -0.07, 0.01]], hide(0.85), { n: 5, s: 5 });
} });
// ================================================================ HEM TENDRILS (visitors)
model('kin_tendrils', () => {
  // three soft tentacles peeking from under the coat behind the boots, tips curling up off the ground
  for (const [x, len, sd] of [[-0.13, 0.17, -1], [0.02, 0.21, 1], [0.15, 0.15, 1]]) limb([[x, 0.36, -0.13, 0.045], [x * 1.15, 0.2, -0.19, 0.043], [x * 1.25 + sd * 0.01, 0.085, -0.23 - len * 0.3, 0.035], [x * 1.3 + sd * 0.04, 0.062, -0.25 - len * 0.75, 0.025], [x * 1.3 + sd * 0.09, 0.075, -0.26 - len, 0.016], [x * 1.3 + sd * 0.095, 0.118, -0.25 - len, 0.01]], hide(0.75), { n: 11, s: 6 });
});

writeFileSync('src/render3d/recipes/kin.json', JSON.stringify(out));
for (const [n, m] of Object.entries(out)) console.log(n.padEnd(18), m.ops.length, 'ops', m.ops.reduce((t, o) => t + (o.o === 'rings' ? o.rings[0].length * 2 * o.rings.length : 20 * 4 ** o.d), 0), 'tris');
