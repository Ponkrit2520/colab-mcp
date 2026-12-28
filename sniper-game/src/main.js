import * as THREE from 'three/webgpu';
import { pass, uniform, vec3, vec4, float, screenUV, smoothstep, mix, renderOutput, Fn, dot, fract, sin, time, texture } from 'three/tsl';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { fxaa } from 'three/addons/tsl/display/FXAANode.js';
import { Q, qualityName, setQuality, params } from './core/settings.js';
import { initAudio, sfx } from './core/audio.js';
import { heightAt } from './world/height.js';
import { makeSky, sunDir, wind } from './world/sky.js';
import { makeTerrain } from './world/terrain.js';
import { makeNature } from './world/nature.js';
import { makeParticles } from './world/particles.js';
import { soldierMaterials } from './character/materials.js';
import { Soldier } from './character/soldier.js';
import { zeroAngle, stepBullet, LOAD, STEP } from './weapon/ballistics.js';
import { trace } from './weapon/hits.js';
import { hud, el } from './hud.js';

const DEG = Math.PI / 180, damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp, V = (x, y, z) => new THREE.Vector3(x, y, z);
for (const n of ['low', 'medium', 'high']) { const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'radio', name: 'q', checked: n === qualityName }); i.onchange = () => setQuality(n); l.append(i, ' ' + n[0].toUpperCase() + n.slice(1)); el.quality.append(l); }
el.keys.innerHTML = [['W A S D', 'move'], ['Shift', 'sprint, or hold breath in scope'], ['C / Z', 'crouch / prone'], ['Right mouse, Q', 'scope'], ['Wheel', 'zoom'], ['Click', 'fire'], ['[ and ]', 'zero down / up'], ['F', 'lase range'], ['R', 'reset the target']].map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');

const renderer = new THREE.WebGPURenderer({ canvas: document.getElementById('view'), antialias: false, forceWebGL: params.has('gl'), powerPreference: 'high-performance' });
await renderer.init();
const backend = renderer.backend.isWebGPUBackend ? 'WebGPU' : 'WebGL2';
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;

// ---------- assets ----------
const loader = new THREE.TextureLoader(), A = import.meta.env.BASE_URL + 'assets/', T = {};
await Promise.all([...['gravel', 'sand', 'crack', 'rock'].flatMap((n) => ['a', 'n', 'm'].map((s) => [`${n}_${s}`, `${n}_${s}.webp`])), ['noise', 'noise.png'], ['cirrus', 'cirrus.webp'], ['weave', 'weave.png']].map(async ([k, f]) => { const t = await loader.loadAsync(A + 'tex/' + f); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Q.aniso; if (k.endsWith('_a')) t.colorSpace = THREE.SRGBColorSpace; T[k] = t; }));
const gl = new GLTFLoader(), [gSoldier, gNature] = await Promise.all([gl.loadAsync(A + 'soldier.glb'), gl.loadAsync(A + 'nature.glb')]);

// ---------- world ----------
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(50, 1, 0.12, 15000);
const S = makeSky(T.cirrus); scene.add(S.sky); scene.fogNode = S.fogNode;
const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(S.envScene, 0.02).texture; scene.environmentIntensity = 0.62;
const sun = new THREE.DirectionalLight(new THREE.Color(1, 0.845, 0.66), 5.2); sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.camera.near = 1; sun.shadow.camera.far = 1600; sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.022; sun.shadow.radius = 1.6; scene.add(sun, sun.target);
sun.position.copy(sunDir).multiplyScalar(100);
let scoped = false; const focus = { d: 300 };
const csm = new CSMShadowNode(sun, { cascades: Q.cascades, maxFar: 700, mode: 'custom', lightMargin: 260, customSplitsCallback: (n, near, far, out) => { const f = focus.d, s = scoped ? [f * 0.45, f * 0.8, f * 1.35] : [7, 34, 150]; const pickN = n === 2 ? [scoped ? f * 0.7 : 18] : n === 3 ? (scoped ? [f * 0.7, f * 1.4] : [9, 60]) : s; for (const v of pickN) out.push(v / far); out.push(1); } });
sun.shadow.shadowNode = csm;
scene.add(makeTerrain(T)); const nature = makeNature(scene, gNature, T), fx = makeParticles(scene, T.noise);

const player = new Soldier(gSoldier, soldierMaterials(T, 'player'), 'player', T.noise), hostileMats = soldierMaterials(T, 'hostile'), hostiles = [];
scene.add(player.group);
{ const h = new Soldier(gSoldier, hostileMats, 'hostile', T.noise), x = 8, z = 296; h.home = V(x, heightAt(x, z), z); h.group.position.copy(h.home); h.group.rotation.y = 2.5; scene.add(h.group); hostiles.push(h); }

// ---------- image ----------
const pipe = new THREE.RenderPipeline(renderer); pipe.outputColorTransform = false;
const scenePass = pass(scene, camera, { samples: Q.msaa }), uFocus = uniform(4), uRange = uniform(30), uBokeh = uniform(1), uScope = uniform(0), uFlash = uniform(0);
{
  let c = scenePass.getTextureNode(); const z = scenePass.getViewZNode();
  if (Q.ao) { const a = ao(scenePass.getTextureNode('depth'), null, camera); a.resolutionScale = 0.5; a.radius.value = 0.5; c = vec4(c.rgb.mul(mix(1, a.getTextureNode().r, float(0.75).mul(uScope.oneMinus()))), c.a); }
  if (Q.dof) c = dof(c, z.negate().max(0.1).log2().negate(), uFocus, uRange, uBokeh);      // focus works in stops of distance, so near and far fall off evenly
  if (Q.bloom) c = c.add(bloom(c, 0.10, 0.6, 1.6));
  const graded = Fn(() => {
    const k = c.rgb.toVar(), l = dot(k, vec3(0.2126, 0.7152, 0.0722)); k.assign(mix(vec3(l), k, 1.10)); k.mulAssign(mix(vec3(0.95, 0.99, 1.06), vec3(1.0, 1.0, 0.985), smoothstep(0.02, 0.6, l)));   // cool shadows, warm light
    const d = screenUV.sub(0.5).length(); k.mulAssign(mix(1, 0.70, smoothstep(0.36, 0.80, d).mul(uScope.oneMinus()))); k.mulAssign(uFlash.mul(0.35).add(1)); k.assign(mix(k, k.mul(k).mul(1.5).add(k.mul(0.38)).min(k.mul(1.25)), uScope.mul(0.55))); return vec4(k.mul(0.74), 1);
  })();
  let o = renderOutput(graded, THREE.ACESFilmicToneMapping, THREE.SRGBColorSpace); if (!Q.msaa) o = fxaa(o);
  const grain = fract(sin(dot(screenUV.add(fract(time)), vec3(12.9898, 78.233, 0).xy)).mul(43758.5)).sub(0.5).mul(0.018); pipe.outputNode = vec4(o.rgb.add(grain), 1);
}
function resize() { const w = innerWidth, h = innerHeight, r = Math.min(devicePixelRatio || 1, Math.sqrt(Q.maxPixels / (w * h))); renderer.setPixelRatio(r); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); csm.updateFrustums(); }
addEventListener('resize', resize);

// ---------- player ----------
const P = { pos: V(0, heightAt(0, 0), 0), yaw: 0, pitch: -0.035, body: 0, vel: V(0, 0, 0), stance: 0, zoom: 6, zero: 300, breath: 1, holding: false, winded: 0, bolt: 0, recoil: 0, recoilYaw: 0, range: null, swayT: 0, eye: 1.62, step: 0 }, keys = new Set();
const bullets = []; let playing = false, zeroA = zeroAngle(P.zero), scopeOpen = 0, magApplied = 0, boltAt = 0;
const remaining = () => hostiles.filter((h) => !h.dying).length, objective = () => { const n = remaining(); hud.objective(n ? `${n} HOSTILE${n > 1 ? 'S' : ''} REMAINING` : 'AREA CLEAR'); };
const setScope = (v) => { if (v === scoped) return; scoped = v; sfx.click(); player.want.aim = v ? 1 : 0; scopeOpen = 0; focus.d = P.range ?? 300; magApplied = 0; };
const lookDir = (out = V(0, 0, 0)) => { const a = P.yaw + sway.x + P.recoilYaw, b = P.pitch + sway.y + P.recoil; return out.set(Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)); }, sway = { x: 0, y: 0 };
const eyePos = () => V(P.pos.x, P.pos.y + P.eye, P.pos.z);
function castRay(o, d, max = 2000) { let a = o.clone(), s = 4; for (let t = 0; t < max; t += s) { const b = o.clone().addScaledVector(d, t + s), h = trace(a, b, nature.colliders, hostiles); if (h) return { ...h, dist: o.distanceTo(h.point) }; a = b; } return null; }
function lase() { const h = castRay(eyePos(), lookDir()); P.range = h ? Math.round(h.dist) : null; if (h) { focus.d = h.dist; magApplied = 0; } hud.note(h ? `${P.range} m` : 'No return'); sfx.click(); }
function setZero(d) { const z = clamp(P.zero + d, 100, 1000); if (z === P.zero) return; P.zero = z; zeroA = zeroAngle(z); sfx.click(); }
function fire() {
  if (!playing || P.bolt > 0) return; if (!scoped) { hud.note('Scope in to fire (right mouse or Q)'); return; }
  const o = eyePos(), d = lookDir(), right = V(-Math.cos(P.yaw), 0, Math.sin(P.yaw)), up = right.clone().cross(d).normalize(), v = d.clone().multiplyScalar(Math.cos(zeroA)).addScaledVector(up, Math.sin(zeroA)).multiplyScalar(LOAD.v0); o.addScaledVector(up, -LOAD.sightHeight);
  bullets.push({ x: o.x, y: o.y, z: o.z, vx: v.x, vy: v.y, vz: v.z, t: 0, acc: 0, from: o.clone() }); P.bolt = 1.5; boltAt = 0.55; P.kickV = 0.55; uFlash.value = 1; player.kick = 1; sfx.shot();
}
const bolt = V(0, 0, 0), bolt2 = V(0, 0, 0);
/** Advances one round; returns true once it has landed or left the area. */
function flyBullet(b, dt) {
  b.acc += dt;
  while (b.acc >= STEP) { b.acc -= STEP; bolt.set(b.x, b.y, b.z); stepBullet(b, wind); bolt2.set(b.x, b.y, b.z); const h = trace(bolt, bolt2, nature.colliders, hostiles); if (h) { land(h, b); return true; } if (b.t > 5) { G.lastShot = { kind: 'lost' }; return true; } }
  return false;
}
function land(h, b) {
  const dist = b.from.distanceTo(h.point); G.lastShot = { kind: h.kind, part: h.part, dist, t: b.t, point: h.point.toArray(), speed: Math.hypot(b.vx, b.vy, b.vz) }; sfx.impact(dist, h.kind);
  if (h.kind === 'body') { fx.impact(h.point, h.normal.clone().negate(), [0.34, 0.22, 0.17], 0.16); h.soldier.hp = (h.soldier.hp ?? 100) - { head: 200, torso: 120, limb: 55 }[h.part]; if (h.soldier.hp <= 0) { const f = V(Math.sin(h.soldier.group.rotation.y), 0, Math.cos(h.soldier.group.rotation.y)); h.soldier.fallDir = f.dot(h.normal) > 0 ? 1 : -1; h.soldier.dying = true; hud.note(`${h.part === 'head' ? 'Head shot' : 'Target down'}, ${Math.round(dist)} m, ${b.t.toFixed(2)} s flight`, 4); } else hud.note('Hit, target wounded'); objective(); }
  else { fx.impact(h.point, h.normal, h.kind === 'rock' ? [0.62, 0.55, 0.47] : [0.62, 0.47, 0.32], 1.25); const c = hostiles.find((s) => !s.dying); if (c) { const o = b.from, t = c.group.position.clone().add(V(0, 1.2, 0)), d = t.clone().sub(o).normalize(), at = h.point.clone().sub(o), miss = at.sub(d.clone().multiplyScalar(at.dot(d))); if (miss.length() < 12) hud.note(miss.y < -1.2 ? 'Miss, low' : miss.y > 1.2 ? 'Miss, high' : 'Miss'); } }
}

// ---------- input: pointer lock, with drag-to-look where a page forbids it ----------
const canvas = renderer.domElement; let locked = false, dragging = false, moved = 0;
const look = (dx, dy) => { const s = scoped ? 0.00215 / P.zoom : 0.0021; P.yaw -= dx * s; P.pitch = clamp(P.pitch - dy * s, -1.2, 1.0); };
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });
const lock = () => { try { const p = canvas.requestPointerLock?.(); p?.catch?.(() => {}); } catch { /* drag-to-look still works */ } };
canvas.addEventListener('pointerdown', (e) => { if (!playing) return; if (e.button === 2) { setScope(!scoped); return; } if (locked) { fire(); return; } dragging = true; moved = 0; canvas.setPointerCapture(e.pointerId); lock(); });
canvas.addEventListener('pointermove', (e) => { if (!playing || !(locked || dragging)) return; moved += Math.abs(e.movementX) + Math.abs(e.movementY); look(e.movementX, e.movementY); });
canvas.addEventListener('pointerup', () => { if (dragging && moved < 4 && scoped) fire(); dragging = false; });
addEventListener('contextmenu', (e) => e.preventDefault()); addEventListener('blur', () => keys.clear());
addEventListener('wheel', (e) => { if (scoped) P.zoom = clamp(P.zoom * Math.exp(-e.deltaY * 0.0011), 4, 20); }, { passive: true });
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('keydown', (e) => { if (!playing) return; if (e.code === 'Space') e.preventDefault(); if (e.repeat) { if (e.code.startsWith('Bracket')) setZero(e.code === 'BracketRight' ? 25 : -25); return; } keys.add(e.code); ({ KeyQ: () => setScope(!scoped), KeyC: () => { P.stance = P.stance === 1 ? 0 : 1; }, KeyZ: () => { P.stance = P.stance === 2 ? 0 : 2; }, KeyF: lase, KeyR: resetTarget, BracketLeft: () => setZero(-25), BracketRight: () => setZero(25), Space: fire })[e.code]?.(); });
function resetTarget() { for (const h of hostiles) { h.dying = false; h.dead = 0; h.hp = 100; } objective(); }

// ---------- frame ----------
const still = V(0, 0, 0), camPos = V(0, 0, 0), camTarget = V(0, 0, 0), dirV = V(0, 0, 0); let camInit = false, simT = 0;
function step(dt) {
  simT += dt; const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), s = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0), shift = keys.has('ShiftLeft') || keys.has('ShiftRight'), sprint = shift && !scoped && f > 0 && P.stance === 0;
  const max = P.stance === 2 ? 0.55 : P.stance === 1 ? 1.3 : sprint ? 5.2 : scoped ? 0.8 : 1.7, l = Math.hypot(f, s) || 1, sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), wx = (sy * f - cy * s) / l * max, wz = (cy * f + sy * s) / l * max;
  P.vel.x = damp(P.vel.x, wx, 7, dt); P.vel.z = damp(P.vel.z, wz, 7, dt); P.pos.x = clamp(P.pos.x + P.vel.x * dt, -250, 250); P.pos.z = clamp(P.pos.z + P.vel.z * dt, -120, 500);
  for (const c of nature.colliders) { const r = c.s * 0.92 + 0.28, dx = P.pos.x - c.x, dz = P.pos.z - c.z, d = Math.hypot(dx, dz); if (d < r && d > 1e-4) { P.pos.x = c.x + dx / d * r; P.pos.z = c.z + dz / d * r; } }
  P.pos.y = damp(P.pos.y, heightAt(P.pos.x, P.pos.z), 14, dt); const sp = Math.hypot(P.vel.x, P.vel.z);
  let want = P.yaw; if (sp > 0.4 && !scoped && P.stance !== 2) want = f < 0 ? Math.atan2(-P.vel.x, -P.vel.z) : Math.atan2(P.vel.x, P.vel.z); if (sp > 0.4 || scoped) { let d = want - P.body; d = Math.atan2(Math.sin(d), Math.cos(d)); P.body += d * (1 - Math.exp(-9 * dt)); }
  player.group.position.copy(P.pos); player.group.rotation.y = P.body; player.want.crouch = P.stance === 1 ? 1 : 0; player.want.prone = P.stance === 2 ? 1 : 0; player.pitch = P.pitch; const ph = player.phase; player.update(dt, P.vel, heightAt); if (sp > 0.5 && P.stance < 2 && Math.floor(ph * 2) !== Math.floor(player.phase * 2)) sfx.step(sprint);
  for (const h of hostiles) h.update(dt, still, heightAt);
  // breath and sway: steadier when lower and holding, worse when moving or winded
  P.holding = scoped && shift && P.breath > 0 && !P.winded; P.breath = clamp(P.breath + dt * (P.holding ? -0.17 : 0.13), 0, 1); if (P.breath <= 0) P.winded = 2.5; P.winded = Math.max(0, P.winded - dt); P.swayT += dt * (P.winded ? 1.8 : 1);
  const amp = [1.55, 0.85, 0.32][P.stance] * 0.001 * (P.holding ? 0.13 : 1) * (P.winded ? 1.8 : 1) * (1 + sp * 2.2), q = P.swayT; P.amp = damp(P.amp ?? amp, amp, 5, dt); sway.x = scoped ? P.amp * (Math.sin(q * 0.9) + 0.45 * Math.sin(q * 2.3 + 1)) : 0; sway.y = scoped ? P.amp * (1.1 * Math.sin(q * 1.25 + 0.6) + 0.4 * Math.sin(q * 3.1)) : 0;
  P.kickV = (P.kickV || 0) * Math.exp(-dt * 16); P.recoil = damp(P.recoil + P.kickV * dt, 0, 3.2, dt); P.recoilYaw = damp(P.recoilYaw - P.kickV * dt * 0.22, 0, 3.2, dt); uFlash.value *= Math.exp(-dt * 30); if (P.bolt > 0) P.bolt -= dt; if (boltAt > 0 && (boltAt -= dt) <= 0) sfx.bolt();
  for (let i = bullets.length - 1; i >= 0; i--) if (flyBullet(bullets[i], dt)) bullets.splice(i, 1); fx.update(dt); hud.tick(dt); P.eye = damp(P.eye, [1.62, 1.12, 0.36][P.stance], 6, dt); scopeOpen = damp(scopeOpen, scoped ? 1 : 0, 9, dt); placeCamera(dt); 
  if (playing) { const w = Math.hypot(wind.x, wind.z), a = Math.atan2(wind.x, wind.z) - P.yaw, cross = w * Math.sin(a), side = cross > 0 ? 'right to left' : 'left to right'; hud.data([...(scoped ? [['Zoom', P.zoom.toFixed(1) + '×']] : []), ['Zero', P.zero + ' m'], ['Range', P.range ? P.range + ' m' : 'not lased'], ['Crosswind', Math.abs(cross).toFixed(1) + ' m/s ' + side]]); hud.breath(P.breath, scoped && (P.holding || P.breath < 1)); }
}
function placeCamera(dt) {
  let mag = 1, near = 0.12, fov = 50;
  if (scoped) { mag = P.zoom; fov = 2 * Math.atan(Math.tan(25 * DEG) / mag) / DEG; near = 0.6; const o = eyePos(), d = lookDir(); camera.position.copy(o); camera.up.set(0, 1, 0); camera.lookAt(o.add(d)); }
  else {
    const y = P.yaw, right = V(-Math.cos(y), 0, Math.sin(y)), h = [1.60, 1.18, 0.62][P.stance], sprint = clamp((player.speed - 2) / 3, 0, 1); camTarget.lerp(V(P.pos.x, P.pos.y + h, P.pos.z), camInit ? 1 - Math.exp(-dt * 12) : 1); lookDir(dirV); const back = 2.35 + sprint * 0.35; const want = camTarget.clone().addScaledVector(right, 0.52).addScaledVector(dirV, -back).add(V(0, 0.16, 0)); want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.28);
    camPos.copy(want); camInit = true; const bob = Math.sin(player.phase * Math.PI * 4) * 0.012 * sprint; camera.position.copy(camPos).add(V(0, bob, 0)); camera.lookAt(camPos.clone().add(dirV)); fov = 50 + sprint * 4;
  }
  player.group.visible = !scoped; const key = mag + fov * 1e3 + near + focus.d * 1e-3 + (scoped ? 0.5 : 0);
  if (key !== magApplied) { magApplied = key; camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); csm.maxFar = scoped ? Math.max(700, focus.d * 2.2) : 700; csm.updateFrustums(); }
  uScope.value = scoped ? 1 : 0; uFocus.value = scoped ? Math.log2(focus.d) : 3; uRange.value = scoped ? 3.2 : 9.5; uBokeh.value = scoped ? 1.0 : 0.75;
  camera.getWorldDirection(dirV); nature.update(camera.position, dirV, scoped ? Math.cos(Math.atan(Math.tan(fov * DEG / 2) * camera.aspect) + 0.03) : 0, mag); S.sky.position.copy(camera.position);
  hud.scope(scoped, fov * DEG, 0.72 + 0.28 * scopeOpen, sway.x * 26, sway.y * 26 + P.recoil * 2);
}
// `?offscreen` renders into a target that tests can read back; software WebGPU in CI containers cannot present to a canvas.
const shotRT = params.has('offscreen') ? new THREE.RenderTarget(innerWidth, innerHeight, { depthBuffer: false }) : null;
const render = () => { if (shotRT) renderer.setRenderTarget(shotRT); pipe.render(); };
const readFrame = async () => { const w = shotRT.width, h = shotRT.height, d = await renderer.readRenderTargetPixelsAsync(shotRT, 0, 0, w, h), row = Math.ceil(w * 4 / 256) * 256, o = new Uint8ClampedArray(w * h * 4), s = d.length >= row * (h - 1) + w * 4 ? row : w * 4; for (let y = 0; y < h; y++) o.set(d.subarray(y * s, y * s + w * 4), y * w * 4); const c = new OffscreenCanvas(w, h); c.getContext('2d').putImageData(new ImageData(o, w, h), 0, 0); const f = new FileReader(), b = await c.convertToBlob(); return new Promise((r) => { f.onload = () => r(f.result); f.readAsDataURL(b); }); };
const G = window.G = { step, render, readFrame, P, player, hostiles, renderer, scene, camera, nature, keys, fire, lase, setScope, setZero, wind, backend, focus, uBokeh, uRange, lastShot: null, resetTarget, bullets, begin };
function begin() { playing = true; el.menu.classList.add('off'); hud.show(true); objective(); }

resize(); hud.show(false); hud.scope(false); placeCamera(0); step(1 / 60);
await renderer.compileAsync(scene, camera); render();
el.state.textContent = `${backend}, ${qualityName} quality`; el.start.disabled = false; el.start.onclick = () => { initAudio(); begin(); lock(); };
G.ready = true;
if (!params.has('manual')) { let last = performance.now(); renderer.setAnimationLoop((now) => { const dt = Math.min(0.05, (now - last) / 1000); last = now; step(dt); render(); }); }
