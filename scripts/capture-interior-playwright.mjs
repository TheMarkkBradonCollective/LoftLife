#!/usr/bin/env node
/**
 * Phone-sized stills of interior lighting.
 *   node scripts/capture-interior-playwright.mjs <baseUrl> <outDir>
 *
 * Requires the dev server and a previous `npm install` of playwright under
 * .tmp/capture-tools (the city capture runner installs it).
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(repoRoot, '.tmp', 'capture-tools', 'package.json'));
const { chromium } = require('playwright');

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:3000';
const outDir = process.argv[3] ?? join(repoRoot, 'docs', 'screenshots');
process.env.PLAYWRIGHT_BROWSERS_PATH = join(repoRoot, '.tmp', 'capture-tools', 'browsers');
mkdirSync(outDir, { recursive: true });

const SHOTS = [
  { id: 'day', file: 'interior-guest-day.png', page: false },
  { id: 'night', file: 'interior-guest-night.png', page: false },
  { id: 'window-out', file: 'interior-window-out.png', page: false },
  { id: 'window-in', file: 'interior-window-in.png', page: false },
  { id: 'mirror', file: 'interior-mirror.png', page: false },
  { id: 'placement', file: 'interior-lamp-ui.png', page: true },
];

const browser = await chromium.launch({
  headless: true,
  channel: 'chrome',
  args: [
    '--use-angle=swiftshader',
    '--use-gl=angle',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--disable-dev-shm-usage',
    '--no-sandbox',
  ],
});

for (const shot of SHOTS) {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const url = `${baseUrl}/?dev=capture-interior&shot=${shot.id}&tier=high#/play/city`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForFunction(() => window.__LOFTLIFE_INTERIOR_CAPTURE_READY__ === true, null, {
    timeout: 180_000,
  });
  await page.waitForTimeout(2500);
  const outFile = join(outDir, shot.file);
  if (shot.page) await page.screenshot({ path: outFile, type: 'png' });
  else await page.locator('canvas').first().screenshot({ path: outFile, type: 'png' });
  await page.close();
  console.log(`Wrote ${outFile}`);
}

await browser.close();
