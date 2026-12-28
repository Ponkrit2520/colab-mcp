"""Packs Poly Haven scans into the game's texture layout: _a albedo, _n normal, _m (AO, roughness, height).
usage: pack_scans.py <download dir> <texture dir>. Run after make_textures.py: it replaces gravel, crack and rock."""
import sys, numpy as np
from PIL import Image
src, out = sys.argv[1:]
JOBS = {'gravel': ('dry_ground_rocks', (.62, .49, .355), .55), 'crack': ('mud_cracked_dry_03', (.63, .505, .375), .5), 'rock': ('rock_face_03', (.56, .44, .325), .55)}
for name, (sid, mean, keep) in JOBS.items():
    im = lambda m, c='RGB': np.asarray(Image.open(f'{src}/{sid}/{m}.jpg').convert(c).resize((2048, 2048)), np.float32) / 255
    a = im('Diffuse'); l = a.mean(-1, keepdims=True); m = np.array(mean, np.float32)
    a = (l + (a - l) * keep); a = a / a.mean((0, 1)) * m            # tone-match so the layers blend under one sun
    arm = im('arm'); h = np.asarray(Image.open(f'{src}/{sid}/Displacement.jpg').convert('L').resize((2048, 2048)), np.float32) / 255; h = (h - h.min()) / np.ptp(h)
    save = lambda x, s, q: Image.fromarray((np.clip(x, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{out}/{name}_{s}.webp', quality=q)
    save(a, 'a', 88); save(im('nor_gl'), 'n', 90); save(np.stack([arm[..., 0], arm[..., 1], h], -1), 'm', 86); print(name, a.mean((0, 1)))
