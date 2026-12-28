// One height field for everything: the drawn mesh, foot placement and bullets all sample the same grid.
import { Q } from '../core/settings.js';
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const perm = new Uint8Array(512), gx = new Float32Array(256), gz = new Float32Array(256);
{ const r = rng(11), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) perm[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = r() * 6.2832; gx[i] = Math.cos(a); gz[i] = Math.sin(a); } }
export function noise2(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, X = xi & 255, Z = zi & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = perm[perm[X] + Z], b = perm[perm[X + 1] + Z], c = perm[perm[X] + Z + 1], d = perm[perm[X + 1] + Z + 1];
  const n0 = gx[a] * fx + gz[a] * fz, n1 = gx[b] * (fx - 1) + gz[b] * fz, n2 = gx[c] * fx + gz[c] * (fz - 1), n3 = gx[d] * (fx - 1) + gz[d] * (fz - 1);
  return (n0 + (n1 - n0) * u + (n2 - n0 + (n0 - n1 - n2 + n3) * u) * v) * 1.5;
}
export function fbm(x, z, o) { let s = 0, a = 1, n = 0; for (let i = 0; i < o; i++) { s += a * noise2(x, z); n += a; a *= 0.5; const t = x * 1.6 - z * 1.2 + 17.3; z = x * 1.2 + z * 1.6 + 5.1; x = t; } return s / n; }
const ridged = (x, z, o) => { let s = 0, a = 1, n = 0, w = 1; for (let i = 0; i < o; i++) { let r = 1 - Math.abs(noise2(x, z)); r *= r * w; w = Math.min(1, r * 1.6); s += a * r; n += a; a *= 0.5; const t = x * 1.6 - z * 1.2 + 9.1; z = x * 1.2 + z * 1.6 + 3.7; x = t; } return s / n; };
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function rawHeight(x, z) {
  const r = Math.hypot(x, z);
  let h = fbm(x / 520 + 3.3, z / 520, 3) * 9 + fbm(x / 95, z / 95 + 7, 3) * 1.9;
  const near = 1 - smooth(500, 1500, r);
  if (near > 0) h += near * (fbm(x / 21, z / 21, 2) * 0.42 + noise2(x / 4.7, z / 4.7) * 0.075 + noise2(x / 1.9, z / 1.9) * 0.028);
  h += 13 * Math.exp(-((x / 170) ** 2) - ((z + 14) / 62) ** 2);              // the overlook the mission starts on
  const m = smooth(3600, 9500, r);
  if (m > 0) h += m * (Math.pow(ridged(x / 3100 + 1.7, z / 3100 + 4.2, 5), 1.7) * 1050 * (0.55 + 0.45 * fbm(x / 6000, z / 6000, 2)) - 30);
  return h;
}

export const GRID = Q.grid, EXTENT = 12500;
export const axis = new Float32Array(GRID + 1);
{ const a = 0.55 * GRID / 2 / EXTENT; for (let i = 0; i <= GRID; i++) { const u = (i / GRID) * 2 - 1, m = Math.abs(u); axis[i] = Math.sign(u) * EXTENT * (a * m + (1 - a) * m ** 4.4); } }
export const H = new Float32Array((GRID + 1) ** 2);
for (let j = 0, k = 0; j <= GRID; j++) for (let i = 0; i <= GRID; i++, k++) H[k] = rawHeight(axis[i], axis[j]);
function cell(v) { let lo = 0, hi = GRID; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (axis[m] <= v) lo = m; else hi = m; } return lo; }
export function heightAt(x, z) {
  const i = cell(x), j = cell(z), fx = (x - axis[i]) / (axis[i + 1] - axis[i]), fz = (z - axis[j]) / (axis[j + 1] - axis[j]);
  const k = j * (GRID + 1) + i, a = H[k], b = H[k + 1], c = H[k + GRID + 1], d = H[k + GRID + 2];
  return fx + fz <= 1 ? a + (b - a) * fx + (c - a) * fz : d + (c - d) * (1 - fx) + (b - d) * (1 - fz);
}
export function normalAt(x, z, e = 0.6) { const dx = heightAt(x - e, z) - heightAt(x + e, z), dz = heightAt(x, z - e) - heightAt(x, z + e), l = Math.hypot(dx, 2 * e, dz); return [dx / l, (2 * e) / l, dz / l]; }
