#!/usr/bin/env node
/**
 * FRIENDR brand guard: the shipped asset set is complete, every reference in
 * the app shell resolves, and no retired brand asset is still active.
 *
 * Run with `npm run brand:check`. Exits non-zero on the first broken rule.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const problems = [];
const ok = [];

function need(relative, why) {
  if (existsSync(path.join(ROOT, relative))) ok.push(relative);
  else problems.push(`${relative} is missing (${why})`);
}

// 1. The central asset system, per the identity board.
const required = {
  'public/brand/friendr-symbol.svg': 'coloured symbol',
  'public/brand/friendr-symbol-mono-dark.svg': 'monochrome symbol on light',
  'public/brand/friendr-symbol-mono-light.svg': 'monochrome symbol on dark',
  'public/brand/friendr-wordmark.svg': 'gradient wordmark',
  'public/brand/friendr-wordmark-dark.svg': 'dark wordmark',
  'public/brand/friendr-wordmark-light.svg': 'white wordmark',
  'public/brand/friendr-logo-light.svg': 'horizontal lockup on light',
  'public/brand/friendr-logo-dark.svg': 'horizontal lockup, dark',
  'public/brand/friendr-logo-white.svg': 'horizontal lockup, white',
  'public/brand/friendr-symbol.png': 'transparent raster mark',
  'public/brand/friendr-app-icon-1024.png': 'store / desktop app icon',
  'public/brand/og-image.png': 'social share card',
  'public/icons/favicon.ico': 'favicon',
  'public/icons/friendr-32.png': '32 px icon',
  'public/icons/friendr-48.png': '48 px icon',
  'public/icons/friendr-192.png': 'PWA icon',
  'public/icons/friendr-512.png': 'PWA icon',
  'public/icons/friendr-192.svg': 'PWA icon (vector)',
  'public/icons/friendr-512.svg': 'PWA icon (vector)',
  'public/icons/friendr-maskable-512.png': 'maskable PWA icon',
  'public/icons/apple-touch-icon.png': 'iOS install icon',
};
for (const [relative, why] of Object.entries(required)) need(relative, why);

// 2. The manifest and the document head must reference only real files.
for (const file of ['public/manifest.webmanifest', 'index.html']) {
  const text = readFileSync(path.join(ROOT, file), 'utf8');
  for (const match of text.matchAll(/(?:src|href)="(\/[^"]+)"/g)) {
    const target = match[1];
    if (target.startsWith('/src/') || target.startsWith('/api')) continue;
    if (!existsSync(path.join(ROOT, 'public', target))) {
      problems.push(`${file} references ${target}, which does not exist in public/`);
    }
  }
}

// 3. Retired brand assets must not stay active.
const retired = readdirSync(path.join(ROOT, 'public/icons')).filter((name) =>
  name.startsWith('loftlife-')
);
if (retired.length) problems.push(`retired icons still shipped: ${retired.join(', ')}`);

// 4. The app shell must carry the FRIENDR name, never the old one.
const shell = readFileSync(path.join(ROOT, 'index.html'), 'utf8');
if (!shell.includes('<title>FRIENDR')) problems.push('index.html title is not FRIENDR');
if (/LoftLife/.test(shell)) problems.push('index.html still contains the old brand name');
const manifest = JSON.parse(readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8'));
if (manifest.name !== 'FRIENDR') problems.push('manifest name is not FRIENDR');
if (!manifest.icons?.length) problems.push('manifest has no icons');

// 5. The palette is fixed. The old hex values must not come back.
const palette = {
  '#f8a5c2': 'pink',
  '#7ecbe3': 'blue',
  '#c9b6d9': 'lavender',
  '#2d2d2d': 'dark',
  '#ffffff': 'white',
};
const css = readFileSync(path.join(ROOT, 'src/index.css'), 'utf8').toLowerCase();
for (const value of ['#f472b6', '#38bdf8', '#a78bfa']) {
  if (css.includes(value)) problems.push(`src/index.css still uses retired colour ${value}`);
}
if (!css.includes('--pink: #f8a5c2')) problems.push('src/index.css does not define the FRIENDR pink');

if (problems.length) {
  console.error('FRIENDR brand check failed:');
  for (const problem of problems) console.error(` - ${problem}`);
  process.exit(1);
}

console.log(`FRIENDR brand check OK — ${ok.length} assets present, palette ${Object.values(palette).join(' / ')}`);
