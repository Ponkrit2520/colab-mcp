// Instanced rocks, stones, brush and grass with distance LODs.
import * as THREE from 'three/webgpu';
import { tame } from '../core/tame.js';
import { Fn, vec3, vec4, float, texture, attribute, positionWorld, positionLocal, normalWorldGeometry, normalViewGeometry, normalize, mix, smoothstep, cameraViewMatrix, time, sin, abs, pow } from 'three/tsl';
import { heightAt, normalAt, rng, noise2 } from './height.js';
import { Q } from '../core/settings.js';

function rockMaterial(T) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), p = positionWorld.div(2.6), n = normalWorldGeometry, vc = attribute('color', 'vec4');
  const w = pow(abs(n), vec3(5)).toVar(), k = w.div(w.x.add(w.y).add(w.z));
  const tri = (t) => texture(t, p.zy).mul(k.x).add(texture(t, p.xz).mul(k.y)).add(texture(t, p.xy).mul(k.z));
  const nx = texture(T.rock_n, p.zy).xy.sub(0.5).mul(2), ny = texture(T.rock_n, p.xz).xy.sub(0.5).mul(2), nz = texture(T.rock_n, p.xy).xy.sub(0.5).mul(2);
  const nn = normalize(n.add(vec3(0, nx.y, nx.x).mul(k.x)).add(vec3(ny.x, 0, ny.y).mul(k.y)).add(vec3(nz.x, nz.y, 0).mul(k.z)));
  const pack = tri(T.rock_m), dust = smoothstep(0.55, 0.92, nn.y.add(texture(T.noise, positionWorld.xz.div(3)).g.sub(0.5).mul(0.7))).mul(0.62);
  m.colorNode = Fn(() => { const a = tri(T.rock_a).rgb.mul(1.22).mul(mix(vec3(0.80, 0.80, 0.82), vec3(1.14, 1.16, 1.17), vc.g)); return mix(a, vec3(0.52, 0.395, 0.265), dust).mul(mix(0.55, 1, vc.r)); })();
  m.aoNode = pack.r.mul(vc.r); m.roughnessNode = mix(pack.g, float(0.95), dust);
  m.normalNode = cameraViewMatrix.mul(vec4(nn, 0)).xyz.normalize();
  return tame(m);
}
function brushMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.88, side: THREE.DoubleSide }), c = attribute('color', 'vec4');
  m.colorNode = c.rgb.mul(c.rgb).mul(1.55);                                  // authored in display space
  m.normalNode = normalViewGeometry;
  const ph = positionWorld.x.mul(0.5).add(positionWorld.z.mul(0.35));
  m.positionNode = Fn(() => { const g = sin(time.mul(1.7).add(ph)).mul(0.6).add(sin(time.mul(5.3).add(ph.mul(3.1))).mul(0.25)).add(0.5); return positionLocal.add(vec3(-0.045, 0, 0.014).mul(g).mul(c.a.mul(c.a))); })();
  return tame(m);
}

class LodSet {
  constructor(scene, geos, mat, dists, items, { shadow = true, max = Infinity } = {}) {
    this.items = items; this.dists = dists; this.max = max;
    this.meshes = geos.map((g) => { const m = new THREE.InstancedMesh(g, mat, Math.max(1, items.length)); m.frustumCulled = false; m.castShadow = shadow; m.receiveShadow = true; m.count = 0; scene.add(m); return m; });
  }
  update(cam, dir, cone, mag) {
    const n = this.meshes.map(() => 0);
    for (const it of this.items) {
      const dx = it.x - cam.x, dy = it.y - cam.y, dz = it.z - cam.z, d = Math.hypot(dx, dy, dz);
      if (cone > 0 && d > 30 && (dx * dir.x + dy * dir.y + dz * dir.z) < d * cone - it.s * 2 - 14) continue;     // scope: drop what is far outside the view
      const e = d / (it.s * mag * Q.lod); if (e > this.max) continue;
      let l = 0; while (l < this.dists.length && e > this.dists[l]) l++;
      const a = this.meshes[l].instanceMatrix.array; a.set(it.m, n[l]++ * 16);
    }
    this.meshes.forEach((m, i) => { m.count = n[i]; m.visible = n[i] > 0; m.instanceMatrix.needsUpdate = true; });
  }
}

export function makeNature(scene, gltf, T) {
  const geo = {}; gltf.scene.traverse((o) => { if (o.isMesh) geo[o.name] = o.geometry; });
  const r = rng(77), R = (a, b) => a + (b - a) * r(), rocks = [[], [], [], [], [], [], []], stones = [[], [], []], brush = { bush0: [], bush1: [], grass0: [], grass1: [] };
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), M = new THREE.Matrix4(), sc = new THREE.Vector3(), colliders = [];
  const place = (list, x, z, s, { sink = 0.25, tilt = 0.2, squash = 1, yaw = r() * 6.283, align = 0.8 } = {}) => {
    const y = heightAt(x, z) - sink * s; q.setFromUnitVectors(up, v.fromArray(normalAt(x, z)).lerp(up, 1 - align).normalize()); q2.setFromAxisAngle(up, yaw); q.multiply(q2); q2.setFromAxisAngle(v.set(R(-1, 1), 0, R(-1, 1)).normalize(), R(-tilt, tilt)); q.multiply(q2);
    M.compose(v.set(x, y, z), q, sc.set(s, s * squash, s)); const it = { x, y, z, s, m: new Float32Array(M.elements) }; list.push(it); return it;
  };
  const rock = (x, z, s, o) => { const k = (r() * 7) | 0, it = place(rocks[k], x, z, s, o); if (s > 0.35) colliders.push({ ...it, geo: geo[`rock${k}_1`], inv: M.clone().invert(), mat: M.clone(), radius: s * 1.75 }); };
  const outcrop = (cx, cz, n, size, sx, sz, yaw) => { for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()), ex = Math.cos(a) * d * sx, ez = Math.sin(a) * d * sz, big = (1 - d) * 0.7 + 0.3; rock(cx + ex * Math.cos(yaw) - ez * Math.sin(yaw), cz + ex * Math.sin(yaw) + ez * Math.cos(yaw), size * big * R(0.55, 1.15), { sink: R(0.05, 0.4), tilt: 0.28 }); } };

  // Staged foreground: a broken rock line on the lip of the overlook, open in the middle.
  for (const [x, z, s, y] of [[4.6, 9.4, 1.05, .4], [6.6, 10.6, 1.25, 2.1], [3.2, 11.6, .8, 1.2], [8.6, 9.2, .95, 3.3], [2.3, 9.9, .5, 5], [5.6, 8.0, .5, .9], [10.7, 11.5, 1.35, 4.4], [-1.9, 11.2, .95, 2.7], [-3.6, 12.3, 1.15, .2], [-2.9, 10.3, .55, 1.9], [-5.6, 11.2, .7, 4.0], [-7.0, 13.4, .9, 1.1], [-9.6, 11.6, .6, 5.2], [1.1, 13.6, .7, 3.1], [-12.5, 14.0, 1.3, .7], [13.8, 13.0, 1.1, 2.2]]) rock(x, z, s * 1.3, { yaw: y, sink: 0.22, tilt: 0.12 });
  outcrop(20, 17, 16, 1.5, 9, 4, 0.2); outcrop(-24, 20, 14, 1.4, 9, 4, -0.3); outcrop(-14, 30, 9, 0.9, 6, 3, 0.1); outcrop(14, 34, 9, 1.0, 7, 3, 0.5);
  for (const [x, z, n, s, a, b, y] of [[-70, 150, 46, 2.6, 26, 8, .25], [62, 120, 26, 1.9, 18, 6, -.2], [-20, 290, 40, 2.6, 26, 7, .1], [70, 330, 40, 2.8, 24, 8, -.3], [-120, 380, 60, 4.2, 44, 12, .1], [20, 430, 34, 2.4, 20, 7, .3], [170, 420, 56, 4.2, 46, 13, -.1], [-40, 540, 40, 3.2, 28, 9, -.2], [110, 600, 46, 3.6, 34, 10, .2], [-230, 620, 70, 6, 70, 18, .05], [330, 700, 70, 6, 80, 18, -.1], [40, 820, 60, 6, 60, 15, 0], [-420, 950, 80, 9, 110, 26, .1], [260, 1200, 80, 10, 120, 28, 0], [-110, 1350, 70, 10, 110, 24, .1], [620, 1350, 70, 13, 140, 30, 0]]) outcrop(x, z, n, s, a, b, y);
  for (let i = 0; i < 420; i++) { const a = r() * 6.283, d = 20 + 620 * r() ** 1.3; rock(Math.cos(a) * d, Math.sin(a) * d + 60, 0.25 + 1.3 * r() ** 4, {}); }
  // Loose stones collect round rocks and in patches.
  for (let i = 0; i < 9000 * Q.stones; i++) {
    let x, z; if (r() < 0.45) { const c = colliders[(r() * Math.min(60, colliders.length)) | 0], a = r() * 6.283, d = c.s * R(0.8, 2.6); x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; } else { const a = r() * 6.283, d = 85 * Math.pow(r(), 0.62); x = Math.cos(a) * d; z = Math.sin(a) * d + 14; if (noise2(x / 7, z / 7) < -0.15 && r() < 0.75) continue; }
    place(stones[(r() * 3) | 0], x, z, 0.018 + 0.15 * r() ** 4.5, { sink: 0.18, tilt: 1.2, align: 1 });
  }
  const scatter = (n, near, fn) => { for (let i = 0; i < n * Q.brush; i++) { const a = r() * 6.283, d = 3 + near * Math.pow(r(), 0.72), x = Math.cos(a) * d, z = Math.sin(a) * d + 30; if (noise2(x / 13 + 5, z / 13) + 0.35 * noise2(x / 3, z / 3) > 0.02 || r() < 0.10) fn(x, z); } };
  for (const [x, z, s] of [[-1.35, 5.0, 1.25], [-2.1, 5.7, 1.0], [-0.75, 6.0, .85], [-6.2, 9.4, 1.1], [3.9, 7.2, .8], [-9, 9.0, 1.2], [7.4, 6.6, .9]]) place(brush.bush0, x, z, s, { sink: 0, tilt: 0.05 });
  scatter(1500, 300, (x, z) => place(brush.bush0, x, z, R(0.55, 1.45), { sink: 0, tilt: 0.1 }));
  scatter(1900, 230, (x, z) => place(brush.bush1, x, z, R(0.6, 1.4), { sink: 0, tilt: 0.1 }));
  scatter(5200, 120, (x, z) => { place(brush.grass0, x, z, R(0.55, 1.2), { sink: 0, tilt: 0.12 }); if (r() < 0.7) place(brush.grass1, x + R(-.5, .5), z + R(-.5, .5), R(0.6, 1.3), { sink: 0, tilt: 0.12 }); });

  const rm = rockMaterial(T), bm = brushMaterial(), sets = [];
  rocks.forEach((it, k) => sets.push(new LodSet(scene, [0, 1, 2].map((l) => geo[`rock${k}_${l}`]), rm, [13, 60], it)));
  stones.forEach((it, k) => sets.push(new LodSet(scene, [geo[`rock${k}_1`], geo[`rock${k}_2`]], rm, [26], it, { max: 700 })));
  sets.push(new LodSet(scene, [geo.bush0_0, geo.bush0_1], bm, [15], brush.bush0, { max: 260 }), new LodSet(scene, [geo.bush1_0, geo.bush1_1], bm, [14], brush.bush1, { max: 220 }),
    new LodSet(scene, [geo.grass0_0, geo.grass0_1], bm, [12], brush.grass0, { max: 90, shadow: Q.lod > 0.7 }), new LodSet(scene, [geo.grass1_0, geo.grass1_1], bm, [10], brush.grass1, { max: 60, shadow: false }));
  const last = new THREE.Vector3(1e9, 0, 0), ld = new THREE.Vector3(); let lm = 0, lc = 0;
  return { colliders, update(cam, dir, cone, mag, force) { if (!force && last.distanceTo(cam) < 2.5 && lm === mag && lc === cone && (cone === 0 || ld.dot(dir) > 0.9998)) return; last.copy(cam); ld.copy(dir); lm = mag; lc = cone; for (const s of sets) s.update(cam, dir, cone, mag); } };
}
