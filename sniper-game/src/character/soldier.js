// Procedurally animated soldier: planted feet, two-bone IK for legs and arms, blended stances and a scripted collapse.
import * as THREE from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { KIT } from './materials.js';
import { makeRifle } from './rifle.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), lerp = THREE.MathUtils.lerp, damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp, TAU = Math.PI * 2;
const e = new THREE.Euler(0, 0, 0, 'YXZ'), qe = (x, y, z) => new THREE.Quaternion().setFromEuler(e.set(x, y, z)), sm = (t) => t * t * (3 - 2 * t);
const X = V(), Y = V(), Z = V(), m4 = new THREE.Matrix4(), m5 = new THREE.Matrix4();
const basis = (m, dir, pole) => { X.copy(dir).normalize(); Z.copy(pole).addScaledVector(X, -pole.dot(X)).normalize(); Y.crossVectors(Z, X); return m.makeBasis(X, Y, Z); };
const aimBone = (restDir, restPole, dir, pole) => { const r = basis(m4, restDir, restPole).clone().transpose(); return new THREE.Quaternion().setFromRotationMatrix(basis(m5, dir, pole).multiply(r)); };

export class Soldier {
  constructor(gltf, mats, kind, noiseTex) {
    this.kind = kind; this.group = cloneSkinned(gltf.scene); this.group.rotation.order = 'YXZ'; this.b = {}; this.rest = {}; this.meshes = [];
    const drop = []; this.group.traverse((o) => { if (o.isBone) { this.b[o.name] = o; } if (o.isSkinnedMesh) { if (!KIT[kind].includes(o.name)) drop.push(o); else { o.material = mats[o.name]; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.meshes.push(o); } } }); drop.forEach((o) => o.removeFromParent());
    const abs = (b) => b.isBone && b.parent.isBone ? abs(b.parent).add(b.position) : b.position.clone(); for (const n in this.b) this.rest[n] = { p: abs(this.b[n]), o: this.b[n].position.clone() };
    this.rifle = makeRifle(kind === 'player' ? 'sniper' : 'carbine', noiseTex); this.group.add(this.rifle);
    this.phase = 0; this.t = Math.random() * 9; this.v = V(); this.speed = 0; this.crouch = 0; this.prone = 0; this.aim = 0; this.pitch = 0; this.want = { crouch: 0, prone: 0, aim: 0 }; this.lean = 0; this.dead = 0; this.dying = false; this.fallDir = 1; this.mq = {}; this.mp = {}; this.kick = 0;
  }
  bone(n, parent, q) { const pq = parent ? this.mq[parent] : new THREE.Quaternion(); if (parent) this.mp[n] = this.rest[n].o.clone().applyQuaternion(pq).add(this.mp[parent]); this.mq[n] = q; this.b[n].quaternion.copy(pq).invert().multiply(q); }
  limb(up, lo, endN, parent, target, pole, restPole) {
    const r = this.rest, a = r[lo].p.clone().sub(r[up].p), b = r[endN].p.clone().sub(r[lo].p), la = a.length(), lb = b.length(), root = r[up].o.clone().applyQuaternion(this.mq[parent]).add(this.mp[parent]);
    const d = target.clone().sub(root), L = clamp(d.length(), 0.12, (la + lb) * 0.999); d.normalize(); const c = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1), perp = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const u = d.clone().multiplyScalar(c).addScaledVector(perp, Math.sqrt(1 - c * c)), knee = u.clone().multiplyScalar(la), w = d.clone().multiplyScalar(L).sub(knee).normalize();
    this.bone(up, parent, aimBone(a, restPole, u, perp)); this.bone(lo, up, aimBone(b, restPole, w, perp)); this.mp[endN] = root.add(knee).addScaledVector(w, lb); return this.mq[lo];
  }
  /** ground(x, z) -> world height. velocity is in world space; this.group.position / rotation.y are owned by the caller. */
  update(dt, velocity, ground) {
    this.t += dt; const g = this.group, yaw = g.rotation.y, cy = Math.cos(yaw), sy = Math.sin(yaw), lv = V(velocity.x * cy - velocity.z * sy, 0, velocity.x * sy + velocity.z * cy);
    this.v.lerp(lv, 1 - Math.exp(-dt * 9)); const sp = this.speed = this.v.length(); for (const k of ['crouch', 'prone', 'aim']) this[k] = damp(this[k], this.want[k], k === 'aim' ? 9 : 6, dt);
    if (this.dying) this.dead = Math.min(1, this.dead + dt / 1.05); this.kick = damp(this.kick, 0, 9, dt);
    const mv = clamp(sp / 0.8, 0, 1), run = sm(clamp((sp - 2.1) / 2.4, 0, 1)), cr = this.crouch, pr = sm(clamp(this.prone, 0, 1)), dead = this.dead, br = Math.sin(this.t * 1.5) * (1 - mv);
    const T = lerp(1.08, 0.66, run), duty = lerp(0.62, 0.35, run), stride = sp * duty * T; this.phase = (this.phase + dt / T * (sp > 0.05 ? 1 : 0)) % 1; const ph = this.phase * TAU, dir = sp > 0.01 ? this.v.clone().divideScalar(sp) : V(0, 0, 1);
    const fall = dead * dead * (2.2 - 1.2 * dead), knock = sm(clamp(dead * 2.2, 0, 1));
    // pelvis
    let hy = lerp(lerp(0.965, 0.90, run), 0.60, cr) + mv * (lerp(0.018, 0.042, run) * Math.cos(2 * ph + lerp(0.4, 2.3, run))) + br * 0.003; hy = lerp(hy, 0.15, pr); hy = lerp(hy, 0.13, fall);
    const hipP = V(Math.sin(ph) * 0.022 * mv, hy, lerp(-0.02, 0.03, run) - fall * 0.35 * this.fallDir), k1 = Math.cos(ph) * mv;
    let px = lerp(lerp(0.03, 0.20, run), 0.28, cr) + 0.02 * mv; px = lerp(px, 1.46, pr); px = lerp(px, -1.5 * this.fallDir, fall);
    this.mp.hips = hipP; this.mq.hips = qe(px, k1 * lerp(0.07, 0.17, run), Math.sin(ph) * lerp(0.05, 0.075, run) * mv + fall * 0.25); this.b.hips.position.copy(hipP); this.b.hips.quaternion.copy(this.mq.hips);
    const tw = -k1 * lerp(0.07, 0.24, run), aim = this.aim * (1 - fall), ay = aim * -0.42 * (1 - pr);
    const sx = lerp(lerp(0.05, 0.24, run), 0.36, cr) * (1 - pr) * (1 - fall) + pr * 1.30 + fall * -1.42 * this.fallDir - this.pitch * 0.35 * aim * (1 - pr) - this.kick * 0.09;
    this.bone('spine', 'hips', qe(sx, tw * 0.4 + ay * 0.4, -Math.sin(ph) * 0.03 * mv)); this.bone('chest', 'spine', qe(sx + lerp(0.05, 0.10, run) * (1 - pr) - pr * 0.12 + br * 0.008, tw + ay, -Math.sin(ph) * 0.02 * mv));
    const hx = lerp(0.04 - this.pitch * aim, 0.35, 0) * (1 - fall) - fall * 1.15 * this.fallDir; this.bone('neck', 'chest', qe(lerp(hx + 0.12, 0.55, pr * (1 - fall)), ay * 0.4, 0)); this.bone('head', 'neck', qe(hx + pr * 0.05 * (1 - fall), aim * 0.05, aim * -0.10 + fall * 0.35));
    // legs
    for (const [s, k, off] of [['L', 1, 0], ['R', -1, 0.5]]) {
      const p = (this.phase + off) % 1, st = p < duty; let a, lift = 0, fx = 0, kn = 0;
      if (st) { a = 0.5 - p / duty; fx = lerp(-0.28, 0, clamp(p / 0.10, 0, 1)) * (1 - run) + lerp(0, 0.85, sm(clamp((p / duty - 0.62) / 0.38, 0, 1))); lift = 0.085 * clamp((p / duty - 0.62) / 0.38, 0, 1) ** 1.5; }
      else { const u = (p - duty) / (1 - duty); a = -0.5 + (u < 1 ? sm(u) * 1.12 - 0.12 * u * u : 1); lift = lerp(0.085, 0, Math.min(1, u * 3)) + lerp(0.075, 0.40, run) * Math.sin(Math.PI * Math.pow(u, lerp(0.8, 0.62, run))); fx = lerp(0.85 + run * 0.7 * Math.sin(Math.PI * Math.min(1, u * 1.4)), -0.28, sm(u)); kn = Math.sin(Math.PI * u); }
      const base = V(k * lerp(0.115, 0.075, run) + k * cr * 0.05, 0, lerp(cr * (k > 0 ? 0.26 : -0.22), 0, mv)), f = base.clone().addScaledVector(dir, a * stride * mv); if (run > 0) f.addScaledVector(dir, -0.10 * run);
      if (pr > 0) f.lerp(V(k * 0.24, 0, -0.86 + Math.sin(ph + off * TAU) * 0.10 * mv), pr); if (dead > 0) f.lerp(V(k * (0.17 + 0.09 * (k > 0)), 0, (k > 0 ? 0.62 : 0.80) * this.fallDir - 0.25 * this.fallDir), fall);
      const wx = g.position.x + f.x * cy + f.z * sy, wz = g.position.z - f.x * sy + f.z * cy, gy = ground(wx, wz) - g.position.y, m = mv * (1 - pr) * (1 - fall), heel = cr * (k < 0 ? 0.9 : 0) * (1 - mv) * (1 - pr);
      f.y = gy + 0.095 + lift * m + heel * 0.10 + pr * 0.0; const pole = V(k * lerp(0.10, 0.34, cr), pr * -0.4, 1); if (fall > 0) pole.lerp(V(k * 0.5, 1, 0.2 * this.fallDir), fall); if (pr > 0.5) pole.set(k * 0.6, -0.35, 0.3);
      const shin = this.limb(`thigh${s}`, `shin${s}`, `foot${s}`, 'hips', f, pole, V(0, 0, 1)), fq = qe(lerp(lerp(fx * m + heel, 1.35, pr), -1.2 * this.fallDir, fall * 0.8), k * lerp(0.13, 0.04, run) + k * pr * 0.7, 0); if (run > 0 && !st) fq.slerp(shin, 0.55 * kn * run * (1 - fall));
      this.bone(`foot${s}`, `shin${s}`, fq); this.bone(`toe${s}`, `foot${s}`, fq.clone().multiply(qe(-(st ? clamp(fx, 0, 0.6) : 0) * m, 0, 0)));
    }
    // weapon pose (chest space), then hands to the weapon
    const cq = this.mq.chest, cp = this.mp.chest, face = qe(-this.pitch * aim + (1 - aim) * 0, 0, 0), lowPos = V(-0.105, -0.13 + Math.sin(ph * 2 + 1) * 0.012 * mv, 0.235).applyQuaternion(cq).add(cp), lowDir = V(0.80, lerp(-0.42, 0.30, run) + Math.sin(ph) * 0.05 * mv, 0.42).applyQuaternion(cq), lowUp = V(-0.1, 1, 0.35).applyQuaternion(cq);
    const lowQ = new THREE.Quaternion().setFromRotationMatrix(m4.lookAt(lowDir, V(), lowUp)), head = this.mp.head, aimPos = V(-0.045, -0.018, 0.245 - this.kick * 0.05).applyQuaternion(face).add(head);
    this.rifle.position.copy(lowPos).lerp(aimPos, aim); this.rifle.quaternion.copy(lowQ).slerp(face, aim); const rq = this.rifle.quaternion, rp = this.rifle.position;
    if (fall > 0) { const gyy = ground(g.position.x - sy * 0.2 + cy * 0.6, g.position.z) - g.position.y; rp.lerp(V(-0.62, gyy + 0.05, 0.25), sm(clamp((dead - 0.12) * 1.4, 0, 1))); rq.slerp(qe(0.05, 1.1, 1.5), sm(clamp((dead - 0.12) * 1.4, 0, 1))); }
    for (const [s, k] of [['L', 1], ['R', -1]]) {
      const cl = cq.clone().multiply(qe(0, -k * 0.16 * (1 - pr), k * (0.03 + aim * 0.05))); this.bone(`clav${s}`, 'chest', cl); const grip = (k > 0 ? V(0.028, -0.035, 0.36) : V(-0.018, -0.045, -0.055)).applyQuaternion(rq).add(rp);
      if (fall > 0) grip.lerp(V(k * 0.62, 0.10, hipP.z - (0.40 + 0.12 * k) * this.fallDir), knock);
      const pole = V(k * lerp(0.75, 0.55, aim), -0.65, -0.35); if (pr > 0.4) pole.set(k * 0.9, -0.5, 0); const fore = this.limb(`arm${s}`, `fore${s}`, `hand${s}`, `clav${s}`, grip, pole, V(0, -0.2, -1)); this.bone(`hand${s}`, `fore${s}`, fore.clone().multiply(qe(0, 0, k * 0.15 * (1 - fall))));
    }
  }
  /** World-space hit volumes: [part, ax, ay, az, bx, by, bz, radius]. */
  volumes() { const p = (n, v = V()) => this.b[n].getWorldPosition(v), h = p('head'), c = p('chest'), up = h.clone().sub(p('neck')).normalize(); this.group.updateMatrixWorld(true); const o = [['head', h.clone().addScaledVector(up, 0.07), h.clone().addScaledVector(up, 0.12), 0.115], ['torso', p('hips'), c.clone().lerp(p('neck'), 0.7), 0.185]]; for (const s of 'LR') o.push(['limb', p('thigh' + s), p('shin' + s), 0.09], ['limb', p('shin' + s), p('foot' + s), 0.07], ['limb', p('arm' + s), p('fore' + s), 0.06], ['limb', p('fore' + s), p('hand' + s), 0.05]); return o; }
}
