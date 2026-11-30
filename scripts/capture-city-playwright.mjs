#!/usr/bin/env node
/**
 * Capture one or all city gallery stills. Usage:
 *   node scripts/capture-city-playwright.mjs <baseUrl> <outFileOrDir> [shotId]
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(repoRoot, '.tmp', 'capture-tools', 'package.json'));
const { chromium } = require('playwright');

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:3000';
const outTarget = process.argv[3] ?? 'docs/screenshots/city-overhaul-webgl.png';
const shotOnly = process.argv[4] ?? null;

process.env.PLAYWRIGHT_BROWSERS_PATH = join(repoRoot, '.tmp', 'capture-tools', 'browsers');

const SHOTS = [
  { id: 'hotel', file: 'city-shot-hotel.png' },
  { id: 'mstreet', file: 'city-shot-mstreet.png' },
  { id: 'airport', file: 'city-shot-airport.png' },
  { id: 'store', file: 'city-shot-store.png' },
  { id: 'venue_cinema', file: 'city-shot-venue-cinema.png' },
  { id: 'district_retail', file: 'city-shot-district-retail.png' },
  { id: 'x28', file: 'city-shot-x28.png' },
];

const targets = shotOnly ? SHOTS.filter((s) => s.id === shotOnly) : SHOTS;
if (targets.length === 0) {
  console.error(`Unknown shot ${shotOnly}`);
  process.exit(1);
}

const outDir = outTarget.endsWith('.png') ? dirname(outTarget) : outTarget;
mkdirSync(outDir, { recursive: true });

const viewportSpec = process.env.LOFTLIFE_CAPTURE_VIEWPORT || '1400x900';
const [viewportWidth, viewportHeight] = viewportSpec.split('x').map((part) => Number(part));
const tierPin = process.env.LOFTLIFE_CAPTURE_TIER;
const tierQuery =
  tierPin === 'low' || tierPin === 'medium' || tierPin === 'high' ? `&tier=${tierPin}` : '';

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

for (const shot of targets) {
  const outFile = join(outDir, shot.file);
  const url = `${baseUrl}/?dev=capture-city&shot=${shot.id}${tierQuery}#/play/city`;
  const page = await browser.newPage({
    viewport: { width: viewportWidth || 1400, height: viewportHeight || 900 },
  });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  await page.waitForFunction(() => window.__LOFTLIFE_CITY_CAPTURE_READY__ === true, null, {
    timeout: 180_000,
  });
  // High-tier materials, the HDRI and Kenney shells finish after the first frames.
  await page.waitForTimeout(12_000);
  const canvas = page.locator('canvas').first();
  await canvas.screenshot({ path: outFile, type: 'png' });
  await page.close();
  console.log(`Wrote ${outFile}`);
  if (shot.id === 'hotel') {
    const alias = join(outDir, 'city-overhaul-webgl.png');
    const preview = join(outDir, 'city-overhaul-preview.png');
    await import('node:fs/promises').then((fs) =>
      Promise.all([fs.copyFile(outFile, alias), fs.copyFile(outFile, preview)])
    );
  }
}

await browser.close();