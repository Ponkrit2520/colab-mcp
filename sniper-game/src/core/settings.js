// Quality presets. `?q=low|medium|high` overrides the stored choice; `?gl` forces the WebGL2 backend.
export const params = new URLSearchParams(location.search);
const PRESETS = {
  low: { grid: 320, cascades: 2, shadow: 1024, msaa: 0, dof: false, ao: false, bloom: false, brush: 0.35, stones: 0.35, lod: 0.55, dust: 0.5, aniso: 2, maxPixels: 1280 * 720 },
  medium: { grid: 448, cascades: 3, shadow: 1536, msaa: 4, dof: true, ao: false, bloom: true, brush: 0.7, stones: 0.7, lod: 0.8, dust: 0.8, aniso: 4, maxPixels: 1920 * 1080 },
  high: { grid: 640, cascades: 4, shadow: 2048, msaa: 4, dof: true, ao: true, bloom: true, brush: 1, stones: 1, lod: 1, dust: 1, aniso: 8, maxPixels: 2560 * 1440 },
};
let stored = null;
try { stored = localStorage.getItem('sniper.quality'); } catch { /* storage can be blocked */ }
const asked = params.get('q') ?? stored;
export const qualityName = PRESETS[asked] ? asked : 'medium';
export const Q = { ...PRESETS[qualityName] };
export function setQuality(name) {
  try { localStorage.setItem('sniper.quality', name); if (!params.has('q')) { location.reload(); return; } } catch { /* fall back to the address bar */ }
  const u = new URL(location.href); u.searchParams.set('q', name); location.href = u;
}
for (const k in Q) if (params.has(k)) Q[k] = typeof Q[k] === 'boolean' ? params.get(k) === '1' : Number(params.get(k));      // per-setting overrides, e.g. `&ao=0`
