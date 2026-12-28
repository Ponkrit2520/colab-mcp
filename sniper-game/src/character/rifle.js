// Original generic bolt-action precision rifle, and a plainer carbine for hostiles. Origin = top of pistol grip, +z = muzzle.
import * as THREE from 'three/webgpu';
import { tame } from '../core/tame.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { attribute, texture, positionLocal, float, mix } from 'three/tsl';

const tinted = (g, c, metal, rough) => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3), b = new Float32Array(n * 2); for (let i = 0; i < n; i++) { a.set(c, i * 3); b.set([metal, rough], i * 2); } g.setAttribute('tint', new THREE.BufferAttribute(a, 3)); g.setAttribute('mr', new THREE.BufferAttribute(b, 2)); return g; };
const STEEL = [0.028, 0.028, 0.030], TAN = [0.30, 0.215, 0.13], BLACK = [0.02, 0.02, 0.021];
const lathe = (pts, y, z0, col, me, ro) => { const g = new THREE.LatheGeometry(pts.map(([z, r]) => new THREE.Vector2(r, z)), 20); g.rotateX(Math.PI / 2); g.translate(0, y, z0); return tinted(g, col, me, ro); };
const box = (w, h, d, x, y, z, col, me = 0, ro = 0.7, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); return tinted(g, col, me, ro); };
const profile = (pts, w, col, ro = 0.72) => { const s = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y))); const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.012, bevelSize: 0.005, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 6 }); g.translate(0, 0, -(w - 0.012) / 2); g.rotateY(-Math.PI / 2); return tinted(g, col, 0, ro); };

export function makeRifle(kind, noiseTex) {
  const p = [];
  if (kind === 'sniper') {
    p.push(profile([[-0.36, 0.035], [-0.36, -0.10], [-0.335, -0.105], [-0.20, -0.055], [-0.075, -0.045], [-0.06, -0.12], [-0.02, -0.12], [0.005, -0.03], [0.17, -0.028], [0.19, -0.018], [0.46, -0.008], [0.47, 0.03], [-0.10, 0.03], [-0.13, 0.045], [-0.30, 0.048]], 0.046, TAN));
    p.push(box(0.03, 0.14, 0.028, 0, -0.028, -0.372, BLACK, 0, 0.95), box(0.03, 0.085, 0.075, 0, -0.065, 0.115, BLACK, 0.2, 0.55, 0.06), box(0.012, 0.006, 0.07, 0, -0.058, 0.03, STEEL, 0.8, 0.45));
    p.push(lathe([[-0.10, 0], [-0.10, 0.017], [0.17, 0.017], [0.18, 0.0145], [0.30, 0.0125], [0.78, 0.0098], [0.78, 0]], 0.045, 0, STEEL, 0.85, 0.42), lathe([[0, 0], [0, 0.017], [0.008, 0.021], [0.20, 0.021], [0.208, 0.017], [0.208, 0.006]], 0.045, 0.77, BLACK, 0.5, 0.6));
    p.push(lathe([[-0.17, 0.018], [-0.17, 0.0215], [-0.12, 0.0215], [-0.10, 0.017], [0.10, 0.017], [0.16, 0.029], [0.235, 0.0305], [0.235, 0.0265], [0.225, 0]], 0.107, 0.05, BLACK, 0.3, 0.5), lathe([[0, 0], [0, 0.017]], 0.107, -0.112, [0.01, 0.012, 0.02], 0, 0.05));
    p.push(box(0.022, 0.02, 0.30, 0, 0.064, 0.05, BLACK, 0.5, 0.55), box(0.042, 0.045, 0.022, 0, 0.09, 0.0, BLACK, 0.4, 0.5), box(0.042, 0.045, 0.022, 0, 0.09, 0.11, BLACK, 0.4, 0.5));
    const tur = (rz) => { const g = new THREE.CylinderGeometry(0.012, 0.013, 0.036, 16); g.translate(0, 0.03, 0); g.rotateZ(rz); g.translate(0, 0.107, 0.055); return tinted(g, BLACK, 0.4, 0.5); }; p.push(tur(0), tur(Math.PI / 2));
    const bh = new THREE.CylinderGeometry(0.0045, 0.0045, 0.06, 8); bh.rotateZ(1.15); bh.translate(-0.042, 0.035, -0.045); const bk = new THREE.SphereGeometry(0.011, 12, 8); bk.translate(-0.07, 0.022, -0.045); p.push(tinted(bh, STEEL, 0.9, 0.35), tinted(bk, BLACK, 0.2, 0.5));
    for (const s of [-1, 1]) { const l = new THREE.CylinderGeometry(0.0055, 0.0045, 0.21, 8); l.rotateX(Math.PI / 2 - 0.05); l.translate(s * 0.024, -0.022, 0.52); p.push(tinted(l, BLACK, 0.4, 0.5)); }
  } else {
    p.push(profile([[-0.33, 0.02], [-0.33, -0.10], [-0.31, -0.10], [-0.13, -0.03], [-0.13, 0.022]], 0.036, [0.17, 0.085, 0.04], 0.6), profile([[-0.13, 0.055], [-0.13, -0.022], [0.17, -0.022], [0.17, 0.045], [0.0, 0.062]], 0.034, STEEL, 0.5), profile([[-0.06, -0.02], [-0.075, -0.12], [-0.04, -0.125], [-0.015, -0.02]], 0.03, [0.15, 0.075, 0.035]));
    p.push(profile([[0.17, 0.032], [0.17, -0.02], [0.36, -0.01], [0.36, 0.034]], 0.042, [0.17, 0.085, 0.04], 0.6), profile([[0.07, -0.02], [0.095, -0.13], [0.15, -0.20], [0.195, -0.175], [0.145, -0.11], [0.13, -0.02]], 0.026, STEEL, 0.5));
    p.push(lathe([[0, 0], [0, 0.0085], [0.27, 0.0085], [0.27, 0.012], [0.32, 0.012], [0.32, 0]], 0.012, 0.35, STEEL, 0.8, 0.45), lathe([[0, 0], [0, 0.009], [0.22, 0.009]], 0.042, 0.16, STEEL, 0.8, 0.45), box(0.006, 0.05, 0.008, 0, 0.04, 0.6, STEEL, 0.8, 0.5));
  }
  const g = mergeGeometries(p), m = new THREE.MeshStandardNodeMaterial(), t = attribute('tint', 'vec3'), mr = attribute('mr', 'vec2'), wear = texture(noiseTex, positionLocal.zy.mul(1.7).add(positionLocal.x)).g;
  m.colorNode = t.mul(mix(0.75, 1.35, wear)).add(float(wear).smoothstep(0.62, 0.9).mul(0.035)); m.metalnessNode = mr.x; m.roughnessNode = mr.y.add(wear.sub(0.5).mul(0.35)).clamp(0.05, 1);
  const mesh = new THREE.Mesh(g, tame(m)); mesh.castShadow = mesh.receiveShadow = true; return mesh;
}
