const $ = (id) => document.getElementById(id), c = $('scope'), g = c.getContext('2d');
export const el = { menu: $('menu'), state: $('state'), start: $('start'), quality: $('quality'), keys: $('keys') };
let noteT = 0, lastData = '';
export const hud = {
  objective(t) { $('objective').textContent = t; }, note(t, s = 2.6) { $('note').textContent = t; $('note').style.opacity = 1; noteT = s; },
  tick(dt) { if (noteT > 0 && (noteT -= dt) <= 0) $('note').style.opacity = 0; }, show(v) { $('hud').style.visibility = v ? 'visible' : 'hidden'; },
  data(rows) { const h = rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join(''); if (h !== lastData) $('data').innerHTML = lastData = h; },
  breath(v, on) { $('breath').style.opacity = on ? 1 : 0; $('breath').firstElementChild.style.transform = `scaleX(${v})`; },
  /** First-focal-plane mil-dot scope: marks stay true at every zoom because they scale with the picture. */
  scope(on, fov, open = 1, shiftX = 0, shiftY = 0) {
    $('dot').style.display = on ? 'none' : 'block'; if (!on) { if (c.dataset.on) { g.clearRect(0, 0, c.width, c.height); c.dataset.on = ''; } return; }
    c.dataset.on = 1; const r = Math.min(devicePixelRatio || 1, 2), W = Math.round(innerWidth * r), H = Math.round(innerHeight * r); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    g.clearRect(0, 0, W, H); const R = H * 0.465, cx = W / 2, cy = H / 2, mil = (H / 2) / Math.tan(fov / 2) * 0.001, lw = Math.max(1, H / 1080);
    g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.clip(); g.strokeStyle = g.fillStyle = '#0b0a09';
    const line = (x0, y0, x1, y1, w) => { g.lineWidth = w; g.beginPath(); g.moveTo(cx + x0, cy + y0); g.lineTo(cx + x1, cy + y1); g.stroke(); }, thick = 5.5 * lw, reach = 10 * mil;
    line(-R, 0, R, 0, 1.25 * lw); line(0, -R, 0, R, 1.25 * lw);
    if (reach < R) { line(-R, 0, -reach, 0, thick); line(reach, 0, R, 0, thick); line(0, reach, 0, R, thick); line(0, -R, 0, -reach, thick); }
    g.font = `${Math.round(12 * lw)}px Barlow, system-ui, sans-serif`; g.textBaseline = 'middle';
    for (let i = 1; i <= 10; i++) for (const s of [-1, 1]) { const d = i * mil * s, dot = Math.max(1.7 * lw, Math.min(0.1 * mil, 4.5 * lw)); if (Math.abs(d) > R) continue; g.beginPath(); g.ellipse(cx + d, cy, dot, dot * 0.75, 0, 0, 7); g.moveTo(cx + dot * 0.75, cy + d); g.ellipse(cx, cy + d, dot * 0.75, dot, 0, 0, 7); g.fill(); if (mil > 26 * lw) { const h = d - s * mil / 2; line(h, -4 * lw, h, 4 * lw, lw); line(-4 * lw, h, 4 * lw, h, lw); if (s > 0 && i % 2 === 0) g.fillText(i, cx + 12 * lw, cy + d); } }
    g.restore();
    // tube wall, with the eye-relief shadow drifting as the shooter moves
    g.fillStyle = '#050403'; g.beginPath(); g.rect(0, 0, W, H); g.moveTo(cx + R, cy); g.arc(cx, cy, R, 0, Math.PI * 2, true); g.fill(); const sx = cx + shiftX * R, sy = cy + shiftY * R, gr = g.createRadialGradient(sx, sy, R * 0.80 * open, cx, cy, R * 1.004); gr.addColorStop(0, '#0000'); gr.addColorStop(0.65, '#00000038'); gr.addColorStop(1, '#000000f5'); g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R * 1.002, 0, 7); g.fill();
    g.lineWidth = 2.5 * lw; g.strokeStyle = '#2a251f'; g.beginPath(); g.arc(cx, cy, R + 5 * lw, 0, 7); g.stroke();
  },
};
