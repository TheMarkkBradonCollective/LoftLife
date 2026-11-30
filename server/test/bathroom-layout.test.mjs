import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'loftlife-bath-'));
let layout;
try {
  const out = join(dir, 'bath.mjs');
  execFileSync(
    'npx',
    ['esbuild', 'src/game/bathroomLayout.ts', '--bundle', '--format=esm', '--platform=node', `--outfile=${out}`, '--log-level=error'],
    { stdio: 'pipe' }
  );
  layout = await import(out);
} finally {
  setTimeout(() => rmSync(dir, { recursive: true, force: true }), 0);
}

function blocked(plan, x, z, radius = 0.25) {
  return plan.blocks.some(
    (block) => Math.abs(x - block.x) < block.hw + radius * 0.65 && Math.abs(z - block.z) < block.hd + radius * 0.65
  );
}

function has(plan, mat) {
  return plan.parts.some((part) => part.mat === mat);
}

test('a suite bathroom is a room, not a sink', () => {
  const plan = layout.SUITE_BATHROOM;
  assert.equal(has(plan, 'ceramic'), true);
  assert.equal(has(plan, 'mirror'), true);
  assert.equal(has(plan, 'glass'), true);
  assert.equal(has(plan, 'towel'), true);
  assert.equal(has(plan, 'light'), true);
  assert.equal(has(plan, 'floor'), true);
  assert.equal(has(plan, 'door'), true);
  assert.equal(blocked(plan, plan.door.x, plan.door.z), false, 'the door is blocked');
  assert.equal(blocked(plan, plan.mirror.x, plan.mirror.z), false, 'the mirror cannot be reached');
  assert.equal(blocked(plan, 3.25, -5), true, 'the side wall can be walked through');
});

test('a public restroom has stalls and more than one basin', () => {
  const plan = layout.bathroomLayout({
    kind: 'public',
    minX: 0,
    minZ: 0,
    maxX: 4.4,
    maxZ: 3.2,
    door: 's',
  });
  const basins = plan.parts.filter((part) => part.kind === 'cyl' && part.mat === 'ceramic');
  const toilets = plan.parts.filter((part) => part.kind === 'box' && part.mat === 'ceramic' && part.w === 0.42);
  assert.ok(basins.length >= 2, 'needs two sinks');
  assert.ok(toilets.length >= 2, 'needs two toilets');
  assert.equal(has(plan, 'stall'), true);
  assert.equal(blocked(plan, plan.door.x, plan.door.z), false);
});
