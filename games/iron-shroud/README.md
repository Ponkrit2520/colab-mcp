# Iron Shroud

A one-on-one browser fighting game with six cloaked cyborgs. No build step: serve this folder and open `index.html`.

    python3 -m http.server 8000

- `js/data.js`: fighters, poses, move frame data, arenas. Balance lives here.
- `js/engine.js`: WebGL2 renderer and the skeletal rig that bends the cut-out art.
- `js/game.js`: simulation (fixed 60 Hz), CPU opponent, effects, finishers.
- `js/ui.js`: menus, HUD, keyboard, touch and gamepad input. `js/audio.js`: synthesised sound.
- `tools/`: scripts that produced `art/` from the source renders and panoramas.

Arena panoramas are from Poly Haven (CC0): shanghai_bund, burnt_warehouse, metro_vijzelgracht, rostock_arches, rooftop_night.
