#!/usr/bin/env node
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const baseUrl = process.argv[2];
const outFile = process.argv[3];
const shotId = process.argv[4] ?? null;
if (!baseUrl || !outFile) {
  console.error('usage: capture-city-screenshot-runner.mjs <baseUrl> <outDir> [shotId]');
  process.exit(1);
}

const toolRoot = join(root, '.tmp', 'capture-tools');
const playwrightBin = join(toolRoot, 'node_modules', 'playwright', 'cli.js');
if (!existsSync(playwrightBin)) {
  execFileSync('npm', ['install', '--prefix', toolRoot, 'playwright@1.49.1'], {
    stdio: 'inherit',
    cwd: root,
  });
  // System Chrome (channel: 'chrome') is the capture browser. Download
  // Playwright's Chromium only when that binary is not on PATH.
  if (!existsSync('/usr/bin/google-chrome') && !existsSync('/usr/bin/google-chrome-stable')) {
    execFileSync(process.execPath, [playwrightBin, 'install', 'chromium'], {
      stdio: 'inherit',
      cwd: toolRoot,
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: join(toolRoot, 'browsers') },
    });
  }
}

const script = join(root, 'scripts', 'capture-city-playwright.mjs');
const playwrightArgs = [script, baseUrl, outFile];
if (shotId) playwrightArgs.push(shotId);
const run = spawnSync(
  process.execPath,
  playwrightArgs,
  {
    stdio: 'inherit',
    cwd: root,
    env: {
      ...process.env,
      NODE_PATH: join(toolRoot, 'node_modules'),
      PLAYWRIGHT_BROWSERS_PATH: join(toolRoot, 'browsers'),
    },
  }
);
process.exit(run.status ?? 1);