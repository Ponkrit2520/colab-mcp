// Point-mass external ballistics: G7 drag, gravity and wind, fixed 1/480 s steps, SI units.
export const LOAD = { v0: 860, bc7: 0.31, sightHeight: 0.055, name: '.338, 250 gr' };
const G = 9.80665, RHO = 1.13, C = 343, STEP = 1 / 480;
const M = [0, .7, .8, .9, .95, 1, 1.05, 1.1, 1.2, 1.4, 1.6, 1.8, 2, 2.4, 2.8, 3.5], CD = [.12, .12, .1242, .1464, .2054, .3803, .4043, .4014, .3884, .3498, .3209, .3010, .2861, .2587, .2364, .2057];
const cd = (m) => { let i = 1; while (i < M.length - 1 && m > M[i]) i++; const t = Math.min(1, Math.max(0, (m - M[i - 1]) / (M[i] - M[i - 1]))); return CD[i - 1] + (CD[i] - CD[i - 1]) * t; };
const K = (Math.PI / 8) * RHO / (LOAD.bc7 * 703.07);
export function stepBullet(b, w, dt = STEP) {      // midpoint integration
  const acc = (vx, vy, vz) => { const rx = vx - w.x, ry = vy, rz = vz - w.z, s = Math.hypot(rx, ry, rz), k = -K * cd(s / C) * s; return [k * rx, k * ry - G, k * rz]; };
  const a = acc(b.vx, b.vy, b.vz), h = dt / 2, m = acc(b.vx + a[0] * h, b.vy + a[1] * h, b.vz + a[2] * h);
  b.x += (b.vx + a[0] * h) * dt; b.y += (b.vy + a[1] * h) * dt; b.z += (b.vz + a[2] * h) * dt; b.vx += m[0] * dt; b.vy += m[1] * dt; b.vz += m[2] * dt; b.t += dt;
}
const calm = { x: 0, z: 0 };
/** Height relative to the line of sight, time and drift at a given range, for a launch angle above the sight line. */
export function solve(range, angle, w = calm) { const b = { x: 0, y: -LOAD.sightHeight, z: 0, vx: 0, vy: LOAD.v0 * Math.sin(angle), vz: LOAD.v0 * Math.cos(angle), t: 0 }; let py = b.y, pz = 0, px = 0; while (b.z < range && b.t < 6) { py = b.y; pz = b.z; px = b.x; stepBullet(b, w); } const f = (range - pz) / (b.z - pz); return { y: py + (b.y - py) * f, x: px + (b.x - px) * f, t: b.t, v: Math.hypot(b.vx, b.vy, b.vz) }; }
export function zeroAngle(range) { let lo = 0, hi = 0.05; for (let i = 0; i < 26; i++) { const m = (lo + hi) / 2; if (solve(range, m).y < 0) lo = m; else hi = m; } return (lo + hi) / 2; }
export { STEP };
