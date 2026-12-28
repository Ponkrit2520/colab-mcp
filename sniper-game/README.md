# Desert Sniper

Browser sniper game: Three.js, WebGPU with a WebGL2 fallback. Current state: stage 0, a test range with one hostile. See `PLAN.md`.

    npm install
    npm run dev        # http://localhost:5173

URL options: `?q=low|medium|high`, `?gl` (force WebGL2), and single settings such as `&ao=0&msaa=0`.
Rebuild assets: `python3 tools/make_textures.py public/assets/tex` then `tools/pack_scans.py` (see `ASSETS.md`), `python3 tools/build_soldier.py public/assets/soldier.glb`, `python3 tools/build_nature.py public/assets/nature.glb`.
Frame-by-frame screenshots: `node tools/shot.mjs <prefix> <scenario.js> [query] [WxH]` against a dev server on port 5199.
