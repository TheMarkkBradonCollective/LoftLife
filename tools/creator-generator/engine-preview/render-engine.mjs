// Bundle entry.ts with esbuild, serve it next to public/models, and screenshot each job.
//   node render-engine.mjs jobs.json   (jobs: [{out, w, h, cam, chars:[{config,x,yaw,emote,moving,t}]}])
import { build } from 'esbuild';
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../../..');
const OUT = path.join(HERE, 'out'); fs.mkdirSync(OUT, { recursive: true });
await build({ entryPoints: [path.join(HERE, 'entry.ts')], bundle: true, format: 'iife', outfile: path.join(OUT, 'bundle.js'), loader: { '.mjs': 'js' }, logLevel: 'warning', define: { 'import.meta.env': '{}' },
  // one three instance: entry.ts would otherwise resolve 'three' via tools/creator-generator/node_modules
  plugins: [{ name: 'pin-three', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(ROOT, 'node_modules', 'three', 'build', 'three.module.js') })); } }] });
fs.copyFileSync(path.join(HERE, 'index.html'), path.join(OUT, 'index.html'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const file = url.startsWith('/models/') ? path.join(ROOT, 'public', url) : path.join(OUT, url === '/' ? 'index.html' : url);
  if (!fs.existsSync(file)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const jobs = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[err]', e.message));
page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') console.log('[page]', m.text()); });
for (const job of jobs) {
  await page.setViewportSize({ width: job.w || 1200, height: job.h || 800 });
  await page.goto(`http://127.0.0.1:${port}/index.html?${Math.random()}#${encodeURIComponent(JSON.stringify(job))}`);
  await page.waitForFunction('window.DONE===true', null, { timeout: 240000 });
  await page.locator('canvas').screenshot({ path: job.out });
  console.log('wrote', job.out);
}
await browser.close(); server.close();
