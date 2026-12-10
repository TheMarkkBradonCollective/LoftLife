#!/usr/bin/env node
/**
 * One still per residential floor, L3–L9.
 *   node scripts/capture-residential-floors.mjs <baseUrl> <outDir>
 *
 * Uses the dev-only `?dev=capture-floor&floor=N` hook: it lands on the floor's
 * public loop and frames the whole 124 × 124 m plate. Requires the dev server
 * and playwright under .tmp/capture-tools (installed by the city runner).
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

for (const floor of [3, 4, 5, 6, 7, 8, 9]) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const url = `${baseUrl}/?dev=capture-floor&floor=${floor}&tier=high#/play/city`;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForSelector('canvas', { timeout: 60_000 });
  await page.waitForTimeout(7_000);
  const outFile = join(outDir, `residential-floor-${floor}.png`);
  await page.screenshot({ path: outFile, type: 'png' });
  await page.close();
  console.log(`Wrote ${outFile}`);
}

await browser.close();
