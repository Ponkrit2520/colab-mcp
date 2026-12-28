"""Original rocks (distance fields, 3 LODs, baked AO) and dry brush / grass. Writes nature.glb."""
import sys, json, struct, numpy as np
from multiprocessing import Pool
from scipy.ndimage import label
from skimage.measure import marching_cubes
import fast_simplification as fs
OUT = sys.argv.pop(1); sys.argv.insert(1, '-')
from build_soldier import noise, L, V, smin, grad

KINDS = {  # planes, half-size (x,y,z), strata strength
    'rock0': (15, (1.0, .72, .85), .05), 'rock1': (12, (1.25, .55, .8), .07), 'rock2': (18, (.85, .95, .8), .04), 'rock3': (13, (1.35, .42, 1.0), .08),
    'rock4': (16, (1.0, .62, 1.05), .06), 'rock5': (10, (.9, .8, .7), .05), 'rock6': (22, (1.0, .8, .95), .02)}
def field(k):
    n, hs, st = KINDS[k]; seed = int(k[-1]); r = np.random.default_rng(40 + seed); d = r.normal(size=(n, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; d = np.concatenate([d, [[0.05, 1, 0.08], [1, .1, .1], [-1, .12, 0], [0, .1, 1], [.1, 0, -1]]]); d /= np.linalg.norm(d, axis=1)[:, None]
    h = np.array(hs); dist = np.sqrt(((d * h) ** 2).sum(1)) * r.uniform(.74, .98, len(d)); d = d.astype(np.float32); cut = [(r.normal(size=3), r.uniform(-.35, .35)) for _ in range(3)]
    def f(p):
        w = p + np.stack([noise(p, .9, seed * 3 + i) for i in range(3)], -1) * .075; o = np.full(p.shape[:-1], -9., np.float32)
        for a, b in zip(d, dist): o = -smin(-o, -((w @ a) - np.float32(b)), .055)
        layer = w[..., 1] * 5.5 + noise(p, .8, seed) * .5; fr = layer - np.floor(layer); ledge = noise(np.stack([np.floor(layer) * 1.7, p[..., 0] * .5, p[..., 2] * .5], -1), 1.0, seed + 2)
        o += st * (ledge * .55 + np.exp(-((fr - .5) / .10) ** 2) * .7)
        for a, b in cut:          # joints: straight fractures through the block
            a = (a / np.linalg.norm(a)).astype(np.float32); t = np.abs(w @ a - np.float32(b) + .02 * noise(p, 2.5, 9)); o += .085 * np.exp(-(t / .028) ** 2)
        return o - .05 * (1 - np.abs(noise(p, 1.5, seed + 4))) - .022 * (1 - np.abs(noise(p, 4.2, seed + 5))) + .010 * noise(p, 9, 1)
    return f
def rock(k):
    f = field(k); out = {}
    for l, (tr, vx) in enumerate(((9000, .021), (1800, .05), (320, .10))):
        a = V(-1.7, -1.1, -1.5); n = np.ceil(V(3.4, 2.35, 3.0) / vx).astype(int); g = np.stack(np.meshgrid(*[a[i] + np.arange(n[i]) * vx for i in range(3)], indexing='ij'), -1).astype(np.float32)
        d = np.pad(f(g), 1, constant_values=.2); lb, c = label(d < 0); big = 1 + np.argmax(np.bincount(lb.ravel())[1:]); d = np.where((d < 0) & (lb != big), .002, d)
        inv, c = label(d >= 0); d = np.where((d >= 0) & (inv != inv[0, 0, 0]), -.002, d)      # fill enclosed voids
        x, y, _, _ = marching_cubes(d, 0); x = ((x - 1) * vx + a).astype(np.float32); x, y = fs.simplify(x, y.astype(np.int32), 1 - tr / len(y), agg=6)
        x = x.astype(np.float32); N = grad(f, x, (.012, .04, .10)[l]); fn = np.cross(x[y[:, 1]] - x[y[:, 0]], x[y[:, 2]] - x[y[:, 0]])
        if (fn * N[y[:, 0]]).sum() < 0: y = y[:, ::-1]
        o = sum(np.clip((e - f(x + N * e)) / e, 0, 1) * w for e, w in ((.04, .35), (.12, .35), (.3, .3))); c = np.stack([np.clip(1 - o * 1.2, .1, 1), noise(x, .7, 3) * .2 + .5, 0 * o, 0 * o + 1], -1)
        out[f'{k}_{l}'] = dict(POSITION=x, NORMAL=N, COLOR_0=np.clip(c, 0, 1), idx=y.astype(np.uint32).ravel())
    return out

def brush(name, seed, stems, height, spread, sub, width, cols, segs=4, depth=2):
    r = np.random.default_rng(seed); Q, N, Cc, I = [], [], [], []; cols = np.array(cols)
    def twig(p, d, ln, w, lvl, col, a0):
        k = segs if lvl == 0 else 2; pts = [p]; ds = [d]
        for _ in range(k): d = d + r.normal(0, .17, 3) + V(0, .06, 0); d = d / np.linalg.norm(d); p = p + d * ln / k; pts.append(p); ds.append(d)
        sd = np.cross(d, r.normal(size=3)); sd /= np.linalg.norm(sd); b = len(Q) * 1; base = sum(len(q) for q in Q)
        P_, C_, N_ = [], [], []
        for i, (q, e) in enumerate(zip(pts, ds)):
            t = i / k; ww = w * (1 - .8 * t); P_ += [q - sd * ww, q + sd * ww]; al = min(1, a0 + t * .5); c = col * (.45 + .75 * np.clip(q[1] / height, 0, 1)); C_ += [[*c, al]] * 2; nn = q * V(1, .4, 1) + V(0, height * .55, 0); nn = nn / np.linalg.norm(nn); N_ += [nn, nn]
        Q.append(np.array(P_)); Cc.append(np.array(C_)); N.append(np.array(N_)); I.extend([[base + 2 * i, base + 2 * i + 1, base + 2 * i + 2, base + 2 * i + 1, base + 2 * i + 3, base + 2 * i + 2] for i in range(k)])
        if lvl < depth:
            for _ in range(sub[lvl]): j = r.integers(1, k + 1); x = ds[j] + r.normal(0, .55, 3) + V(0, .12, 0); twig(pts[j], x / np.linalg.norm(x), ln * r.uniform(.3, .55), w * .62, lvl + 1, col * r.uniform(.85, 1.2), a0 + .3)
    for _ in range(stems):
        a = r.random() * 6.283; o = np.sqrt(r.random()) * spread * .22; tilt = r.uniform(.15, 1.0) * spread; d = V(np.cos(a) * tilt, height, np.sin(a) * tilt); d /= np.linalg.norm(d); twig(V(np.cos(a) * o, -.03, np.sin(a) * o), d, height * r.uniform(.6, 1.15), width * r.uniform(.7, 1.2), 0, cols[r.integers(len(cols))] * r.uniform(.8, 1.15), 0.)
    return name, dict(POSITION=np.concatenate(Q).astype(np.float32), NORMAL=np.concatenate(N).astype(np.float32), COLOR_0=np.clip(np.concatenate(Cc), 0, 1).astype(np.float32), idx=np.array(I, np.uint32).ravel())

def write(path, M):
    J = dict(asset=dict(version='2.0', generator='build_nature.py'), scene=0, scenes=[dict(nodes=list(range(len(M))))], nodes=[], meshes=[], accessors=[], bufferViews=[]); buf = bytearray()
    def acc(a, ty, ct, tgt, norm=False):
        J['bufferViews'].append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=tgt)); buf.extend(a.tobytes()); e = dict(bufferView=len(J['bufferViews']) - 1, componentType=ct, count=len(a), type=ty)
        if norm: e['normalized'] = True
        if ty == 'VEC3': e |= dict(min=a.min(0).tolist(), max=a.max(0).tolist())
        J['accessors'].append(e); return len(J['accessors']) - 1
    for i, (k, m) in enumerate(M.items()):
        J['meshes'].append(dict(name=k, primitives=[dict(attributes=dict(POSITION=acc(m['POSITION'], 'VEC3', 5126, 34962), NORMAL=acc(m['NORMAL'].astype(np.float32), 'VEC3', 5126, 34962), COLOR_0=acc((m['COLOR_0'] * 255 + .5).astype(np.uint8), 'VEC4', 5121, 34962, True)), indices=acc(m['idx'], 'SCALAR', 5125, 34963))])); J['nodes'].append(dict(name=k, mesh=i)); print(k, len(m['idx']) // 3, end='  ')
    J['buffers'] = [dict(byteLength=len(buf))]; js = json.dumps(J, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(buf)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(buf), 0x004E4942) + buf)

if __name__ == '__main__':
    M = {}
    with Pool(4) as p:
        for o in p.imap(rock, KINDS): M |= o
    dry = [(.30, .215, .13), (.38, .28, .17), (.24, .175, .11), (.45, .35, .21)]; straw = [(.60, .48, .28), (.68, .56, .34), (.50, .39, .22)]
    M |= dict([brush('bush0_0', 1, 34, .55, .75, (5, 3), .0052, dry), brush('bush0_1', 1, 26, .55, .75, (3,), .011, dry, 2, 1), brush('bush1_0', 2, 40, .38, .60, (4, 3), .0045, dry + straw[:1]), brush('bush1_1', 2, 28, .38, .60, (3,), .010, dry + straw[:1], 2, 1),
               brush('grass0_0', 3, 70, .34, .26, (0,), .0032, straw, 4, 0), brush('grass0_1', 3, 24, .34, .26, (0,), .009, straw, 2, 0), brush('grass1_0', 4, 46, .22, .20, (0,), .0030, straw + dry[1:2], 3, 0), brush('grass1_1', 4, 16, .22, .20, (0,), .009, straw, 2, 0)])
    write(OUT, M)
