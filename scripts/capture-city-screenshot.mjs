#!/usr/bin/env node
/**
 * Headless Chrome capture of the LoftLife dev app (city overview).
 * Prerequisite: `npm run dev` listening on http://127.0.0.1:5173
 */
import { mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'docs', 'screenshots');
const outFile = join(outDir, 'city-overhaul-preview.png');
const profile = join(root, '.tmp', 'chrome-profile');

mkdirSync(outDir, { recursive: true });
mkdirSync(profile, { recursive: true });

const chrome = process.env.CHROME_BIN || '/usr/local/bin/google-chrome';

const args = [
  '--headless=new',
  '--disable-gpu',
  '--no-sandbox',
  '--disable-dev-shm-usage',
  `--user-data-dir=${profile}`,
  '--window-size=1400,900',
  `--screenshot=${outFile}`,
  'http://127.0.0.1:5173/',
];

const proc = spawn(chrome, args, { stdio: 'inherit' });
const code = await new Promise((resolve) => proc.on('exit', resolve));
if (code !== 0) {
  console.error('Chrome screenshot failed; try with dev server running.');
  process.exit(code ?? 1);
}
console.log(`Wrote ${outFile}`);