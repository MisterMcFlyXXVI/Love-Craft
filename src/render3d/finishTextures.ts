import * as THREE from 'three';
import type { Finish } from '../data/finishes';
import { gcTexture } from './gcMaterial';

/**
 * Pass 7: 64x64 painted-pixel textures for Sanctum walls and floors, drawn once per finish to a canvas and handed to gcTexture
 * (NearestFilter, no mipmaps, repeat once per tile). Pure pixel math, no image files.
 */
const cache = new Map<string, THREE.Texture>();
const h2 = (x: number, y: number, s = 0): number => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
const rgb = (hex: string): [number, number, number] => { const c = new THREE.Color(hex); return [Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255)]; };
const mixc = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shade = (a: [number, number, number], k: number): [number, number, number] => [a[0] * k, a[1] * k, a[2] * k];

export function finishTexture(f: Finish): THREE.Texture {
  const hit = cache.get(f.id);
  if (hit) return hit;
  const S = 64;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const c1 = rgb(f.color), c2 = rgb(f.color2);
  const put = (x: number, y: number, c: [number, number, number]): void => { const i = ((y & 63) * S + (x & 63)) * 4; img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255; };
  // nearest-point (voronoi-lite) grid for flagstones
  const pts: Array<[number, number]> = [];
  for (let gy = -1; gy < 4; gy++) for (let gx = -1; gx < 4; gx++) pts.push([gx * 16 + 8 + (h2(gx & 3, gy & 3, 1) - 0.5) * 9, gy * 16 + 8 + (h2(gx & 3, gy & 3, 2) - 0.5) * 9]);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = h2(x, y); let c = c1;
      switch (f.pattern) {
        case 'plain': c = n < 0.14 ? c2 : shade(c1, 0.96 + n * 0.08); break;
        case 'stripe': c = x % 16 < 10 ? shade(c1, 0.97 + n * 0.05) : c2; break;
        case 'hstripe': c = y % 16 < 10 ? c1 : c2; break;
        case 'beadboard': { const m = x % 8; c = m === 0 ? shade(c2, 0.8) : m === 1 ? shade(c1, 1.12) : shade(c1, 0.96 + n * 0.06); break; }
        case 'plank': { const row = Math.floor(y / 16), m = y % 16; const joint = (x + row * 23) % 64 < 2; c = m === 0 || joint ? shade(c2, 0.7) : mixc(c1, c2, 0.15 + h2(row, Math.floor((x + row * 23) / 32), 3) * 0.35 + (n < 0.1 ? 0.15 : 0)); break; }
        case 'tile': { const m = x % 16, k = y % 16; c = m === 0 || k === 0 ? shade(c2, 0.75) : (m === 1 || k === 1 ? shade(c1, 1.12) : shade(c1, 0.94 + h2(Math.floor(x / 16), Math.floor(y / 16)) * 0.1)); break; }
        case 'checker': c = ((x >> 4) + (y >> 4)) & 1 ? c2 : c1; break;
        case 'herring': { const band = Math.floor(y / 8); const d = band & 1 ? x + (y & 7) : x - (y & 7); const m = ((d % 16) + 16) % 16; c = m === 0 || y % 8 === 0 ? shade(c2, 0.72) : m < 8 ? shade(c1, 1.05) : shade(c1, 0.9); break; }
        case 'brick': { const row = Math.floor(y / 8), off = row & 1 ? 8 : 0; const bx = (x + off) % 16; c = y % 8 === 0 || bx === 0 ? c2 : shade(c1, 0.9 + h2(Math.floor((x + off) / 16), row) * 0.2); break; }
        case 'scale': { const row = Math.floor(y / 8), off = row & 1 ? 8 : 0; const cx = ((x + off) % 16) - 8, cy = y % 8; const d = Math.hypot(cx, cy); c = d > 8 ? shade(c2, 0.8) : d > 7 ? c2 : mixc(c1, c2, (cy / 8) * 0.5); break; }
        case 'waves': { const off = Math.round(Math.sin((x / 64) * Math.PI * 4 + Math.floor(y / 16)) * 3); c = (y + off + 64) % 16 < 5 ? c2 : c1; break; }
        case 'vine': { const vx = 32 + Math.sin((y / 64) * Math.PI * 4) * 14; const dx = Math.abs(x - vx); const leaf = (y % 16 === 6 || y % 16 === 10) && Math.abs(dx - 4) < 2; c = dx < 1.6 || leaf ? c2 : n < 0.06 ? shade(c1, 0.9) : c1; break; }
        case 'plaid': { const a = x % 32 > 19, b = y % 32 > 19; c = a && b ? shade(c2, 0.7) : a || b ? mixc(c1, c2, 0.5) : shade(c1, 0.96 + n * 0.06); break; }
        case 'stars': { const sx = Math.floor(x / 8), sy = Math.floor(y / 8); const hs = h2(sx, sy, 4); const px = Math.floor(hs * 6) + 1, py = Math.floor(h2(sx, sy, 5) * 6) + 1; const dx = (x % 8) - px, dy = (y % 8) - py; c = hs > 0.55 && ((dx === 0 && Math.abs(dy) < 2) || (dy === 0 && Math.abs(dx) < 2)) ? c2 : shade(c1, 0.94 + n * 0.1); break; }
        case 'shell': { const row = Math.floor(y / 16), off = row & 1 ? 8 : 0; const cx = ((x + off) % 16) - 8, cy = (y % 16) - 15; const d = Math.hypot(cx, cy); c = cy > 0 || d > 14 ? c1 : Math.floor(d / 3) % 2 ? c2 : mixc(c1, c2, 0.3); break; }
        case 'diamond': { const dx = Math.abs((x % 32) - 16), dy = Math.abs((y % 32) - 16); const d = dx + dy; c = d === 16 || d === 15 ? c2 : d < 4 ? c2 : shade(c1, 0.95 + n * 0.06); break; }
        case 'damask': { const dx = Math.abs((x % 32) - 16), dy = Math.abs((y % 32) - 16); const d = dx + dy; const petal = dx < 3 && dy < 12 || dy < 3 && dx < 12; c = d < 5 || (d < 13 && d > 10) || petal ? c2 : shade(c1, 0.97 + n * 0.05); break; }
        case 'flag': {
          let d1 = 1e9, d2 = 1e9, id = 0;
          for (let i = 0; i < pts.length; i++) { const d = Math.hypot(x - pts[i][0], y - pts[i][1]); if (d < d1) { d2 = d1; d1 = d; id = i; } else if (d < d2) d2 = d; }
          c = d2 - d1 < 2 ? shade(c2, 0.7) : shade(mixc(c1, c2, 0.1), 0.9 + h2(id, 1) * 0.2); break;
        }
      }
      put(x, y, c);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = gcTexture(cv);
  cache.set(f.id, tex);
  return tex;
}
