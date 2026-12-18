import * as THREE from 'three';
import { gcTexture } from './gcMaterial';

/**
 * Offscreen-canvas pixel-art texture painters. Every texture is exactly 64x64, painted per-pixel
 * (no canvas anti-aliasing, so texels stay crisp) and tiles seamlessly. The terrain maps one texture
 * across 2x2 world tiles, i.e. 32 texels per tile.
 */
type RGB = [number, number, number];

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** Deterministic integer hash -> 0..1 (so textures never change between runs). */
function h2(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0;
  h = (h ^ (h >>> 13)) * 1274126177;
  h = h ^ (h >>> 16);
  return ((h >>> 0) % 100000) / 100000;
}
const wrap = (v: number): number => ((v % 64) + 64) % 64;

function paint(fn: (x: number, y: number) => RGB, alpha?: (x: number, y: number) => number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const [r, gg, b] = fn(x, y);
      const i = (y * 64 + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r));
      img.data[i + 1] = Math.max(0, Math.min(255, gg));
      img.data[i + 2] = Math.max(0, Math.min(255, b));
      img.data[i + 3] = alpha ? Math.round(255 * alpha(x, y)) : 255;
    }
  }
  g.putImageData(img, 0, 0);
  return gcTexture(c);
}

/** Clover & moss meadow: deep muted greens, darker moss patches, 3-leaf clover specks, tiny blossoms. */
export function grassTexture(): THREE.CanvasTexture {
  const base = hex('#5c8a43'), moss = hex('#456f39'), leaf = hex('#7fae55'), dark = hex('#35582f'), bloom = hex('#e9dfa0');
  // clover stamps (3 pixels in a tight triangle + stem pixel)
  const clovers: Array<[number, number, number]> = [];
  for (let i = 0; i < 26; i++) clovers.push([Math.floor(h2(i, 1, 7) * 64), Math.floor(h2(i, 2, 7) * 64), i % 4]);
  const stamp = new Map<string, RGB>();
  for (const [cx, cy, kind] of clovers) {
    const c = kind === 0 ? hex('#8fbe5f') : kind === 1 ? leaf : kind === 2 ? hex('#6f9f4d') : dark;
    for (const [dx, dy] of [[0, -1], [-1, 0], [1, 0]]) stamp.set(`${wrap(cx + dx)},${wrap(cy + dy)}`, c);
    stamp.set(`${cx},${cy}`, shade(c, 0.78));
  }
  return paint((x, y) => {
    const s = stamp.get(`${x},${y}`);
    if (s) return s;
    const blob = h2(Math.floor(x / 6), Math.floor(y / 6), 3) * 0.6 + h2(Math.floor(x / 3), Math.floor(y / 3), 9) * 0.4;
    let c = blob > 0.62 ? moss : blob < 0.28 ? mix(base, leaf, 0.35) : base;
    const n = h2(x, y, 21);
    if (n > 0.93) c = dark;
    else if (n < 0.05) c = shade(c, 1.12);
    if (h2(x, y, 55) > 0.9965) c = bloom; // rare pale blossom
    return c;
  });
}

/**
 * Hexagonal cobblestone plaza (Nook's-Cranny-circle feel): pointy-top hex lattice, 16px wide cells in
 * rows offset by 8px, nearest-centre cells with a dark wet grout line and a lit top-left rim.
 */
export function cobbleTexture(): THREE.CanvasTexture {
  const grout = hex('#2f353b');
  const tones = [hex('#8a9096'), hex('#7d848c'), hex('#9a9a94'), hex('#737b84'), hex('#8f8c85')];
  const centres: Array<{ x: number; y: number; c: RGB }> = [];
  for (let r = 0; r < 4; r++) for (let q = 0; q < 4; q++) {
    centres.push({ x: q * 16 + (r & 1) * 8 + 8, y: r * 16 + 8, c: tones[Math.floor(h2(q, r, 4) * tones.length)] });
  }
  return paint((x, y) => {
    let d1 = 1e9, d2 = 1e9, best = centres[0], bdx = 0, bdy = 0;
    for (const c of centres) {
      for (const ox of [-64, 0, 64]) for (const oy of [-64, 0, 64]) {
        const dx = (x - (c.x + ox)) / 8, dy = (y - (c.y + oy)) / 8.6; // hex metric, slightly tall cells
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; best = c; bdx = dx; bdy = dy; } else if (d < d2) d2 = d;
      }
    }
    if (d2 - d1 < 0.17) return grout;
    let col = best.c;
    if (bdx + bdy < -0.55) col = shade(col, 1.18);          // lit rim (top-left)
    else if (bdx + bdy > 0.55) col = shade(col, 0.82);      // shaded rim (bottom-right)
    const n = h2(x, y, 31);
    if (n > 0.9) col = shade(col, 0.88);
    if (n < 0.04) col = mix(col, hex('#6f9a8f'), 0.35);      // wet verdigris sheen
    return col;
  });
}

/** Tidepool beach sand with pebbles and a few shell flecks. */
export function sandTexture(): THREE.CanvasTexture {
  const base = hex('#d3bf8e'), dark = hex('#b9a574'), light = hex('#e6d6a8'), peb = [hex('#8c8579'), hex('#a39a88'), hex('#6e6a63')];
  const pebs = new Map<string, RGB>();
  for (let i = 0; i < 14; i++) {
    const px = Math.floor(h2(i, 3, 11) * 64), py = Math.floor(h2(i, 4, 11) * 64), c = peb[i % 3];
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) pebs.set(`${wrap(px + dx)},${wrap(py + dy)}`, dx + dy === 0 ? shade(c, 1.15) : c);
    pebs.set(`${wrap(px + 1)},${wrap(py + 1)}`, shade(c, 0.7));
  }
  return paint((x, y) => {
    const p = pebs.get(`${x},${y}`);
    if (p) return p;
    const ripple = Math.sin((x + y * 0.5) * 0.45 + h2(Math.floor(y / 8), 0, 2) * 6) * 0.5 + 0.5;
    let c = ripple > 0.8 ? light : ripple < 0.2 ? dark : base;
    const n = h2(x, y, 17);
    if (n > 0.9) c = dark; else if (n < 0.06) c = light;
    if (h2(x, y, 99) > 0.995) c = hex('#f4efe2'); // shell fleck
    return c;
  });
}

/** Weathered timber planks (dock + sanctum floor): horizontal boards, grain, nails. */
export function plankTexture(): THREE.CanvasTexture {
  const tones = [hex('#a97b47'), hex('#94673a'), hex('#b58650'), hex('#85592f')];
  return paint((x, y) => {
    const row = Math.floor(y / 16);
    const seam = (x + row * 23) % 64;
    const board = tones[Math.floor(h2(row, Math.floor(seam / 32), 6) * tones.length)];
    if (y % 16 === 0) return hex('#3b2616');                 // board gap
    if (seam === 0 || seam === 32) return hex('#4a3019');   // butt joint
    let c = board;
    const grain = Math.sin(y * 1.1 + h2(row, 0, 3) * 9 + Math.floor(x / 5) * 0.3) * 0.5 + 0.5;
    if (grain > 0.82) c = shade(c, 0.86);
    if (y % 16 === 1) c = shade(c, 1.14);
    if ((x === 4 || x === 60) && y % 16 === 8) c = hex('#3a3a3c'); // nail heads
    if (h2(x, y, 13) > 0.96) c = shade(c, 0.9);
    return c;
  });
}

/** Large flagstones for the Reliquary: square slabs, pale veins. */
export function flagstoneTexture(): THREE.CanvasTexture {
  const tones = [hex('#8b8d90'), hex('#7a7e84'), hex('#9b9a95'), hex('#70767d')];
  return paint((x, y) => {
    const cx = Math.floor(x / 32), cy = Math.floor(y / 32);
    const lx = x % 32, ly = y % 32;
    if (lx === 0 || ly === 0) return hex('#2c3035');
    let c = tones[Math.floor(h2(cx, cy, 8) * tones.length)];
    if (lx === 1 || ly === 1) c = shade(c, 1.15);
    if (lx === 31 || ly === 31) c = shade(c, 0.85);
    const vein = Math.sin((x * 0.7 + y * 1.3) * 0.5 + h2(cx, cy, 2) * 6);
    if (vein > 0.93) c = mix(c, hex('#d8d2c0'), 0.45);
    if (h2(x, y, 40) > 0.95) c = shade(c, 0.92);
    return c;
  });
}

/** Chasm / headland rock with horizontal strata. */
export function cliffTexture(): THREE.CanvasTexture {
  const tones = [hex('#7a7468'), hex('#6a655c'), hex('#8a8478'), hex('#5d5850')];
  return paint((x, y) => {
    const band = Math.floor((y + Math.sin(x * 0.2) * 2) / 8);
    let c = tones[Math.floor(h2(band, 0, 5) * tones.length)];
    if (h2(Math.floor(x / 4), band, 3) > 0.72) c = shade(c, 0.8);
    if ((y + Math.round(Math.sin(x * 0.2) * 2)) % 8 === 0) c = shade(c, 0.74);
    if (h2(x, y, 15) > 0.95) c = shade(c, 1.2);
    return c;
  });
}

/** Sea surface: teal-slate with pale ripple dashes. Used with transparency + oil shader. */
export function waterTexture(deep: boolean): THREE.CanvasTexture {
  const base = deep ? hex('#1f4a5c') : hex('#4a9aa6'), mid = deep ? hex('#285a6c') : hex('#5cb0b8'), hi = deep ? hex('#4d8a98') : hex('#a6dfdc');
  return paint((x, y) => {
    const w = Math.sin(x * 0.3 + Math.sin(y * 0.2) * 2) + Math.sin(y * 0.45 + x * 0.1);
    let c = w > 0.9 ? mid : base;
    if (w > 1.7 && h2(x, y, 5) > 0.35) c = hi; // sparkle ripples
    return c;
  });
}

/** Foam: translucent white blobs on transparent (edge strips). Alpha-tested, Nearest-filtered. */
export function foamTexture(): THREE.CanvasTexture {
  return paint(
    () => hex('#f4f8f2'),
    (x, y) => {
      const n = Math.sin(x * 0.5 + Math.sin(y * 0.4) * 1.5) + Math.sin(y * 0.8 + x * 0.2) * 0.8 + h2(x, y, 3) * 0.6;
      return n > 0.7 ? 0.95 : n > 0.35 ? 0.5 : 0;
    }
  );
}

/**
 * Grass-edge tuft mask (alpha only, read from the green channel). Row 0 is the grass edge; each column carries a blade or
 * tuft 2..9 texels long, so where grass meets sand or paving the border reads as hand-placed tufts, not a tile seam.
 * Mapped at the terrain's 32 texels per tile, so the pixels match the grass they extend.
 */
export function tuftMaskTexture(): THREE.CanvasTexture {
  const len: number[] = [];
  for (let x = 0; x < 64; x++) {
    const clump = h2(Math.floor(x / 5), 0, 41);                   // tufts come in little clumps
    const blade = h2(x, 1, 43);
    len.push(Math.round(1 + clump * 4 + (blade > 0.72 ? 3 + blade * 2 : blade * 2)));
  }
  return paint(
    () => [255, 255, 255],
    (x, y) => (y < len[x] ? 1 : 0),
  );
}
