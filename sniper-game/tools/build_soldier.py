"""Sculpts the original soldier from signed distance fields and writes a skinned GLB.
Rest pose: relaxed A-pose, metres, y up, facing +z, character's left = +x. All bones have identity rest rotation."""
import sys, json, struct, numpy as np
from multiprocessing import Pool
from scipy.ndimage import map_coordinates, gaussian_filter
from skimage.measure import marching_cubes
import fast_simplification as fs
OUT = sys.argv[1]
V = lambda *a: np.array(a, np.float32)
s40, c40 = np.sin(np.radians(38)), np.cos(np.radians(38))
B = {'hips': (None, V(0, .98, 0)), 'spine': ('hips', V(0, 1.11, -.005)), 'chest': ('spine', V(0, 1.27, -.015)), 'neck': ('chest', V(0, 1.50, -.02)), 'head': ('neck', V(0, 1.585, .0))}
for s, k in (('L', 1), ('R', -1)):
    sh = V(k * .185, 1.445, -.02); el = sh + V(k * .285 * s40, -.285 * c40, 0); wr = el + V(k * .265 * s40, -.265 * c40, .01)
    B |= {f'clav{s}': ('chest', V(k * .04, 1.45, -.01)), f'arm{s}': (f'clav{s}', sh), f'fore{s}': (f'arm{s}', el), f'hand{s}': (f'fore{s}', wr),
          f'thigh{s}': ('hips', V(k * .095, .93, 0)), f'shin{s}': (f'thigh{s}', V(k * .11, .51, .012)), f'foot{s}': (f'shin{s}', V(k * .118, .095, -.015)), f'toe{s}': (f'foot{s}', V(k * .128, .03, .125))}
names = list(B); P = {n: B[n][1] for n in names}
tip = {'head': V(0, 1.80, 0), 'hips': V(0, 1.08, 0)}
for s, k in (('L', 1), ('R', -1)): tip |= {f'hand{s}': P[f'hand{s}'] + V(k * .10, -.13, .01), f'toe{s}': P[f'toe{s}'] + V(k * .005, 0, .07)}
child = {'spine': 'chest', 'chest': 'neck', 'neck': 'head'}
for s in 'LR': child |= {f'clav{s}': f'arm{s}', f'arm{s}': f'fore{s}', f'fore{s}': f'hand{s}', f'thigh{s}': f'shin{s}', f'shin{s}': f'foot{s}', f'foot{s}': f'toe{s}'}
end = lambda n: tip.get(n, P[child[n]] if n in child else P[n])
rad = dict(hips=.15, spine=.14, chest=.16, neck=.07, head=.11)
for s in 'LR': rad |= {f'clav{s}': .08, f'arm{s}': .06, f'fore{s}': .05, f'hand{s}': .045, f'thigh{s}': .09, f'shin{s}': .065, f'foot{s}': .055, f'toe{s}': .045}

# ---------- distance field toolkit ----------
_v = np.random.default_rng(3).standard_normal((64, 64, 64)).astype(np.float32); _v = gaussian_filter(_v, 1.0, mode='wrap'); _v /= _v.std()
def noise(p, f, o=0):
    return map_coordinates(_v, [(p[..., i] * (f[i] if np.ndim(f) else f) * 2 + o * 7.3 + i * 3.1) for i in range(3)], order=1, mode='grid-wrap')
L = lambda v: np.sqrt((v * v).sum(-1))
smin = lambda a, b, k: (lambda h: np.minimum(a, b) - h * h * k * .25)(np.maximum(k - np.abs(a - b), 0) / k)
def cap(p, a, b, ra, rb, sq=(1, 1, 1)):
    q = p - a; d = b - a; t = np.clip((q @ d) / (d @ d), 0, 1); w = q - t[..., None] * d
    return L(w * V(*[1 / x for x in sq])) * min(sq) - (ra + (rb - ra) * t)
def ell(p, c, r): r = V(*r); q = (p - c) / r; k = L(q); return (k - 1) * k / np.maximum(L(q / r), 1e-5)
def rot(ax, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); i, j = [(1, 2), (2, 0), (0, 1)]['xyz'.index(ax)]; m = np.eye(3, dtype=np.float32); m[i, i] = m[j, j] = c; m[i, j] = -s; m[j, i] = s; return m
def box(p, c, h, r, R=None):
    q = p - V(*c)
    if R is not None: q = q @ R
    q = np.abs(q) - (V(*h) - r); return L(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def U(*a):
    o = a[0]
    for b in a[1:]: o = np.minimum(o, b)
    return o
def SU(k, *a):
    o = a[0]
    for b in a[1:]: o = smin(o, b, k)
    return o
mx = lambda p: np.stack([np.abs(p[..., 0]), p[..., 1], p[..., 2]], -1)   # left/right symmetry
def folds(p, a, b, f, amp, o):
    """Cloth folds that run around a limb and drift diagonally."""
    d = b - a; ln = np.linalg.norm(d); d = d / ln; q = p - a; t = q @ d; w = q - t[..., None] * d
    n = noise(np.stack([t + .28 * w[..., 2] + .012 * noise(p, 9, o + 5), w[..., 0] * .16 + .3, w[..., 2] * .16], -1), f, o)
    joint = np.exp(-((t - ln) / .09) ** 2) + .8 * np.exp(-(t / .10) ** 2) + .33
    return amp * joint * (1 - np.abs(n)) 

# ---------- parts ----------
aL, eL, wL, tL, kL, fL, oL = [P[n] for n in ('armL', 'foreL', 'handL', 'thighL', 'shinL', 'footL', 'toeL')]
def torso(p): 
    q = mx(p)
    return SU(.09, ell(p, V(0, 1.33, -.015), (.172, .20, .118)), ell(p, V(0, 1.14, 0), (.155, .16, .110)), ell(p, V(0, .985, -.008), (.172, .125, .125)), cap(q, V(.05, 1.465, -.02), aL + V(-.01, 0, 0), .062, .066))
def cloth(p):
    q = mx(p); side = np.where(p[..., 0] > 0, 0, 11)
    d = torso(p) - .008 - .011 * (1 - np.abs(noise(p, (3.5, 9, 3.5), 2))) 
    arm = cap(q, aL, eL, .066, .054) - folds(q, aL, eL, 15, .010, 1 + side)
    fore = cap(q, eL, wL + (eL - wL) * .1, .053, .036) - folds(q, eL, wL, 17, .008, 3 + side)
    d = SU(.035, d, SU(.03, arm, fore))
    th = cap(q, tL + V(0, .01, 0), kL, .097, .072) - folds(q, tL, kL, 11, .013, 4 + side)
    bl = kL + (fL - kL) * .60
    sh = SU(.03, cap(q, kL, bl, .066, .062), ell(q, bl + V(0, -.012, -.008), (.070, .058, .074))) - folds(q, kL, bl, 14, .012, 6 + side)
    leg = SU(.04, th, sh)
    pocket = box(q, (.185, .71, -.005), (.018, .085, .07), .015, rot('z', 3)) - .003 * noise(p, 14, 3)
    return SU(.02, SU(.045, d, leg), pocket)
def boots(p):
    q = mx(p); a = fL + V(0, .17, -.002)
    up = cap(q, a, fL + V(0, .0, 0), .054, .052); ft = SU(.05, cap(q, fL + V(0, -.03, -.03), oL + V(0, .022, .03), .047, .044), ell(q, oL + V(0, .018, .035), (.050, .042, .062)))
    b = SU(.045, up, ft) + .0022 * np.sin(q[..., 1] * 260) * (q[..., 2] > .02) * (q[..., 1] > .09)
    sole = np.maximum(np.maximum(ft - .009, q[..., 1] - .026), -(q[..., 1] - .0)); lug = .004 * (np.sin(q[..., 2] * 230) > 0) * (q[..., 1] < .012)
    return U(np.maximum(b, -(q[..., 1] - .02)), sole + lug)
def gloves(p):
    q = mx(p); d = (wL - eL) / np.linalg.norm(wL - eL); u = V(0, 0, 1); s = np.cross(d, u)
    cuff = cap(q, wL - d * .045, wL, .039, .035); palm = box((q - (wL + d * .052)) @ np.stack([d, s, u], 1), (0, 0, 0), (.05, .021, .042), .018); h = SU(.02, cuff, palm)
    for i, z in enumerate((-.030, -.010, .010, .030)):   # curled fingers
        k = wL + d * .098 + u * z; m = k + d * .034 - s * .016; e = m + d * .008 - s * .032; h = SU(.007, h, U(cap(q, k, m, .0115, .0105), cap(q, m, e, .0105, .009)))
    t0 = wL + d * .025 + u * .035; t1 = t0 + d * .035 + u * .022 - s * .012; return SU(.012, h, U(cap(q, t0, t1, .014, .012), cap(q, t1, t1 + d * .032 - s * .012, .012, .010)))
def head(p):
    q = mx(p); c = V(0, 1.685, .012)
    d = SU(.05, ell(p, c + V(0, .02, -.012), (.078, .102, .098)), ell(p, c + V(0, -.055, .025), (.058, .062, .068)), cap(p, V(0, 1.45, -.02), V(0, 1.62, -.008), .062, .056))
    d = SU(.016, d, cap(p, c + V(0, .008, .092), c + V(0, -.028, .112), .008, .014)); d = SU(.02, d, cap(q, c + V(0, .022, .088), c + V(.042, .018, .072), .010, .009))
    d = -SU(.012, -d, -(-ell(q, c + V(.031, .001, .098), (.017, .011, .014)))) if False else np.maximum(d, -ell(q, c + V(.031, .002, .099), (.016, .010, .012)))
    return SU(.012, d, ell(q, c + V(.081, -.005, -.012), (.012, .032, .020)))
def shemagh(p):      # scarf round neck and lower face
    c = V(0, 1.555, .0); r = p - c; a = np.arctan2(r[..., 0], r[..., 2])
    d = SU(.03, ell(p, V(0, 1.535, .005), (.118, .062, .112)), ell(p, V(0, 1.625, .035), (.086, .058, .088)))
    return d - .012 * (1 - np.abs(noise(np.stack([a * .10, r[..., 1] + .03 * np.sin(a * 2), 0 * a], -1), 17, 1))) - .004 * noise(p, 16, 2)
def boonie(p):
    c = V(0, 1.735, .0); r = p - c; rr = np.hypot(r[..., 0] / .97, r[..., 2] / 1.08); a = np.arctan2(r[..., 0], r[..., 2])
    crown = np.maximum(ell(p, c + V(0, .005, 0), (.102, .098, .116)), -(r[..., 1])) 
    droop = -.018 - .5 * np.maximum(rr - .10, 0) ** 1.2 + .010 * np.sin(a * 3 + 1) * (rr / .16)
    brim = np.maximum(np.abs(r[..., 1] - droop - .02) - .004, rr - .172 - .006 * np.sin(a * 5)); band = np.maximum(np.abs(rr - .102) - .006, np.abs(r[..., 1] - .017) - .012)
    return SU(.012, crown, brim, band) - .003 * noise(p, 12, 4)
def hood(p):         # ghillie cape: hood, shoulders and upper back
    q = mx(p); h = ell(p, V(0, 1.695, -.012), (.116, .136, .130)); h = np.maximum(h, -ell(p, V(0, 1.665, .12), (.088, .115, .125)))
    c = SU(.07, torso(p) - .022, cap(q, V(.05, 1.468, -.025), aL + V(.01, .0, 0), .085, .080)); c = SU(.07, c, cap(p, V(0, 1.44, -.03), V(0, 1.58, -.03), .098, .085))
    c = np.maximum(c, -(p[..., 1] - 1.30 - .03 * noise(p, 5, 1))); c = np.maximum(c, -(ell(q, V(0, 1.36, .17), (.13, .17, .11))))
    return SU(.05, h, c) - .016 * (1 - np.abs(noise(p, (7, 4, 7), 3)))
def pouch(p, c, h, R=None): return U(box(p, c, h, .012, R), box((p - V(*c)) @ (R if R is not None else np.eye(3, dtype=np.float32)), (0, h[1] * .55, 0), (h[0] + .004, h[1] * .5, h[2] + .005), .010))
belt = lambda p: np.maximum(ell(p, V(0, 1.03, -.004), (.192, .30, .148)), np.abs(p[..., 1] - 1.035) - .026)
def gear_common(p):
    q = mx(p); d = belt(p)
    for a, w in ((62, .036), (100, .042), (143, .05), (-24, .03)):
        for sg in (1, -1): R = rot('y', a * sg); c = R @ V(0, 0, .172) * V(1.08, 1, .92); d = U(d, pouch(p, (c[0], 1.01, c[2]), (w, .062, .030), R))
    holster = U(box(p, (-.205, .80, .01), (.022, .10, .045), .012, rot('x', 8)), box(p, (-.205, .915, -.005), (.016, .055, .020), .008, rot('x', -12)), box(p, (-.195, .95, 0), (.008, .10, .03), .006))
    strap = np.maximum(np.abs(cap(q, tL, kL, .104, .082)) - .004, np.minimum(np.abs(q[..., 1] - .84), np.abs(q[..., 1] - .755)) - .012); strap = np.where(p[..., 0] < 0, strap, 1)
    knee = np.maximum(ell(q, kL + V(.002, .0, .03), (.072, .092, .068)), -(q[..., 2] - .045)); return U(d, holster, strap, knee)
def pack(p):
    q = mx(p); t = rot('x', 4); n = .005 * noise(p, 9, 1) + .004 * noise(p, 22, 2)
    main = box(p, (0, 1.315, -.222), (.148, .185, .088), .045, t); lid = box(p, (0, 1.492, -.212), (.152, .040, .102), .034, rot('x', 12)); pk = box(p, (0, 1.235, -.318), (.108, .088, .034), .024, t)
    sd = box(q, (.168, 1.255, -.215), (.032, .098, .052), .024, t); roll = cap(p, V(-.17, 1.098, -.205), V(.17, 1.098, -.205), .056, .056)
    sw = np.maximum(np.minimum(main, lid) - .005, np.abs(q[..., 0] - .085) - .012); rs = np.maximum(roll - .005, np.abs(q[..., 0] - .10) - .012)
    st = np.maximum(np.abs(SU(.09, torso(p), cap(q, V(.05, 1.465, -.02), aL, .066, .068)) - .022) - .007, np.abs(q[..., 0] - .118 + .04 * np.clip(p[..., 1] - 1.35, -.2, .2)) - .022); st = np.maximum(st, -(p[..., 1] - 1.18))
    return U(SU(.012, main, lid), pk, sd, sw, roll, rs, st, np.maximum(torso(p) - .024, np.maximum(np.abs(p[..., 1] - 1.36) - .009, -p[..., 2]))) - n
def rig(p):          # hostile's chest rig
    q = mx(p); v = np.maximum(torso(p) - .026, np.maximum(p[..., 1] - 1.42, -(p[..., 1] - 1.10))); v = np.maximum(v, -(ell(q, V(.235, 1.42, -.01), (.10, .16, .16))))
    st = np.maximum(SU(.09, torso(p), cap(q, V(.05, 1.465, -.02), aL, .066, .068)) - .026, np.abs(q[..., 0] - .095) - .024); st = np.maximum(st, -(p[..., 1] - 1.38)); d = U(v, st)
    for x in (-.093, -.031, .031, .093): d = U(d, pouch(p, (x, 1.185, .152 - abs(x) * .28), (.028, .075, .024), rot('y', np.sign(x) * 14)))
    return U(d, box(p, (.09, 1.35, .125), (.025, .05, .018), .008), box(p, (0, 1.28, -.145), (.10, .11, .022), .015)) - .002 * noise(p, 15, 1)

lo, hi = V(-.62, -.02, -.42), V(.62, 1.90, .36)
PARTS = {  # fn, voxel, target tris, bounds, forced bone
    'cloth': (cloth, .0045, 34000, (V(-.52, .1, -.2), V(.52, 1.56, .2)), None), 'boots': (boots, .0035, 9000, (V(-.21, -.01, -.13), V(.21, .30, .26)), None),
    'gloves': (gloves, .003, 9000, (V(-.68, .82, -.09), V(.68, 1.12, .12)), None), 'face': (head, .0032, 8000, (V(-.13, 1.40, -.15), V(.13, 1.84, .16)), None),
    'shemagh': (shemagh, .0035, 7000, (V(-.16, 1.44, -.15), V(.16, 1.72, .17)), 'neck'), 'boonie': (boonie, .003, 7000, (V(-.21, 1.66, -.23), V(.21, 1.86, .23)), 'head'),
    'hood': (hood, .0045, 13000, (V(-.33, 1.22, -.23), V(.33, 1.88, .2)), None), 'gear': (gear_common, .0033, 17000, (V(-.27, .38, -.24), V(.27, 1.12, .24)), 'gear'),
    'pack': (pack, .0036, 17000, (V(-.24, 1.0, -.38), V(.24, 1.57, .18)), 'chest'), 'rig': (rig, .0036, 11000, (V(-.24, 1.05, -.2), V(.24, 1.56, .22)), 'chest')}
OCC = {'player': ('cloth', 'boots', 'gloves', 'hood', 'gear', 'pack'), 'hostile': ('cloth', 'boots', 'gloves', 'face', 'shemagh', 'gear', 'rig')}

def weights(v, force):
    W = np.zeros((len(v), len(names)), np.float32)
    for j, n in enumerate(names):
        a, b = P[n], end(n); d = b - a; t = np.clip(((v - a) @ d) / max(d @ d, 1e-6), 0, 1); W[:, j] = (rad[n] / np.maximum(L(v - a - t[:, None] * d), .004)) ** 5
        if n[-1] in 'LR': W[:, j] *= np.clip((v[:, 0] * (1 if n[-1] == 'L' else -1) + .012) / .024, 0, 1)
        if n[:-1] in ('arm', 'fore', 'hand'): W[:, j] *= np.clip((np.abs(v[:, 0]) - .13) / .05, 0, 1) * (v[:, 1] > .75)
        if n[:-1] in ('fore', 'hand'): W[:, j] *= np.abs(v[:, 0]) > .27
        if n in ('hips', 'spine', 'chest'): W[:, j] *= np.abs(v[:, 0]) < .27
        if n[:-1] == 'thigh': W[:, j] *= np.clip((1.02 - v[:, 1]) / .16, 0, 1)
    if force == 'gear':
        W[:] = 0; h = v[:, 1] > .965; R = (v[:, 0] < 0); W[h, names.index('hips')] = 1; leg = ~h
        for s, m in (('L', ~R), ('R', R)):
            for b, y0, y1 in (('hips', .90, 2), ('thigh', .62, .90), ('shin', 0, .62)): W[leg & m & (v[:, 1] >= y0) & (v[:, 1] < y1), names.index(b if b == 'hips' else b + s)] = 1
    elif force: W[:] = 0; W[:, names.index(force)] = 1
    i = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, i, 1); w /= w.sum(1, keepdims=True); return i.astype(np.uint8), w.astype(np.float32)

def grad(f, v, e=.003):
    g = np.stack([f(v + e * a) - f(v - e * a) for a in np.eye(3, dtype=np.float32)], -1); return (g / np.maximum(L(g)[:, None], 1e-6)).astype(np.float32)
def ao(v, n, who):
    o = np.zeros(len(v), np.float32)
    for d in (.012, .03, .065, .12):
        q = v + n * d; m = np.full(len(v), 1., np.float32)
        for k in OCC[who]: m = np.minimum(m, PARTS[k][0](q))
        o += np.clip((d - m) / d, 0, 1) * {.012: .22, .03: .26, .065: .27, .12: .25}[d]
    return np.clip(1 - o * 1.05, .06, 1)
def build(k):
    f, vx, tris, (a, b), force = PARTS[k]; n = np.ceil((b - a) / vx).astype(int); g = np.stack(np.meshgrid(*[a[i] + np.arange(n[i]) * vx for i in range(3)], indexing='ij'), -1).astype(np.float32)
    d = np.concatenate([f(c) for c in np.array_split(g, max(1, g[..., 0].size // 1500000))]); del g; d = np.pad(d, 1, constant_values=.05)
    v, t, _, _ = marching_cubes(d, 0); v = ((v - 1) * vx + a).astype(np.float32); t = t[:, ::-1] if False else t
    if len(t) > tris: v, t = fs.simplify(v, t.astype(np.int32), 1 - tris / len(t), agg=4); v = v.astype(np.float32)
    N = grad(f, v); fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])
    if (fn * N[t[:, 0]]).sum() < 0: t = t[:, ::-1]
    j, w = weights(v, force); A = [ao(v, N, x) for x in ('player', 'hostile')]
    return k, dict(POSITION=v, NORMAL=N, COLOR_0=np.stack([A[0], A[1], noise(v, 3, 1) * .2 + .5, np.ones(len(v))], -1).astype(np.float32), JOINTS_0=j, WEIGHTS_0=w, idx=t.astype(np.uint32).ravel())

def strands(name, surf, count, seed, length, sel):
    """Ghillie: ragged jute and burlap strips rooted on a surface, hanging under gravity. COLOR = tint rgb, a = flex."""
    r = np.random.default_rng(seed); v, n, t = surf['POSITION'], surf['NORMAL'], surf['idx'].reshape(-1, 3)
    ar = L(np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]])) * sel(v[t].mean(1), n[t[:, 0]]); f = r.choice(len(t), count, p=ar / ar.sum()); u = np.sort(r.random((count, 2)), 1); bc = np.stack([u[:, 0], u[:, 1] - u[:, 0], 1 - u[:, 1]], 1)
    p = (v[t[f]] * bc[..., None]).sum(1); N = n[t[f, 0]]; near = t[f, 0]
    pal = V(*np.array([[.44, .36, .265], [.55, .465, .35], [.35, .285, .21], [.66, .57, .44], [.39, .365, .265], [.47, .36, .26], [.28, .235, .185]])[:].ravel()).reshape(-1, 3)
    seg = 4; S = seg + 1; pos = np.zeros((count, S, 2, 3), np.float32); nor = np.zeros_like(pos); col = np.zeros((count, S, 2, 4), np.float32)
    ln = length * r.uniform(.45, 1.35, count); wd = np.where(r.random(count) < .22, r.uniform(.007, .012, count), r.uniform(.002, .0048, count)); dr = N * .42 + r.normal(0, .45, (count, 3)) + V(0, .1, 0); dr /= L(dr)[:, None]; tint = pal[r.integers(0, len(pal), count)] * r.uniform(.7, 1.25, (count, 1)); c = p - N * .004; stiff = r.uniform(.35, 1.1, count)[:, None]; tw = r.uniform(-1, 1, count)[:, None]
    for i in range(S):
        a = i / seg; sd = np.cross(dr, N + r.normal(0, .15, (count, 3)) + tw * a); sd /= np.maximum(L(sd)[:, None], 1e-5); w = (wd * (1 - .72 * a ** 1.5) * r.uniform(.75, 1.2, count))[:, None]
        pos[:, i, 0] = c - sd * w; pos[:, i, 1] = c + sd * w; fnm = np.cross(sd, dr); fnm *= np.sign((fnm * N).sum(1) + 1e-6)[:, None]; m = fnm * .45 + N * .8 + V(0, .15, 0); nor[:, i] = (m / L(m)[:, None])[:, None]
        col[:, i, :, :3] = (tint * (.38 + .72 * a))[:, None]; col[:, i, :, 3] = a; c = c + dr * (ln / seg)[:, None]
        dr = dr + V(0, -.80, 0) * stiff + r.normal(0, .13, (count, 3)); dr += N * np.maximum(0, -(dr * N).sum(1) + .10)[:, None]; dr /= L(dr)[:, None]
    q = np.arange(count * S * 2).reshape(count, S, 2); a, b, c_, d = q[:, :-1, 0], q[:, :-1, 1], q[:, 1:, 0], q[:, 1:, 1]; idx = np.stack([a, b, c_, b, d, c_], -1)
    return name, dict(POSITION=pos.reshape(-1, 3), NORMAL=nor.reshape(-1, 3).astype(np.float32), COLOR_0=np.clip(col.reshape(-1, 4), 0, 1), JOINTS_0=np.repeat(surf['JOINTS_0'][near], S * 2, 0), WEIGHTS_0=np.repeat(surf['WEIGHTS_0'][near], S * 2, 0), idx=idx.ravel().astype(np.uint32))

def write(path, meshes):
    J = dict(asset=dict(version='2.0', generator='build_soldier.py'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], accessors=[], bufferViews=[], buffers=[], skins=[]); buf = bytearray()
    def acc(a, ty, ct, tgt=None, norm=False):
        while len(buf) % 4: buf.append(0)
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes) | (dict(target=tgt) if tgt else {})); buf.extend(a.tobytes())
        e = dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a), type=ty)
        if norm: e['normalized'] = True
        if ty == 'VEC3' and tgt: e |= dict(min=a.min(0).tolist(), max=a.max(0).tolist())
        J['accessors'].append(e); return len(J['accessors']) - 1
    for n in names: p = B[n][0]; J['nodes'].append(dict(name=n, translation=(P[n] - (P[p] if p else 0)).tolist()))
    for i, n in enumerate(names):
        ch = [names.index(m) for m in names if B[m][0] == n]
        if ch: J['nodes'][i]['children'] = ch
    ib = np.tile(np.eye(4, dtype=np.float32), (len(names), 1, 1)); ib[:, 3, :3] = [-P[n] for n in names]
    J['skins'].append(dict(joints=list(range(len(names))), skeleton=0, inverseBindMatrices=acc(ib.reshape(-1, 16), 'MAT4', 5126))); J['scenes'][0]['nodes'].append(0)
    for k, m in meshes.items():
        at = dict(POSITION=acc(m['POSITION'], 'VEC3', 5126, 34962), NORMAL=acc(m['NORMAL'], 'VEC3', 5126, 34962), COLOR_0=acc((m['COLOR_0'] * 255 + .5).astype(np.uint8), 'VEC4', 5121, 34962, True), JOINTS_0=acc(m['JOINTS_0'], 'VEC4', 5121, 34962), WEIGHTS_0=acc(m['WEIGHTS_0'], 'VEC4', 5126, 34962))
        J['meshes'].append(dict(name=k, primitives=[dict(attributes=at, indices=acc(m['idx'], 'SCALAR', 5125, 34963))])); J['scenes'][0]['nodes'].append(len(J['nodes'])); J['nodes'].append(dict(name=k, mesh=len(J['meshes']) - 1, skin=0)); print(k, len(m['idx']) // 3, 'tris')
    J['buffers'].append(dict(byteLength=len(buf))); js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); buf += b'\0' * (-len(buf) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf)

if __name__ == '__main__':
    with Pool(4) as pool: M = dict(pool.imap_unordered(build, PARTS, chunksize=1))
    back = lambda c, n: (.35 + 1.1 * (c[:, 1] > 1.42)) * (1 - .8 * ((c[:, 2] > .02) & (c[:, 1] > 1.56) & (c[:, 1] < 1.75)))
    M |= dict([strands('ghillie', M['hood'], 5200, 1, .078, back), strands('ghillie_pack', M['pack'], 900, 2, .075, lambda c, n: ((c[:, 1] > 1.40) & (c[:, 2] < -.1)) * 1. + .03), strands('ghillie_arm', M['cloth'], 1000, 3, .055, lambda c, n: ((np.abs(c[:, 0]) > .2) & (c[:, 1] > 1.2)) * 1.)])
    write(OUT, {k: M[k] for k in list(PARTS) + ['ghillie', 'ghillie_pack', 'ghillie_arm']})
