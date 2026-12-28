// Analytic late-afternoon sky with cirrus, plus the distance haze that every material shares.
import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, uniform, texture, positionWorld, cameraPosition, normalize, max, exp, pow, smoothstep, mix, dot, fog, positionLocal, time } from 'three/tsl';

export const sunDir = new THREE.Vector3(0.80, 0.40, -0.62).normalize();      // behind-left of the start heading (+z)
export const uSun = uniform(sunDir);
export const wind = { x: -3.4, z: 0.9 };

export function makeSky(cirrusTex) {
  const horizon = vec3(0.70, 0.655, 0.60), low = vec3(0.40, 0.52, 0.68), zenith = vec3(0.058, 0.142, 0.36);
  const base = Fn(([d]) => {
    const y = max(d.y, 0), mu = dot(d, uSun);
    const c = mix(horizon, low, smoothstep(0, 0.13, y)).toVar();
    c.assign(mix(c, zenith, float(1).sub(exp(y.mul(-2.5))).mul(smoothstep(0.03, 0.4, y))));
    c.addAssign(vec3(1, 0.72, 0.42).mul(pow(max(mu, 0), 9)).mul(0.30));
    return c;
  });
  const clouds = Fn(([d]) => {
    const p = d.xz.div(max(d.y, 0.02).add(0.10)).toVar();
    const q = vec2(p.x.mul(0.93).add(p.y.mul(0.37)), p.y.mul(0.93).sub(p.x.mul(0.37))), t = time.mul(0.0004);
    const a = texture(cirrusTex, q.mul(0.105).add(t)).r, b = texture(cirrusTex, q.mul(0.043).add(vec2(0.41, 0.17))).r;
    return a.mul(0.62).add(b.mul(0.5)).clamp(0, 1).mul(smoothstep(0.015, 0.17, d.y)).mul(0.86);
  });
  const full = Fn(([d]) => {
    const mu = max(dot(d, uSun), 0), c = base(d).toVar();
    c.assign(mix(c, vec3(0.92, 0.88, 0.83).add(pow(mu, 6).mul(0.5)), clouds(d)));
    c.addAssign(vec3(1, 0.85, 0.62).mul(smoothstep(0.99975, 0.99992, mu).mul(60).add(pow(mu, 400).mul(1.6))));
    return c;
  });
  const sphere = new THREE.SphereGeometry(1, 48, 32);
  const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
  mat.colorNode = full(normalize(positionLocal));
  const sky = new THREE.Mesh(sphere, mat); sky.scale.setScalar(9000); sky.renderOrder = -100; sky.frustumCulled = false;

  // Light probe scene: same sky without the sun disc, above warm sunlit ground, so ambient has the right bounce colour.
  const envMat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false });
  envMat.colorNode = Fn(() => { const d = normalize(positionLocal); return mix(vec3(0.30, 0.215, 0.14), mix(base(d), vec3(0.9, 0.86, 0.8), clouds(d)), smoothstep(-0.06, 0.03, d.y)); })();
  const envScene = new THREE.Scene(); envScene.add(new THREE.Mesh(sphere.clone().scale(50, 50, 50), envMat));

  // Haze: exponential, denser near the ground, brighter towards the sun, colour taken from the sky's own horizon.
  const v = positionWorld.sub(cameraPosition), dist = v.length(), dir = v.div(dist);
  const col = base(normalize(vec3(dir.x, 0.012, dir.z))).mul(vec3(0.93, 0.95, 1.0));
  const dens = exp(max(positionWorld.y, 0).mul(-0.0011)).mul(0.000205);
  const fogNode = fog(col, float(1).sub(exp(max(dist.sub(25), 0).mul(dens).negate())).mul(0.985));
  return { sky, envScene, fogNode };
}
