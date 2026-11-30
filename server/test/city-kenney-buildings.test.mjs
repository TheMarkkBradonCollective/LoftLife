import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-kenney-city-'));
const bundle = (entry, name) => {
  const out = join(dir, name);
  execFileSync(
    'npx',
    ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  return out;
};

let mod;
try {
  mod = await import(bundle('src/game/cityKenneyBuildings.ts', 'kenney-city.mjs'));
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

test('downtown towers select Kenney commercial skyscrapers', () => {
  const blk = {
    kind: 'building',
    height: 42,
    district: 'downtown',
    col: 10,
    row: 12,
  };
  assert.ok(mod.shouldUseKenneyMassing(blk));
  assert.match(mod.kenneyModelFor(blk), /^building-skyscraper-/);
});

test('industrial yards can pick commercial low-detail shells', () => {
  const blk = { kind: 'building', height: 18, district: 'industrial', col: 2, row: 4 };
  const model = mod.kenneyModelFor(blk);
  assert.match(model, /^low-detail-building-/);
});

test('parks never use Kenney massing', () => {
  const blk = { kind: 'building', height: 20, district: 'parks', col: 1, row: 1 };
  assert.equal(mod.shouldUseKenneyMassing(blk), false);
});