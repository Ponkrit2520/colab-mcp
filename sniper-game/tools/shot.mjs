// Drives the game frame by frame in headless Chromium. usage: node tools/shot.mjs <out-prefix> <scenario.js> [query] [WxH]
import { createRequire } from 'node:module'; import fs from 'node:fs';
const require = createRequire('/opt/'); let pw; try { pw = require('playwright'); } catch { pw = createRequire(import.meta.url)('playwright'); }
const [, , out, file, query = 'gl&q=high&msaa=0', size = '1280x720'] = process.argv, [width, height] = size.split('x').map(Number);
const b = await pw.chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] }), p = await b.newPage({ viewport: { width, height } }), errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errs.push(m.type() + ': ' + m.text().slice(0, 900)); }); p.on('pageerror', (e) => errs.push('pageerror: ' + (e.stack || e).toString().slice(0, 900)));
const t0 = Date.now(), el = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
await p.goto(`${process.env.URL || 'http://localhost:5199/'}?manual&${query}`);
try { await p.waitForFunction(() => window.G?.ready, null, { timeout: 60000 }); console.log('ready', el(), await p.evaluate(() => G.backend)); 
  const shot = async (n) => { await p.evaluate(async () => { G.render(); G.render(); if (!location.search.includes('offscreen')) await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); }); if (query.includes('offscreen')) fs.writeFileSync(`${out}${n}.png`, Buffer.from((await p.evaluate(() => G.readFrame())).split(',')[1], 'base64')); else await p.screenshot({ path: `${out}${n}.png`, timeout: 90000 }); console.log('shot', n, el()); };
  await new Function('p', 'shot', 'log', `return (async()=>{${fs.readFileSync(file, 'utf8')}})()`)(p, shot, console.log);
} catch (e) { console.log('FAILED', e.message.slice(0, 600)); }
console.log(errs.length ? [...new Set(errs)].slice(0, 12).join('\n') : 'no console errors or warnings'); await b.close();
