"""Downloads CC0 assets from Poly Haven. usage: fetch_polyhaven.py <outdir> <kind:tex|gltf> <res> <id> [map ...]"""
import sys, json, os, urllib.request
out, kind, res, aid, *maps = sys.argv[1:]
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0 asset-fetch'}), timeout=60).read()
f = json.loads(get(f'https://api.polyhaven.com/files/{aid}')); d = f'{out}/{aid}'; os.makedirs(d, exist_ok=True)
def put(u, name):
    p = os.path.normpath(os.path.join(d, name)); assert p.startswith(os.path.normpath(d) + os.sep); os.makedirs(os.path.dirname(p), exist_ok=True)
    if not os.path.exists(p): open(p, 'wb').write(get(u))
if kind == 'tex':
    for m in maps or ['Diffuse', 'nor_gl', 'arm']: put(f[m][res]['jpg']['url'], f'{m}.jpg')
else:
    g = f['gltf'][res]['gltf']; put(g['url'], 'model.gltf')
    for k, v in g.get('include', {}).items(): put(v['url'], k)
print(aid, sum(os.path.getsize(os.path.join(r, x)) for r, _, fs in os.walk(d) for x in fs) // 1024, 'KB')
