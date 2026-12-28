"""Generates original, tileable PBR textures. Output: albedo (sRGB), normal (OpenGL), ORM-ish pack (AO, roughness, height)."""
import sys, numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial import cKDTree
from PIL import Image
OUT = sys.argv[1]; N = 2048
rng = np.random.default_rng(7)

def spectral(beta, lo=1, hi=1e9, n=N, aniso=(1, 1)):
    fx = np.fft.fftfreq(n) * n * aniso[0]; fy = np.fft.rfftfreq(n) * n * aniso[1]
    r = np.hypot(fx[:, None], fy[None]); r[0, 0] = 1
    a = r ** (-beta / 2) * (r >= lo) * (r <= hi); a[0, 0] = 0
    o = np.fft.irfft2(np.fft.rfft2(rng.standard_normal((n, n))) * a, s=(n, n))
    return ((o - o.mean()) / o.std()).astype(np.float32)
unit = lambda a: np.clip(a * .2 + .5, 0, 1)
ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
blur = lambda a, s: gaussian_filter(a, s, mode='wrap')
mix = lambda a, b, t: a + (b - a) * t
C = lambda *c: np.array(c, np.float32)
def grad(stops, t):
    x = np.linspace(0, 1, len(stops)); s = np.array(stops, np.float32)
    return np.stack([np.interp(t, x, s[:, i]) for i in range(3)], -1).astype(np.float32)

def save(name, alb, h, rough, scale, ao_k=1.0):   # h in pixels
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * .5 * scale; dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * .5 * scale
    n = np.stack([-dx, dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    ao = 1.
    for s, k in ((3, .10), (10, .05), (32, .02)): ao = ao * np.clip(1 - np.maximum(blur(h, s) - h, 0) * k * ao_k, .25, 1)
    alb = alb * (0.55 + 0.45 * ao)[..., None]
    H = (h - h.min()) / np.ptp(h)
    im = lambda a: Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
    im(alb).save(f'{OUT}/{name}_a.webp', quality=88); im(n * .5 + .5).save(f'{OUT}/{name}_n.webp', quality=92)
    im(np.stack([ao, np.clip(rough, 0, 1), H], -1)).save(f'{OUT}/{name}_m.webp', quality=86); print(name, alb.mean((0, 1)))

def stones(h, alb, rough, count, rmin, rmax, cols, power=2.6, sink=.35):
    """Stamps irregular embedded stones, small ones first."""
    rs = np.sort(rmin * (1 - rng.random(count) * (1 - (rmin / rmax) ** power)) ** (-1 / power))
    detail = spectral(2.2, 8)
    for r in rs:
        R = int(r * 1.7) + 2; cx, cy = rng.integers(0, N, 2)
        yy, xx = np.mgrid[-R:R + 1, -R:R + 1].astype(np.float32)
        a = rng.random() * 6.283; e = rng.uniform(.6, 1); u = (xx * np.cos(a) + yy * np.sin(a)) / r; v = (-xx * np.sin(a) + yy * np.cos(a)) / (r * e)
        d = np.hypot(u, v) * .55
        for _ in range(7):       # facets: a stone is an intersection of planes, not an ellipse
            t = rng.random() * 6.283; d = np.maximum(d, (u * np.cos(t) + v * np.sin(t)) * rng.uniform(.95, 1.3))
        ix = np.ix_((np.arange(cy - R, cy + R + 1)) % N, (np.arange(cx - R, cx + R + 1)) % N)
        t = rng.random() * 6.283; tilt = (u * np.cos(t) + v * np.sin(t)) * rng.uniform(0, .35)
        prof = np.minimum((1 - d) * 2.6, 1 - .35 * d * d + tilt - .1)
        z = h[ix].mean() + r * (prof * .75 - sink) + detail[ix] * min(r * .035, 1.2)
        m = (d < 1) & (z > h[ix]); cov = ss(0, .10, 1 - d) * m
        c = cols[rng.integers(len(cols))] * rng.uniform(.75, 1.2) * (1 + detail[ix][..., None] * .06)
        h[ix] = np.where(m, z, h[ix] - 0.12 * r * np.exp(-np.maximum(d - 1, 0) * 5) * (d >= 1))
        alb[ix] = mix(alb[ix], c, cov[..., None]); rough[ix] = mix(rough[ix], .72, cov)

def voronoi_edge(cells, warp):
    p = rng.random((cells, 2)) * N; t = np.concatenate([p + [i * N, j * N] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    y, x = np.mgrid[:N, :N].astype(np.float32); wx, wy = spectral(3.2, 2) * warp, spectral(3.2, 2) * warp
    d, i = cKDTree(t).query(np.stack([x + wx, y + wy], -1).reshape(-1, 2), k=2, workers=-1)
    return (d[:, 1] - d[:, 0]).reshape(N, N).astype(np.float32), (i[:, 0] % cells).reshape(N, N)

stone_cols = [C(.50, .39, .28), C(.42, .32, .23), C(.58, .47, .35), C(.36, .29, .23), C(.52, .37, .25), C(.62, .53, .42)]
# 1. sandy gravel (tile = 4 m)
f = spectral(2.6); g = spectral(.7, 60)
h = f * 5 + g * .55; alb = grad([(.43, .32, .215), (.56, .43, .30), (.66, .53, .385)], unit(f * .7 + spectral(1.8, 6) * .8)); alb *= (1 + g * .05)[..., None]
r = np.full((N, N), .93, np.float32); stones(h, alb, r, 26000, 2.2, 30, stone_cols, 2.4); save('gravel', alb, h, r, 1.0)
# 2. wind-packed sand with ripples (tile = 4 m)
w = spectral(3.4, 1, 24); y, x = np.mgrid[:N, :N] / N * 2 * np.pi
ph = 26 * y + 3 * x + w * 1.3; rip = (np.sin(ph) * .5 + .5) ** 1.5 * (.35 + .65 * unit(spectral(3, 1, 9)))
g = spectral(.4, 90); h = w * 5 + rip * 6.5 + g * .4
alb = grad([(.55, .42, .29), (.66, .52, .37), (.73, .60, .445)], np.clip(unit(spectral(2.2)) * .7 + rip * .3, 0, 1)) * (1 + g * .045)[..., None]
r = np.full((N, N), .95, np.float32); stones(h, alb, r, 1500, 2, 11, stone_cols, 2.8); save('sand', alb, h, r, 1.0)
# 3. cracked hardpan (tile = 4 m)
e, i = voronoi_edge(330, 13); lift = rng.random(330)[i]; crack = ss(.5, 9, e + spectral(1.4, 20) * 1.6)
curl = np.exp(-((e - 20) / 18) ** 2); g = spectral(1.4, 20)
h = crack * 7 + curl * 2 + lift * 5 + g * .8
alb = grad([(.47, .36, .25), (.60, .475, .345), (.68, .56, .43)], np.clip(unit(spectral(2.2)) + (lift - .5) * .35, 0, 1)) * (.66 + .34 * crack)[..., None] * (1 + g * .03)[..., None]
r = np.full((N, N), .9, np.float32); stones(h, alb, r, 2600, 2, 14, stone_cols, 2.6); save('crack', alb, h, r, .9)
# 4. weathered sandstone (tile = 3 m)
base = spectral(2.9); fine = spectral(1.7, 12); strata = spectral(2.2, 3, 400, aniso=(1, 7))
rid = 1 - np.abs(spectral(2.7, 3)); e, i = voronoi_edge(46, 60); crack = ss(0, 13, e + fine * 3); pit = ss(.9, 2.0, spectral(1.3, 40, 260))
face = rng.random(46)[i]
h = base * 9 + fine * 2.8 + strata * 3.2 + rid * 3 + crack * 13 - pit * 5 + face * 8
t = np.clip(unit(base * .6 + strata * .7 + fine * .25) + (face - .5) * .15, 0, 1)
alb = grad([(.33, .235, .16), (.47, .345, .235), (.575, .44, .31), (.67, .545, .41)], t)
varnish = ss(.5, 1.9, spectral(2.5, 2)) * .55; alb = mix(alb, alb * C(.55, .48, .44), varnish[..., None])
alb *= ((.45 + .55 * crack) * (1 - .3 * pit) * (1 + fine * .05))[..., None]
save('rock', alb, h, .84 - varnish * .16 + fine * .02, .8)
# 5. tileable noise pack: R fbm, G fbm, B ridged, A unused (1024)
q = lambda b, lo=1: spectral(b, lo, n=1024)
n = np.stack([unit(q(2.6)), unit(q(2.1, 3)), np.clip(1 - np.abs(q(2.6)) * .8, 0, 1)], -1)
Image.fromarray((n * 255).astype(np.uint8)).save(f'{OUT}/noise.png')
# 6. ripstop / canvas weave: normal height only (512)
n = 512; y, x = np.mgrid[:n, :n]; k = 2 * np.pi / 8
wv = np.where(((x // 4) + (y // 4)) % 2, np.abs(np.sin(x * k)), np.abs(np.sin(y * k))) + .8 * (((x % 64) < 4) | ((y % 64) < 4)) + spectral(1, 2, n=n) * .12
Image.fromarray((np.clip(wv / 2, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/weave.png')
# 7. cirrus: long combed filaments bent by a slow flow, with separate soft masses (R density, G fine fibres)
def warp_sample(a, dx, dy):
    from scipy.ndimage import map_coordinates
    y, x = np.mgrid[:N, :N].astype(np.float32); return map_coordinates(a, [y + dy, x + dx], order=1, mode='grid-wrap')
bend = spectral(3.8, 1, 10) * 70; curl = spectral(3.2, 3, 40) * 16
fib = warp_sample(spectral(2.0, 2, 900, aniso=(1, 9)), bend * .3, bend + curl); fib2 = warp_sample(spectral(1.7, 6, 1000, aniso=(1, 14)), bend * .3, bend + curl * 1.6); mass = spectral(3.4, 1, 60)
den = ss(.15, 1.9, mass * .95 + fib * .55) * (.45 + .55 * unit(fib2 * 1.3)) + .30 * ss(.7, 2.4, fib + mass * .35)
o = np.stack([np.clip(den, 0, 1), unit(fib2), 0 * den], -1); Image.fromarray((o * 255 + rng.random(o.shape)).clip(0, 255).astype(np.uint8)).save(f'{OUT}/cirrus.webp', quality=90)
