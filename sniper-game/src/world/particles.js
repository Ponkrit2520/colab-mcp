// Smoke column on the horizon, dust blowing over the plain, and one-shot impact puffs. All motion runs in the vertex shader.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, vec4, float, attribute, texture, uv, time, fract, sin, cos, mix, smoothstep, cameraWorldMatrix, uniform, max, varying, hash } from 'three/tsl';
import { heightAt, rng } from './height.js';
import { wind } from './sky.js';
import { Q } from '../core/settings.js';

function quads(n, fill) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); g.setAttribute('normal', b.attributes.normal); g.instanceCount = n;
  const a = new Float32Array(n * 4), c = new Float32Array(n * 4); for (let i = 0; i < n; i++) fill(i, a, c); g.setAttribute('pa', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('pb', new THREE.InstancedBufferAttribute(c, 4)); return g;
}
const face = (centre, w, h, roll) => { const p = uv().sub(0.5), c = cos(roll), s = sin(roll), q = vec2(p.x.mul(c).sub(p.y.mul(s)), p.x.mul(s).add(p.y.mul(c))); return centre.add(cameraWorldMatrix.mul(vec4(q.x.mul(w), q.y.mul(h), 0, 0)).xyz); };
const base = () => new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
const puff = (tex, off, scale, lo, hi) => { const p = uv().sub(0.5), r = p.length().mul(2); const n = texture(tex, uv().mul(scale).add(off)).r; return smoothstep(lo, hi, n.add(float(1).sub(r).mul(0.75)).sub(0.38)).mul(smoothstep(1, 0.55, r)); };

export function makeParticles(scene, noiseTex) {
  const r = rng(5);
  { // smoke column
    const N = 110, sx = 95, sz = 1500, gy = heightAt(sx, sz), a = attribute('pa', 'vec4'), t = fract(a.x.add(time.mul(0.011))), m = base();
    const c = vec3(sx, gy, sz).add(vec3(float(-1).mul(t.pow(1.35)).mul(210), t.pow(0.72).mul(92), t.mul(30))).add(vec3(a.y, a.z, a.w).mul(t.mul(15).add(1.5))), size = t.pow(0.8).mul(56).add(10);
    m.positionNode = face(c, size.mul(1.25), size, a.x.mul(40).add(time.mul(0.03)));
    const tv = varying(t); m.colorNode = mix(vec3(0.028, 0.026, 0.026), vec3(0.17, 0.155, 0.145), tv.pow(0.7)).mul(float(1).add(uv().y.mul(0.5)));
    m.opacityNode = puff(noiseTex, a.yz, 0.16, 0.12, 0.42).mul(smoothstep(0, 0.03, tv)).mul(float(1).sub(tv).pow(0.8)).mul(0.9);
    const s = new THREE.Mesh(quads(N, (i, A) => { A[i * 4] = i / N + r() * 0.01; for (let k = 1; k < 4; k++) A[i * 4 + k] = (r() - 0.5) * 2; }), m); s.frustumCulled = false; s.renderOrder = 5; scene.add(s);
  }
  { // blowing dust sheets
    const N = Math.round(170 * Q.dust), a = attribute('pa', 'vec4'), b = attribute('pb', 'vec4'), t = fract(b.w.add(time.mul(0.05))), m = base(), w = a.w;
    const c = mix(a.xyz, b.xyz, t).add(vec3(0, w.mul(0.09), 0)); m.positionNode = face(c, w.mul(t.mul(0.5).add(1)), w.mul(0.26).mul(t.mul(0.6).add(0.8)), float(0));
    const tv = varying(t); m.colorNode = vec3(0.68, 0.545, 0.40);
    m.opacityNode = puff(noiseTex, vec2(b.w.mul(9).add(time.mul(0.012)), b.w.mul(5)), 0.22, 0.10, 0.75).mul(smoothstep(0, 0.25, tv)).mul(smoothstep(1, 0.6, tv)).mul(smoothstep(0.02, 0.35, uv().y)).mul(0.13);
    const s = new THREE.Mesh(quads(N, (i, A, B) => {
      const big = i < N * 0.55, an = (r() - 0.5) * 2.3, d = big ? 60 + 760 * r() ** 1.2 : 11 + 50 * r(), x = Math.sin(an) * d - (big ? 0 : 3), z = Math.cos(an) * d, x1 = x + wind.x * 7, z1 = z + wind.z * 7, sz = big ? 14 + d * 0.085 : 3.5 + 5 * r();
      A.set([x, heightAt(x, z), z, sz], i * 4); B.set([x1, heightAt(x1, z1), z1, r()], i * 4);
    }), m); s.frustumCulled = false; s.renderOrder = 6; scene.add(s);
  }
  // impact puffs: a small ring of reusable bursts
  const pool = [];
  for (let k = 0; k < 6; k++) {
    const N = 26, o = uniform(new THREE.Vector3(0, -999, 0)), n = uniform(new THREE.Vector3(0, 1, 0)), age = uniform(99), tint = uniform(new THREE.Color(0.6, 0.46, 0.32)), scale = uniform(1), a = attribute('pa', 'vec4'), m = base(), t = age.div(a.w.mul(1.2).add(0.7)).min(1);
    const e = float(1).sub(float(1).sub(t).pow(3)); const c = o.add(n.mul(a.x).add(vec3(a.y, a.x.mul(0.35), a.z)).mul(e).mul(scale)).add(vec3(wind.x, 0, wind.z).mul(age).mul(0.22)).add(vec3(0, age.mul(age).mul(-0.12), 0)); const s = e.mul(0.75).add(0.08).mul(scale);
    m.positionNode = face(c, s, s, a.y.mul(9)); m.colorNode = tint; m.opacityNode = puff(noiseTex, a.yz, 0.2, 0.1, 0.5).mul(float(1).sub(varying(t)).pow(1.4)).mul(0.8);
    const mesh = new THREE.Mesh(quads(N, (i, A) => { const an = r() * 6.283, d = 0.32 * Math.sqrt(r()); A.set([r() ** 1.5 * 1.5, Math.cos(an) * d, Math.sin(an) * d, r()], i * 4); }), m); mesh.frustumCulled = false; mesh.renderOrder = 7; mesh.visible = false; scene.add(mesh); pool.push({ mesh, o, n, age, tint, scale });
  }
  let next = 0;
  return {
    impact(p, nrm, color, scale = 1) { const b = pool[next++ % pool.length]; b.o.value.copy(p); b.n.value.copy(nrm); b.tint.value.setRGB(...color); b.scale.value = scale; b.age.value = 0; b.mesh.visible = true; },
    update(dt) { for (const b of pool) if (b.mesh.visible && (b.age.value += dt) > 2.2) b.mesh.visible = false; },
  };
}
