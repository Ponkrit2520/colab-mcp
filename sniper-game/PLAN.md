# Desert sniper: plan

## Environment check
| Tool | Status |
|---|---|
| Node 22 / npm 10 / ffmpeg | available |
| Chromium + Playwright | available; WebGPU and WebGL2 both run, on a CPU rasteriser |
| Blender app | missing; `bpy` 5.3 (Blender as a Python module) installs from PyPI |
| GPU | **missing**: 60 fps cannot be measured in this container, only on a real machine |
| Poly Haven, ambientCG, Quaternius, Kenney | blocked at the start; allowed after approval |

## Architecture
- Three.js `WebGPURenderer` with TSL node materials: one shader source for WebGPU and the WebGL2 fallback.
- **World**: one height function -> warped grid (fine near the play area, coarse to 12 km). Physics samples the
  same grid that is drawn. Instanced rocks and brush. Haze as a fog node, analytic sky with cirrus.
- **Soldier**: body, gear and ghillie built by `tools/`, skinned, driven by procedural gait + IK.
- **Ballistics**: drag + gravity + wind, integrated at 1/480 s with swept hits; zero solved numerically.
- **Post**: AO (high) -> depth of field -> bloom -> filmic tone map and grade -> AA.
- **Quality**: low / medium / high scale grid, shadow maps, brush count, post effects and resolution.

## Stages (one commit or more each)
0. **Test scene**: terrain, light, soldier, one hostile, one working scoped shot. **Stop for approval.**
1. Movement: walk, sprint, crouch, prone, slopes, collision, camera.
2. Weapon: full zoom range, sway, breath, zero, wind cues, reload, impacts, audio.
3. Hostiles: 8 of them; patrol, investigate, cover, shoot back; health and suppression.
4. Mission: briefing/start, counter, win, fail, restart, final-shot bullet-cam.
5. Look: close the remaining gap to the LOOK list; dust, smoke, brush, grading.
6. Performance and settings; full mission played start to end on both backends, zero console errors.

After every stage: run, screenshot, compare with the LOOK list, fix the weakest item, commit.

## Budgets at 1080p / 60 fps (high)
<= 2.0 M triangles including shadow passes, <= 300 draw calls, <= 40 MB download.
