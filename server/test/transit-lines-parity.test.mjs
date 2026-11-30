import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { TRANSIT_LINES as sharedLines } from '../../shared/transit-lines.mjs';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-transit-parity-'));
const bundle = (entry, name) => {
  const out = join(dir, name);
  execFileSync(
    'npx',
    ['esbuild', entry, '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  return out;
};

let serverTransit;
let workerTransit;
try {
  serverTransit = await import(bundle('server/transit.mjs', 'transit.mjs'));
  workerTransit = await import(bundle('src/cloudflare/transit.ts', 'worker-transit.mjs'));
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

test('server re-exports shared transit lines', () => {
  assert.equal(serverTransit.TRANSIT_LINES.length, sharedLines.length);
  for (const line of sharedLines) {
    const serverLine = serverTransit.TRANSIT_LINES.find((entry) => entry.id === line.id);
    assert.ok(serverLine, `server missing ${line.id}`);
    assert.deepEqual(
      serverLine.stops.map((s) => ({ id: s.id, x: s.x, z: s.z })),
      line.stops.map((s) => ({ id: s.id, x: s.x, z: s.z })),
      line.id
    );
  }
});

test('worker transit lines match shared grid stops', () => {
  for (const line of sharedLines) {
    const workerLine = workerTransit.TRANSIT_LINES.find((entry) => entry.id === line.id);
    assert.ok(workerLine, `worker missing ${line.id}`);
    assert.equal(workerLine.stops.length, line.stops.length, line.id);
    for (let i = 0; i < line.stops.length; i++) {
      const a = line.stops[i];
      const b = workerLine.stops[i];
      assert.equal(a.id, b.id, `${line.id} stop ${i}`);
      assert.equal(a.x, b.x, `${line.id} ${a.id} x`);
      assert.equal(a.z, b.z, `${line.id} ${a.id} z`);
    }
  }
});