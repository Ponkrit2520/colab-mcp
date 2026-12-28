import * as THREE from 'three/webgpu';
import { tame } from '../core/tame.js';
import { Fn, vec3, float, attribute, texture, positionGeometry, normalGeometry, positionView, normalView, normalViewGeometry, positionLocal, mix, smoothstep, abs, pow, dFdx, dFdy, cross, dot, sign, time, sin, normalize, vec2 } from 'three/tsl';

const w3 = () => { const w = pow(abs(normalGeometry), vec3(4)); return w.div(w.x.add(w.y).add(w.z)); };
const tri = (t, p) => { const w = w3(); return texture(t, p.zy).mul(w.x).add(texture(t, p.xz).mul(w.y)).add(texture(t, p.xy).mul(w.z)); };
// Bump from any scalar field through screen-space derivatives: skinned meshes need no tangents or UVs.
const bump = (h, k) => Fn(() => { const px = dFdx(positionView), py = dFdy(positionView), n = normalView, r1 = cross(py, n), r2 = cross(n, px), det = dot(px, r1), g = sign(det).mul(dFdx(h).mul(r1).add(dFdy(h).mul(r2))).mul(k); return normalize(abs(det).mul(n).sub(g)); })();
const wrapNoise = (T, p) => tri(T.noise, p);

export function soldierMaterials(T, kind) {
  const col = attribute('color', 'vec4'), ao = kind === 'player' ? col.r : col.g, P = positionGeometry, fade = smoothstep(22, 4, positionView.z.negate());
  const weave = tri(T.weave, P.mul(5.5)).r, n1 = wrapNoise(T, P.mul(0.85)), n2 = wrapNoise(T, P.mul(2.3).add(0.37)), n3 = wrapNoise(T, P.mul(6));
  const std = (color, { rough = 0.93, b = 0.0009, tex = weave, aoPow = 1 } = {}) => { const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }); const a = pow(ao, float(aoPow)); m.colorNode = color.mul(mix(0.42, 1, a)); m.aoNode = a; m.roughnessNode = float(rough); m.normalNode = bump(tex.mul(b).mul(fade).add(n3.g.mul(0.0035)), 1); return m; };
  // Original desert pattern: four earth tones layered as warped blotches with fine speckle.
  const a1 = n1.r.mul(0.7).add(n2.r.mul(0.3)), a2 = n1.g.mul(0.62).add(n2.g.mul(0.38)), a3 = n2.b.mul(0.6).add(n1.b.mul(0.4)), edge = (lo, x) => smoothstep(lo, lo + 0.018, x);
  const camo = Fn(() => { const c = vec3(0.385, 0.290, 0.185).toVar(); c.assign(mix(c, vec3(0.50, 0.40, 0.275), edge(0.55, a1))); c.assign(mix(c, vec3(0.225, 0.150, 0.088), edge(0.585, a2))); c.assign(mix(c, vec3(0.205, 0.185, 0.115), edge(0.80, a3).mul(0.8))); return c.mul(mix(0.82, 1.12, weave)).mul(mix(0.85, 1.12, n3.r)); })();
  const dirt = (c, h = 0.75) => mix(c, vec3(0.40, 0.29, 0.18), smoothstep(h, 0.0, P.y).mul(0.6).mul(n2.r.add(0.4)));
  const olive = vec3(0.27, 0.205, 0.128).mul(mix(0.72, 1.25, n2.r)).mul(mix(0.8, 1.1, weave));
  const M = {
    boots: std(dirt(vec3(0.25, 0.165, 0.095).mul(mix(0.7, 1.2, n2.g)), 0.35), { rough: 0.8, b: 0.0004, tex: n3.r }), gloves: std(vec3(0.17, 0.125, 0.082).mul(mix(0.8, 1.2, n2.g)), { rough: 0.85 }),
    face: std(vec3(0.36, 0.225, 0.15).mul(mix(0.85, 1.1, n2.r)), { rough: 0.6, b: 0.0002, tex: n3.g }), boonie: std(camo),
  };
  if (kind === 'player') Object.assign(M, { cloth: std(dirt(camo)), gear: std(olive, { rough: 0.9, b: 0.0012 }), pack: std(mix(olive, camo, 0.45), { rough: 0.92, b: 0.0013 }), hood: std(vec3(0.225, 0.165, 0.10).mul(mix(0.6, 1.3, n2.r)), { b: 0.004, tex: n3.b }) });
  else { const k = vec3(0.115, 0.105, 0.095); Object.assign(M, { cloth: std(dirt(vec3(0.21, 0.175, 0.135).mul(mix(0.75, 1.2, n1.r)))), gear: std(k.mul(mix(0.7, 1.3, n2.r)), { rough: 0.85 }), rig: std(vec3(0.135, 0.125, 0.08).mul(mix(0.7, 1.25, n2.r)), { rough: 0.9 }), shemagh: std(mix(vec3(0.48, 0.42, 0.34), vec3(0.22, 0.17, 0.12), smoothstep(0.4, 0.7, n2.g)) ) }); }
  const g = new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 0.95, side: THREE.DoubleSide });
  g.colorNode = col.rgb.mul(col.rgb).mul(vec3(1.30, 1.28, 1.30)); g.normalNode = normalViewGeometry; g.aoNode = mix(0.35, 1, col.a);
  g.positionNode = positionLocal.add(vec3(sin(time.mul(3.1).add(P.y.mul(30)).add(P.x.mul(17))), 0, sin(time.mul(2.3).add(P.x.mul(25)))).mul(0.010).mul(col.a.mul(col.a)));
  M.ghillie = M.ghillie_pack = M.ghillie_arm = g; for (const k in M) tame(M[k]); return M;
}
export const KIT = { player: ['cloth', 'boots', 'gloves', 'hood', 'gear', 'pack', 'ghillie', 'ghillie_pack', 'ghillie_arm'], hostile: ['cloth', 'boots', 'gloves', 'face', 'shemagh', 'boonie', 'gear', 'rig'] };
