#!/usr/bin/env node
/**
 * Invoked via: npm exec --package=playwright@1.49.1 -- node scripts/capture-city-playwright.mjs <baseUrl> <outFile>
 */
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(repoRoot, '.tmp', 'capture-tools', 'package.json'));
const { chromium } = require('playwright');

const baseUrl = process.argv[2] ?? 'http://127.0.0.1:3000';
const outFile = process.argv[3] ?? 'docs/screenshots/city-overhaul-webgl.png';
const url = `${baseUrl}/?dev=capture-city#/play/city`;

mkdirSync(dirname(outFile), { recursive: true });

process.env.PLAYWRIGHT_BROWSERS_PATH = join(repoRoot, '.tmp', 'capture-tools', 'browsers');

const browser = await chromium.launch({
  headless: true,
  args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
await page.waitForFunction(() => window.__LOFTLIFE_CITY_CAPTURE_READY__ === true, null, {
  timeout: 120_000,
});
await page.waitForTimeout(2000);
const canvas = page.locator('canvas').first();
await canvas.screenshot({ path: outFile, type: 'png' });
await browser.close();
console.log(`Wrote ${outFile}`);