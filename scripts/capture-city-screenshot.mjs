#!/usr/bin/env node
/**
 * Captures an in-world WebGL frame of TheCity (guest path via ?dev=capture-city).
 *
 * Prerequisite: API + Vite running (npm run dev:full) on port 3000.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'docs', 'screenshots');
const outFile = join(outDir, 'city-overhaul-webgl.png');
const baseUrl = process.env.LOFTLIFE_CAPTURE_URL ?? 'http://127.0.0.1:3000';

mkdirSync(outDir, { recursive: true });

const runner = join(root, 'scripts', 'capture-city-screenshot-runner.mjs');
const code = await new Promise((resolve) => {
  const proc = spawn(process.execPath, [runner, baseUrl, outFile], { stdio: 'inherit', cwd: root });
  proc.on('exit', resolve);
});

if (code !== 0) {
  console.error('City WebGL capture failed. Start dev:full and ensure guest /api works.');
  process.exit(code ?? 1);
}

console.log(`Wrote ${outFile}`);
writeFileSync(
  join(outDir, 'city-overhaul-preview.png'),
  await import('node:fs/promises').then((fs) => fs.readFile(outFile))
);
console.log(`Updated ${join(outDir, 'city-overhaul-preview.png')}`);