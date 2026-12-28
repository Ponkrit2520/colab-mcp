import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, texture, positionWorld, normalWorldGeometry, normalize, mix, smoothstep, cameraViewMatrix, vec4, mat2, cameraPosition, max } from 'three/tsl';
import { GRID, axis, H } from './height.js';

export function makeTerrain(T) {
  const n = GRID + 1, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    pos[k * 3] = axis[i]; pos[k * 3 + 1] = H[k]; pos[k * 3 + 2] = axis[j];
    const i0 = Math.max(i - 1, 0), i1 = Math.min(i + 1, GRID), j0 = Math.max(j - 1, 0), j1 = Math.min(j + 1, GRID);
    const dx = (H[j * n + i0] - H[j * n + i1]) / (axis[i1] - axis[i0]), dz = (H[j0 * n + i] - H[j1 * n + i]) / (axis[j1] - axis[j0]), l = Math.hypot(dx, 1, dz);
    nor[k * 3] = dx / l; nor[k * 3 + 1] = 1 / l; nor[k * 3 + 2] = dz / l;
  }
  const P = new THREE.BufferAttribute(pos, 3), N = new THREE.BufferAttribute(nor, 3), mat = material(T), group = new THREE.Group(), C = 10, S = GRID / C;
  for (let cj = 0; cj < C; cj++) for (let ci = 0; ci < C; ci++) {       // tiles share the vertices and only exist for culling
    const x0 = Math.round(ci * S), x1 = Math.round((ci + 1) * S), z0 = Math.round(cj * S), z1 = Math.round((cj + 1) * S), idx = new Uint32Array((x1 - x0) * (z1 - z0) * 6); let q = 0, lo = 1e9, hi = -1e9;
    for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const a = j * n + i, b = a + 1, c = a + n, d = c + 1; idx[q++] = a; idx[q++] = c; idx[q++] = b; idx[q++] = b; idx[q++] = c; idx[q++] = d; lo = Math.min(lo, H[a], H[d], H[b], H[c]); hi = Math.max(hi, H[a], H[d], H[b], H[c]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', N); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const box = new THREE.Box3(new THREE.Vector3(axis[x0], lo, axis[z0]), new THREE.Vector3(axis[x1], hi, axis[z1])); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
  }
  return group;
}

function material(T) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), xz = positionWorld.xz, uv = xz.div(4);
  const big = texture(T.noise, xz.div(210)), mid = texture(T.noise, xz.div(47).add(0.31)), wide = texture(T.noise, xz.div(1900).add(0.13));
  const far = smoothstep(18, 130, xz.sub(cameraPosition.xz).length());
  const rot = mat2(0.819, 0.574, -0.574, 0.819), uv2 = rot.mul(xz).div(17.3);
  const gm = texture(T.gravel_m, uv), sm = texture(T.sand_m, uv.mul(0.8)), cm = texture(T.crack_m, uv.mul(0.72));
  // Height-aware blends keep stones poking through sand instead of cross-fading.
  const wSand = smoothstep(0.42, 0.62, big.r.mul(0.62).add(mid.g.mul(0.42)).add(sm.b.sub(gm.b).mul(0.35)).sub(0.03));
  const wCrack = smoothstep(0.69, 0.80, big.g.mul(0.72).add(mid.r.mul(0.34)).sub(0.03)).mul(float(1).sub(wSand));
  const pick = (a, b, c) => mix(mix(a, b, wSand), c, wCrack);
  const nx = pick(texture(T.gravel_n, uv).xy, texture(T.sand_n, uv.mul(0.8)).xy, texture(T.crack_n, uv.mul(0.72)).xy).sub(0.5).mul(2), nx2 = texture(T.gravel_n, uv2).xy.sub(0.5).mul(2);
  const detail = nx.mul(mix(1.0, 0.5, far)).add(rot.transpose().mul(nx2).mul(mix(0.35, 1.0, far)));
  const slope = smoothstep(0.93, 0.72, normalWorldGeometry.y);
  m.colorNode = Fn(() => {
    const a = pick(texture(T.gravel_a, uv).rgb, texture(T.sand_a, uv.mul(0.8)).rgb, texture(T.crack_a, uv.mul(0.72)).rgb).toVar();
    const lum = texture(T.gravel_a, uv2).g.div(0.205);
    a.mulAssign(vec3(1.30, 1.42, 1.58));
    a.mulAssign(mix(1, lum, mix(0.35, 0.8, far)));
    a.assign(mix(a, mix(vec3(0.39, 0.275, 0.170), vec3(0.60, 0.455, 0.305), mid.r.mul(0.6).add(big.g.mul(0.4))).mul(mix(0.75, 1.2, lum.mul(0.5))), far.mul(0.55)));
    a.mulAssign(mix(vec3(0.98, 0.96, 0.95), vec3(1.50, 1.50, 1.50), smoothstep(0.22, 0.78, big.r.mul(0.5).add(wide.r.mul(0.5)))));
    a.mulAssign(mix(1, 0.84, smoothstep(0.55, 0.8, wide.g).mul(far)));
    return mix(a, vec3(0.21, 0.135, 0.085).mul(mid.b.add(0.45)), slope.mul(0.8));
  })();
  m.aoNode = pick(gm.r, sm.r, cm.r);
  m.roughnessNode = pick(gm.g, sm.g, cm.g).max(0.8);
  m.normalNode = cameraViewMatrix.mul(vec4(normalize(normalWorldGeometry.add(vec3(detail.x, 0, detail.y))), 0)).xyz.normalize();
  return m;
}
