// Swept segment tests for bullets: terrain, rock meshes and body capsules.
import * as THREE from 'three/webgpu';
import { heightAt, normalAt } from '../world/height.js';
const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), ray = new THREE.Ray(), p = [0, 1, 2].map(() => new THREE.Vector3()), q = new THREE.Vector3(), seg = new THREE.Vector3(), s1 = new THREE.Vector3(), s2 = new THREE.Vector3(), nm = new THREE.Matrix3();
function segSeg(p1, q1, p2, q2) { const u = q1.clone().sub(p1), v = q2.clone().sub(p2), r = p1.clone().sub(p2), A = u.dot(u), E = v.dot(v), F = v.dot(r), C = u.dot(r), B = u.dot(v), den = A * E - B * B; let s = den > 1e-9 ? Math.min(1, Math.max(0, (B * F - C * E) / den)) : 0, t = (B * s + F) / E; if (t < 0) { t = 0; s = Math.min(1, Math.max(0, -C / A)); } else if (t > 1) { t = 1; s = Math.min(1, Math.max(0, (B - C) / A)); } s1.copy(p1).addScaledVector(u, s); s2.copy(p2).addScaledVector(v, t); return [s1.distanceTo(s2), s]; }
export function trace(from, to, colliders, bodies) {
  let best = 2, out = null; d.subVectors(to, from); const len = d.length();
  const g1 = to.y - heightAt(to.x, to.z); if (g1 < 0) { const g0 = Math.max(0, from.y - heightAt(from.x, from.z)); best = g0 / (g0 - g1 + 1e-9); out = { kind: 'ground', normal: new THREE.Vector3(...normalAt(to.x, to.z)) }; }
  for (const c of colliders) {
    seg.set(c.x, c.y, c.z).sub(from); const t = Math.min(len, Math.max(0, seg.dot(d) / len)); if (seg.addScaledVector(d, -t / len).length() > c.radius) continue;
    a.copy(from).applyMatrix4(c.inv); b.copy(to).applyMatrix4(c.inv); ray.origin.copy(a); const L = b.distanceTo(a); ray.direction.subVectors(b, a).divideScalar(L); const P = c.geo.attributes.position, I = c.geo.index;
    for (let i = 0; i < I.count; i += 3) { for (let k = 0; k < 3; k++) p[k].fromBufferAttribute(P, I.getX(i + k)); if (!ray.intersectTriangle(p[0], p[1], p[2], true, q)) continue; const f = q.distanceTo(a) / L; if (f < best && f <= 1) { best = f; const n = new THREE.Vector3().crossVectors(p[1].clone().sub(p[0]), p[2].clone().sub(p[0])).applyMatrix3(nm.getNormalMatrix(c.mat)).normalize(); out = { kind: 'rock', normal: n }; } }
  }
  for (const s of bodies) { if (s.dying || seg.copy(s.group.position).sub(from).length() > len + 3) continue; for (const [part, x, y, r] of s.volumes()) { const [ds, f] = segSeg(from, to, x, y); if (ds < r && f < best) { best = f; out = { kind: 'body', part, soldier: s, normal: d.clone().multiplyScalar(-1 / len) }; } } }
  if (out) { out.t = best; out.point = from.clone().addScaledVector(d, best); } return out;
}
